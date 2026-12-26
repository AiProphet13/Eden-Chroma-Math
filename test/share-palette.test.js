// Share codes and palettes.
const test = require('node:test'), assert = require('node:assert');
const { CM } = require('./load.js')(['src/10-palette.js', 'src/26-share.js', 'src/30-sequence.js', 'src/52-spiral.js', 'src/54-wave.js']);
let seed = 7; const rnd = (k) => { seed = (seed * 48271) % 2147483647; return seed % k; }, pick = (a) => a[rnd(a.length)];
const KEYS = ['tab', 'palette', 'hideDigits', 'filterDigit', 'darkZero', 'seqMode', 'wrapWidth', 'seqSpeed', 'tableOp', 'tableMode', 'tableSize', 'pascalMod', 'pascalRows', 'orbitType', 'orbitA', 'orbitB', 'orbitN', 'orbitSpeed', 'orbitStart', 'satSource', 'satWidth', 'satCells', 'n0', 'preset', 'ruleText'];
function anyState() {
  const id = pick(Object.keys(CM.rule.PRESETS)), q = CM.rule.PRESETS[id], custom = id === 'custom' || rnd(3) === 0;
  const f = custom ? pick(['x² + 1', '2^n - 1', '((n//1000 - 500)^2 + (n%1000 - 500)^2) // 2500', '1,4,-9,16', '3141592653589793', 'x % 2 == 0 ? x / 2 : 3*x + 1', '7 × n']) : q.f, s = custom ? '5' : q.s, n0 = custom ? rnd(2) : q.n0, rule = CM.rule.make(f, s, n0);
  return { ...CM.state, myMode: pick(['wheel', 'each']), myHue: rnd(360), myPicks: [...Array(10)].map(() => `#${rnd(16777216).toString(16).padStart(6, '0')}`), tab: pick(CM.share.TABS), palette: pick(CM.palette.IDS), hideDigits: !!rnd(2), filterDigit: rnd(2) ? rnd(10) : null, darkZero: rnd(3), seqMode: pick(['mod10', 'full']), wrapWidth: 2 + rnd(63), seqSpeed: 1 + rnd(10), tableOp: pick(['mul', 'add']), tableMode: pick(['mod10', 'digroot']), tableSize: 10 + rnd(11), pascalMod: 2 + rnd(9), pascalRows: 8 + rnd(25), orbitType: pick(['linear', 'quad']), orbitA: rnd(20), orbitB: rnd(20), orbitN: 6 + rnd(31), orbitSpeed: 1 + rnd(8), orbitStart: rnd(6), satSource: rnd(4), satWidth: 2 + rnd(4095), satCells: rnd(3), n0, preset: custom ? 'custom' : id, ruleText: rule.kind === 'list' ? rule.text : f, startText: rule.feeds ? rule.startText : '1', rule };
}
test('2,000 random setups survive the trip exactly', () => {
  for (let i = 0; i < 2000; i += 1) {
    const st = anyState(), code = CM.share.encode(st), back = CM.share.decode(`https://example.test/page.html#${code}`); assert.ok(back.ok, back.why);
    for (const k of KEYS) assert.deepStrictEqual(back.state[k], st[k], k);
    if (st.rule.feeds) assert.strictEqual(back.state.startText, st.startText);
    assert.deepStrictEqual([back.state.myMode, back.state.myHue, back.state.myPicks && [...back.state.myPicks]], st.palette !== 'mine' ? [undefined, undefined, undefined] : st.myMode === 'each' ? ['each', undefined, st.myPicks] : ['wheel', st.myHue, undefined]);
    assert.deepStrictEqual([...CM.rule.runNow(back.state.rule, 40).digits], [...CM.rule.runNow(st.rule, 40).digits]);
  }
});
test('a changed, cut or made-up code is refused and never throws', () => {
  const st = { ...anyState(), preset: 'custom', ruleText: '3*x + 1', startText: '1', rule: CM.rule.make('3*x + 1', '1', 0) }, code = CM.share.encode(st), abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'; let tried = 0, passed = 0;
  for (let i = 4; i < code.length; i += 1) for (const c of abc) if (c !== code[i]) { tried += 1; if (CM.share.decode(code.slice(0, i) + c + code.slice(i + 1)).ok) passed += 1; }
  assert.strictEqual(passed, 0, `${passed} of ${tried} one-letter changes slipped through`);
  for (let i = 0; i < code.length; i += 1) assert.ok(!CM.share.decode(code.slice(0, i)).ok);
  for (let i = 0; i < 20000; i += 1) { const s = `cm1.${[...Array(8 + rnd(60))].map(() => pick(abc)).join('')}`, r = CM.share.decode(s); if (r.ok) { for (const k of KEYS) assert.notStrictEqual(r.state[k], undefined, k); assert.ok(r.state.wrapWidth >= 2 && r.state.wrapWidth <= 64 && r.state.satWidth <= 4096 && CM.share.TABS.includes(r.state.tab)); } }
  for (const s of ['', '#', 'cm1.', null, undefined, {}, 'cm2.AAAAAAAAAA', `cm1.${'A'.repeat(20000)}`]) assert.strictEqual(CM.share.decode(s).ok, false);
});
test('codes made by version 2.1.0 still open, and come out the same', () => {
  for (const [code, want] of [['cm1.AUBVCiIYCEEP-AIUI', {'tab': 'sequence', 'palette': 'even', 'preset': 'pow3', 'ruleText': '3^n', 'spiralSize': 51, 'waveStep': 0, 'waveDots': []}], ['cm1.MUBVCiIYCEEP-AIun', {'tab': 'tables', 'palette': 'blueyellow', 'preset': 'pow3', 'ruleText': '3^n', 'spiralSize': 51, 'waveStep': 0, 'waveDots': []}], ['cm1.qUBVCiIYCEEP-GCLS5uDk0trKUNxAVkBoYlIUYoxx', {'tab': 'spiral', 'palette': 'parity', 'preset': 'custom', 'ruleText': 'isprime(n + 41)', 'spiralSize': 101, 'waveStep': 0, 'waveDots': []}], ['cm1.wUBVCiIYCEEP-AKgB4CAAB9DADATRVJ', {'tab': 'ca2d', 'palette': 'even', 'preset': 'pow3', 'ruleText': '3^n', 'spiralSize': 51, 'waveStep': 30, 'waveDots': [[0, 500, 3], [12, 77, 1]]}], ['cm1.gUBVCiIYCEEP-AYP2', {'tab': 'satellite', 'palette': 'even', 'preset': 'fib', 'ruleText': 'x + p', 'spiralSize': 51, 'waveStep': 0, 'waveDots': []}], ['cm1.AUBVCiIYCEEP-EAQNJU0LAhE', {'tab': 'sequence', 'palette': 'even', 'preset': 'custom', 'ruleText': '1,4,9,16', 'spiralSize': 51, 'waveStep': 0, 'waveDots': []}]]) {
    const r = CM.share.decode(code); assert.ok(r.ok, `${code}: ${r.why}`); for (const k of ['tab', 'palette', 'preset', 'ruleText']) assert.strictEqual(r.state[k], want[k], k); if (want.tab === 'spiral') assert.strictEqual(r.state.spiralSize, want.spiralSize); if (want.tab === 'ca2d') assert.strictEqual(JSON.stringify([r.state.waveStep, r.state.waveDots]), JSON.stringify([want.waveStep, want.waveDots]));
    assert.strictEqual(CM.share.encode({ ...CM.state, ...r.state }), code);
  }
});
test('my colors: every turn of the wheel is even and keeps ten digits apart, and picked colors are kept as they are', () => {
  const P = CM.palette, S = CM.state, light = (h) => { const [r, g, b] = P.unhex(h); return 0.2104542553 * Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) + 0.793617785 * Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) - 0.0040720468 * Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); };
  for (let h = 0; h < 360; h += 1) { const c = P.ring(h).map((x) => x.bg), L = c.map(light); assert.ok(Math.max(...L) - Math.min(...L) < 0.006, `${h}: brightness`); assert.deepStrictEqual([P.alike(c).length, P.lost(c).length], [0, 0], `${h}`); }
  assert.deepStrictEqual([...P.ring(P.HUE)].map((x) => x.bg), [...P.PALETTES.even.colors].map((x) => x.bg));
  S.palette = 'mine'; S.myMode = 'each'; S.myPicks = [...Array(10).keys()].map((d) => `#0${d}${d}${d}${d}f`); const one = P.stamp(); assert.deepStrictEqual([...Array(10).keys()].map((d) => P.style(d).bg), S.myPicks); S.myPicks = S.myPicks.map((c, d) => (d ? c : '#ffffff')); assert.strictEqual(P.style(0).bg, '#ffffff'); assert.notStrictEqual(P.stamp(), one);
  S.myMode = 'wheel'; S.myHue = 100; assert.strictEqual(P.style(0).bg, P.ring(100)[0].bg); S.palette = 'even'; assert.strictEqual(P.stamp(), 'even'); S.myHue = P.HUE; S.myPicks = null;
});
test('color-blind help: any ten colors become ten that all four kinds of eyes can tell apart', () => {
  const P = CM.palette, check = (c, what) => { const r = P.safe(c); assert.ok(r && r.length === 10 && [...r].every((h) => /^#[0-9a-f]{6}$/.test(h)), what); for (const e of ['', 'red-green', 'blue-yellow']) assert.strictEqual(P.alike(r, e).length, 0, `${what}: ${e} ${r}`); assert.strictEqual(P.lost(r).length, 0, what); return r; }, any = () => `#${rnd(16777216).toString(16).padStart(6, '0')}`;
  for (let h = 0; h < 360; h += 24) check(P.ring(h).map((c) => c.bg), `wheel ${h}`); for (let i = 0; i < 40; i += 1) check([...Array(10)].map(any), `random ${i}`); for (const c of ['#ff0000', '#000000', '#ffffff', '#808080', '#0000ff', '#ffff00']) check(Array(10).fill(c), `ten times ${c}`);
  const red = [...P.PALETTES.redgreen.colors].map((c) => c.bg); assert.strictEqual(P.alike(red, 'red-green').length, 0); assert.ok(P.alike([...P.PALETTES.even.colors].map((c) => c.bg), 'red-green').length > 5, 'equal brightness is hard for red-green blind eyes');
});
test('palettes: even light is even, color-blind modes keep ten digits apart, all text is readable', () => {
  const P = CM.palette; assert.ok(P.spread('even') < 0.005);
  assert.ok(P.closest('redgreen', 'red-blind') > 0.1 && P.closest('redgreen', 'green-blind') > 0.1); assert.ok(P.closest('blueyellow', 'blue-blind') > 0.09);
  const lum = (h) => { const [r, g, b] = P.unhex(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }; let low = 99, who = '';
  for (const id of P.IDS) for (let d = 0; d < 10; d += 1) { CM.state.palette = id; const s = P.style(d), a = lum(s.bg), b = lum(s.text), c = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (c < low) { low = c; who = `${id} ${d}`; } }
  for (const id of P.IDS) { CM.state.palette = id; const seen = new Set(); for (let d = 0; d < 10; d += 1) { const c = (lum(P.pen(d)) + 0.05) / (lum('#0b101b') + 0.05); assert.ok(c >= 4.5, `${id}: letter ${d} of the name has contrast ${c.toFixed(2)}`); seen.add(P.pen(d)); } assert.strictEqual(seen.size, 10, `${id}: ten letters, ten colors`); }
  CM.state.palette = 'even'; console.log(`lowest text contrast ${low.toFixed(2)} : 1 (${who})`); assert.ok(low >= 3);
});
