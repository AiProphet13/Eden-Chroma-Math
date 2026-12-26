// One test for every math and link defect the reviewers found on 2026-12-26, so none of them can come back.
const test = require('node:test'), assert = require('node:assert');
const { CM } = require('./load.js')(['src/10-palette.js', 'src/26-share.js']);
const R = CM.rule, digits = (text, start = '', n0 = 0, k = 12) => R.runNow(R.make(text, start, n0), k).digits.slice(0, k).join('');
const timed = (f) => { const t = performance.now(); let out = null; try { out = f(); } catch (e) { if (!(e instanceof R.RuleError)) throw e; out = e; } return [performance.now() - t, out]; };

test('a question with one = keeps its question', () => {
  assert.strictEqual(digits('n = 5 ? 1 : 0'), '000001000000');
  assert.strictEqual(digits('n = 5 ? 1 : 0'), digits('n == 5 ? 1 : 0'));
  assert.strictEqual(digits('x = 1 ? 9 : x - 1', '5'), digits('x == 1 ? 9 : x - 1', '5'));
  assert.strictEqual(digits('n + 1 = 3 ? 7 : 2'), digits('n + 1 == 3 ? 7 : 2'));
  assert.strictEqual(digits('isprime(n) = 1 ? 3 : 4'), digits('isprime(n) == 1 ? 3 : 4'));
  assert.strictEqual(digits('n % 5 = 0 ? 1 : 0'), '100001000010');
});
test('a name in front is still dropped', () => {
  for (const t of ['a(n) = 3^n', 'f(n)=3^n', 'y = 3^n', 'a_n = 3^n', 'a_{n} = 3^n']) assert.strictEqual(digits(t), digits('3^n'), t);
  for (const t of ["x' = x + 3", 'x_{n+1} = x + 3', 'x = x + 3', 'x(n+1) = x + 3']) assert.strictEqual(digits(t, '1'), digits('x + 3', '1'), t);
  assert.strictEqual(digits('a(n) = n = 5 ? 1 : 0'), '000001000000');
});
test('a power of a power is written with brackets', () => {
  assert.strictEqual(R.show(R.parse('2^(n^2)')), '2^(n^2)'); assert.strictEqual(R.show(R.parse('2^3^n')), '2^(3^n)'); assert.strictEqual(R.show(R.parse('(2^3)^n')), '(2^3)^n');
});
test('isprime: right for the first 200,000 numbers, for known large primes and for numbers built to fool the test', () => {
  const N = 200000, no = new Uint8Array(N); no[0] = no[1] = 1; for (let i = 2; i * i < N; i += 1) if (!no[i]) for (let j = i * i; j < N; j += i) no[j] = 1;
  const r = R.make('isprime(n)', '', 0), d = R.runNow(r, N, 60000); for (let i = 0; i < N; i += 1) if (d.digits[i] !== 1 - no[i]) assert.fail(`isprime(${i})`);
  const slow = (v) => { for (let q = 2; q * q <= v; q += 1) if (v % q === 0) return 0; return 1; };
  // strong pseudoprimes to small bases, Carmichael numbers, squares of primes, and primes
  for (const v of [2047, 1373653, 25326001, 3215031751, 2152302898747, 3474749660383, 561, 41041, 825265, 321197185, 9746347772161, 16785407 * 16785407, 100000000000031, 288999999999961, 288999999999959]) {
    if (v > 288e12 && v > 289e12) continue; assert.strictEqual(Number(digits(`isprime(${v})`, '', 0, 1)), slow(v), String(v));
  }
});
test('a list with double spaces and a stray word is answered at once', () => { for (const gap of ['  ', '   ', ' , ', '\n\n']) { const t = `${Array.from({ length: 20000 }, (_, i) => i).join(gap)}`, t0 = performance.now(); assert.throws(() => R.make(`${t}  x y`, '', 0)); assert.strictEqual(R.make(t, '', 0).items.length, 20000); assert.ok(performance.now() - t0 < 1500, `${Math.round(performance.now() - t0)} ms`); } });
test('long texts that are almost something are answered at once', () => { for (const t of [`${'7'.repeat(300000)} x`, `${'7'.repeat(300000)}..1`, `a${' '.repeat(20000)}b`, `a_${' '.repeat(20000)}{${' '.repeat(20000)}n${' '.repeat(20000)}x`, `a(${' '.repeat(20000)}n${' '.repeat(20000)}x`, `1${' '.repeat(100000)}x`, `${'1,'.repeat(50000)}x`, `${'⁵'.repeat(100000)}x`]) { const t0 = performance.now(); try { R.make(t, '', 0); } catch (e) { assert.ok(e instanceof R.RuleError, String(e)); } assert.ok(performance.now() - t0 < 1000, `${t.slice(0, 6)}… ${Math.round(performance.now() - t0)} ms`); } });
test('hostile or slow rules answer quickly', () => {
  const list = ['(((10^64)^64)^64)-n', '((((10^64)^64)^64)^64)-n', '1000000^(64*n) - (10^64)^14*999999^(64*n)', '1000000^(64*n) - 10^20*999999^(64*n)', 'isprime(100000000000031) + n', 'isprime(288999999999961)+n',
    [...Array(6)].map(() => 'isprime(288999999999961)').join('+') + '+n', '2^(((n^64)^64)^64) % 4', '2^(2^n)', '2^(2^n) % 10', '(n^64)^64 - (n^64)^63', 'prime(n) - prime(2*n)', 'digsum(3^(n^2))'];
  for (const t of list) for (const n0 of [0, 1]) {
    const [ms, d] = timed(() => { const r = R.make(t, '', n0); R.runNow(r, 4096, 400); R.values(r, 260); return r; });
    assert.ok(ms < 2500, `${t} from ${n0}: ${Math.round(ms)} ms`); assert.ok(d, t);
  }
});
test('the damaged-by-freezing share code opens quickly or is refused', () => {
  const [ms] = timed(() => CM.share.decode('cm1.AUBVCiIYCEEP-GCpQUFBiYLxsaFK8bGhSvGxoUlrcFGIF0')); assert.ok(ms < 1500, `${Math.round(ms)} ms`);
});
test('a rule text that does not fit gives no code instead of a wrong one', () => {
  const s = { ...CM.state, preset: 'custom', rule: R.make('3^n', '', 0), ruleText: `${' '.repeat(1100)}3^n`, startText: '1' }; assert.strictEqual(CM.share.encode(s), null);
});
