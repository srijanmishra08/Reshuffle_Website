// ===== CASE STUDIES =====
(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];

    // Titles rise letter by letter, as on the homepage; the plain string stays readable in .sr.
    $$('[data-split]').forEach(el => {
        const text = el.textContent.trim();
        const sr = document.createElement('span'), art = document.createElement('span');
        sr.className = 'sr';
        sr.textContent = text;
        art.setAttribute('aria-hidden', 'true');
        let i = 0;
        text.split(' ').forEach((word, n) => {
            if (n) art.append(' ');
            const w = document.createElement('span');
            w.className = 'w';
            for (const c of word) {
                const ch = document.createElement('span'), inner = document.createElement('span');
                ch.className = 'ch';
                inner.style.setProperty('--i', i++);
                inner.textContent = c;
                ch.append(inner);
                w.append(ch);
            }
            art.append(w);
        });
        el.replaceChildren(sr, art);
    });

    const seen = new IntersectionObserver(entries => entries.forEach(e => {
        if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    setTimeout(() => {
        $('.cover .rise').classList.add('in');
        $$('.rise, .rv').forEach(el => seen.observe(el));
    }, 60);

    // Progress bar + chapter rail
    const prog = $('.prog'), links = $$('.rail a');
    const chapters = links.map(a => $(a.getAttribute('href')));
    let raf = 0;
    function track() {
        raf = 0;
        prog.style.setProperty('--p', Math.min(1, scrollY / (document.documentElement.scrollHeight - innerHeight)).toFixed(4));
        let on = 0;
        chapters.forEach((c, i) => { if (c.getBoundingClientRect().top < innerHeight * .45) on = i; });
        links.forEach((a, i) => {
            a.classList.toggle('on', i === on);
            if (i === on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
        });
    }
    addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(track); }, { passive: true });
    addEventListener('resize', track);
    track();

    // Silent loops play only while visible
    const play = new IntersectionObserver(es => es.forEach(e => {
        if (e.isIntersecting && !reduce) e.target.play().catch(() => {}); else e.target.pause();
    }));
    $$('video[data-loop]').forEach(v => play.observe(v));

    // FertiFlow: cut builties against a rake and watch the balance fall (sample data)
    const rake = $('[data-rake]');
    if (rake) {
        const total = 2600, start = 2041;
        const rows = [['BL/0091', 'Sharma Krishi Kendra', 28], ['BL/0092', 'Warehouse, Unnao', 31.5], ['BL/0093', 'Sahkari Samiti, Bithoor', 18], ['BL/0094', 'Dealer, Ghatampur', 24.5], ['BL/0095', 'Warehouse, Panki', 30]];
        const out = $('[data-out]', rake), bal = $('[data-bal]', rake), list = $('ol', rake), cut = $('[data-cut]', rake), redo = $('[data-reset]', rake);
        const f = n => n.toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
        let sent = start, n = 0;
        const show = () => { out.textContent = f(sent); bal.textContent = f(total - sent); cut.disabled = n >= rows.length; };
        cut.addEventListener('click', () => {
            const [no, to, mt] = rows[n++];
            sent += mt;
            const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
            a.textContent = `${no}  ${to}`;
            b.textContent = `${f(mt)} MT`;
            li.append(a, b);
            list.prepend(li);
            show();
        });
        redo.addEventListener('click', () => { sent = start; n = 0; list.replaceChildren(); show(); });
        show();
    }
})();
