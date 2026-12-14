// ===== RESHUFFLE HOMEPAGE =====
(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const mix = (a, b, t) => a + (b - a) * t;

    // ---------- text splitting ----------
    // Letters are decorative copies; the original string stays readable in .sr.
    const readable = (el, text) => {
        const sr = document.createElement('span');
        sr.className = 'sr';
        sr.textContent = text;
        const art = document.createElement('span');
        art.setAttribute('aria-hidden', 'true');
        el.replaceChildren(sr, art);
        return art;
    };
    $$('[data-split]').forEach(el => {
        const text = el.textContent.trim();
        const art = readable(el, text);
        const order = [...text].map((_, i) => i);
        if ('shuffle' in el.dataset) order.sort((a, b) => ((a * 7 + 3) % 11) - ((b * 7 + 3) % 11));
        let i = 0;
        text.split(' ').forEach((word, n) => {
            if (n) art.append(' ');
            const w = document.createElement('span');
            w.className = 'w';
            for (const c of word) {
                const ch = document.createElement('span'), inner = document.createElement('span');
                ch.className = 'ch';
                inner.style.setProperty('--i', order[i++]);
                inner.textContent = c;
                ch.append(inner);
                w.append(ch);
            }
            art.append(w);
        });
    });

    const lineEls = $$('[data-lines]').map(el => ({ el, text: el.textContent.trim(), width: 0 }));
    function splitLines() {
        lineEls.forEach(o => {
            if (o.width === o.el.clientWidth) return;
            o.width = o.el.clientWidth;
            const art = readable(o.el, o.text);
            const words = o.text.split(/\s+/).map(t => {
                const s = document.createElement('span');
                s.textContent = t;
                art.append(s, ' ');
                return s;
            });
            const lines = [];
            let top = null;
            words.forEach(s => {
                if (s.offsetTop !== top) { lines.push([]); top = s.offsetTop; }
                lines[lines.length - 1].push(s.textContent);
            });
            art.replaceChildren(...lines.map((l, i) => {
                const ln = document.createElement('span'), inner = document.createElement('span');
                ln.className = 'ln';
                inner.style.setProperty('--i', i);
                inner.textContent = l.join(' ');
                ln.append(inner);
                return ln;
            }));
        });
    }
    splitLines();
    document.fonts.ready.then(() => { lineEls.forEach(o => { o.width = 0; }); splitLines(); });

    const rise = new IntersectionObserver(entries => entries.forEach(e => {
        if (e.isIntersecting) { e.target.classList.add('in'); rise.unobserve(e.target); }
    }), { rootMargin: '0px 0px -7% 0px' });

    // ---------- card flip: focus → first project ----------
    const flip = $('[data-flip]');
    const target = flip && $(flip.dataset.to);
    let card, copy;
    if (flip && target && !reduce) {
        card = $('.flip-card', flip);
        copy = target.cloneNode(true);
        copy.removeAttribute('id');
        copy.inert = true;
        $$('.rise', copy).forEach(el => el.classList.add('in'));
        $$('img', copy).forEach(el => { el.loading = 'eager'; });
        $('.back', flip).append(copy);
        // The real panel is swapped in under its copy, so it must already be settled.
        $$('.rise', target).forEach(el => el.classList.add('in'));
        flip.classList.add('on');
    }
    const ease = t => (t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const seg = (p, a, b) => ease(clamp((p - a) / (b - a)));
    function drawFlip() {
        if (!card) return;
        const r = flip.getBoundingClientRect();
        const p = clamp(-r.top / (r.height - innerHeight));
        const small = seg(p, .06, .34) * (1 - seg(p, .64, .95));
        const turn = seg(p, .32, .66);
        const scale = mix(1, innerWidth < 760 ? .7 : .52, small) - Math.sin(turn * Math.PI) * .05;
        card.style.transform = `scale(${scale.toFixed(4)}) rotateX(${(8 * small).toFixed(2)}deg) rotateY(${(180 * turn).toFixed(2)}deg) rotateZ(${(mix(-4, 3, turn) * small).toFixed(2)}deg)`;
        card.style.setProperty('--s', small.toFixed(3));
        card.style.setProperty('--r', `${(14 * small / scale).toFixed(1)}px`);
        const done = p >= .999;
        flip.classList.toggle('moving', p > 0 && !done);
        flip.classList.toggle('done', done);
        target.classList.toggle('await', !done);
    }

    // ---------- opening film: plays once to its finished logo, which becomes the live wordmark ----------
    const intro = $('.intro');
    const wordmark = $('.hero .rise');
    // Where the film's own lettering sits in its last frame, and the same letters in the wordmark SVG.
    const FILM = { x: 0.1229, w: 0.7490, y: 0.4130, h: 0.1685 };
    const MARK = { x: 0, w: 1, y: 68 / 371, h: 231 / 371 };
    let opened = false;
    function retire() { intro.classList.remove('on'); setTimeout(() => { intro.pause(); intro.hidden = true; }, 700); }
    // No film (slow network, reduced motion, deep link): letters rise as elsewhere.
    function rises() { if (!opened) { opened = true; wordmark.classList.add('in'); if (intro) retire(); } }
    // Visitor scrolled on before the end: simply be there when they come back.
    function skip() { if (!opened) { opened = true; wordmark.classList.add('in', 'still'); retire(); } }
    // Film finished: start exactly on top of its logo, then ease out to full width.
    function handoff() {
        if (opened) return;
        opened = true;
        wordmark.classList.add('in', 'still');
        const v = intro.getBoundingClientRect(), to = $('svg', wordmark).getBoundingClientRect();
        const k = Math.max(v.width / 16, v.height / 9), fw = 16 * k, fh = 9 * k; // object-fit: cover
        const fx = v.left + (v.width - fw) / 2, fy = v.top + (v.height - fh) / 2;
        const size = FILM.w * fw / (MARK.w * to.width);
        const dx = fx + (FILM.x + FILM.w / 2) * fw - (to.left + to.width / 2);
        const dy = fy + (FILM.y + FILM.h / 2) * fh - (to.top + to.height / 2) - (MARK.y + MARK.h / 2 - .5) * to.height * size;
        const from = `translate(${dx}px, ${dy}px) scale(${size})`;
        const art = $('svg', wordmark);
        // The film stays up until the live wordmark fully covers its logo, so there is never a gap.
        art.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'linear' }).finished.then(retire, retire);
        art.animate([{ transform: from }, { transform: from, offset: .16, easing: 'cubic-bezier(.65, 0, .2, 1)' }, { transform: 'none' }], { duration: 1500 });
    }
    const entry = performance.getEntriesByType('navigation')[0];
    if (!intro || reduce || location.hash || scrollY > innerHeight * .3 || (entry && entry.type === 'back_forward')) rises();
    else {
        const slow = setTimeout(rises, 4500); // never hold the logo hostage to a slow connection
        intro.addEventListener('playing', () => { clearTimeout(slow); if (!opened) intro.classList.add('on'); }, { once: true });
        intro.addEventListener('ended', handoff);
        intro.addEventListener('error', rises);
        addEventListener('scroll', () => { if (scrollY > innerHeight * .6) skip(); }, { passive: true });
        document.addEventListener('visibilitychange', () => { if (!document.hidden && !opened) intro.play().catch(rises); });
        intro.play().catch(rises);
    }
    $$('.rise').forEach(el => { if (el !== wordmark && !el.classList.contains('in')) rise.observe(el); });

    // ---------- image strips and accordions follow the cursor ----------
    if (matchMedia('(hover: hover)').matches && !reduce) {
        const follow = (box, set, reset) => {
            const items = $$('a', box);
            box.addEventListener('pointermove', e => {
                const full = box.getBoundingClientRect();
                items.forEach(a => {
                    const b = a.getBoundingClientRect();
                    set(a, e.clientX - b.left - b.width / 2, b.width, (e.clientX - full.left) / full.width);
                });
            }, { passive: true });
            box.addEventListener('pointerleave', () => items.forEach(reset));
            items.forEach(a => {
                a.addEventListener('focus', () => items.forEach(o => set(o, o === a ? 0 : 9999, a.offsetWidth, .5)));
                a.addEventListener('blur', () => items.forEach(reset));
            });
        };
        $$('.thumbs:not(.side)').forEach(box => follow(box,
            (a, dx, w) => {
                a.classList.toggle('near', Math.abs(dx) < w / 2);
                a.style.setProperty('--z', Math.exp(-((dx / (innerWidth * .075)) ** 2)).toFixed(3));
            },
            a => { a.classList.remove('near'); a.style.removeProperty('--z'); }));
        $$('[data-expand]').forEach(box => follow(box,
            (a, dx, w, at) => {
                const near = Math.abs(dx) < w / 2;
                a.classList.toggle('near', near);
                a.style.setProperty('--g', (1 + (near ? Number(box.dataset.expand) || 1.5 : 0) + .5 * Math.exp(-((dx / (innerWidth * .22)) ** 2))).toFixed(3));
                a.style.setProperty('--px', `${((.5 - at) * 9).toFixed(2)}%`);
            },
            a => { a.classList.remove('near'); a.style.removeProperty('--g'); a.style.removeProperty('--px'); }));
    }

    // ---------- videos play only while on screen ----------
    const tube = $('.tube'), reel = $('.tube video');
    const play = new IntersectionObserver(entries => entries.forEach(e => {
        if (e.isIntersecting && !reduce) e.target.play().catch(() => {});
        else e.target.pause();
    }), { rootMargin: '15% 0px' });
    $$('video.bg, .tube video').forEach(v => play.observe(v));

    const player = $('.player');
    if (tube && player) {
        const full = $('video', player);
        tube.addEventListener('click', () => { player.showModal(); full.play().catch(() => {}); });
        player.addEventListener('close', () => full.pause());
    }

    // ---------- WebGL ----------
    const VERT = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
    const COMMON = `precision highp float;varying vec2 v;uniform vec2 r;uniform float t;
        float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
        vec3 ramp(float x){
            vec3 c=mix(vec3(.018,.008,.005),vec3(.23,.045,.012),smoothstep(0.,.3,x));
            c=mix(c,vec3(.80,.24,.035),smoothstep(.25,.62,x));
            c=mix(c,vec3(1.,.50,.14),smoothstep(.58,.88,x));
            return mix(c,vec3(1.,.80,.56),smoothstep(.86,1.15,x));}
        float weave(vec2 p){return sin(p.x*1.6)*sin(p.y*1.6+floor(p.x*.25));}`;
    function surface(canvas, frag, names) {
        const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
        if (!gl) return null;
        const prog = gl.createProgram();
        for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, COMMON + frag]]) {
            const s = gl.createShader(type);
            gl.shaderSource(s, src);
            gl.compileShader(s);
            if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
            gl.attachShader(prog, s);
        }
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(prog, 'a');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
        for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        const u = Object.fromEntries(['r', 't', ...names].map(n => [n, gl.getUniformLocation(prog, n)]));
        return {
            gl, u,
            size(w, h) { if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); } gl.uniform2f(u.r, w, h); },
            image(src) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); },
            draw(time) { gl.uniform1f(u.t, time); gl.drawArrays(gl.TRIANGLES, 0, 3); }
        };
    }

    // Molten veins that resolve into the Reshuffle mark behind Services.
    const emberCanvas = $('#ember');
    const ember = surface(emberCanvas, `
        uniform float s,g,k;uniform vec2 m;uniform sampler2D u;
        vec2 gr(vec2 p){float a=6.2831*hash(p);return vec2(cos(a),sin(a));}
        float ns(vec2 p){vec2 i=floor(p),f=fract(p),w=f*f*f*(f*(f*6.-15.)+10.);
            return mix(mix(dot(gr(i),f),dot(gr(i+vec2(1,0)),f-vec2(1,0)),w.x),mix(dot(gr(i+vec2(0,1)),f-vec2(0,1)),dot(gr(i+vec2(1,1)),f-vec2(1,1)),w.x),w.y);}
        void main(){
            float as=r.x/r.y;vec2 p=(v-.5)*vec2(as,1.);
            float sc=mix(1.,1.5,step(as,1.));
            vec2 q=p*sc*1.35+vec2(1.7,-s*.62+3.1);
            q+=.22*vec2(ns(q*.9+t*.05),ns(q*.9-t*.04+9.));
            float n=ns(q*.95+vec2(t*.022,0.))+.22*ns(q*2.1+vec2(0.,t*.03));
            float d=length(p-m);n+=.10*exp(-d*d*9.);
            float w=.15+.17*ns(q*.55+21.);
            float x=1.-smoothstep(w*.12,w+.07,abs(n));
            vec2 c=p*(as<1.?1.15:.68);c+=.012*vec2(ns(c*5.+t*.25),ns(c*5.-t*.2+4.));
            float mk=texture2D(u,c+vec2(.5,.5)).r*step(abs(c.x),.5)*step(abs(c.y),.5);
            x=mix(x,smoothstep(.05,.92,mk),k);
            x*=g*(1.-.5*smoothstep(.34,.5,p.y));
            vec2 px=gl_FragCoord.xy;float gn=hash(px+floor(t*14.)*17.);
            x+=(gn-.5)*(.05+.42*x*(1.-.35*x))+weave(px)*.05*x;
            gl_FragColor=vec4(ramp(x)+(gn-.5)*.018,1.);
        }`, ['s', 'g', 'k', 'm', 'u']);
    if (ember) {
        const tex = new Image();
        tex.onload = () => { ember.image(tex); kick(); };
        tex.src = 'assets/site/mark-field.png';
    }

    // Reel as a curved tube; the print treatment lifts on hover.
    const tubeGL = tube && surface($('canvas', tube), `
        uniform float c;uniform sampler2D u;
        void main(){
            vec2 p=v*2.-1.;vec2 q=p*(1.+.055*p.yx*p.yx)*1.005;
            vec2 e=abs(q);float rd=.05;vec2 as=vec2(r.x/r.y,1.);
            vec2 b=(e-1.)*as+rd;float ds=length(max(b,0.))+min(max(b.x,b.y),0.)-rd;
            float al=1.-smoothstep(-.004,.004,ds);
            vec3 im=texture2D(u,q*.5+.5).rgb;float l=dot(im,vec3(.3,.59,.11));
            vec2 px=gl_FragCoord.xy;float gn=hash(px+floor(t*14.)*11.);
            float x=pow(l,.9)*1.08+.06;x+=(gn-.5)*(.07+.3*x)+weave(px)*.06;
            vec3 pr=ramp(x);pr*=1.-.22*dot(p,p)*.5;
            gl_FragColor=vec4(mix(pr,im,c)*al,al);
        }`, ['c', 'u']);
    let clear = 0, clearTo = 0;
    if (tubeGL) {
        tube.classList.add('gl');
        tube.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { clearTo = 1; kick(); } });
        tube.addEventListener('pointerleave', () => { clearTo = 0; kick(); });
    }

    // ---------- frame loop: runs only while something live is visible ----------
    const visible = new Set();
    const live = new IntersectionObserver(entries => {
        entries.forEach(e => visible[e.isIntersecting ? 'add' : 'delete'](e.target));
        kick();
    });
    $$('[data-live], .panel.open').forEach(el => live.observe(el));
    if (flip) live.observe(flip);
    if (tube) live.observe(tube);

    const services = $('[data-mark]');
    const mouse = { x: 9, y: 9, tx: 9, ty: 9 };
    addEventListener('pointermove', e => {
        mouse.tx = (e.clientX / innerWidth - .5) * innerWidth / innerHeight;
        mouse.ty = .5 - e.clientY / innerHeight;
        if (mouse.x > 8) { mouse.x = mouse.tx; mouse.y = mouse.ty; }
    }, { passive: true });

    let raf = 0, gain = 1;
    function frame(now) {
        raf = 0;
        const time = reduce ? 4 : now / 1000;
        drawFlip();
        if (ember && visible.size) {
            const vh = innerHeight, y = scrollY / vh;
            const sr = services.getBoundingClientRect();
            const k = clamp(1.15 - Math.abs(sr.top + sr.height / 2 - vh / 2) / (vh * .75 + (sr.height - vh) / 2));
            const goal = mix(mix(.88, .4, clamp(y * 1.1)), .9, k);
            gain = reduce ? goal : mix(gain, goal, .12);
            mouse.x = mix(mouse.x, mouse.tx, .06);
            mouse.y = mix(mouse.y, mouse.ty, .06);
            const d = Math.min(devicePixelRatio || 1, 1.25);
            ember.size(Math.round(emberCanvas.clientWidth * d), Math.round(emberCanvas.clientHeight * d));
            ember.gl.uniform1f(ember.u.s, y);
            ember.gl.uniform1f(ember.u.g, gain);
            ember.gl.uniform1f(ember.u.k, ease(k));
            ember.gl.uniform2f(ember.u.m, mouse.x, mouse.y);
            ember.draw(time);
        }
        if (tubeGL && visible.has(tube) && reel.readyState >= 2) {
            clear = mix(clear, clearTo, .12);
            tubeGL.size(Math.round(tube.clientWidth * 1.25), Math.round(tube.clientHeight * 1.25));
            tubeGL.image(reel);
            tubeGL.gl.uniform1f(tubeGL.u.c, clear);
            tubeGL.draw(time);
        }
        if (visible.size && !reduce && !document.hidden) kick();
    }
    function kick() { if (!raf) raf = requestAnimationFrame(frame); }
    addEventListener('scroll', kick, { passive: true });
    addEventListener('resize', () => { splitLines(); kick(); });
    document.addEventListener('visibilitychange', kick);
    if (reel) reel.addEventListener('loadeddata', kick);
    kick();
})();
