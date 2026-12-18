(() => {
    'use strict';

    const canvas = document.getElementById('field');
    if (!canvas || !/^https?:$/.test(location.protocol) || !window.fetch || !window.DOMParser || !history.pushState) return;
    if (window.__siteNav) return;
    window.__siteNav = true;

    const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
    const EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)';
    const SHARED_JS = /\/(bg|nav)\.js$/;
    const MAIN = ['/', '/about', '/projects', '/music', '/background'];
    const NAV_MS = 500; // keep in sync with ::view-transition-group(*) duration in shared.css
    const MAX_AGE = 5 * 60 * 1000;
    const SLOW = 2500;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const WEBKIT = /AppleWebKit/.test(navigator.userAgent) && !/Chrom(e|ium)\/|Edg\/|OPR\/|Android/.test(navigator.userAgent);
    // Native page transitions (Safari, or any real page load): shared.css hides the content during the transition. Start the fade now with a
    // delay (not at the end) so it already exists when that hiding rule lets go, otherwise the content flashes visible for one frame.
    const html = document.documentElement;
    if (CSS.supports('selector(:active-view-transition)')) {
        if (html.matches(':active-view-transition')) enter(NAV_MS);
        else addEventListener('pagereveal', (e) => { if (e.viewTransition) e.viewTransition.ready.then(() => enter(NAV_MS), () => enter(NAV_MS)); }, { once: true });
    }
    if (WEBKIT) return; // Safari: the in-page swap makes the nav teleport, so it always uses native page transitions

    const sheetLinks = () => document.querySelectorAll('link[rel~="stylesheet"]');
    const sheetsOf = (doc, url) => [...doc.querySelectorAll('link[rel~="stylesheet"]')].map((l) => new URL(l.getAttribute('href'), url).href);

    function keyOf(href) {
        const u = new URL(href, location.href);
        let p = u.pathname.replace(/index\.html$/, '');
        if (!p.endsWith('/') && !/\.[a-z0-9]+$/i.test(p)) p += '/';
        return p + u.search;
    }
    const nativePath = (p) => /\.(?!html$)[a-z0-9]+$/i.test(p) || /^\/projects\/fourier\/(premade|user)(\/|$)/.test(p);

    function eligible(doc, url) {
        if (!doc.body || !doc.getElementById('field') || doc.querySelector('style')) return false;
        if (sheetsOf(doc, url).some((h) => new URL(h).origin !== location.origin)) return false;
        for (const s of doc.querySelectorAll('script')) {
            if (s.dataset.id === 'five-server') continue; // dev-server live-reload injection
            const src = s.getAttribute('src');
            if (src) { if (!SHARED_JS.test(new URL(src, url).pathname)) return false; }
            else if (s.type && !/^(text\/javascript|application\/javascript)$/i.test(s.type)) return false;
        }
        return true;
    }

    const pages = new Map();

    async function fetchPage(url) {
        try {
            const r = await fetch(url, { credentials: 'same-origin' });
            if (!r.ok || !/text\/html/i.test(r.headers.get('content-type') || '')) return { hard: true };
            const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
            if (!eligible(doc, r.url)) return { hard: true };
            const sheets = sheetsOf(doc, r.url);
            doc.body.querySelectorAll('[href],[src]').forEach((el) => {
                for (const a of ['href', 'src']) {
                    const v = el.getAttribute(a);
                    if (v && !/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(v)) el.setAttribute(a, new URL(v, r.url).href);
                }
            });
            const imgs = [...doc.body.querySelectorAll('img[src]')].slice(0, 6).map((i) => i.getAttribute('src'));
            return { doc, url: r.url, imgs, sheets };
        } catch (e) {
            return null;
        }
    }

    function load(href) {
        const k = keyOf(href);
        let e = pages.get(k);
        if (!e || Date.now() - e.at > MAX_AGE) {
            const p = fetchPage(href);
            e = { p, at: Date.now() };
            pages.set(k, e);
            p.then((v) => { if (!v && pages.get(k) === e) pages.delete(k); });
        }
        return e.p;
    }

    function loadSheets(page) {
        return Promise.all(page.sheets.map((href) => {
            const have = [...sheetLinks()].find((l) => l.href === href);
            if (have) return have.ready;
            const l = document.createElement('link');
            l.rel = 'stylesheet';
            l.media = 'not all';
            l.href = href;
            l.ready = new Promise((done) => { l.onload = l.onerror = done; });
            document.head.appendChild(l);
            return l.ready;
        }));
    }

    const decoded = new Map();
    function warmImages(page) {
        if (!page || !page.imgs) return Promise.resolve();
        return Promise.all(page.imgs.map((src) => {
            if (!decoded.has(src)) {
                const im = new Image();
                im.src = src;
                decoded.set(src, im.decode ? im.decode().catch(() => {}) : Promise.resolve());
            }
            return decoded.get(src);
        }));
    }

    const conn = navigator.connection;
    const thrifty = !!(conn && (conn.saveData || /2g/.test(conn.effectiveType || '')));
    function warm(a, withImages) {
        const u = swappable(a);
        if (!u || keyOf(u.href) === curKey) return;
        const p = load(u.href);
        if (withImages) p.then(warmImages);
    }
    const intent = (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (a) warm(a, true); };
    document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'touch') intent(e); }, { passive: true });
    document.addEventListener('pointerdown', intent, { passive: true });
    document.addEventListener('focusin', intent);

    let idleToken = 0;
    function warmIdle(delay = 0) {
        if (thrifty) return;
        const token = ++idleToken;
        const urls = new Set(MAIN.map(keyOf));
        document.querySelectorAll('a[href]').forEach((a) => { const u = swappable(a); if (u) urls.add(keyOf(u.href)); });
        urls.delete(curKey);
        const queue = [...urls].slice(0, 40);
        const step = () => {
            if (token !== idleToken || !queue.length) return;
            load(queue.shift());
            setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(step, { timeout: 2000 }) : step()), 60);
        };
        setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(step, { timeout: 3000 }) : step()), delay);
    }

    function swappable(a) {
        if (!a || a.origin !== location.origin) return null;
        if ((a.target && a.target !== '_self') || a.hasAttribute('download')) return null;
        if (nativePath(a.pathname)) return null;
        return new URL(a.href);
    }

    let curKey = keyOf(location.href);
    let seq = 0;
    let pageAbort = new AbortController();

    document.addEventListener('click', (e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const a = e.target.closest && e.target.closest('a[href]');
        const u = swappable(a);
        if (!u) return;
        if (keyOf(u.href) === curKey) {
            if (u.hash) return;
            e.preventDefault();
            scrollTo({ top: 0, behavior: reduceMQ.matches ? 'instant' : 'smooth' });
            return;
        }
        e.preventDefault();
        go(u, { from: a });
    });

    window.addEventListener('popstate', () => {
        const u = new URL(location.href);
        if (keyOf(u.href) === curKey) return;
        const y = (history.state && history.state.y) || 0;
        go(u, { popped: true, y });
    });

    let saveT = 0, lastY = window.scrollY;
    window.addEventListener('scroll', () => {
        lastY = window.scrollY;
        clearTimeout(saveT);
        saveT = setTimeout(saveScroll, 150);
    }, { passive: true });
    function saveScroll() {
        try { history.replaceState(Object.assign({}, history.state, { sn: 1, y: lastY }), ''); } catch (e) { }
    }
    window.addEventListener('pagehide', () => { try { history.scrollRestoration = 'auto'; } catch (e) { } });

    async function go(url, o = {}) {
        const my = ++seq;
        const page = await Promise.race([load(url.href), sleep(SLOW).then(() => 'slow')]);
        if (my !== seq) return;
        if (!page || page === 'slow' || page.hard) return native(url, o.popped);

        const styled = await Promise.race([loadSheets(page).then(() => true), sleep(SLOW)]);
        if (my !== seq) return;
        if (!styled) return native(url, o.popped);

        await Promise.race([warmImages(page), sleep(150)]);
        if (my !== seq) return;

        const canVT = !!document.startViewTransition && !reduceMQ.matches && document.visibilityState === 'visible';
        const apply = () => { if (my === seq) swapIn(page, o); };
        if (!canVT) { apply(); if (!reduceMQ.matches) enter(); return; }

        o.keep = planMorph(page, o.from);
        document.documentElement.classList.add('vt-run');
        const t = document.startViewTransition(apply);
        t.ready.then(() => { if (my === seq) enter(NAV_MS); }, () => {});
        const done = () => {
            if (my !== seq) return;
            document.documentElement.classList.remove('vt-run');
            document.querySelectorAll('[data-vt-keep]').forEach((el) => el.removeAttribute('data-vt-keep'));
        };
        t.finished.then(done, done);
    }

    const named = (root) => [...root.querySelectorAll('[style*="view-transition-name"]')];
    const nameOf = (el) => el.style.viewTransitionName || (el.getAttribute('style').match(/view-transition-name:\s*([^;]+)/) || [])[1];
    function planMorph(page, from) {
        document.querySelectorAll('[data-vt-keep]').forEach((el) => el.removeAttribute('data-vt-keep'));
        const oldEls = named(document.body), newEls = named(page.doc.body);
        const newNames = new Set(newEls.map(nameOf));
        let keep = null;
        const clicked = from && from.querySelector && from.querySelector('[style*="view-transition-name"]');
        if (clicked && newNames.has(nameOf(clicked))) keep = nameOf(clicked);
        if (!keep) { const hit = oldEls.find((el) => newNames.has(nameOf(el))); if (hit) keep = nameOf(hit); }
        const hit = keep && oldEls.find((el) => nameOf(el) === keep);
        if (hit) hit.setAttribute('data-vt-keep', '');
        return keep;
    }

    function native(url, popped) {
        if (popped) location.reload(); else location.assign(url.href);
    }

    const PERSIST = (n) => n === canvas || (n.nodeName === 'SCRIPT' && n.src && SHARED_JS.test(new URL(n.src).pathname));

    function swapIn(page, o) {
        if (!o.popped) saveScroll();
        window.dispatchEvent(new Event('sitenav:leave'));
        pageAbort.abort();
        pageAbort = new AbortController();
        try { history.scrollRestoration = 'manual'; } catch (e) { }

        const doc = page.doc;
        document.documentElement.classList.remove('boot');
        if (doc.documentElement.lang) document.documentElement.lang = doc.documentElement.lang;

        document.title = doc.title;
        const tags = 'meta[name="description"], meta[name="theme-color"], link[rel="canonical"], meta[property^="og:"], meta[name^="twitter:"]';
        document.head.querySelectorAll(tags).forEach((n) => n.remove());
        doc.head.querySelectorAll(tags).forEach((n) => document.head.appendChild(document.importNode(n, true)));
        sheetLinks().forEach((l) => { if (page.sheets.includes(l.href)) l.removeAttribute('media'); else l.remove(); });

        for (const a of [...document.body.attributes]) if (!doc.body.hasAttribute(a.name)) document.body.removeAttribute(a.name);
        for (const a of [...doc.body.attributes]) document.body.setAttribute(a.name, a.value);
        [...document.body.childNodes].forEach((n) => { if (!PERSIST(n)) n.remove(); });

        const frag = document.createDocumentFragment();
        const scripts = [];
        doc.body.childNodes.forEach((n) => {
            if (n.nodeName === 'CANVAS' || (n.nodeName === 'SCRIPT' && n.getAttribute('src'))) return;
            if (n.nodeName === 'SCRIPT') { scripts.push(n.textContent); return; }
            frag.appendChild(document.importNode(n, true));
        });
        if (o.keep) {
            const hit = named(frag).find((el) => nameOf(el) === o.keep);
            if (hit) hit.setAttribute('data-vt-keep', '');
        }
        canvas.after(frag);

        const sig = pageAbort.signal;
        const patch = (t) => {
            const add = t.addEventListener;
            t.addEventListener = function (type, fn, opt) {
                opt = typeof opt === 'object' && opt ? Object.assign({ signal: sig }, opt) : { capture: !!opt, signal: sig };
                return add.call(this, type, fn, opt);
            };
            return () => { delete t.addEventListener; };
        };
        const unpatch = [patch(document), patch(window)];
        try {
            for (const text of scripts) {
                const s = document.createElement('script');
                s.textContent = text;
                document.body.appendChild(s);
            }
        } finally { unpatch.forEach((f) => f()); }

        curKey = keyOf(page.url);
        if (!o.popped) history.pushState({ sn: 1, y: 0 }, '', page.url);
        lastY = o.popped ? o.y || 0 : 0;
        const hash = new URL(page.url).hash;
        let target = null;
        try { target = hash && document.getElementById(decodeURIComponent(hash.slice(1))); } catch (e) { }
        if (target) target.scrollIntoView({ behavior: 'instant' });
        else window.scrollTo({ top: o.popped ? o.y || 0 : 0, left: 0, behavior: 'instant' });

        const main = document.querySelector('main');
        if (main) { main.tabIndex = -1; main.focus({ preventScroll: true }); }

        document.dispatchEvent(new Event('sitenav:swap'));
        warmIdle(1200);
    }

    function enter(wait = 0) {
        const root = document.querySelector('main [data-quiet]') || document.querySelector('main');
        if (!root || reduceMQ.matches || !root.animate) return [];
        const anims = [];
        let i = 0;
        for (const el of root.children) {
            if (el.matches('.nav, [style*="view-transition-name"]')) continue;
            const holdsShared = !!el.querySelector('[style*="view-transition-name"]');
            const useTop = WEBKIT && !holdsShared && getComputedStyle(el).position === 'static';
            if (useTop) el.style.position = 'relative';
            anims.push(el.animate(
                useTop
                    ? [{ opacity: 0, top: '12px' }, { opacity: 1, top: '0px' }]
                    : [{ opacity: 0, transform: holdsShared ? 'none' : 'translateY(12px)' }, { opacity: 1, transform: 'none' }],
                { duration: 520, delay: wait + Math.min(i, 5) * 55, easing: EASE, fill: 'backwards' }
            ));
            i++;
        }
        return anims;
    }

    const start = () => warmIdle(document.documentElement.classList.contains('boot') ? 5500 : 600);
    document.readyState === 'complete' ? start() : addEventListener('load', start, { once: true });

    if (window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules') && !thrifty) {
        try {
            const s = document.createElement('script');
            s.type = 'speculationrules';
            s.textContent = JSON.stringify({ prefetch: [{ where: { href_matches: ['/projects/fourier/premade/*', '/projects/fourier/user/*'] }, eagerness: 'moderate' }] });
            document.head.appendChild(s);
        } catch (e) { }
    }
})();
