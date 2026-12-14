(() => {
    'use strict';

    const section = document.querySelector('#index.projects');
    if (!section) return;
    const index = section.querySelector('.project-index');
    const entries = [...index.querySelectorAll('details')].sort((a, b) => +a.dataset.project - +b.dataset.project);
    const names = entries.map(entry => entry.querySelector('summary').textContent);
    const dialog = section.querySelector('.project-dialog');
    const content = dialog.querySelector('.project-dialog-content');
    const title = dialog.querySelector('#project-dialog-title');
    const browse = dialog.querySelector('.project-browse');
    let opener;

    function showPanel(project = null, trigger = null) {
        if (!dialog.open) opener = trigger || document.activeElement;
        content.querySelectorAll('video').forEach(video => video.pause());
        const isIndex = project === null;
        const panel = isIndex ? index.cloneNode(true) : entries[project].querySelector('.project-story').cloneNode(true);
        panel.hidden = false;
        content.replaceChildren(panel);
        title.textContent = isIndex ? 'Project index' : names[project];
        browse.hidden = isIndex;
        dialog.classList.toggle('showing-story', !isIndex);
        dialog.querySelector('.project-info').hidden = isIndex;
        if (!dialog.open) dialog.showModal();
        content.scrollTop = 0;
        dialog.querySelector('.project-back').focus({ preventScroll: true });
    }
    dialog.querySelector('.project-back').addEventListener('click', () => dialog.close());
    dialog.querySelector('.project-info').addEventListener('click', () => {
        const heading = content.querySelector('.project-story h3');
        if (heading) {
            heading.tabIndex = -1;
            heading.focus({ preventScroll: true });
            heading.scrollIntoView({ block: 'start', behavior: 'instant' });
        }
    });
    browse.addEventListener('click', () => showPanel());
    dialog.addEventListener('click', event => {
        const summary = event.target.closest('summary');
        if (!summary) return;
        event.preventDefault();
        showPanel(Number(summary.parentElement.dataset.project));
    });
    dialog.addEventListener('close', () => {
        content.replaceChildren();
        opener?.focus({ preventScroll: true });
    });

    const lightbox = dialog.querySelector('.project-lightbox');
    const fullImage = lightbox.querySelector('img');
    let gallery = [], imageIndex = 0;
    function displayImage(step = 0) {
        imageIndex = (imageIndex + step + gallery.length) % gallery.length;
        const image = gallery[imageIndex];
        fullImage.src = image.parentElement.href;
        fullImage.alt = image.alt;
    }
    content.addEventListener('click', event => {
        const link = event.target.closest('.project-gallery figure a');
        if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        gallery = [...content.querySelectorAll('.project-gallery figure img')];
        imageIndex = gallery.indexOf(link.querySelector('img'));
        displayImage();
        lightbox.querySelector('.image-prev').hidden = gallery.length < 2;
        lightbox.querySelector('.image-next').hidden = gallery.length < 2;
        lightbox.showModal();
        lightbox.querySelector('.image-close').focus();
    });
    lightbox.querySelector('.image-prev').addEventListener('click', () => displayImage(-1));
    lightbox.querySelector('.image-next').addEventListener('click', () => displayImage(1));
    lightbox.querySelector('.image-close').addEventListener('click', () => lightbox.close());
    lightbox.addEventListener('click', event => { if (event.target === lightbox) lightbox.close(); });
    lightbox.addEventListener('keydown', event => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            displayImage(event.key === 'ArrowLeft' ? -1 : 1);
        }
    });

    const world = section.querySelector('.project-world');
    const canvas = world.querySelector('canvas');
    const tooltip = world.querySelector('.atlas-hover');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');

    // The shader and pointer picking use the same orthographic sphere projection.
    const columns = 65;
    const circle = 2 * Math.PI;
    const wrap = (n, base) => ((n % base) + base) % base;
    let longitude = -23.5;
    let latitude = 0.7;
    let width, height, radius, centerY;
    let frame = 0, lastTime = 0, speedX = 0, speedY = 0;
    let visible = false, loaded = false, drag = null, pointer = null, hovered = -1;
    let gl, program, uniforms;
    const atlas = new Image();

    const vertexSource = `#version 300 es
        const vec2 corners[3] = vec2[3](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.));
        void main() { gl_Position = vec4(corners[gl_VertexID], 0., 1.); }`;
    const fragmentSource = `#version 300 es
        precision highp float;
        uniform vec2 viewport, offset;
        uniform float radius, centerY, density, columns, count, hoverId;
        uniform sampler2D atlas;
        out vec4 color;
        const vec3 ground = vec3(6.,3.,2.)/255.;
        const float pi = 3.141592654;
        void main() {
            vec2 pixel = gl_FragCoord.xy / density;
            vec2 n = vec2(pixel.x - viewport.x*.5, centerY - (viewport.y - pixel.y)) / radius;
            float depth = 1. - dot(n,n);
            color = vec4(ground,1.);
            if (depth <= 0.) return;
            float z = sqrt(depth);
            vec2 grid = vec2(atan(n.x,z), -asin(n.y)) * columns/(2.*pi) + offset;
            vec2 group = floor(grid / vec2(5.,4.));
            vec2 local = mod(grid,vec2(5.,4.));
            float project = mod(group.x + group.y*4., count);
            // Keep grid lines one CSS pixel wide as the surface curves away.
            vec2 edge = min(fract(grid),1.-fract(grid)) / max(fwidth(grid),vec2(.0001));
            float line = 1. - smoothstep(.12*density,.9*density,min(edge.x,edge.y));
            vec3 ink = mix(ground, vec3(.25,.2,.17), line);
            vec2 atlasScale = vec2(12.,8.);
            vec2 gradX = dFdx(grid)/atlasScale, gradY = dFdy(grid)/atlasScale;
            if (local.x < 3. && local.y < 2.) {
                vec2 tile = vec2(mod(project,4.),floor(project/4.));
                vec2 uv = (tile + clamp(local / vec2(3.,2.), .001,.999))/4.;
                ink = textureGrad(atlas,uv,gradX,gradY).rgb;
                if (project == hoverId) ink = mix(ink,vec3(1.,.96,.8),.1);
            }
            color = vec4(mix(ground,ink,smoothstep(.015,.32,z)),1.);
        }`;

    function compile(type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        return shader;
    }
    function fallback() {
        loaded = false;
        cancelAnimationFrame(frame);
        frame = 0;
        section.classList.remove('has-globe');
        world.hidden = true;
        index.hidden = false;
    }
    function initialize() {
        try {
            gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power', preserveDrawingBuffer: true });
            if (!gl) return;
            program = gl.createProgram();
            gl.attachShader(program, compile(gl.VERTEX_SHADER, vertexSource));
            gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentSource));
            gl.linkProgram(program);
            if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
            gl.useProgram(program);
            uniforms = Object.fromEntries(['viewport','offset','radius','centerY','density','columns','count','hoverId'].map(k => [k, gl.getUniformLocation(program,k)]));
            const texture = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, atlas);
            gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            gl.uniform1f(uniforms.columns, columns);
            gl.uniform1f(uniforms.count, entries.length);
            loaded = true;
            index.hidden = true;
            world.hidden = false;
            section.classList.add('has-globe');
            resize();
        } catch (error) {
            console.warn('Project globe unavailable', error);
            fallback();
        }
    }
    function resize() {
        if (!loaded) return;
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        if (!width || !height) return;
        const density = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(width*density);
        canvas.height = Math.round(height*density);
        radius = Math.max(width*.78, height*(width < 721 ? .96 : 1.55));
        centerY = radius - height*(width < 721 ? .21 : .09);
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.uniform2f(uniforms.viewport,width,height);
        gl.uniform1f(uniforms.density,density);
        gl.uniform1f(uniforms.radius,radius);
        gl.uniform1f(uniforms.centerY,centerY);
        schedule();
    }
    function pick(x, y) {
        const nx = (x-width/2)/radius, ny = (centerY-y)/radius;
        const depth = 1-nx*nx-ny*ny;
        if (depth < .025) return -1;
        const gx = Math.atan2(nx, Math.sqrt(depth))*columns/circle + longitude;
        const gy = -Math.asin(ny)*columns/circle + latitude;
        if (wrap(gx,5) >= 3 || wrap(gy,4) >= 2) return -1;
        return wrap(Math.floor(gx/5) + Math.floor(gy/4)*4, entries.length);
    }
    function trackHover() {
        const next = pointer && !drag ? pick(pointer.x,pointer.y) : -1;
        if (next !== hovered) {
            hovered = next;
            tooltip.hidden = next < 0;
            tooltip.textContent = next < 0 ? '' : names[next] + ' ↗';
            canvas.style.cursor = next < 0 ? '' : 'pointer';
        }
        if (next >= 0) {
            tooltip.style.transform = 'translate(' + Math.min(pointer.x+14,width-tooltip.offsetWidth-6) + 'px,' + Math.min(pointer.y+14,height-tooltip.offsetHeight-6) + 'px)';
        }
    }
    function schedule() {
        if (loaded && visible && !frame && !dialog.open && !document.hidden) frame = requestAnimationFrame(render);
    }
    function render(now) {
        frame = 0;
        const dt = Math.min((now-lastTime)/1000,.05);
        lastTime = now;
        if (!drag && !motion.matches) {
            longitude += (speedX + (hovered < 0 ? .20 : 0))*dt;
            latitude += speedY*dt;
            speedX *= Math.exp(-5*dt);
            speedY *= Math.exp(-5*dt);
        }
        longitude = wrap(longitude,columns);
        latitude = wrap(latitude,entries.length*4);
        trackHover();
        gl.uniform2f(uniforms.offset,longitude,latitude);
        gl.uniform1f(uniforms.hoverId,hovered);
        gl.drawArrays(gl.TRIANGLES,0,3);
        if (!motion.matches && !drag && (hovered < 0 || Math.abs(speedX)+Math.abs(speedY)>.01)) schedule();
    }
    function position(event) {
        const rect = canvas.getBoundingClientRect();
        return {x: event.clientX-rect.left,y: event.clientY-rect.top};
    }
    canvas.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0) return;
        const pos = position(event);
        drag = {start:pos, last:pos, moved:false, time:event.timeStamp, id:event.pointerId};
        speedX = speedY = 0;
        canvas.setPointerCapture(event.pointerId);
        schedule();
    });
    canvas.addEventListener('pointermove', event => {
        if (!event.isPrimary) return;
        const pos = position(event);
        pointer = event.pointerType === 'mouse' ? pos : null;
        if (drag && drag.id === event.pointerId) {
            const dx = pos.x-drag.last.x, dy = pos.y-drag.last.y;
            if (Math.hypot(pos.x-drag.start.x,pos.y-drag.start.y)>4) drag.moved = true;
            if (drag.moved) {
                const scale = columns/(circle*radius)*1.6;
                longitude -= dx*scale;
                latitude -= dy*scale;
                const dt = Math.max(12,event.timeStamp-drag.time)/1000;
                speedX = Math.max(-14,Math.min(14,-dx*scale/dt));
                speedY = Math.max(-14,Math.min(14,-dy*scale/dt));
            }
            drag.last = pos;
            drag.time = event.timeStamp;
        }
        schedule();
    });
    canvas.addEventListener('pointerup', event => {
        if (drag?.id !== event.pointerId) return;
        const pos = position(event);
        const selected = drag.moved ? -1 : pick(pos.x,pos.y);
        if (event.timeStamp-drag.time>120) speedX = speedY = 0;
        drag = null;
        canvas.releasePointerCapture(event.pointerId);
        if (selected >= 0) showPanel(selected,canvas);
        schedule();
    });
    canvas.addEventListener('lostpointercapture', () => { drag = null; schedule(); });
    canvas.addEventListener('pointerleave', () => { pointer = null; schedule(); });
    canvas.addEventListener('keydown', event => {
        const offsets = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            showPanel(null,canvas);
        } else if (offsets[event.key]) {
            event.preventDefault();
            const [dx,dy] = offsets[event.key];
            longitude += dx;
            latitude += dy;
            schedule();
        }
    });
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); fallback(); });
    canvas.addEventListener('webglcontextrestored', initialize);
    new ResizeObserver(resize).observe(canvas);
    motion.addEventListener('change',schedule);
    document.addEventListener('visibilitychange',schedule);
    dialog.addEventListener('close',schedule);
    atlas.addEventListener('load',initialize);
    new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible && !atlas.src) atlas.src = 'assets/projects/project-globe.webp';
        schedule();
    }, {rootMargin:'150px 0px 250% 0px'}).observe(section);
})();
