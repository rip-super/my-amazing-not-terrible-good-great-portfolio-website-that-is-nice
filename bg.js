(() => {
    'use strict';

    const CONFIG = {
        chars: ['·', '∙', ':', '+'],

        density: 0.5,
        opacity: 0.5,
        grain: 0.14,
        featureSize: 240,

        speed: 1.5,
        breathPeriod: 22,
        breathAmount: 0.14,
        pulsePeriod: 32,
        pulseAmount: 0.1,
        pulseSize: 900,
        tidePeriod: 110,
        tideAmount: 0.4,
        drift: 0.02,
        twinkle: 0.05,
        twinklePeriod: 14,

        ring: {
            every: 16,
            speed: 105,
            width: 210,
            boost: 0.24,
            glow: 0.35
        },

        intro: {
            delay: 0.35,
            duration: 3.4,
            width: 340,
            boost: 0.5,
            glow: 1,
            fps: 30,
            blob: {
                wobble: 0.8,
                size: 460,
                jitter: 0.1,
                ragged: 0.25
            }
        },

        fps: 15,

        cellWidth: 13,
        cellHeight: 19,
        fontSize: 13,
        fontFamily: '"Space Mono", ui-monospace, Menlo, Consolas, monospace',

        color: 'hsl(220, 15%, 55%)',

        quiet: 0.35,
        quietFeather: 110,
        edgeFade: 90,

        mobile: {
            query: '(max-width: 720px), (pointer: coarse)',
            fps: 8,
            cellScale: 1.3,
            maxDpr: 1,
            detail: false,
            quiet: 0.5
        },

        maxDpr: 2
    };

    const canvas = document.getElementById('field');
    if (!canvas) return;

    const mqMobile = window.matchMedia(CONFIG.mobile.query);
    const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');

    function createRenderer(canvas, CONFIG) {
        const ctx = canvas.getContext('2d', { alpha: true });
        const TAU = Math.PI * 2;
        let W = 0, H = 0, mobile = false, cols = 0, rows = 0, cw = 0, ch = 0;

        function hash(x, y) {
            let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
            h = Math.imul(h ^ (h >>> 13), 1274126177);
            return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
        }
        function vnoise(x, y) {
            const xi = Math.floor(x), yi = Math.floor(y);
            const xf = x - xi, yf = y - yi;
            const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
            const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
            const a = hash(xi, yi), b = hash(xi + 1, yi);
            const c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
            return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
        }
        const smooth = (e0, e1, x) => {
            const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
            return k * k * (3 - 2 * k);
        };
        function quietAt(rects, x, y, feather, quiet) {
            let q = 1;
            for (let i = 0; i < rects.length; i++) {
                const r = rects[i];
                const ddx = Math.max(r.left - x, 0, x - r.right);
                const ddy = Math.max(r.top - y, 0, y - r.bottom);
                const dd = Math.sqrt(ddx * ddx + ddy * ddy);
                if (dd < feather) q = Math.min(q, quiet + (1 - quiet) * smooth(0, feather, dd));
            }
            return q;
        }

        function resize(w, h, dpr, isMobile) {
            mobile = isMobile;
            W = w; H = h;
            canvas.width = Math.max(1, Math.round(W * dpr));
            canvas.height = Math.max(1, Math.round(H * dpr));
            const s = mobile ? CONFIG.mobile.cellScale : 1;
            cw = CONFIG.cellWidth * s;
            ch = CONFIG.cellHeight * s;
            cols = Math.ceil(W / cw);
            rows = Math.ceil(H / ch);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.font = `${CONFIG.fontSize * s}px ${CONFIG.fontFamily}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
        }

        function draw(s) {
            ctx.clearRect(0, 0, W, H);
            const t = s.t, boot = s.boot, introR = s.introR, blob = s.blob;

            const chars = CONFIG.chars;
            const n = chars.length;
            const S = CONFIG.featureSize;
            const rects = s.rects;
            const rectsFrom = s.rectsFrom, mix = s.mix;
            const detail = !mobile || CONFIG.mobile.detail;
            const feather = CONFIG.quietFeather;
            const quiet = mobile ? CONFIG.mobile.quiet : CONFIG.quiet;

            const breath = Math.sin((t / CONFIG.breathPeriod) * TAU);
            const cutoff = 1 - (CONFIG.density + CONFIG.breathAmount * breath);
            const glow = 0.88 + 0.12 * Math.sin((t / CONFIG.breathPeriod) * TAU - 1.2);
            const tideX = Math.sin((t / CONFIG.tidePeriod) * TAU) * CONFIG.tideAmount;
            const tideY = Math.cos((t / (CONFIG.tidePeriod * 1.37)) * TAU) * CONFIG.tideAmount * 0.6;
            const m = t * CONFIG.drift;
            const phaseP = (t / CONFIG.pulsePeriod) * TAU;
            const waveK = TAU / CONFIG.pulseSize;
            const cxm = W / 2, cym = H / 2;
            const tw = (t / CONFIG.twinklePeriod) * TAU;

            const RG = CONFIG.ring, maxD = Math.hypot(W, H) / 2;
            const ringR = (t % RG.every) * RG.speed - RG.width;
            const ringEnv = RG.boost > 0 || RG.glow > 0 ? 1 - smooth(maxD * 0.55, maxD + RG.width, ringR) : 0;

            const IN = CONFIG.intro, IB = IN.blob;

            ctx.fillStyle = CONFIG.color;
            for (let cy = 0; cy < rows; cy++) {
                const y = (cy + 0.5) * ch;
                const ny = y / S + tideY;
                const edgeY = smooth(0, CONFIG.edgeFade, Math.min(y, H - y));
                for (let cx = 0; cx < cols; cx++) {
                    const x = (cx + 0.5) * cw;
                    const dx = x - cxm, dy = y - cym;
                    const d = Math.sqrt(dx * dx + dy * dy);

                    let rev = 1, shine = 1, lift = 0;
                    if (boot) {
                        const bx = x - blob.ox, by = y - blob.oy;
                        const bn = vnoise(x / IB.size + blob.sx, y / IB.size + blob.sy) * 0.7
                            + vnoise(x / (IB.size * 0.4) + blob.sx2, y / (IB.size * 0.4) + blob.sy2) * 0.3;
                        const db = Math.sqrt(bx * bx + by * by) * (1 + IB.wobble * (bn * 2 - 1))
                            + (hash(cx, cy) - 0.5) * IN.width * IB.ragged;
                        rev = smooth(0, 1, (introR - db) / IN.width);
                        if (rev <= 0) continue;
                        const z = (db - (introR - IN.width * 0.3)) / (IN.width * 0.35);
                        const g = Math.exp(-z * z);
                        lift += IN.boost * g;
                        shine += IN.glow * g;
                    }
                    if (ringEnv > 0) {
                        const z = (d - ringR) / RG.width;
                        const g = Math.exp(-z * z) * ringEnv;
                        lift += RG.boost * g;
                        shine += RG.glow * g;
                    }
                    const nx = x / S + tideX;

                    const wx = vnoise(nx * 0.7 + m * 0.9, ny * 0.7 - m * 0.6);
                    const wy = vnoise(nx * 0.7 + 5.2 - m * 0.75, ny * 0.7 + 1.3 + m);
                    let f = vnoise(nx + wx * 1.8 + m * 0.25, ny + wy * 1.8 + m * 0.4);
                    if (detail) f = f * 0.72 + vnoise(nx * 2.3 - wy, ny * 2.3 + wx + m * 0.5) * 0.28;
                    let v = Math.pow(1 - Math.abs(f * 2 - 1), 3);

                    const h = hash(cx, cy);
                    v += (h - 0.5) * CONFIG.grain + Math.sin(tw + h * TAU) * CONFIG.twinkle;

                    v += lift;
                    v += CONFIG.pulseAmount * Math.sin(d * waveK - phaseP) * (1 - 0.5 * smooth(0, Math.max(W, H) * 0.7, d));

                    const u = (v - cutoff) / (1 - cutoff);
                    if (u <= 0) continue;

                    const sPos = u * n;
                    const fadeIn = smooth(0, 0.7, sPos);
                    const p = Math.min(n - 1, Math.max(0, sPos - 0.5));
                    const k = Math.floor(p), fr = p - k;

                    let q = quietAt(rects, x, y, feather, quiet);
                    if (rectsFrom) q = quietAt(rectsFrom, x, y, feather, quiet) * (1 - mix) + q * mix;
                    const edge = Math.min(edgeY, smooth(0, CONFIG.edgeFade, Math.min(x, W - x)));
                    const a = CONFIG.opacity * glow * q * edge * fadeIn * rev * shine * (0.3 + 0.7 * ((p + 1) / n));
                    if (a < 0.015) continue;

                    const a1 = a * (1 - fr);
                    if (a1 > 0.01) { ctx.globalAlpha = a1; ctx.fillText(chars[k], x, y); }
                    const a2 = a * fr;
                    if (k + 1 < n && a2 > 0.01) { ctx.globalAlpha = a2; ctx.fillText(chars[k + 1], x, y); }
                }
            }
            ctx.globalAlpha = 1;
        }

        return { resize, draw };
    }

    let W = 0, H = 0, dpr = 1;
    let t = 0;
    let last = 0;
    let raf = 0;
    let running = false;
    let mobile = mqMobile.matches;
    let boot = document.documentElement.classList.contains('boot') && !mqReduce.matches;
    const bootStart = performance.now();
    let blob = null;
    let scrollX0 = 0, scrollY0 = 0;
    let fontWait = true;
    let force = false;
    let renderer = null;
    let onFontsReady = null;

    const FONT_FILE = '/fonts/SpaceMono-Regular.woff2';
    const fontSpec = `${CONFIG.fontSize}px "Space Mono"`;

    function makeWorkerRenderer() {
        const offscreen = canvas.transferControlToOffscreen();
        const glue = `
            let r = null, ready = null;
            self.onmessage = async (e) => {
                const m = e.data;
                if (m.type === 'init') {
                    r = createRenderer(m.canvas, m.config);
                    ready = (async () => {
                        try {
                            const face = new FontFace('Space Mono', 'url(' + m.fontUrl + ')', { weight: '400' });
                            self.fonts.add(await face.load());
                        } catch (err) { }
                        self.postMessage('ready');
                    })();
                    return;
                }
                await ready;
                if (m.type === 'resize') r.resize(m.W, m.H, m.dpr, m.mobile);
                else if (m.type === 'draw') { try { r.draw(m.s); } finally { self.postMessage('drawn'); } }
            };`;
        const url = URL.createObjectURL(new Blob([`const createRenderer = ${createRenderer.toString()};\n${glue}`], { type: 'text/javascript' }));
        const worker = new Worker(url);
        let inflight = 0;
        worker.onmessage = (e) => {
            if (e.data === 'drawn') inflight--;
            else if (e.data === 'ready' && onFontsReady) onFontsReady();
        };
        worker.postMessage({ type: 'init', canvas: offscreen, config: CONFIG, fontUrl: new URL(FONT_FILE, location.href).href }, [offscreen]);
        return {
            worker: true,
            resize: (w, h, d, m) => worker.postMessage({ type: 'resize', W: w, H: h, dpr: d, mobile: m }),
            draw: (s) => { if (inflight >= 2) return; inflight++; worker.postMessage({ type: 'draw', s }); }
        };
    }

    const canWorker = !!(window.Worker && window.OffscreenCanvas && canvas.transferControlToOffscreen && window.Blob && window.URL && URL.createObjectURL);
    try {
        renderer = canWorker ? makeWorkerRenderer() : null;
    } catch (e) { renderer = null; }
    if (!renderer) renderer = Object.assign(createRenderer(canvas, CONFIG), { worker: false });

    const STORE = 'field-t';
    function loadPhase() {
        if (mqReduce.matches) return;
        try {
            const s = JSON.parse(sessionStorage.getItem(STORE) || 'null');
            if (s && isFinite(s.t)) t = s.t + Math.min(3, (Date.now() - s.at) / 1000) * CONFIG.speed;
        } catch (e) { }
    }
    loadPhase();
    if (boot) t = 4;
    let lastSave = 0;
    const savePhase = () => {
        if (document.prerendering) return;
        try { sessionStorage.setItem(STORE, JSON.stringify({ t, at: Date.now() })); } catch (e) { }
    };
    window.addEventListener('pagehide', savePhase);

    const smooth = (e0, e1, x) => {
        const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
        return k * k * (3 - 2 * k);
    };

    function resize() {
        mobile = mqMobile.matches;
        W = window.innerWidth;
        H = window.innerHeight;
        dpr = Math.min(window.devicePixelRatio || 1, mobile ? CONFIG.mobile.maxDpr : CONFIG.maxDpr);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';
        renderer.resize(W, H, dpr, mobile);
        measureQuiet();
        if (!fontWait) draw();
    }

    function rollBlob() {
        const B = CONFIG.intro.blob, j = B.jitter;
        const ox = W / 2 + (Math.random() * 2 - 1) * W * j;
        const oy = H / 2 + (Math.random() * 2 - 1) * H * j;
        blob = {
            ox, oy,
            sx: Math.random() * 1000, sy: Math.random() * 1000,
            sx2: Math.random() * 1000, sy2: Math.random() * 1000,
            reach: Math.hypot(Math.max(ox, W - ox), Math.max(oy, H - oy)) * (1 + B.wobble)
        };
    }

    let quietDoc = [];
    let quietFrom = null;
    let quietMixAt = 0;
    const QUIET_MIX_MS = 520;
    const quietWatch = new ResizeObserver(() => measureQuiet());
    function measureQuiet() {
        const out = [];
        document.querySelectorAll('[data-quiet]').forEach((el) => {
            const r = el.getBoundingClientRect();
            if (r.width > 0) out.push({ l: r.left + scrollX0, t: r.top + scrollY0, r: r.right + scrollX0, b: r.bottom + scrollY0 });
        });
        quietDoc = out;
    }
    function watchQuiet() {
        quietWatch.disconnect();
        document.querySelectorAll('[data-quiet]').forEach((el) => quietWatch.observe(el));
    }
    function viewportRects(list) {
        const out = [];
        for (let i = 0; i < list.length; i++) {
            const r = list[i];
            const b = r.b - scrollY0;
            if (b > 0 && r.t - scrollY0 < H) out.push({ left: r.l - scrollX0, top: r.t - scrollY0, right: r.r - scrollX0, bottom: b });
        }
        return out;
    }

    function draw() {
        let introR = 0;
        if (boot) {
            if (!blob) rollBlob();
            const IN = CONFIG.intro;
            const k = Math.max(0, (performance.now() - bootStart) / 1000 - IN.delay) / IN.duration;
            introR = k * (blob.reach + IN.width * 1.3);
            if (k > 1.25) { boot = false; document.documentElement.classList.remove('boot'); }
        }
        let rectsFrom = null, mix = 1;
        if (quietFrom) {
            mix = smooth(0, 1, (performance.now() - quietMixAt) / QUIET_MIX_MS);
            if (mix >= 1) quietFrom = null; else rectsFrom = quietFrom;
        }
        renderer.draw({ t, boot, introR, blob, rects: viewportRects(quietDoc), rectsFrom, mix });
    }

    function frame(now) {
        raf = requestAnimationFrame(frame);
        if (fontWait) return;
        const fps = boot ? (mobile ? 15 : CONFIG.intro.fps) : (mobile ? CONFIG.mobile.fps : CONFIG.fps);
        const interval = 1000 / fps;
        const dt = now - last;
        if (dt < interval && !force) return;
        force = false;
        last = now - (dt % interval);
        t += Math.min(dt, 250) * 0.001 * CONFIG.speed;
        draw();
        if (now - lastSave > 1000) { lastSave = now; savePhase(); }
    }

    function start() {
        if (running || mqReduce.matches || document.hidden || document.prerendering) return;
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(frame);
    }
    function stop() {
        running = false;
        cancelAnimationFrame(raf);
    }

    let resizeTimer = 0;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => { resize(); if (running) force = true; }, 120);
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) { savePhase(); stop(); } else start();
    });
    window.addEventListener('scroll', () => {
        scrollX0 = window.scrollX; scrollY0 = window.scrollY;
        force = true;
        if (!running && !fontWait) draw();
    }, { passive: true });

    const onMotionChange = () => {
        if (mqReduce.matches) { stop(); t = 0; if (!fontWait) draw(); } else start();
    };
    mqReduce.addEventListener ? mqReduce.addEventListener('change', onMotionChange) : mqReduce.addListener(onMotionChange);
    mqMobile.addEventListener ? mqMobile.addEventListener('change', resize) : mqMobile.addListener(resize);

    document.addEventListener('sitenav:swap', () => {
        if (boot) { boot = false; document.documentElement.classList.remove('boot'); }
        if (!mqReduce.matches && quietDoc.length) {
            quietFrom = viewportRects(quietDoc);
            quietMixAt = performance.now();
        }
        scrollX0 = window.scrollX; scrollY0 = window.scrollY;
        measureQuiet();
        watchQuiet();
        if (!running && !fontWait) draw();
    });

    document.addEventListener('prerenderingchange', () => { loadPhase(); resize(); start(); });

    let begun = false;
    function begin() {
        if (begun) return;
        begun = true;
        fontWait = false;
        resize();
        start();
    }
    if (renderer.worker) {
        onFontsReady = begin;
        setTimeout(begin, 400);
    } else {
        const fontsReady = !document.fonts || !document.fonts.check || document.fonts.check(fontSpec);
        if (fontsReady || document.prerendering) {
            begin();
        } else {
            const load = document.fonts.load(fontSpec);
            load.then(begin, begin);
            setTimeout(begin, 150);
            load.then(() => { measureQuiet(); force = true; }, () => { });
        }
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measureQuiet(); watchQuiet(); force = true; });
    watchQuiet();
})();