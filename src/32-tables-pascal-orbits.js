/* 32-tables-pascal-orbits.js -- tabs 2, 3 and 4: the math tables, the sum pyramid and the orbit ring. Three modules, one file. */
(() => {
  'use strict';
  const { $, el, state } = CM;
  const press = (pairs, v) => pairs.forEach(([id, k]) => $(id).setAttribute('aria-pressed', String(k === v)));
  function fitCanvas(cv) {
    const r = cv.parentElement.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, w = Math.max(1, Math.floor(r.width * dpr)), h = Math.max(1, Math.floor(r.height * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); return { c, W: r.width, H: r.height };
  }
  const FONT = '"Cascadia Mono", Consolas, monospace';
  // a square picture of side x side cells (255 = no cell), painted as one small image and enlarged by a whole number of screen pixels, so every cell is equally big
  CM.views.squares = (cv, side, cells) => {
    const r = cv.parentElement.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return null; const dpr = window.devicePixelRatio || 1, w = Math.floor(r.width * dpr), h = Math.floor(r.height * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
    const m = Math.min(w, h), s = m >= side ? Math.floor(m / side) : m / side, ox = Math.floor((w - s * side) / 2), oy = Math.floor((h - s * side) / 2), small = el('canvas'); small.width = small.height = side;
    const im = new ImageData(side, side), look = [...Array(10).keys()].map((d) => { const v = parseInt(CM.palette.style(d).bg.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255, CM.dimmed(d) ? 34 : 255]; });
    for (let i = 0; i < cells.length; i += 1) if (cells[i] < 10) im.data.set(look[cells[i]], i * 4);
    small.getContext('2d').putImageData(im, 0, 0); c.imageSmoothingEnabled = s < 1; c.imageSmoothingQuality = 'high'; c.drawImage(small, ox, oy, s * side, s * side);
    if (s >= 6) { const gap = Math.max(1, Math.round(s / 14)); for (let i = 0; i <= side; i += 1) { c.clearRect(ox + i * s - gap + 1, oy, gap, s * side); c.clearRect(ox, oy + i * s - gap + 1, s * side, gap); } }
    if (!state.hideDigits && s / dpr >= 15) { c.font = `700 ${Math.floor(s * 0.55)}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let i = 0; i < cells.length; i += 1) { const d = cells[i]; if (d < 10) { const dim = CM.dimmed(d); c.globalAlpha = dim ? 0.3 : 1; c.fillStyle = dim ? '#94a3b8' : CM.palette.style(d).text; c.fillText(String(d), ox + ((i % side) + 0.5) * s, oy + (Math.floor(i / side) + 0.54) * s); } } c.globalAlpha = 1; }
    const frame = (x, y) => { const g = Math.max(2, Math.round(2 * dpr)), a = ox + x * s - g, b = oy + y * s - g, k = s + 2 * g; c.lineWidth = g; c.strokeStyle = '#000'; c.strokeRect(a - g, b - g, k + 2 * g, k + 2 * g); c.strokeStyle = '#fff'; c.strokeRect(a, b, k, k); };
    return { frame, hit(e) { const x = Math.floor((e.offsetX * dpr - ox) / s), y = Math.floor((e.offsetY * dpr - oy) / s); return x >= 0 && y >= 0 && x < side && y < side ? { x, y } : null; } };
  };

  /* ---------- tables ---------- */
  const root9 = (n) => (n === 0 ? 0 : 1 + ((n - 1) % 9));
  function table() {
    const n = state.tableSize, sym = state.tableOp === 'mul' ? '×' : '+', box = $('tableBox'), t = el('table', { class: `mathtable${n > 15 ? ' tight' : ''}` });
    const heads = [], sides = [], hr = el('tr', {}, el('th', { class: 'corner', text: sym }));
    for (let c = 1; c <= n; c += 1) { const h = el('th', { scope: 'col', text: c }); heads[c] = h; hr.append(h); } t.append(el('thead', {}, hr));
    const tb = el('tbody'); let lit = [];
    for (let r = 1; r <= n; r += 1) {
      const side = el('th', { scope: 'row', text: r }), tr = el('tr', {}, side); sides[r] = side;
      for (let c = 1; c <= n; c += 1) {
        const raw = state.tableOp === 'mul' ? r * c : r + c, d = state.tableMode === 'mod10' ? raw % 10 : root9(raw), st = CM.palette.style(d), dim = CM.dimmed(d);
        const b = el('div', { class: `bubble${dim ? ' dim' : ''}`, text: state.hideDigits ? '' : d }); b.style.background = st.bg; b.style.color = st.text; b.style.boxShadow = dim ? 'none' : `0 0 8px ${st.glow}`;
        b.addEventListener('mouseenter', () => { $('tableReadout').textContent = `${r} ${sym} ${c} = ${raw}, ${state.tableMode === 'mod10' ? 'last digit' : 'digital root'} ${d}`; lit.forEach((x) => x.classList.remove('lit')); lit = [heads[c], sides[r]]; lit.forEach((x) => x.classList.add('lit')); });
        tr.append(el('td', {}, b));
      }
      tb.append(tr);
    }
    t.append(tb); box.textContent = ''; box.append(t);
    press([['btnTableAdd', 'add'], ['btnTableMul', 'mul']], state.tableOp); press([['btnTableMod10', 'mod10'], ['btnTableRoot', 'digroot']], state.tableMode); $('tableSize').value = String(n); $('tableSizeVal').textContent = `${n} × ${n}`;
  }
  CM.module({
    id: 'views.tables', rack: 'views', name: 'Math tables', icon: '×', locked: true, deps: ['sense.palette'],
    what: 'The times and plus tables, colored by last digit or by digital root.', how: ['Switch between × and +, and between last digit and digital root.', 'Point at a bubble to read the whole sum.'],
    health: () => ({ ok: root9(0) === 0 && root9(9) === 9 && root9(38) === 2, msg: 'digital roots of 0, 9 and 38 are right' }),
  });

  /* ---------- the sum pyramid ---------- */
  let rows = [], shown = 25, build = 0, lastRow = 0;
  function fillRows() { rows = []; const M = state.pascalMod; for (let r = 0; r < state.pascalRows; r += 1) { const a = new Array(r + 1); a[0] = a[r] = 1 % M; for (let c = 1; c < r; c += 1) a[c] = (rows[r - 1][c - 1] + rows[r - 1][c]) % M; rows.push(a); } }
  let where = null;
  function pyramid() {
    const { c, W, H } = fitCanvas($('pascalCanvas')); if (W < 2) return; c.clearRect(0, 0, W, H);
    const n = state.pascalRows, sx = (W - 40) / n, sy = (H - 40) / n, rad = Math.max(3.5, Math.min(sx, sy) * 0.42); where = { W, sx, sy, rad };
    for (let r = 0; r < Math.min(shown, n); r += 1) for (let k = 0; k <= r; k += 1) {
      const v = rows[r][k], x = W / 2 - (r * sx) / 2 + k * sx, y = 20 + (r + 0.5) * sy, st = CM.palette.style(v), dim = CM.dimmed(v);
      c.globalAlpha = dim ? 0.14 : 1; c.shadowBlur = !dim && rad >= 5 ? 8 : 0; c.shadowColor = st.glow; c.fillStyle = st.bg; c.beginPath(); c.arc(x, y, rad, 0, Math.PI * 2); c.fill(); c.shadowBlur = 0;
      if (!state.hideDigits && rad >= 7.5) { c.fillStyle = st.text; c.font = `700 ${Math.floor(rad * 1.15)}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(v), x, y + 0.5); }
    }
    c.globalAlpha = 1;
  }
  function growTick(now) { if (!build) return; if (state.tab !== 'pascal') { shown = state.pascalRows; build = 0; return; } if (now - lastRow > 45) { shown += 1; lastRow = now; pyramid(); } build = shown < state.pascalRows ? requestAnimationFrame(growTick) : 0; }
  function grow() { fillRows(); if (build) cancelAnimationFrame(build); build = 0; if (CM.calm() || state.tab !== 'pascal') { shown = state.pascalRows; if (state.tab === 'pascal') pyramid(); return; } shown = 1; lastRow = performance.now(); build = requestAnimationFrame(growTick); }
  function pascalControls() { $('pascalMod').value = String(state.pascalMod); $('pascalModVal').textContent = String(state.pascalMod); $('pascalRows').value = String(state.pascalRows); $('pascalRowsVal').textContent = String(state.pascalRows); document.querySelectorAll('[data-pmod]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.pmod) === state.pascalMod))); $('pascalReadout').textContent = `Each bubble is the two above it added, then mod ${state.pascalMod}`; }
  CM.views.setPascalMod = (m) => { state.pascalMod = m; pascalControls(); grow(); CM.emit('changed'); CM.emit('look'); };
  CM.module({
    id: 'views.pascal', rack: 'views', name: 'Sum pyramid', icon: '△', locked: true, deps: ['sense.palette'],
    what: 'Pascal\'s triangle, colored by the remainder after dividing by M.', how: ['Try a prime like 5 or 7: the triangle repeats inside itself.', 'Open the same pyramid in the Satellite tab to see up to 2 billion rows.'],
    health: () => { if (!rows.length) fillRows(); for (let r = 0; r < rows.length; r += 1) for (let k = 0; k <= r; k += 1) if (rows[r][k] !== CM.recipe.pascal(r, k, state.pascalMod)) return { ok: false, msg: `row ${r} disagrees with the shortcut` }; return { ok: true, msg: `${rows.length} rows, added up and checked by the shortcut` }; },
  });

  /* ---------- the orbit ring ---------- */
  const f = (x) => { const N = state.orbitN; return (state.orbitType === 'linear' ? state.orbitA * x + state.orbitB : x * x + state.orbitB) % N; };
  function orbits() {
    const N = state.orbitN, mark = new Array(N).fill(0), traps = [], loops = [];
    for (let s = 0; s < N; s += 1) { const path = [], pos = new Map(); let x = s; while (!mark[x]) { mark[x] = 1; pos.set(x, path.length); path.push(x); x = f(x); } if (pos.has(x)) { const c = path.slice(pos.get(x)); if (c.length === 1) traps.push(c[0]); else loops.push(c); } }
    return { traps, loops };
  }
  let found = { traps: [], loops: [] }, inLoop = new Set(), walker = 1, beatAt = -1, t = 0, frame = 0, was = 0, pts = [], nodeR = 19;
  const mini = (n) => { const st = CM.palette.style(n), b = el('span', { class: 'bubble mini', text: state.hideDigits ? '' : n }); b.style.background = st.bg; b.style.color = st.text; return b; };
  function restart() { walker = state.orbitStart = state.orbitStart % state.orbitN; beatAt = inLoop.has(walker) ? walker : -1; t = 0; }
  function orbitPanel() {
    found = orbits(); inLoop = new Set([...found.traps, ...found.loops.flat()]); if (state.orbitStart >= state.orbitN) restart();
    $('orbitTitle').textContent = state.orbitType === 'linear' ? `f(x) = (${state.orbitA}·x + ${state.orbitB}) mod ${state.orbitN}` : `f(x) = (x² + ${state.orbitB}) mod ${state.orbitN}`;
    $('orbitBadge').textContent = `${found.loops.length} loop${found.loops.length === 1 ? '' : 's'}, ${found.traps.length} trap${found.traps.length === 1 ? '' : 's'}`;
    const box = $('orbitList'); box.textContent = '';
    if (found.traps.length) box.append(el('div', { class: 'orbit' }, el('b', { class: 'amber', text: 'Traps (x goes to itself)' }), el('div', { class: 'chain' }, ...found.traps.map(mini))));
    found.loops.forEach((c, i) => { const ch = el('div', { class: 'chain' }); c.forEach((n, j) => { if (j) ch.append('→'); ch.append(mini(n)); }); ch.append('↺'); box.append(el('div', { class: 'orbit' }, el('b', { text: `Loop ${i + 1}: ${c.length} beats` }), ch)); });
    press([['btnOrbitLinear', 'linear'], ['btnOrbitQuad', 'quad']], state.orbitType); $('orbitABox').classList.toggle('hidden', state.orbitType !== 'linear');
    for (const k of ['A', 'B', 'N', 'Speed']) { $(`orbit${k}`).value = String(state[`orbit${k}`]); $(`orbit${k}Val`).textContent = String(state[`orbit${k}`]); }
    $('btnOrbitPause').textContent = state.orbitPaused ? 'Resume agents' : 'Pause agents';
  }
  function hop() { walker = f(walker); if (inLoop.has(walker) && beatAt < 0) beatAt = walker; CM.emit('beat', { digit: walker % 10, strong: walker === beatAt, loop: walker }); }
  function ring() {
    const { c, W, H } = fitCanvas($('orbitCanvas')); if (W < 2) return; c.clearRect(0, 0, W, H);
    const N = state.orbitN, cx = W / 2, cy = H / 2, small = Math.min(W, H); nodeR = N > 22 ? 12 : N > 14 ? 15 : 19; const R = Math.min(small * 0.39, small / 2 - nodeR * 2.2 - 6);      // room for the loop of a trap outside the ring
    pts = [...Array(N).keys()].map((i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / N; return { a, x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) }; });
    c.strokeStyle = 'rgba(148,163,184,0.12)'; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
    const e = CM.calm() ? 0.5 : t;
    for (let i = 0; i < N; i += 1) {
      const j = f(i), p = pts[i], q = pts[j], st = CM.palette.style(i), dim = state.filterDigit !== null && state.filterDigit !== i % 10, mine = i === walker;
      c.save(); c.globalAlpha = dim ? 0.1 : mine ? 1 : 0.6; c.strokeStyle = st.bg; c.lineWidth = mine ? 3.5 : dim ? 1 : 2; c.beginPath();
      if (i === j) { c.arc(cx + (R + nodeR * 1.45) * Math.cos(p.a), cy + (R + nodeR * 1.45) * Math.sin(p.a), nodeR * 0.75, 0, Math.PI * 2); c.stroke(); }
      else {
        const mx = ((p.x + q.x) / 2) * 0.72 + cx * 0.28, my = ((p.y + q.y) / 2) * 0.72 + cy * 0.28; c.moveTo(p.x, p.y); c.quadraticCurveTo(mx, my, q.x, q.y); c.stroke();
        if (!dim) { const o = 1 - e; c.beginPath(); c.arc(o * o * p.x + 2 * o * e * mx + e * e * q.x, o * o * p.y + 2 * o * e * my + e * e * q.y, mine ? 7.5 : 3.8, 0, Math.PI * 2); c.fillStyle = '#fff'; c.shadowColor = st.bg; c.shadowBlur = mine ? 18 : 9; c.fill(); }
      }
      c.restore();
    }
    for (let i = 0; i < N; i += 1) {
      const p = pts[i], st = CM.palette.style(i), dim = state.filterDigit !== null && state.filterDigit !== i % 10; c.save(); c.globalAlpha = dim ? 0.2 : 1; c.beginPath(); c.arc(p.x, p.y, nodeR, 0, Math.PI * 2); c.fillStyle = st.bg; c.shadowColor = st.glow; c.shadowBlur = 12; c.fill(); c.shadowBlur = 0;
      c.lineWidth = i === walker ? 3 : 1.5; c.strokeStyle = i === walker ? '#fff' : 'rgba(255,255,255,0.28)'; c.stroke();
      if (!state.hideDigits) { c.fillStyle = st.text; c.font = `700 ${Math.floor(nodeR * 0.78)}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i), p.x, p.y + 0.5); } c.restore();
    }
  }
  function loop(now) { frame = 0; if (state.tab !== 'orbits') return; const dt = Math.min(0.1, (now - was) / 1000); was = now; if (!state.orbitPaused) { t += dt * state.orbitSpeed * 0.7; if (t >= 1) { t %= 1; hop(); } } ring(); frame = requestAnimationFrame(loop); }
  function roll() { if (!frame) { was = performance.now(); frame = requestAnimationFrame(loop); } }
  CM.module({
    id: 'views.orbits', rack: 'views', name: 'Agent orbit ring', icon: '◌', locked: true, deps: ['sense.palette'],
    what: 'Every number on the ring jumps to f(x), over and over. Loops and traps show up at once.', how: ['The big white agent is the one you hear. Click any number to start it there.', 'With sound on, the low note marks the start of each loop, so a loop of 4 sounds like a beat of 4.'],
    health: () => { const n = found.loops.flat().length + found.traps.length; for (const c of found.loops) for (let i = 0; i < c.length; i += 1) if (f(c[i]) !== c[(i + 1) % c.length]) return { ok: false, msg: 'a loop does not close' }; return { ok: n > 0, msg: `${found.loops.length} loops and ${found.traps.length} traps, each followed round once` }; },
  });

  /* ---------- wiring ---------- */
  CM.views.initTables = () => {
    const again = () => { table(); CM.emit('changed'); };
    $('btnTableAdd').addEventListener('click', () => { state.tableOp = 'add'; again(); }); $('btnTableMul').addEventListener('click', () => { state.tableOp = 'mul'; again(); });
    $('btnTableMod10').addEventListener('click', () => { state.tableMode = 'mod10'; again(); }); $('btnTableRoot').addEventListener('click', () => { state.tableMode = 'digroot'; again(); });
    $('tableSize').addEventListener('input', (e) => { state.tableSize = Number(e.target.value); again(); });
    $('pascalMod').addEventListener('input', (e) => CM.views.setPascalMod(Number(e.target.value))); document.querySelectorAll('[data-pmod]').forEach((b) => b.addEventListener('click', () => CM.views.setPascalMod(Number(b.dataset.pmod))));
    $('pascalRows').addEventListener('input', (e) => { state.pascalRows = Number(e.target.value); pascalControls(); grow(); CM.emit('changed'); }); $('btnPascalReplay').addEventListener('click', grow);
    $('btnPascalSat').addEventListener('click', () => { state.satSource = 1; CM.zoom.controls(); CM.views.go('satellite'); CM.zoom.fit(); });
    $('pascalCanvas').addEventListener('mousemove', (e) => { if (!where) return; const r = Math.floor((e.offsetY - 20) / where.sy), k = Math.round((e.offsetX - where.W / 2 + (r * where.sx) / 2) / where.sx); if (rows[r] && rows[r][k] !== undefined && r < shown) $('pascalReadout').textContent = `Row ${r}, place ${k}: ${rows[r][k]} (mod ${state.pascalMod})`; });
    const o = () => { orbitPanel(); restart(); CM.emit('changed'); };
    $('btnOrbitLinear').addEventListener('click', () => { state.orbitType = 'linear'; o(); }); $('btnOrbitQuad').addEventListener('click', () => { state.orbitType = 'quad'; o(); });
    for (const k of ['A', 'B', 'N']) $(`orbit${k}`).addEventListener('input', (e) => { state[`orbit${k}`] = Number(e.target.value); o(); });
    $('orbitSpeed').addEventListener('input', (e) => { state.orbitSpeed = Number(e.target.value); $('orbitSpeedVal').textContent = e.target.value; CM.emit('changed'); });
    $('btnOrbitPause').addEventListener('click', () => { state.orbitPaused = !state.orbitPaused; orbitPanel(); });
    $('orbitCanvas').addEventListener('click', (e) => { const i = pts.findIndex((p) => Math.hypot(p.x - e.offsetX, p.y - e.offsetY) <= nodeR + 5); if (i >= 0) { state.orbitStart = i; restart(); CM.emit('changed'); } });
    $('orbitCanvas').addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); state.orbitStart = (state.orbitStart + d + state.orbitN) % state.orbitN; restart(); CM.emit('changed'); });
    window.addEventListener('resize', () => { if (state.tab === 'pascal') pyramid(); });
  };
  const paint = () => { if (state.tab === 'tables') table(); if (state.tab === 'pascal') { pascalControls(); pyramid(); } if (state.tab === 'orbits') { orbitPanel(); roll(); } };
  CM.on('look', paint); CM.on('view', (v) => { if (v === 'pascal') grow(); paint(); });
  CM.views.syncAll = () => { fillRows(); shown = state.pascalRows; pascalControls(); walker = state.orbitStart; orbitPanel(); restart(); };
})();
