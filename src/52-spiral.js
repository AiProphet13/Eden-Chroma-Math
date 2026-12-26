/* 52-spiral.js -- the current sequence wound round the middle in a square spiral. Idea and first version: Gemini, 2026-12-26.
   The place of a term and the term at a place both come from a short formula, so reading the cell under the pointer needs no search and no table. */
CM.spiral = (() => {
  'use strict';
  const { $, el, state, fmt } = CM;
  const SIZES = [21, 51, 101, 201, 401];

  // term i -> [x, y], counted from the middle, y up: one step right, then up, left, left, down, down, right, right, right ...
  function at(i) {
    if (!i) return [0, 0];
    let k = Math.floor((Math.sqrt(i) + 1) / 2); while ((2 * k - 1) ** 2 > i) k -= 1; while ((2 * k + 1) ** 2 <= i) k += 1;       // ring k holds the terms from (2k-1)^2 up to (2k+1)^2 - 1
    const r = i - (2 * k - 1) ** 2, s = Math.floor(r / (2 * k)), o = r % (2 * k);
    return s === 0 ? [k, o + 1 - k] : s === 1 ? [k - 1 - o, k] : s === 2 ? [-k, k - 1 - o] : [o + 1 - k, -k];
  }
  function indexAt(x, y) {
    const k = Math.max(Math.abs(x), Math.abs(y)); if (!k) return 0; const a = (2 * k - 1) ** 2;
    if (y === -k) return a + 7 * k + x - 1; if (x === -k) return a + 5 * k - 1 - y; if (y === k) return a + 3 * k - 1 - x; return a + k + y - 1;
  }

  const SIGHTS = [
    { name: 'Primes', tip: 'Every number from 1 up. The primes line up on diagonals', rule: 'isprime(n)', n0: 1, preset: 'ismask', size: 101 },
    { name: 'Euler\'s 40 primes', tip: 'The same spiral, but the middle is 41. The long diagonal is n² + n + 41: 40 primes in a row', rule: 'isprime(n + 41)', n0: 0, preset: 'custom', size: 51 },
    { name: 'Feathers', tip: 'Just count: the last digit of 1, 2, 3 and so on', rule: 'n', n0: 1, preset: 'custom', size: 101 },
    { name: 'Folded stripes', tip: 'The remainder after dividing by 8. One side of the fold is wide, the other narrow', rule: 'n % 8', n0: 0, preset: 'custom', size: 101 },
  ];
  let cells = new Uint8Array(0), have = 0, zeros = false, geo = null, spot = null, keys = false;      // spot: the cell the readout talks about, counted from the middle

  function load() {
    const want = state.spiralSize ** 2; let got = CM.seq.digits(want);
    if (got.length < want && !CM.seq.recipe) { CM.seq.million(); got = CM.seq.digits(want); }                    // no proved repeat: more digits are worked out in the background, then 'million' draws again
    have = got.length; cells = new Uint8Array(want).fill(255); let none = 0;
    for (let i = 0; i < have; i += 1) { const [x, y] = at(i), h = state.spiralSize >> 1; cells[(h - y) * state.spiralSize + h + x] = got[i]; if (!got[i]) none += 1; }
    zeros = none > have / 2 && none < have;
  }
  // why there are fewer digits than cells
  function why() {
    const s = CM.seq.stop; if (state.rule.kind === 'list') return 'your list ends there'; if (s === 'long') return 'after that the numbers are over 6,000 digits long'; if (s === 'time') return 'that is as far as the page got in the time it gives a rule'; return s ? `it stops there. ${s.replace(/\.$/, '')}` : 'it stops there';
  }
  function draw() {
    if (state.tab !== 'spiral' || !state.rule) return;
    load(); geo = CM.views.squares($('spiralCanvas'), state.spiralSize, cells); if (!geo) return;
    const n = state.spiralSize, all = n * n, wait = have < all && !CM.seq.recipe, see = Math.min(n, geo.across), size = `${n} × ${n}`;
    const drawn = have < all ? (wait ? `Working out the rest: ${fmt(have)} of ${fmt(all)} cells so far` : `${fmt(have)} of ${fmt(all)} cells: ${why()}`) : `${size} = ${fmt(all)} cells, from the middle out`;
    $('spiralSay').textContent = `${drawn}${see < n ? `. This window shows the middle ${see} × ${see}` : ''}.`;
    $('spiralSize').value = String(n); $('btnZero').setAttribute('aria-pressed', String(CM.zeroDark())); tell();
  }
  // written again after every change, so the readout never talks about the rule before
  function tell() {
    const h = state.spiralSize >> 1, r = $('spiralReadout'); if (spot && Math.max(Math.abs(spot.x), Math.abs(spot.y)) > h) spot = null; r.setAttribute('aria-live', keys ? 'polite' : 'off'); if (!spot) { r.textContent = 'Point at a cell'; return; }
    const { x, y } = spot, i = indexAt(x, y); r.textContent = `${i < have ? `Digit ${cells[(h - y) * state.spiralSize + h + x]}` : 'No number'}, at ${x}, ${y} from the middle${i < have ? `: ${CM.seq.label(i)}` : ''}`; if (keys && geo) geo.frame(h + x, h - y);
  }
  function read(e) { const p = geo && geo.hit(e), h = state.spiralSize >> 1; if (!p) return; const had = keys; spot = { x: p.x - h, y: h - p.y }; keys = false; if (had) draw(); else tell(); }
  function key(e) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], Home: [0, 0] }[e.key]; if (!d || !geo || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); const far = (Math.min(state.spiralSize, geo.across) - 1) >> 1;
    if (!spot || e.key === 'Home') spot = { x: 0, y: 0 }; else if (keys) { const x = spot.x + d[0], y = spot.y + d[1]; if (Math.max(Math.abs(x), Math.abs(y)) <= far) spot = { x, y }; } keys = true; draw();
  }
  function sight(s) { state.spiralSize = s.size; state.filterDigit = null; state.darkZero = 0; CM.seq.set(s.rule, '1', s.n0, s.preset); CM.shell.syncRule(); CM.shell.legend(); draw(); CM.emit('changed'); }

  function init() {
    for (const n of SIZES) $('spiralSize').append(el('option', { value: n, text: `${n} × ${n}` }));
    $('spiralSize').addEventListener('change', (e) => { state.spiralSize = Number(e.target.value); draw(); CM.emit('changed'); });
    for (const s of SIGHTS) $('spiralSights').append(el('button', { type: 'button', class: 'btn', title: s.tip, text: s.name, onclick: () => sight(s) }));
    for (const ev of ['pointermove', 'pointerdown']) $('spiralCanvas').addEventListener(ev, read);
    $('spiralCanvas').addEventListener('keydown', key); $('spiralCanvas').addEventListener('blur', () => { if (keys) { keys = false; draw(); } });
    window.addEventListener('resize', draw);
  }
  for (const ev of ['view', 'look', 'rule', 'recipe', 'million']) CM.on(ev, draw);

  CM.module({
    id: 'views.spiral', rack: 'views', name: 'Ulam spiral', icon: '◎', deps: ['math.rule', 'math.recipe', 'sense.palette', 'views.sequence'],
    what: 'Winds the sequence round the middle in a square spiral. Places n² + n apart from the start stand on one straight diagonal, so patterns made of squares show up as lines.',
    how: ['Press Primes: many primes stand on the same diagonals. Press Euler\'s 40 primes for the longest famous one.', 'The formula bar works here too, so you can wind up any rule or any list.', 'If a rule has no proved repeat, the outer cells fill in a moment later.', 'With the keyboard: arrow keys read cell by cell, Home goes to the middle.'],
    onToggle: (on) => CM.views.showTab('spiral', on),
    health: () => {
      let x = 0, y = 0, dx = 1, dy = 0, run = 1, left = 1, turn = 0;                                             // walk the spiral step by step and compare with the formulas, both ways
      for (let i = 0; i < 2601; i += 1) {
        const p = at(i); if (p[0] !== x || p[1] !== y || indexAt(x, y) !== i) return { ok: false, msg: `term ${i} is at ${x}, ${y}, but the formula says ${p}` };
        x += dx; y += dy; left -= 1; if (!left) { [dx, dy] = [-dy, dx]; turn += 1; if (turn % 2 === 0) run += 1; left = run; }
      }
      return { ok: true, msg: '2,601 cells walked one by one agree with the formula, both ways' };
    },
  });
  return { init, draw, at, indexAt, SIZES, SIGHTS, get mostlyZeros() { return zeros; }, get have() { return have; }, get cells() { return cells; } };
})();
