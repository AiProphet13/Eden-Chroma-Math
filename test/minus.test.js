// Rules with a minus sign: the proof must be right (checked against plain BigInt far past the point where it was found), and must be refused when the sign never settles.
const test = require('node:test'), assert = require('node:assert');
const { CM } = require('./load.js')(['src/10-palette.js', 'src/26-share.js']);
const R = CM.rule, digit = (v) => Number((v < 0n ? -v : v) % 10n);

function holds(text, plain, n0, k = 3000) {
  const r = R.make(text, '', n0), d = R.runNow(r, k);
  assert.ok(d.cycle, `${text} from ${n0}: no repeat proved`);
  for (let i = 0; i < k; i += 1) assert.strictEqual(d.digits[i], digit(plain(BigInt(n0 + i))), `${text} from ${n0}, term ${i + 1}`);
  return d.cycle;
}
test('rules in n with a minus sign are proved, and every digit is right, also below 0', () => {
  const list = [['n^3 - n', (n) => n ** 3n - n], ['2^n - 1', (n) => 2n ** n - 1n], ['3^n - 2^n', (n) => 3n ** n - 2n ** n], ['n^2 - 100*n', (n) => n * n - 100n * n], ['5 - n', (n) => 5n - n], ['100 - n^2', (n) => 100n - n * n],
    ['n - n', () => 0n], ['-n^3', (n) => -(n ** 3n)], ['(n^2 - n)/2', (n) => (n * n - n) / 2n], ['(n - 7)*(n - 300)', (n) => (n - 7n) * (n - 300n)], ['2^n - n^5', (n) => 2n ** n - n ** 5n], ['n^3 - 2^n', (n) => n ** 3n - 2n ** n],
    ['3^n - 1000*2^n', (n) => 3n ** n - 1000n * 2n ** n], ['2^(2*n + 1) - 5*n', (n) => 2n ** (2n * n + 1n) - 5n * n], ['(2^n - 1)*(3^n - n)', (n) => (2n ** n - 1n) * (3n ** n - n)], ['7^n - 7^n + 3', () => 3n], ['n*2^n - 3^n', (n) => n * 2n ** n - 3n ** n]];
  for (const [t, f] of list) for (const n0 of [0, 1]) holds(t, f, n0);
});
test('400 random polynomials and sums of powers with minus signs', () => {
  let seed = 11; const rnd = (k) => { seed = (seed * 48271) % 2147483647; return seed % k; };
  for (let i = 0; i < 400; i += 1) {
    const c = [...Array(1 + rnd(4))].map(() => rnd(61) - 30), b = [2 + rnd(5), 1 + rnd(6)], k = [rnd(9) - 4, rnd(9) - 4], withPow = rnd(2);
    const text = c.map((q, j) => `(${q})*n^${j}`).join(' + ') + (withPow ? ` + (${k[0]})*${b[0]}^n - (${k[1]})*${b[1]}^n` : ' - 0');
    if (text.length > 190) continue;
    holds(text, (n) => c.reduce((s, q, j) => s + BigInt(q) * n ** BigInt(j), 0n) + (withPow ? BigInt(k[0]) * BigInt(b[0]) ** n - BigInt(k[1]) * BigInt(b[1]) ** n : 0n), rnd(2), 700);
  }
});
test('rules that feed on the last number', () => {
  const feed = (text, start, f, k) => { const r = R.make(text, String(start), 0), d = R.runNow(r, 4000); let x = BigInt(start); for (let i = 0; i < k; i += 1) { assert.strictEqual(d.digits[i], digit(x), `${text} from ${start}, term ${i + 1}`); x = f(x); } return d; };
  assert.ok(feed('x^2 - 2', 4, (x) => x * x - 2n, 14).cycle); assert.ok(feed('3*x - 1', 1, (x) => 3n * x - 1n, 1500).cycle); assert.ok(feed('x + 7', -20, (x) => x + 7n, 3000).cycle); assert.ok(feed('x^2 - 5*x', -3, (x) => x * x - 5n * x, 12).cycle);
  assert.ok(feed('x^2 - 3', 2, (x) => x * x - 3n, 14).cycle, '2, 1, -2, 1, -2: found by the exact numbers themselves');
  const down = feed('2*x - 5', 3, (x) => 2n * x - 5n, 1500); assert.strictEqual(down.route, 'direct', 'runs away below 0: no remainder route, no claim');
  assert.strictEqual(down.cycle, null);
});
test('no proof where the sign keeps changing or the shape is unknown', () => {
  for (const t of ['(0-2)^n', '2^(n^2) - 3^n', 'prime(n) - n']) { const d = R.runNow(R.make(t, '', 1), 120); assert.strictEqual(d.cycle, null, t); }
});
