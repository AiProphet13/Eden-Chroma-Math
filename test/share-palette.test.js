// Share codes and palettes.
const test = require('node:test'), assert = require('node:assert');
const { CM } = require('./load.js')(['src/10-palette.js', 'src/26-share.js', 'src/30-sequence.js', 'src/52-spiral.js', 'src/54-wave.js']);
let seed = 7; const rnd = (k) => { seed = (seed * 48271) % 2147483647; return seed % k; }, pick = (a) => a[rnd(a.length)];
const KEYS = ['tab', 'palette', 'hideDigits', 'filterDigit', 'darkZero', 'seqMode', 'wrapWidth', 'seqSpeed', 'tableOp', 'tableMode', 'tableSize', 'pascalMod', 'pascalRows', 'orbitType', 'orbitA', 'orbitB', 'orbitN', 'orbitSpeed', 'orbitStart', 'satSource', 'satWidth', 'satCells', 'n0', 'preset', 'ruleText'];
function anyState() {
  const id = pick(Object.keys(CM.rule.PRESETS)), q = CM.rule.PRESETS[id], custom = id === 'custom' || rnd(3) === 0;
  const f = custom ? pick(['x² + 1', '2^n - 1', '((n//1000 - 500)^2 + (n%1000 - 500)^2) // 2500', '1,4,-9,16', '3141592653589793', 'x % 2 == 0 ? x / 2 : 3*x + 1', '7 × n']) : q.f, s = custom ? '5' : q.s, n0 = custom ? rnd(2) : q.n0, rule = CM.rule.make(f, s, n0);
  return { ...CM.state, tab: pick(CM.share.TABS), palette: pick(CM.palette.IDS), hideDigits: !!rnd(2), filterDigit: rnd(2) ? rnd(10) : null, darkZero: rnd(3), seqMode: pick(['mod10', 'full']), wrapWidth: 2 + rnd(63), seqSpeed: 1 + rnd(10), tableOp: pick(['mul', 'add']), tableMode: pick(['mod10', 'digroot']), tableSize: 10 + rnd(11), pascalMod: 2 + rnd(9), pascalRows: 8 + rnd(25), orbitType: pick(['linear', 'quad']), orbitA: rnd(20), orbitB: rnd(20), orbitN: 6 + rnd(31), orbitSpeed: 1 + rnd(8), orbitStart: rnd(6), satSource: rnd(4), satWidth: 2 + rnd(4095), satCells: rnd(3), n0, preset: custom ? 'custom' : id, ruleText: rule.kind === 'list' ? rule.text : f, startText: rule.feeds ? rule.startText : '1', rule };
}
test('2,000 random setups survive the trip exactly', () => {
  for (let i = 0; i < 2000; i += 1) {
    const st = anyState(), code = CM.share.encode(st), back = CM.share.decode(`https://example.test/page.html#${code}`); assert.ok(back.ok, back.why);
    for (const k of KEYS) assert.deepStrictEqual(back.state[k], st[k], k);
    if (st.rule.feeds) assert.strictEqual(back.state.startText, st.startText);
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
test('palettes: even light is even, color-blind modes keep ten digits apart, all text is readable', () => {
  const P = CM.palette; assert.ok(P.spread('even') < 0.005);
  assert.ok(P.closest('redgreen', 'red-blind') > 0.1 && P.closest('redgreen', 'green-blind') > 0.1); assert.ok(P.closest('blueyellow', 'blue-blind') > 0.09);
  const lum = (h) => { const [r, g, b] = P.unhex(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }; let low = 99, who = '';
  for (const id of P.IDS) for (let d = 0; d < 10; d += 1) { CM.state.palette = id; const s = P.style(d), a = lum(s.bg), b = lum(s.text), c = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (c < low) { low = c; who = `${id} ${d}`; } }
  for (const id of P.IDS) { CM.state.palette = id; const seen = new Set(); for (let d = 0; d < 10; d += 1) { const c = (lum(P.pen(d)) + 0.05) / (lum('#0b101b') + 0.05); assert.ok(c >= 4.5, `${id}: letter ${d} of the name has contrast ${c.toFixed(2)}`); seen.add(P.pen(d)); } assert.strictEqual(seen.size, 10, `${id}: ten letters, ten colors`); }
  CM.state.palette = 'even'; console.log(`lowest text contrast ${low.toFixed(2)} : 1 (${who})`); assert.ok(low >= 3);
});
