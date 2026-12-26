// Run inside the finished page (browser). Draws the same views with WebGPU, WebGL2 and the processor and compares every pixel.
// Returns one line per view: the largest difference in any color channel (0 to 255) and how many pixels differ by more than 2.
window.comparePainters = async function comparePainters(names = ['WebGPU', 'WebGL2'], w = 160, h = 110) {
  const S = CM.state, Z = CM.zoom, keep = { ...S }, out = [];
  if (S.tab !== 'satellite') CM.views.go('satellite'); await Z.ready(); await new Promise((r) => setTimeout(r, 500));      // the painters start with this tab
  const P = CM.rule.PRESETS, rule = async (id, f, s, n0) => { const p = id ? P[id] : { f, s, n0 }; CM.seq.set(p.f, p.s, p.n0, id || 'custom'); CM.seq.million(); for (let i = 0; i < 400 && !CM.seq.recipe; i += 1) await new Promise((r) => setTimeout(r, 25)); };
  const at = (x, y, c) => () => { Object.assign(Z.view, { x, y, c }); };
  const mid = (c) => () => { const W = Z.world(); Object.assign(Z.view, { x: (W.x0 + W.x1) / 2 - (w * c) / 2, y: W.rows / 2 - (h * c) / 2, c }); };
  const views = [
    ['3^n, bubbles', async () => { await rule('pow3'); S.satSource = 0; S.satWidth = 64; S.satCells = 0; }, at(-0.7, -0.3, 0.07)],
    ['3^n, far out', async () => { S.satWidth = 1022; }, at(3.21, 400.7, 5.37)],
    ['3^n, right edge of the grid', async () => { S.satWidth = 1022; }, at(960.4, 12.2, 1.013)],
    ['Fibonacci, 4 billion cells, last rows', async () => { await rule('fib'); S.satWidth = 4096; S.satCells = 2; }, () => { Object.assign(Z.view, { x: 100.5, y: Z.world().rows - 60.25, c: 0.9 }); }],
    ['4 billion cells at line length 2', async () => { S.satWidth = 2; }, () => { Object.assign(Z.view, { x: -1.5, y: Z.world().rows - 9.5, c: 0.12 }); }],
    ['repeat that starts late (Collatz)', async () => { await rule('collatz'); S.satCells = 0; S.satWidth = 40; }, at(-2, -1, 0.3)],
    ['primes, every digit stored', async () => { await rule('ismask'); S.satWidth = 1000; }, at(-5.5, 800.1, 2.4)],
    ['one digit filtered', async () => { S.filterDigit = 1; }, at(10.5, 20.1, 0.4)],
    ...[2, 3, 4, 5, 6, 7, 8, 9, 10].map((m) => [`pyramid mod ${m}, top`, async () => { S.filterDigit = null; S.satSource = 1; S.satCells = 0; S.pascalMod = m; }, at(-170, -4, 2.1)]),
    // deep rows are nearly all 0, so these aim at small pyramids that stand inside the big one: row N + r, place K + j, with N and K made of large powers of the prime
    ...[[4, 2 ** 30 + 2 ** 29, 2 ** 29], [8, 2 ** 30 + 2 ** 29, 2 ** 30], [7, 2 * 7 ** 10, 7 ** 10], [9, 3 ** 19 + 3 ** 18, 3 ** 18], [10, 5 ** 13 + 5 ** 12, 5 ** 12], [6, 3 ** 19 + 3 ** 18, 3 ** 19]].map(([m, N, K]) => [`pyramid mod ${m}, below row ${N}`, async () => { S.filterDigit = null; S.satSource = 1; S.satCells = 2; S.pascalMod = m; }, at(K - N / 2 - 40.3, N - 6.4, 0.8)]),
    ...[2, 6, 10].map((m) => [`pyramid mod ${m}, left edge near row 2 billion`, async () => { S.pascalMod = m; }, at(-1999999900 / 2 - 60.3, 1999999890.4, 0.8)]),
    ['pyramid mod 6, bubbles deep down', async () => { S.pascalMod = 6; }, at(3 ** 19 - (3 ** 19 + 3 ** 18) / 2 - 7.2, 3 ** 19 + 3 ** 18 - 0.6, 0.09)],
    ['times table', async () => { S.satSource = 2; S.satCells = 1; }, at(33.3, 71.8, 3.3)],
    ['plus table, far corner', async () => { S.satSource = 3; S.satCells = 2; }, at(65500.5, 65480.2, 0.7)],
    // ---- from very far away: every shortcut, and down to a speck. mid = the middle of the whole picture, at c cells per pixel
    ...[2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((m) => [['whole, 65,536 rows', 1, 620], ['2 billion rows, whole', 2, 2e7], ['2 billion rows, a speck', 2, 1.4e8]].map(([what, cells, c]) => [`pyramid mod ${m}, ${what}`, async () => { S.filterDigit = null; S.satSource = 1; S.satCells = cells; S.pascalMod = m; }, mid(c)])),
    ...[2, 4, 7, 8, 9, 10].map((m) => [`pyramid mod ${m}, top of 2 billion rows, 3,000 cells to a pixel`, async () => { S.satCells = 2; S.pascalMod = m; }, at(-240000.3, -9000.7, 3000)]),
    ['pyramid mod 7, 4,096 rows, all of it, every cell', async () => { S.satCells = 0; S.pascalMod = 7; }, mid(23)], ['pyramid mod 10, 4,096 rows, 41 cells to a pixel', async () => { S.pascalMod = 10; }, mid(41)], ['pyramid mod 7, 4,096 rows, a speck', async () => { S.pascalMod = 7; }, mid(341)], ['pyramid mod 7, only the digit 3, far out', async () => { S.filterDigit = 3; S.satCells = 1; }, mid(620)],
    ['times table, 65,536 wide, whole', async () => { S.filterDigit = null; S.satSource = 2; S.satCells = 2; }, mid(700), 4], ['times table, 13.3 cells to a pixel', async () => {}, at(-31.4, -18.2, 13.3)], ['plus table, far corner, 9 cells to a pixel', async () => { S.satSource = 3; }, at(65536 - 900.5, 65536 - 700.25, 9)],
    ['Fibonacci, 4 billion cells, a strip', async () => { S.satSource = 0; await rule('fib'); S.satCells = 2; S.satWidth = 4096; }, at(-640.5, 1000.5, 64)], ['Fibonacci, end of the strip', async () => {}, () => { Object.assign(Z.view, { x: -640.5, y: Z.world().rows - 3000.5, c: 64 }); }], ['3^n, 16 million cells, whole strip', async () => { await rule('pow3'); S.satCells = 1; S.satWidth = 1000; }, mid(170)],
  ];
  for (const name of names) {
    const got = await Z.use(name); if (got !== name) { out.push(`${name}: not available here (${got})`); continue; }
    for (let i = 0; i < views.length; i += 1) {
      const [label, setup, move, few = 6] = views[i]; await setup(); Z.draw(); move();
      const T = Z.pixels(w, h), G = await Z.engine.read(w, h); let most = 0, bad = 0, plain = new Set();
      for (let k = 0; k < T.length; k += 4) { let m = 0; for (let q = 0; q < 3; q += 1) m = Math.max(m, Math.abs(T[k + q] - G[k + q])); most = Math.max(most, m); if (m > 2) bad += 1; plain.add((T[k] << 16) | (T[k + 1] << 8) | T[k + 2]); }
      out.push(`${bad ? 'DIFF' : plain.size < few ? 'EMPTY' : 'same'}  ${name}  ${label}: largest difference ${most}, pixels off by more than 2: ${bad} of ${w * h}, colors in view ${plain.size}`);
    }
  }
  Object.assign(S, keep); await Z.use('WebGPU'); CM.views.go(keep.tab); return out;
};
