/* 54-wave.js -- a grid where every cell becomes the sum of its four neighbors, mod m. Idea and first version: Gemini, 2026-12-26.
   Dividing by a prime p gives an exact shortcut: p steps at once equal four copies of the grid, moved p cells up, down, left and right and added together
   (p, then p x p, and so on). So any step is reached in a few moves, and the shortcut and the slow way check each other. */
CM.wave = (() => {
  'use strict';
  const { $, el, state, fmt } = CM;
  const N = 61, MID = 30 * N + 30, LAST = 9999, prime = (m) => m === 2 || m === 3 || m === 5 || m === 7;
  let grid = new Uint8Array(N * N), geo = null, timer = 0, drawing = false, last = -1, tool = '', spot = -1, keys = false;      // spot: the cell the readout talks about; keys: it was chosen with the arrow keys

  // the four cells k away, added up. k = 1 is one plain step
  function add4(g, m, k, n = N) {
    const o = new Uint8Array(n * n), s = k % n;
    for (let y = 0; y < n; y += 1) {
      const up = ((y - s + n) % n) * n, down = ((y + s) % n) * n, row = y * n;
      for (let x = 0; x < n; x += 1) o[row + x] = (g[up + x] + g[down + x] + g[row + ((x - s + n) % n)] + g[row + ((x + s) % n)]) % m;
    }
    return o;
  }
  function forward(g, m, steps, n = N) {
    if (!prime(m)) { for (let i = 0; i < steps; i += 1) g = add4(g, m, 1, n); return g; }
    for (let k = 1; steps > 0; k *= m, steps = Math.floor(steps / m)) for (let i = steps % m; i > 0; i -= 1) g = add4(g, m, k, n);
    return g;
  }
  const start = () => { const g = new Uint8Array(N * N); if (!state.waveStart) g[MID] = 1; return g; };
  // the grid is never stored in a link: only the start, the dots you added and when, and the step
  function rebuild() {
    let g = start(), at = 0; const m = state.waveMod;
    for (const [s, c, a] of state.waveDots) { if (s > at) { g = forward(g, m, s - at); at = s; } g[c] = (g[c] + a) % m; }
    grid = forward(g, m, state.waveStep - at);
  }

  function draw() {
    if (state.tab !== 'ca2d') return;
    geo = CM.views.squares($('waveCanvas'), N, grid); const m = state.waveMod, p = prime(m);
    $('waveMod').value = String(m); $('waveJump').textContent = `+${m} steps`; $('waveJump').classList.toggle('hidden', !p);
    $('waveStepNow').textContent = `Step ${fmt(state.waveStep)}`;
    $('waveSay').textContent = `Every cell becomes the sum of its four neighbors, mod ${m}. ${p ? `${m} is prime, so after ${m} steps the picture is four copies of itself, ${m} cells up, down, left and right, added together.` : `${m} is not prime, so the picture does not copy itself exactly. Try 5 or 7.`} The edges are joined: what leaves on one side comes back on the other.`; $('waveStepNow').setAttribute('aria-live', timer ? 'off' : 'polite'); tell();
  }
  // written again after every change, so the readout never shows an old digit
  function tell() {
    const r = $('waveReadout'); r.setAttribute('aria-live', keys && !timer ? 'polite' : 'off'); r.textContent = spot < 0 ? 'Click the grid to add 1' : `Digit ${grid[spot]}, at ${(spot % N) - 30}, ${30 - Math.floor(spot / N)} from the middle`;
    if (keys && spot >= 0 && geo) geo.frame(spot % N, Math.floor(spot / N));
  }
  function stop() { clearInterval(timer); timer = 0; $('wavePlay').textContent = 'Play'; }
  function go(k) {
    if (state.waveStep + k > LAST) { stop(); CM.shell.toast(`The grid stops at step ${fmt(LAST)}. Press Start again.`); return; }
    grid = forward(grid, state.waveMod, k); state.waveStep += k; draw();
  }
  const say = () => CM.emit('changed');
  function restart(first) {                                                                                      // first: 0 = one dot, 1 = empty, nothing = the same start as before, with your own dots
    stop(); if (first === undefined) state.waveDots = state.waveDots.filter((d) => d[0] === 0); else { state.waveStart = first; state.waveDots = []; }
    state.waveStep = 0; rebuild(); draw(); say();
  }
  function dots(list) {
    const m = state.waveMod, D = state.waveDots;
    for (const c of list) { const i = D.findIndex((d) => d[0] === state.waveStep && d[1] === c); grid[c] = (grid[c] + 1) % m; if (i < 0) D.push([state.waveStep, c, 1]); else { D[i][2] = (D[i][2] + 1) % m; if (!D[i][2]) D.splice(i, 1); } }
    draw(); say();
  }
  // every cell on the straight way from a to b, without a: a quick mouse skips cells, the line must not
  function line(a, b) {
    const out = [], X = b % N, Y = Math.floor(b / N); let x = a % N, y = Math.floor(a / N); const dx = Math.abs(X - x), dy = -Math.abs(Y - y), sx = x < X ? 1 : -1, sy = y < Y ? 1 : -1; let err = dx + dy;
    while (x !== X || y !== Y) { const e = 2 * err; if (e >= dy) { err += dy; x += sx; } if (e <= dx) { err += dx; y += sy; } out.push(y * N + x); } return out;
  }
  function sync() { stop(); rebuild(); draw(); }

  function init() {
    for (let m = 2; m <= 10; m += 1) $('waveMod').append(el('option', { value: m, text: `mod ${m}` }));
    $('waveMod').addEventListener('change', (e) => { const m = Number(e.target.value); state.waveDots = state.waveDots.filter((d) => d[0] === 0).map(([s, c, a]) => [s, c, a % m]).filter((d) => d[2]); state.waveMod = m; restart(); });
    $('wavePlay').addEventListener('click', () => { if (timer) { stop(); draw(); say(); return; } $('wavePlay').textContent = 'Pause'; timer = setInterval(() => { if (state.tab !== 'ca2d') stop(); else if (!document.hidden && !drawing) go(1); }, 180); draw(); });
    $('waveOne').addEventListener('click', () => { stop(); go(1); say(); }); $('waveJump').addEventListener('click', () => { stop(); go(state.waveMod); say(); });
    $('waveAgain').addEventListener('click', () => restart()); $('waveDot').addEventListener('click', () => restart(0)); $('waveEmpty').addEventListener('click', () => restart(1));
    const cv = $('waveCanvas'), cell = (e) => { const p = geo && geo.hit(e); return p ? p.y * N + p.x : -1; };
    const point = (c) => { const had = keys; spot = c; keys = false; if (had) draw(); else tell(); };
    cv.addEventListener('pointermove', (e) => { const c = cell(e); if (c < 0) { last = -1; return; } if (drawing && c !== last) { const way = last < 0 ? [c] : line(last, c); last = c; spot = c; keys = false; dots(way); } else if (c !== spot || keys) point(c); });
    cv.addEventListener('pointerdown', (e) => { tool = e.pointerType; const c = cell(e); if (c >= 0) point(c); if (tool !== 'mouse' || e.button !== 0 || c < 0) return; drawing = true; last = c; cv.setPointerCapture(e.pointerId); dots([c]); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(ev, () => { drawing = false; last = -1; });
    // a finger draws one dot per tap, so the page can still be scrolled. Not every browser says in a click what made it, so the press before it is asked
    cv.addEventListener('click', (e) => { if (tool === 'mouse') return; const c = cell(e); if (c >= 0) { spot = c; dots([c]); } });
    cv.addEventListener('keydown', (e) => {
      const go2 = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], Home: [0, 0] }[e.key], put = e.key === ' ' || e.key === 'Enter'; if ((!go2 && !put) || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault();
      if (put) { if (keys && spot >= 0) dots([spot]); else { keys = true; if (spot < 0) spot = MID; draw(); } return; }
      if (spot < 0 || e.key === 'Home') spot = MID; else if (keys) { const x = (spot % N) + go2[0], y = Math.floor(spot / N) + go2[1]; if (x >= 0 && y >= 0 && x < N && y < N) spot = y * N + x; } keys = true; draw();
    });
    cv.addEventListener('blur', () => { if (keys) { keys = false; draw(); } });
    window.addEventListener('resize', draw); rebuild();
  }
  CM.on('view', (t) => { if (t === 'ca2d') draw(); else if (timer) stop(); }); CM.on('look', draw);

  CM.module({
    id: 'views.ca2d', rack: 'views', name: '2D wave grid', icon: '❖', deps: ['sense.palette'],
    what: 'Every cell becomes the sum of its four neighbors, mod m. When m is prime, a picture turns into exact copies of itself.',
    how: ['Press +5 steps: one dot becomes four. Again and again, and at step 25 there are four single dots once more.', 'Press Empty, draw something small with the mouse, then press +5 steps or +7 steps: you get four copies of your drawing.', 'Try 6 or 10: they are not prime, and the copies do not come.', 'With the keyboard: arrow keys choose a cell, Space adds 1, Home goes to the middle.'],
    onToggle: (on) => { if (!on) stop(); CM.views.showTab('ca2d', on); },
    health: () => {
      let seed = 5; const n = 23, same = (a, b) => a.every((v, i) => v === b[i]);
      for (const m of [2, 3, 5, 7]) {
        const g = new Uint8Array(n * n).map(() => { seed = (seed * 48271) % 2147483647; return seed % m; }); let slow = g; for (let i = 0; i < 2 * m + 1; i += 1) slow = add4(slow, m, 1, n);
        if (!same(slow, forward(g, m, 2 * m + 1, n))) return { ok: false, msg: `mod ${m}: the shortcut and the slow way disagree` };
      }
      const one = new Uint8Array(n * n); one[11 * n + 11] = 1; const four = forward(one, 5, 5, n); if (four.reduce((s, v) => s + v, 0) !== 4 || four[6 * n + 11] !== 1 || four[11 * n + 16] !== 1) return { ok: false, msg: 'one dot did not become four' };
      return { ok: true, msg: 'for 2, 3, 5 and 7 the shortcut equals the slow way on a random picture' };
    },
  });
  return { init, sync, draw, restart, forward, add4, N, LAST, get grid() { return grid; } };
})();
