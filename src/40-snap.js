/* 40-snap.js -- Snap to Resonance: a strip of bars under the picture, one per line length. A tall bar is a length where the colors line up. Click it and the grid snaps there. */
CM.snap = (() => {
  'use strict';
  const { el, state, fmt } = CM, meters = [];
  const pct = (v) => `${v > 0.9995 ? '100' : v > 0.995 ? '99' : Math.max(0, Math.round(v * 100))}%`;
  function mount(box, o) {
    const cv = el('canvas', { class: 'strip', 'aria-hidden': 'true' }), say = el('span', { class: 'stripsay hint', 'aria-live': 'polite' }), chips = el('div', { class: 'chips' });
    box.classList.add('meter'); box.append(el('div', { class: 'meterhead' }, el('b', { text: 'Snap to resonance' }), say), cv, chips);
    let sp = null, tops = [], hover = 0, glide = 0; const c = cv.getContext('2d');
    const geo = () => { const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); } c.setTransform(dpr, 0, 0, dpr, 0, 0); return { W: r.width, H: r.height }; };
    const xOf = (g, W) => 6 + ((g - 2) / Math.max(1, sp.L - 2)) * (W - 12), gOf = (x, W) => Math.min(sp.L, Math.max(2, Math.round(2 + ((x - 6) / (W - 12)) * (sp.L - 2))));
    function draw() {
      const { W, H } = geo(); if (W < 20) return; c.clearRect(0, 0, W, H); if (!sp || sp.L < 2) return;
      const base = H - 15, tall = base - 8, bw = Math.max(1, Math.min(9, (W - 12) / (sp.L - 1) - 1.5)), hot = new Set(tops.map((s) => s.lag));
      c.fillStyle = 'rgba(148,163,184,0.25)'; c.fillRect(6, base, W - 12, 1);
      const best = new Map(); for (let g = 2; g <= sp.L; g += 1) { const x = Math.round(xOf(g, W)); const b = best.get(x); if (b === undefined || sp.lock[g] > sp.lock[b] || (hot.has(g) && !hot.has(b))) best.set(x, g); }
      for (const [x, g] of best) { const v = Math.max(0, sp.lock[g]), h = Math.max(1.5, v * tall); c.fillStyle = hot.has(g) ? '#fbbf24' : g === hover ? '#e2e8f0' : 'rgba(56,189,248,0.65)'; c.fillRect(x - bw / 2, base - h, bw, h); }
      const now = o.get(); if (now <= sp.L) { const x = xOf(now, W); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x, base + 2); c.lineTo(x - 5, base + 10); c.lineTo(x + 5, base + 10); c.fill(); }
      c.font = '10px "Segoe UI", sans-serif'; c.fillStyle = '#94a3b8'; c.textBaseline = 'bottom'; if (!(o.get() < 2 + sp.L * 0.06)) { c.textAlign = 'left'; c.fillText('2', 3, H); } if (!(o.get() > sp.L * 0.92)) { c.textAlign = 'right'; c.fillText(String(sp.L), W - 3, H); }
    }
    function words(g) {
      if (!sp) return; if (sp.same) { say.textContent = 'Every digit is the same, so every length lines up.'; return; } if (sp.L < 2) { say.textContent = 'Too few terms to measure.'; return; }
      const w = g || o.get(); if (w > sp.L) { say.textContent = `Now ${fmt(w)}, outside the measured range`; return; }
      say.textContent = `Length ${fmt(w)}: ${fmt(sp.match[w])} of ${fmt(sp.n - w)} digits match the one above. Lock ${pct(sp.lock[w])}`;
    }
    function to(g) {
      clearInterval(glide); const a = o.get(); if (!o.glide || CM.calm() || a === g) { o.set(g); return; }
      const steps = Math.min(12, Math.abs(g - a)); let k = 0; glide = setInterval(() => { k += 1; const t = k / steps; o.set(Math.round(a + (g - a) * (1 - (1 - t) ** 2))); if (k >= steps) { clearInterval(glide); o.set(g); } }, 45);
    }
    function load() {
      if (!state.rule || !cv.isConnected) return; sp = CM.resonance.spectrum(CM.seq.digits(o.sample), o.max); tops = CM.resonance.spikes(sp); chips.textContent = '';
      if (tops.length) { chips.append(el('span', { class: 'hint', text: 'Magic lengths:' })); for (const s of tops) chips.append(el('button', { type: 'button', class: 'chip', 'data-lag': s.lag, title: `${fmt(s.match)} of ${fmt(s.of)} digits match the one above`, text: `${fmt(s.lag)}  ${pct(s.lock)}`, onclick: () => go(s.lag) })); }
      else if (!sp.same && sp.L >= 2) chips.append(el('span', { class: 'hint', text: `No length up to ${fmt(sp.L)} beats luck in the first ${fmt(sp.n)} terms.` }));
      mark();
    }
    function mark() { draw(); words(); chips.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.lag) === o.get()))); }
    const me = { load, mark, to, stop: () => clearInterval(glide) }; const go = (g) => CM.run('snap.to', { meter: me, lag: g });
    const near = (e) => { const W = cv.getBoundingClientRect().width; let g = gOf(e.offsetX, W), d = 10; for (const s of tops) { const q = Math.abs(xOf(s.lag, W) - e.offsetX); if (q < d) { d = q; g = s.lag; } } return g; };
    cv.addEventListener('mousemove', (e) => { if (!sp || sp.L < 2) return; hover = near(e); draw(); words(hover); }); cv.addEventListener('mouseleave', () => { hover = 0; draw(); words(); }); cv.addEventListener('click', (e) => { if (sp && sp.L >= 2) go(near(e)); });
    if ('ResizeObserver' in window) new ResizeObserver(() => draw()).observe(cv);
    meters.push({ box, me }); CM.on('million', () => { if (box.offsetParent) load(); }); return me;
  }
  CM.module({
    id: 'sense.snap', rack: 'sense', name: 'Snap to resonance', icon: '⌇', deps: ['math.resonance', 'views.sequence'],
    what: 'A live strip that shows which line lengths make stripes. Click a spike to snap to it.',
    how: ['Yellow bars are the magic lengths. Click one, or use the buttons under the strip.', 'The lock number says how far above luck the match is: 100% means solid columns.'],
    commands: { 'snap.to': ({ meter, lag }) => { if (meter) meter.to(lag); } },
    onToggle: (on) => meters.forEach((m) => { m.box.classList.toggle('off', !on); if (on) m.me.load(); }),
    health: () => ({ ok: meters.length === 2 && meters.every((m) => m.box.querySelector('canvas')), msg: 'both strips are in place' }),
  });
  return { mount };
})();
