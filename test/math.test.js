const test = require('node:test'), A = require('node:assert');
const { CM } = require('./load.js')();
const R = CM.rule, K = CM.recipe, S = CM.resonance;
const big = (f, k) => { const o = []; for (let i = 0; i < k; i++) o.push(Number(((f(BigInt(i)) % 10n) + 10n) % 10n)); return o; };
const dig = (f, s, n0, k) => R.runNow(R.make(f, s, n0), k, 60000);

test('module health checks', () => { for (const d of CM.defs.values()) { const h = d.health(); A.ok(h.ok, d.id + ': ' + h.msg); } });

test('closed forms against plain BigInt', () => {
  const cases = [['2^n', (n) => 2n ** n], ['3^n + 4*n', (n) => 3n ** n + 4n * n], ['7^(n^2+1)', (n) => 7n ** (n * n + 1n)], ['n^3 + 2n + 5', (n) => n ** 3n + 2n * n + 5n], ['n(n+1)/2', (n) => n * (n + 1n) / 2n],
    ['(2^n - 1) % 97', (n) => (2n ** n - 1n) % 97n], ['(5 - n) % 13', (n) => (((5n - n) % 13n) + 13n) % 13n], ['6^n*n', (n) => 6n ** n * n], ['(n^2+n)/2 % 12', (n) => ((n * n + n) / 2n) % 12n], ['12^n % 1000', (n) => 12n ** n % 1000n], ['2^n - 1', (n) => 2n ** n - 1n]];
  for (const [f, g] of cases) { const k = f.includes('^(') ? 60 : 300, r = dig(f, '', 0, k); A.deepEqual([...r.digits], big(g, k), f); }
});
test('recurrences against plain BigInt', () => {
  const rec = (f, s, k) => { let v = s.map(BigInt), o = []; for (let i = 0; i < k; i++) { let t = i < v.length ? v[i] : (v.push(f(v[i - 1], v[i - 2], BigInt(i))), v[i]); o.push(Number((t < 0n ? -t : t) % 10n)); } return o; };
  const cases = [['3x+1', '1', [1], (x) => 3n * x + 1n], ['x+p', '0,1', [0, 1], (x, p) => x + p], ['x + 2p', '3 5', [3, 5], (x, p) => x + 2n * p], ['(x^2+1) % 97', '3', [3], (x) => (x * x + 1n) % 97n], ['(x^2+1) % 97', '1000', [1000], (x) => (x * x + 1n) % 97n],
    ['x + n', '0', [0], (x, p, n) => x + n], ['x*2 + 3^n', '5', [5], (x, p, n) => x * 2n + 3n ** n], ['(x*x + n) % 101', '7', [7], (x, p, n) => (x * x + n) % 101n], ['-2x + 1', '1', [1], (x) => -2n * x + 1n], ['x%2==0 ? x/2 : 3x+1', '27', [27], (x) => (x % 2n === 0n ? x / 2n : 3n * x + 1n)],
    ['(1103515245*x + 12345) % 2147483648', '42', [42], (x) => (1103515245n * x + 12345n) % 2147483648n], ['(x*x) // 7 % 1000', '999', [999], (x) => (x * x / 7n) % 1000n], ['((x^2+x)/2) % 30', '5', [5], (x) => ((x * x + x) / 2n) % 30n]];
  for (const [f, s, sv, g] of cases) { const r = dig(f, s, 0, 300); A.deepEqual([...r.digits], rec(g, sv, r.count), f); A.ok(r.count === 300, f + ' only ' + r.count); }
});
test('a proved cycle is true far beyond where it was found, and is the shortest', () => {
  for (const [f, s, n0] of [['3^n', '', 0], ['x+p', '0,1', 0], ['x*2+3^n', '5', 0], ['(x*x+n) % 101', '7', 0], ['n(n+1)/2', '', 1], ['12^n % 1000', '', 0], ['x^2+1', '0', 0], ['(x^2+1)%997', '2', 0], ['n^3+2^n', '', 0], ['x+n^2', '1', 0], ['5', '', 0]]) {
    const rule = R.make(f, s, n0), r = R.runNow(rule, 200, 9000); const full = { ...rule }; A.ok(r.cycle || R.runNow(rule, 1048576, 60000).cycle, f + ' no proof');
    const c = r.cycle || R.runNow(rule, 1048576, 60000).cycle, N = Math.min(60000, 5 * (c.mu + c.lam) + 50);
    full.residue = full.residue && { ...full.residue, clocked: false }; const plain = R.runNow(full, N, 60000).digits;     // same digits with the cycle finder off
    A.equal(plain.length, N); for (let i = c.mu; i + c.lam < N; i++) if (plain[i] !== plain[i + c.lam]) A.fail(`${f} breaks at ${i}`);
    if (c.mu) A.notEqual(plain[c.mu - 1], plain[c.mu - 1 + c.lam], f + ' could start earlier');
    for (let q = 1; q < c.lam; q++) if (c.lam % q === 0) { let ok = true; for (let i = c.mu; i < c.mu + c.lam; i++) if (plain[i] !== plain[i + q]) { ok = false; break; } A.ok(!ok, `${f}: ${q} is shorter than ${c.lam}`); }
  }
});
test('no false proof', () => { for (const [f, n0] of [['prime(n)', 1], ['isprime(n)', 1], ['digsum(n)', 0], ['n//7 % 3 == n%2 ? 1 : n', 0]]) A.equal(dig(f, '', n0, 20000).cycle, null, f); });
test('primes', () => { A.equal(R.nthPrime(1), 2); A.equal(R.nthPrime(1000), 7919); A.equal(R.nthPrime(1000000), 15485863); A.equal(R.nthPrime(1048576), 16290047); A.equal(R.isPrime(999999000001), 1); A.equal(R.isPrime(999999000001 * 3), 0); });
test('bad input is refused in plain words, never run', () => {
  for (const t of ['', 'alert(1)', 'x.constructor', '3^', '((', '1.5*n', '2^^3', 'n % 0', '__proto__', 'toString(n)', 'prime()', 'x'.repeat(300), '('.repeat(90) + '1' + ')'.repeat(90), '-'.repeat(150) + '1', 'n / 0', 'x@2'])
    A.throws(() => R.runNow(R.make(t, '1', 0), 10), (e) => e instanceof R.RuleError, 'accepted: ' + t);
});
test('a decimal number among whole numbers is refused, not glued to them', () => {
  for (const s of ['98.6 100 102 99', '0.5 100 200 300', '3.5 1234567', '1.25 100 200 300']) A.throws(() => R.make(s, '', 0), /no decimals/, s);
  for (const [s, d] of [['3.14159 26535 89793', '3141592653589793'], ['3.141 592 653 589 793', '3141592653589793'], ['2.718 281 828 459 045', '2718281828459045'], ['3.14159265', '314159265'], ['0.12345678', '012345678'], ['3. 14159 26535', '31415926535']]) A.equal(R.make(s, '', 0).items.join(''), d, s);
});
test('the brackets show how % and // take what stands before them', () => {
  for (const [s, w] of [['2^n mod 7n', '(2^n % 7) * n'], ['6//2n', '(6 // 2) * n'], ['n // 2 % 10', '(n // 2) % 10'], ['3n % 7', '3 * n % 7']]) { const e = R.parse(s); A.equal(R.show(e), w); A.equal(R.show(R.parse(R.show(e))), w); }
});
test('reads back what it read', () => { A.equal(R.show(R.parse('x^2 + 1 % 10')), 'x^2 + (1 % 10)'); A.equal(R.show(R.parse('3x²+1')), '3 * x^2 + 1'); A.equal(R.show(R.parse('f(n) = 3ⁿ')), '3^n'); A.equal(R.show(R.parse('(x-1)-(2-n)')), 'x - 1 - (2 - n)');
  for (const s of ['2^3^n', '(2^3)^n', '-x^2', '(-x)^2', 'a = 3*(x+1)%7', '1-(2-3)', '8/(4/2)', 'x%2==0?x/2:3x+1', '(x%3)*2', '2*(x%3)', '-(x+1)']) A.equal(R.show(R.parse(R.show(R.parse(s)))), R.show(R.parse(s)), s); });
test('pasted lists', () => { const r = R.make('1, 4, -19, 160', '', 0); A.deepEqual([...R.runNow(r, 10).digits], [1, 4, 9, 0]); const p = R.make('3.14159265358979', '', 0); A.deepEqual([...R.runNow(p, 50).digits], [3,1,4,1,5,9,2,6,5,3,5,8,9,7,9]); });

test('recipe cells and pyramid deep rows', () => {
  for (const [f, s] of [['3^n', ''], ['x+p', '0,1'], ['x^2+1', '0'], ['12^n % 1000', '']]) { const r = R.runNow(R.make(f, s, 0), 5000), c = K.from(r); A.equal(c.kind, 'cycle'); for (let i = 0; i < 5000; i++) A.equal(K.at(c, i), r.digits[i]); }
  // 3^n at position 4,000,000,003 -> exponent mod 4 = 3 -> 7
  A.equal(K.at(K.from(R.runNow(R.make('3^n', '', 0), 100)), 4000000003), 7);
  // big binomials by BigInt
  const C = (n, k) => { let v = 1n; for (let i = 1n; i <= k; i++) v = v * (n - i + 1n) / i; return v; };
  let seed = 7; const rnd = (m) => (seed = (seed * 48271) % 2147483647) % m;
  for (let t = 0; t < 400; t++) { const n = 100 + rnd(2000000000), k = rnd(60), v = C(BigInt(n), BigInt(k)); for (let M = 2; M <= 10; M++) A.equal(K.pascal(n, k, M), Number(v % BigInt(M)), `C(${n},${k}) mod ${M}`); }
  for (let M = 2; M <= 10; M++) { let row = [1 % M]; for (let n = 0; n < 700; n++) { for (let k = 0; k <= n; k += (n % 7) + 1) if (K.pascal(n, k, M) !== row[k]) A.fail(`${n},${k},${M}`); const x = [1 % M]; for (let k = 1; k <= n; k++) x.push((row[k - 1] + row[k]) % M); x.push(1 % M); row = x; } }
});
test('resonance', () => { const sp = (f, s, n0, L = 256, N = 4096) => S.spikes(S.spectrum(dig(f, s, n0, N).digits, L)); console.log('ismask', JSON.stringify(sp('isprime(n)', '', 1))); console.log('primes', JSON.stringify(sp('prime(n)', '', 1))); console.log('fib', JSON.stringify(sp('x+p', '0,1', 0))); console.log('sq', JSON.stringify(sp('n^2', '', 1))); });
test('speed of a million terms', () => { for (const [f, s, n0] of [['x+n^2', '1', 0], ['prime(n)', '', 1], ['isprime(n)', '', 1], ['(1103515245*x + 12345) % 2147483648', '42', 0], ['digsum(n)', '', 0], ['2^n - 1', '', 0], ['x%2==0 ? x/2 : 3x+1', '27', 0]]) { const t = performance.now(), r = dig(f, s, n0, 1048576); console.log(f, r.count, r.stop, r.cycle && `mu ${r.cycle.mu} lam ${r.cycle.lam}`, Math.round(performance.now() - t) + ' ms'); } });

test('whole blocks of the pyramid: the table for a block is what you get by counting its cells one by one', () => {
  const R = CM.recipe; let seed = 11, blocks = 0; const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (const M of [2, 3, 4, 5, 6, 7, 8, 9, 10]) for (const c of R.plan(M).parts) for (let J = c.q - 1; c.p ** J <= 64; J += 1) for (let t = 0; t < 14; t += 1) {
    const s = c.p ** J, N = rnd(t % 2 ? 500 : Math.floor(2e9 / s)); let K = 0, place = 1, n = N; while (n) { K += rnd((n % c.p) + 1) * place; place *= c.p; n = Math.floor(n / c.p); } if (t % 5 === 0) K = N; if (t % 7 === 0) K = rnd(N + 1);
    const want = new Float64Array(c.P), got = R.block(c, J, N, K); for (let a = 0; a < s; a += 1) for (let b = 0; b < s; b += 1) { const v = R.pascal(N * s + a, K * s + b, c.P); if (v > 0) want[v] += 1; }
    for (let v = 1; v < c.P; v += 1) A.ok(Math.abs(want[v] / s / s - got[v]) < 1e-12, `mod ${c.P}, blocks of ${s}, block ${N}, ${K}, remainder ${v}`); blocks += 1;
  }
  A.ok(blocks > 500);
});
