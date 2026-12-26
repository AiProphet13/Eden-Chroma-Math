/* 20-rule.js -- the formula engine. Text in, exact last digits out, and a PROOF when the digits repeat forever.
   No eval and no generated code: a formula can arrive inside a stranger's link, so it is only ever read by the small parser here.

   Two independent routes to every digit:
     residue route  the rule is made of + - x and powers, so only remainders are kept. Reaches a million terms at once.
     direct route   the numbers themselves, whole-number exact (ordinary numbers while they fit, BigInt after that).
   The first terms are always worked out both ways and compared (agree()). */
CM.rule = (() => {
  'use strict';
  class RuleError extends Error {}
  const fail = (m) => { throw new RuleError(m); };
  const MAXS = Number.MAX_SAFE_INTEGER;
  const BITS = 20000;                       // the direct route stops at numbers of about 6,000 digits
  const LIM = 1n << BigInt(BITS);
  const NEEDBIG = Symbol('needs BigInt');
  const TOOBIG = Symbol('too big to write out');
  const MAX_TEXT = 200, MAX_LIST = 100000, MAX_DEPTH = 40;

  /* ---------- reading ---------- */
  const SUP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', 'ⁿ': 'n' };
  const FUNCS = { prime: 1, isprime: 1, gcd: 2, abs: 1, digsum: 1, min: 2, max: 2 };
  function clean(text) {
    return String(text).replace(/\s+/g, ' ').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+/g, (s) => `^(${[...s].map((c) => SUP[c]).join('')})`)
      .replace(/[×·⋅∙]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/\*\*/g, '^').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/≠/g, '!=')
      .replace(/^\s*([a-z]+)\s*(_?\s*\{?\s*n\s*(?:\+\s*1\s*)?\}?|\(\s*n\s*(?:\+\s*1\s*)?\)|')?\s*=(?!=)/i, (all, word, tail, at, whole) => {
        const w = word.toLowerCase();                                                 // "a(n) =", "y =", "x_{n+1} =" name the rule; "n = 5 ? 1 : 0" and "isprime(n) = 1 ? 3 : 4" ask a question
        return w === 'n' || w === 'p' || w === 'mod' || Object.prototype.hasOwnProperty.call(FUNCS, w) || (w === 'x' && !tail && whole.includes('?')) ? all : '';
      }).trim();
  }
  function tokens(src) {
    const out = []; let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i += 1; continue; }
      if (/[0-9]/.test(c)) {
        let j = i; while (j < src.length && /[0-9]/.test(src[j])) j += 1;
        if (src[j] === '.') fail('Only whole numbers work here, no decimals.');
        out.push({ k: 'num', v: BigInt(src.slice(i, j)) }); i = j; continue;
      }
      if (/[a-z]/i.test(c)) {
        let j = i; while (j < src.length && /[a-z]/i.test(src[j])) j += 1;
        const w = src.slice(i, j).toLowerCase(); i = j;
        if (w === 'mod') { out.push({ k: 'op', v: '%' }); continue; }
        if (w === 'x' || w === 'n' || w === 'p') { out.push({ k: 'var', v: w }); continue; }
        if (Object.prototype.hasOwnProperty.call(FUNCS, w)) { out.push({ k: 'fn', v: w }); continue; }
        fail(`I don't know the word "${w}". Use x (last number), p (the one before it), n (the step), or prime, isprime, gcd, abs, digsum, min, max.`);
      }
      const two = src.slice(i, i + 2);
      if (['==', '!=', '<=', '>=', '//'].includes(two)) { out.push({ k: 'op', v: two }); i += 2; continue; }
      if ('+-*/%^()<>=?:,'.includes(c)) { out.push({ k: 'op', v: c === '=' ? '==' : c }); i += 1; continue; }
      fail(`I can't read the character "${c}".`);
    }
    return out;
  }
  function parse(text) {
    const src = clean(text);
    if (!src) fail('Type a rule first, for example 3^n or x^2 + 1.');
    if (src.length > MAX_TEXT) fail(`That rule is longer than ${MAX_TEXT} characters.`);
    const t = tokens(src); let i = 0, depth = 0;
    const peek = (v) => i < t.length && t[i].k === 'op' && t[i].v === v;
    const take = (v) => { if (!peek(v)) return false; i += 1; return true; };
    const want = (v) => { if (!take(v)) fail(i < t.length ? `I expected "${v}" before "${t[i].v}".` : `The rule ends too soon: "${v}" is missing.`); };
    const bin = (op, a, b) => ({ t: 'bin', op, a, b });
    const deeper = (f) => { depth += 1; if (depth > MAX_DEPTH) fail('That rule has too many brackets inside brackets.'); const r = f(); depth -= 1; return r; };
    function expr() {
      return deeper(() => {
        const c = cmp();
        if (!take('?')) return c;
        const a = expr(); want(':'); const b = expr();
        return { t: 'if', c, a, b };
      });
    }
    function cmp() {
      const a = add();
      for (const op of ['==', '!=', '<=', '>=', '<', '>']) if (take(op)) return { t: 'cmp', op, a, b: add() };
      return a;
    }
    function add() {
      let a = mul();
      for (;;) { if (take('+')) a = bin('+', a, mul()); else if (take('-')) a = bin('-', a, mul()); else return a; }
    }
    const startsValue = () => i < t.length && (t[i].k === 'var' || t[i].k === 'fn' || peek('('));
    function mul() {
      let a = unary();
      for (;;) {
        if (take('*')) a = bin('*', a, unary());
        else if (take('//')) a = bin('//', a, unary());
        else if (take('/')) a = bin('/', a, unary());
        else if (take('%')) a = bin('%', a, unary());
        else if (startsValue()) a = bin('*', a, pow());        // 3x, 2(n+1), x(x+1)
        else return a;
      }
    }
    function unary() { return deeper(() => (take('-') ? { t: 'neg', a: unary() } : take('+') ? unary() : pow())); }
    function pow() { const a = atom(); return take('^') ? bin('^', a, unary()) : a; }
    function atom() {
      if (i >= t.length) fail('The rule ends too soon.');
      const k = t[i];
      if (k.k === 'num') { i += 1; return { t: 'num', v: k.v }; }
      if (k.k === 'var') { i += 1; return { t: 'var', v: k.v }; }
      if (k.k === 'fn') {
        i += 1; want('('); const args = [expr()]; while (take(',')) args.push(expr()); want(')');
        if (args.length !== FUNCS[k.v]) fail(`${k.v} takes ${FUNCS[k.v]} number${FUNCS[k.v] > 1 ? 's' : ''}.`);
        return { t: 'fn', f: k.v, args };
      }
      if (take('(')) { const e = expr(); want(')'); return e; }
      return fail(`I didn't expect "${k.v}" there.`);
    }
    const ast = expr();
    if (i < t.length) fail(`I didn't expect "${t[i].v}" there.`);
    return ast;
  }
  // how the page read it, with every bracket that matters (so  x^2 + 1 % 10  cannot fool anyone)
  function show(e, up = 0) {
    const P = { '?': 1, cmp: 2, '+': 3, '-': 3, '*': 4, '/': 4, '//': 4, '%': 4, neg: 5, '^': 6 };
    let s, p;
    if (e.t === 'num') return e.v.toString();
    if (e.t === 'var') return e.v;
    if (e.t === 'fn') return `${e.f}(${e.args.map((a) => show(a)).join(', ')})`;
    if (e.t === 'neg') { p = P.neg; s = `-${show(e.a, p)}`; }
    else if (e.t === 'if') { p = P['?']; s = `${show(e.c, 2)} ? ${show(e.a, 1)} : ${show(e.b, 1)}`; }
    else if (e.t === 'cmp') { p = P.cmp; s = `${show(e.a, 3)} ${e.op} ${show(e.b, 3)}`; }
    else {
      p = P[e.op];
      const inner = (k) => (e.op === '+' && k.t === 'bin' && k.op === '%' ? `(${show(k)})` : null);
      if (e.op === '^') s = `${show(e.a, p + 1)}^${e.b.t === 'bin' && e.b.op === '^' ? `(${show(e.b)})` : show(e.b, p)}`;      // 2^(3^2), never 2^3^2
      else if (p === 4 && e.a.t === 'bin' && ['/', '//', '%'].includes(e.a.op)) s = `(${show(e.a)}) ${e.op} ${show(e.b, p + 1)}`;            // 2^n % 7n is (2^n % 7) * n
      else s = `${inner(e.a) || show(e.a, p)} ${e.op} ${inner(e.b) || show(e.b, p + 1)}`;
    }
    return p < up ? `(${s})` : s;
  }
  const walk = (e, f) => { f(e); for (const k of ['a', 'b', 'c']) if (e[k] && typeof e[k] === 'object') walk(e[k], f); if (e.args) e.args.forEach((a) => walk(a, f)); };
  function uses(e) { const u = { x: false, n: false, p: false }; walk(e, (k) => { if (k.t === 'var') u[k.v] = true; }); return u; }

  /* ---------- primes ---------- */
  const PMAX = 17000000;
  let sieve = null, sieveTo = 0, plist = null;
  function needSieve(to) {
    if (sieveTo >= to) return;
    const lim = to <= 70000 ? 70000 : to <= 1100000 ? 1100000 : PMAX;
    const half = (lim >> 1) + 1, s = new Uint8Array(half); s[0] = 1;               // s[i] = 1 means 2i+1 is not prime
    for (let i = 1; (2 * i + 1) * (2 * i + 1) <= lim; i += 1) if (!s[i]) for (let j = 2 * i * (i + 1); j < half; j += 2 * i + 1) s[j] = 1;
    sieve = s; sieveTo = lim; plist = null;
  }
  function nthPrime(k) {
    if (!(k >= 1)) fail('prime(n) starts at 1: prime(1) = 2. Set "n from" to 1.');
    if (k > 1048576) fail('prime(n) goes up to n = 1,048,576.');
    needSieve(k < 6000 ? 70000 : k < 85000 ? 1100000 : PMAX);
    if (!plist) { const a = [2]; for (let i = 1; i < sieve.length; i += 1) if (!sieve[i] && 2 * i + 1 <= sieveTo) a.push(2 * i + 1); plist = Int32Array.from(a); }
    return plist[k - 1];
  }
  function isPrime(v) {
    if (v < 2) return 0;
    if (v === 2) return 1;
    if (v % 2 === 0) return 0;
    if (v <= PMAX) { needSieve(v); return sieve[(v - 1) >> 1] ? 0 : 1; }
    if (v > PMAX * PMAX) fail('isprime goes up to about 289 trillion.');
    // Miller and Rabin's test with the bases 2 to 17: exact, not a guess, for every number below 341,550,071,728,321 (Jaeschke 1993)
    const N2 = BigInt(v); let d = N2 - 1n, r = 0; while (!(d & 1n)) { d >>= 1n; r += 1; }
    for (const a of [2n, 3n, 5n, 7n, 11n, 13n, 17n]) {
      let y = 1n, b = a, k = d; while (k) { if (k & 1n) y = (y * b) % N2; b = (b * b) % N2; k >>= 1n; }
      if (y === 1n || y === N2 - 1n) continue; let i = 1; for (; i < r; i += 1) { y = (y * y) % N2; if (y === N2 - 1n) break; } if (i >= r) return 0;
    }
    return 1;
  }

  /* ---------- the direct route: the numbers themselves ---------- */
  const sN = (r) => { if (r > MAXS || r < -MAXS) throw NEEDBIG; return r + 0; };
  const sB = (r) => { if (r > LIM || r < -LIM) throw TOOBIG; return r; };
  const bitlen = (a) => (a < 0n ? -a : a).toString(16).length * 4;
  const modN = (a, b) => { if (b <= 0) fail('The number after % has to be 1 or more.'); const r = a % b; return (r < 0 ? r + b : r) + 0; };
  const modB = (a, b) => { if (b <= 0n) fail('The number after % has to be 1 or more.'); const r = a % b; return r < 0n ? r + b : r; };
  const gcdN = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
  const gcdB = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
  const notWhole = (a, b) => fail(`${a} / ${b} is not a whole number. Use // to round down.`);
  const N = {
    '+': (a, b) => sN(a + b), '-': (a, b) => sN(a - b), '*': (a, b) => sN(a * b), '%': modN,
    '/': (a, b) => { if (b === 0) fail('Dividing by 0 is not possible.'); if (a % b !== 0) notWhole(a, b); return a / b + 0; },
    '//': (a, b) => { if (b === 0) fail('Dividing by 0 is not possible.'); if (b < 0) { a = -a; b = -b; } return (a - modN(a, b)) / b + 0; },
    '^': (a, b) => { if (b < 0) fail('A power below 0 is not a whole number.'); if (a === 0 || a === 1) return b === 0 ? 1 : a; if (a === -1) return b % 2 ? -1 : 1; let r = 1; for (let i = 0; i < b; i += 1) r = sN(r * a); return r; },
  };
  const B = {
    '+': (a, b) => sB(a + b), '-': (a, b) => sB(a - b), '*': (a, b) => sB(a * b), '%': modB,
    '/': (a, b) => { if (b === 0n) fail('Dividing by 0 is not possible.'); if (a % b !== 0n) notWhole('A number', b); return a / b; },
    '//': (a, b) => { if (b === 0n) fail('Dividing by 0 is not possible.'); if (b < 0n) { a = -a; b = -b; } return (a - modB(a, b)) / b; },
    '^': (a, b) => { if (b < 0n) fail('A power below 0 is not a whole number.'); if (a === 0n || a === 1n) return b === 0n ? 1n : a; if (a === -1n) return b % 2n ? -1n : 1n; if (b > BigInt(BITS) || BigInt(bitlen(a) - 4) * b > BigInt(BITS)) throw TOOBIG; return sB(a ** b); },
  };
  const C = { '==': (a, b) => a === b, '!=': (a, b) => a !== b, '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b };
  const small = (v) => { if (v > BigInt(MAXS) || v < -BigInt(MAXS)) fail('That number is too large for prime or isprime.'); return Number(v); };
  const digsum = (s) => { let t = 0; for (const c of s) if (c !== '-') t += c.charCodeAt(0) - 48; return t; };
  const FN = { prime: nthPrime, isprime: isPrime, gcd: gcdN, abs: Math.abs, digsum: (a) => digsum(String(a)), min: Math.min, max: Math.max };
  const FB = { prime: (a) => BigInt(nthPrime(small(a))), isprime: (a) => BigInt(isPrime(small(a))), gcd: gcdB, abs: (a) => (a < 0n ? -a : a), digsum: (a) => BigInt(digsum(a.toString())), min: (a, b) => (a < b ? a : b), max: (a, b) => (a > b ? a : b) };
  // closures over a shared env {x, p, n}
  function build(e, big) {
    if (e.t === 'num') { if (!big && e.v > BigInt(MAXS)) return () => { throw NEEDBIG; }; const v = big ? e.v : Number(e.v); return () => v; }
    if (e.t === 'var') { const k = e.v; return (s) => s[k]; }
    if (e.t === 'neg') { const a = build(e.a, big); return big ? (s) => -a(s) : (s) => 0 - a(s); }
    if (e.t === 'cmp') { const a = build(e.a, big), b = build(e.b, big), f = C[e.op], y = big ? 1n : 1, z = big ? 0n : 0; return (s) => (f(a(s), b(s)) ? y : z); }
    if (e.t === 'if') { const c = build(e.c, big), a = build(e.a, big), b = build(e.b, big), z = big ? 0n : 0; return (s) => (c(s) !== z ? a(s) : b(s)); }
    if (e.t === 'fn') { const as = e.args.map((k) => build(k, big)), f = (big ? FB : FN)[e.f]; return as.length === 1 ? (s) => f(as[0](s)) : (s) => f(as[0](s), as[1](s)); }
    const a = build(e.a, big), b = build(e.b, big), f = (big ? B : N)[e.op];
    return (s) => f(a(s), b(s));
  }
  function direct(ast) {
    const fn = build(ast, false), fb = build(ast, true);
    return (x, p, n) => {
      if (typeof x === 'number' && typeof p === 'number') { try { return fn({ x, p, n }); } catch (e) { if (e !== NEEDBIG) throw e; } }
      const v = fb({ x: BigInt(x), p: BigInt(p), n: BigInt(n) });
      return v <= BigInt(MAXS) && v >= -BigInt(MAXS) ? Number(v) : v;
    };
  }
  const lastDigit = (v) => (typeof v === 'number' ? Math.abs(v) % 10 : Number((v < 0n ? -v : v) % 10n));

  /* ---------- the residue route: remainders only ---------- */
  const hasVar = (e, names) => { let y = false; walk(e, (k) => { if (k.t === 'var' && names.includes(k.v)) y = true; }); return y; };
  const hasMinus = (e) => { let y = false; walk(e, (k) => { if (k.t === 'neg' || (k.t === 'bin' && k.op === '-')) y = true; }); return y; };
  const polyN = (e) => e.t === 'num' || (e.t === 'var' && e.v === 'n') || (e.t === 'bin' && ((['+', '*'].includes(e.op) && polyN(e.a) && polyN(e.b)) || (e.op === '^' && polyN(e.a) && e.b.t === 'num' && e.b.v <= 64n)));
  function isRing(e) {
    if (e.t === 'num' || e.t === 'var') return true;
    if (e.t === 'neg') return isRing(e.a);
    if (e.t !== 'bin') return false;
    if (['+', '-', '*'].includes(e.op)) return isRing(e.a) && isRing(e.b);
    if (e.op !== '^') return false;
    if (e.b.t === 'num') return e.b.v <= 1000000n && isRing(e.a);
    return isRing(e.a) && !hasVar(e.a, ['x', 'p', 'n']) && polyN(e.b);
  }
  // arithmetic mod W: plain numbers while products stay below 2^53, BigInt above
  function ops(W) {
    if (W <= 67108864n) { const w = Number(W); return { of: (v) => Number(((v % W) + W) % W), add: (a, b) => (a + b) % w, sub: (a, b) => (a - b + w) % w, mul: (a, b) => (a * b) % w, one: 1 % w, num: (a) => a }; }
    return { of: (v) => ((v % W) + W) % W, add: (a, b) => (a + b) % W, sub: (a, b) => (a - b + W) % W, mul: (a, b) => (a * b) % W, one: 1n % W, num: (a) => a };
  }
  function powmod(o, a, k) { let r = o.one; while (k > 0n) { if (k & 1n) r = o.mul(r, a); k >>= 1n; if (k > 0n) a = o.mul(a, a); } return r; }
  function buildRing(e, o, clocks) {
    if (e.t === 'num') { const v = o.of(e.v); return () => v; }
    if (e.t === 'var') { const k = e.v; return (s) => s[k]; }
    if (e.t === 'neg') { const a = buildRing(e.a, o, clocks), z = o.of(0n); return (s) => o.sub(z, a(s)); }
    if (e.op === '^') {
      const a = buildRing(e.a, o, clocks);
      if (e.b.t === 'num') { const k = e.b.v; return (s) => powmod(o, a(s), k); }
      const base = a({}), ex = build(e.b, true), table = clocks.some((c) => !c.table) ? null : powerOrbit(o, base, 262144 - clocks.reduce((s, c) => s + c.table.vals.length, 0));
      clocks.push({ table, ex });
      if (!table) return (s) => powmod(o, base, ex({ n: s.N }));
      const { mu, lam, vals } = table, m = BigInt(mu), l = BigInt(lam);
      return (s) => { const k = ex({ n: s.N }); return vals[k < m ? Number(k) : mu + Number((k - m) % l)]; };
    }
    const a = buildRing(e.a, o, clocks), b = buildRing(e.b, o, clocks), f = e.op === '+' ? o.add : e.op === '-' ? o.sub : o.mul;
    return (s) => f(a(s), b(s));
  }
  // base^0, base^1, ... mod W until it repeats: from mu on, every lam steps
  function powerOrbit(o, base, room) {
    const seen = new Map(), vals = []; let v = o.one;
    while (!seen.has(v)) { if (vals.length > room) return null; seen.set(v, vals.length); vals.push(v); v = o.mul(v, base); }
    const mu = seen.get(v); return { mu, lam: vals.length - mu, vals };
  }
  const lcm = (a, b) => (a / gcdN(a, b)) * b;

  /* A rule with a minus sign can dip below 0, and below 0 the last digit is not the remainder. So find a step after which the sign can never change again.
     The rule is written as a sum of  P(n) * b^n  (P a polynomial with whole coefficients, b a whole number of 1 or more). With B the largest base, C the next one, Q the sum
     of all the other |P|, the B part wins at every n >= T once  B^T > Q(T) * C^T  and  B * T^g >= C * (T+1)^g  (g = degree of Q): the second line keeps the first one true
     for T+1, T+2, ... And |P_B(n)| >= 1 there, because no root is larger than 1 + largest / leading coefficient (Cauchy), nor than 2k when k^(d-i) >= |a_i / a_d| for every i (Lagrange, Knuth). Every test is done in exact whole numbers. */
  const WIDE = 1n << 2000n, wide = (q) => q > WIDE || q < -WIDE;
  function spread(e, v) {                                  // Map base -> coefficients of v^0, v^1, ...; null when the rule is not of this kind
    const add = (A, B2, s) => { const R = new Map([...A].map(([b, c]) => [b, [...c]])); for (const [b, c] of B2) { const r = R.get(b) || []; c.forEach((q, i) => { r[i] = (r[i] || 0n) + s * q; }); R.set(b, r); } return trim(R); };
    const trim = (M) => { for (const [b, c] of M) { while (c.length && c[c.length - 1] === 0n) c.pop(); if (!c.length) M.delete(b); } return M; };
    const mul = (A, B2) => { let R = new Map(); for (const [b, c] of A) for (const [k, d] of B2) { const r = new Array(c.length + d.length - 1).fill(0n); c.forEach((x, i) => d.forEach((y, j) => { r[i + j] += x * y; })); R = add(R, new Map([[b * k, r]]), 1n); } return R.size > 12 || [...R.keys()].some(wide) || [...R.values()].some((c) => c.length > 65 || c.some(wide)) ? null : R; };
    if (e.t === 'num') return wide(e.v) ? null : trim(new Map([[1n, [e.v]]]));
    if (e.t === 'var') return e.v === v ? new Map([[1n, [0n, 1n]]]) : null;
    const a = e.a && spread(e.a, v); if (!a) return null;
    if (e.t === 'neg') return add(new Map(), a, -1n);
    const b = spread(e.b, v); if (!b) return null;
    if (e.op === '+' || e.op === '-') return add(a, b, e.op === '+' ? 1n : -1n);
    if (e.op === '*') return mul(a, b);
    if (e.op !== '^' || [...b.keys()].some((k) => k !== 1n)) return null;
    const x = b.get(1n) || [];
    if (x.length <= 1) { const k = x[0] || 0n; if (k < 0n || k > 64n) return null; let R = new Map([[1n, [1n]]]); for (let i = 0n; i < k && R; i += 1n) R = mul(R, a); return R; }
    if (x.length > 2 || x[0] < 0n || x[1] < 0n || x[0] > 64n || x[1] > 64n || a.size !== 1 || !a.has(1n) || a.get(1n).length !== 1) return null;       // only number^(a*n + c)
    const base = a.get(1n)[0]; return base < 1n || base > 1000000n ? null : new Map([[base ** x[1], [base ** x[0]]]]);
  }
  const mag = (q) => (q < 0n ? -q : q), rootsBelow = (c) => { const top = mag(c[c.length - 1]); let m = 0n; for (let i = 0; i < c.length - 1; i += 1) if (mag(c[i]) > m) m = mag(c[i]); let k = 1n; const deg = c.length - 1; while (c.some((q, i) => i < deg && k ** BigInt(deg - i) * top < mag(q))) k *= 2n; return c.length === 1 ? 0n : m / top + 2n < 2n * k + 1n ? m / top + 2n : 2n * k + 1n; };
  const at = (c, n) => c.reduceRight((s, q) => s * n + q, 0n);
  function settles(e) {                                    // { T, sign }: from step T on the sign is fixed
    const m = spread(e, 'n'); if (!m) return null; if (!m.size) return { T: 0, sign: 1 };
    const bases = [...m.keys()].sort((p, q) => (p < q ? 1 : -1)), B1 = bases[0], P = m.get(B1), sign = P[P.length - 1] < 0n ? -1 : 1; let T = rootsBelow(P);
    if (bases.length > 1) {
      const C1 = bases[1], Q = []; for (const b of bases.slice(1)) m.get(b).forEach((q, i) => { Q[i] = (Q[i] || 0n) + mag(q); }); const g = BigInt(Q.length - 1); if (T < 1n) T = 1n;
      const bits = BigInt(B1.toString(2).length), stop = BigInt(BITS) / bits < 2048n ? BigInt(BITS) / bits : 2048n;      // later than this the exact numbers are too long to use anyway
      while (T <= stop && !(B1 * T ** g >= C1 * (T + 1n) ** g && B1 ** T > at(Q, T) * C1 ** T)) T += 1n;
      if (T > stop) return null;
    }
    return T > 2048n ? null : { T: Number(T), sign };
  }
  // the same for a rule that feeds on its last number: once x is past every root of f(x) - x, and f(x) - x is not negative there, the numbers never come down again
  function climbs(e, start, step) {
    const m = spread(e, 'x'); if (!m || [...m.keys()].some((b) => b !== 1n)) return null;
    const c = [...(m.get(1n) || [])]; while (c.length < 2) c.push(0n); c[1] -= 1n; while (c.length && c[c.length - 1] === 0n) c.pop();
    if (c.length && c[c.length - 1] < 0n) return null; const floor = c.length ? rootsBelow(c) : 0n; let x = start;
    for (let i = 0; i < 64; i += 1) { if (x >= floor) return { T: i, sign: 1 }; try { x = BigInt(step(x)); } catch (err) { return null; } }
    return null;
  }

  // decide the route once, and write down why the residue route is allowed
  function residuePlan(ast, starts, n0) {
    let e = ast, M = null, d = 1n;
    if (e.t === 'bin' && e.op === '%' && e.b.t === 'num') { M = e.b.v; if (M <= 0n) fail('The number after % has to be 1 or more.'); e = e.a; }
    if (e.t === 'bin' && e.op === '/' && e.b.t === 'num' && e.b.v > 0n) { d = e.b.v; e = e.a; }
    if (!isRing(e)) return null;
    const u = uses(ast), feeds = u.x || u.p;
    if (M === null && d !== 1n && feeds) return null;                                         // x is known only by its last digit, not enough to divide
    let early = 0;                                                                            // the first terms, read from the exact numbers because they may be below 0
    if (M === null && (hasMinus(e) || (feeds && starts.some((s) => s < 0n)))) {
      const fn = build(e, true), s = !feeds ? settles(e) : u.x && !u.n && !u.p ? climbs(e, starts[0], (x) => fn({ x, p: 0n, n: 0n })) : null; if (!s) return null;
      if (s.sign < 0) e = { t: 'neg', a: e }; early = feeds ? s.T : Math.max(0, s.T - n0);
    }
    const W = d * (M === null ? 10n : M);
    if (W > (1n << 60n)) return null;
    const o = ops(W), clocks = [], f = buildRing(e, o, clocks);
    // the clock: how the step number n enters. Outside powers it matters only mod W; in a power it matters mod the power's own cycle.
    let P = 1, from = early, clocked = true, outside = false;
    (function look(k) { if (k.t === 'var' && k.v === 'n') outside = true; else if (k.t === 'bin' && k.op === '^' && k.b.t !== 'num') look(k.a); else for (const q of ['a', 'b']) if (k[q]) look(k[q]); })(e);
    if (outside) { if (W > 4194304n) clocked = false; else P = lcm(P, Number(W)); }
    for (const c of clocks) {
      if (!c.table) { clocked = false; break; }
      P = lcm(P, c.table.lam);
      let i = 0; try { while (i < 64 && c.ex({ n: BigInt(n0 + i) }) < BigInt(c.table.mu)) i += 1; } catch (err) { if (err !== TOOBIG) throw err; }     // exponents have no minus sign, so once reached it stays reached; too big to write out is reached too
      if (i === 64) { clocked = false; break; }
      from = Math.max(from, i);
      if (P > 4194304) { clocked = false; break; }
    }
    return { W, M, d, o, f, P, from, clocked, early };
  }

  /* ---------- one rule, ready to run ---------- */
  // are these pieces the digits of one number? 3.14159 26535 89793: every block is as long as the decimals of the first piece, only the last may be shorter.
  // Anything else is several numbers. strict (for files): blocks of 5 or more; without it also 3.141 592 653 589
  function oneNumber(p, strict) {
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(p[0])) return false; if (p.length === 1) return true;
    const dot = p[0].indexOf('.'), L = p[1].length, after = p[0].length - dot - 1; if (dot < 0 || (L < 5 && (strict || L < 3 || p.length < 4)) || !(after === L || after === 0 || (L > 4 && p[0].length === L))) return false;
    return p.every((s, i) => !i || (/^\d+$/.test(s) && (s.length === L || (i === p.length - 1 && s.length < L))));
  }
  function make(text, startText, n0) {
    const raw = String(text).trim();
    if (/^-?\d+(?:(?:\s*[,;]\s*|\s+)-?\d+)+[\s,;]*$/.test(raw)) {      // only one way to match each gap: with two, 30 numbers and a stray word froze the page
      const items = raw.split(/[\s,;]+/).filter(Boolean);
      if (items.length > MAX_LIST) fail(`A list can have up to ${MAX_LIST.toLocaleString('en-US')} numbers.`);
      if (items.some((s) => s.length > 6000)) fail('One of the numbers has more than 6,000 digits.');
      return { kind: 'list', text: raw, items, uses: { x: false, n: false, p: false }, reads: `${items.length.toLocaleString('en-US')} numbers from your list`, starts: [], startText: '', n0: 0 };
    }
    const bits = raw.split(/\s+/), dg = bits.join('').replace('.', '');
    if (dg.length >= 8 && oneNumber(bits)) {
      if (dg.length > MAX_LIST) fail(`A number can have up to ${MAX_LIST.toLocaleString('en-US')} digits.`);
      return { kind: 'list', text: dg, digitString: true, items: [...dg], uses: { x: false, n: false, p: false }, reads: `the ${dg.length.toLocaleString('en-US')} digits of your number, one by one`, starts: [], startText: '', n0: 0 };
    }
    const ast = parse(raw), u = uses(ast), feeds = u.x || u.p;
    let starts = [];
    if (feeds) {
      const parts = String(startText === undefined || startText === null || String(startText).trim() === '' ? (u.p ? '0, 1' : '1') : startText).trim().split(/[\s,;]+/);
      if (!parts.every((s) => /^[-−]?\d{1,200}$/.test(s))) fail('The start has to be a whole number (or two, like 0, 1, when the rule uses p).');
      starts = parts.map((s) => BigInt(s.replace('−', '-')));
      if (u.p && starts.length < 2) fail('This rule uses p (the number before the last one), so it needs two start numbers, like 0, 1.');
      starts = starts.slice(0, u.p ? 2 : 1);
    }
    const from = n0 === 1 ? 1 : 0;
    return { kind: 'rule', text: raw, ast, uses: u, feeds, starts, startText: starts.join(', '), n0: from, reads: show(ast), residue: residuePlan(ast, starts, from), direct: direct(ast) };
  }

  /* ---------- running it ---------- */
  const firstTerms = (r) => r.starts.length;              // a recurrence begins with its start numbers
  // exact numbers for the first k terms, by the direct route
  function values(r, k, ms = 300) {
    if (r.kind === 'list') return { list: r.items.slice(0, k), stop: r.items.length <= k ? 'end' : '' };
    const out = [], end = performance.now() + ms; let x = 0, p = 0; const norm = (v) => (v <= BigInt(MAXS) && v >= -BigInt(MAXS) ? Number(v) : v);
    try {
      for (let i = 0; i < k; i += 1) {
        const v = i < firstTerms(r) ? norm(r.starts[i]) : r.direct(x, p, r.n0 + i);
        out.push(v); p = x; x = v; if (out.length > 1 && performance.now() > end) return { list: out, stop: 'time' };
      }
    } catch (e) { if (e === TOOBIG) return { list: out, stop: 'long' }; if (e instanceof RuleError && out.length > 1) return { list: out, stop: e.message }; throw e; }
    return { list: out, stop: '' };
  }
  function smallest(d, mu, lam) {                         // the shortest true repeat of these digits, and the earliest place it starts
    const pf = []; let m = lam; for (let q = 2; q * q <= m; q += 1) while (m % q === 0) { if (pf[pf.length - 1] !== q) pf.push(q); m /= q; } if (m > 1) pf.push(m);
    for (const q of pf) while (lam % q === 0) { const c = lam / q; let ok = true; for (let i = mu; i + c < mu + lam; i += 1) if (d[i] !== d[i + c]) { ok = false; break; } if (!ok) break; lam = c; }
    while (mu > 0 && d[mu - 1] === d[mu - 1 + lam]) mu -= 1;
    return { mu, lam };
  }
  // a resumable run: advance(ms) works for about that long; done when finished
  function run(r, want) {
    const digits = new Uint8Array(want); let i = 0, cycle = null, stop = '', done = false;
    const finish = () => { done = true; };
    if (r.kind === 'list') { const m = Math.min(want, r.items.length); for (; i < m; i += 1) digits[i] = r.items[i].charCodeAt(r.items[i].length - 1) - 48; if (m < want) stop = 'end'; finish(); }
    const q = r.residue; let x = 0, p = 0, seen = null, seenArr = null, keyOf = null;
    if (r.kind === 'rule' && q) {
      const need = (r.uses.p ? 2 : r.uses.x ? 1 : 0), wN = Number(q.W), space = q.P * wN ** need;
      if (q.clocked && space < MAXS) {
        const num = q.W <= 67108864n ? (v) => v : Number;
        keyOf = (n) => { const ph = q.P > 1 ? n % q.P : 0; return ph + q.P * (need ? num(x) + (need > 1 ? wN * num(p) : 0) : 0); };
        if (space <= 4194304) seenArr = new Int32Array(space).fill(-1); else seen = new Map();
      }
    } else if (r.kind === 'rule' && !r.uses.n) { keyOf = () => (r.uses.p ? (typeof x === 'number' && typeof p === 'number' ? `${x},${p}` : null) : r.uses.x ? (typeof x === 'number' ? x : null) : 0); seen = new Map(); }
    const first = r.kind === 'rule' ? firstTerms(r) : 0;
    const env = { x: 0, p: 0, n: 0, N: 0n }; let exact = 0;
    function found(at) {
      const s = smallest(digits, at, i - at);
      cycle = { mu: s.mu, lam: s.lam };
      for (let j = i; j < want; j += 1) digits[j] = digits[j - s.lam];
      i = want; finish();
    }
    function advance(ms) {
      if (done) return true;
      const end = performance.now() + ms; let seenAt = end - ms, stride = 1;                  // looks at the clock after 1, 2, 4 ... terms while they are fast, after every term when they are slow
      try {
        for (;;) {
          for (let k = 0; k < stride; k += 1) {
            if (i >= want && !(keyOf && i < want + 1)) { finish(); return true; }
            const n = r.n0 + i;
            if (i >= first && keyOf && (!q || i >= Math.max(q.from, 0))) {
              const key = keyOf(n);
              if (key !== null) {
                const was = seenArr ? seenArr[key] : seen.has(key) ? seen.get(key) : -1;
                if (was >= 0) { found(was); return true; }
                if (seenArr) seenArr[key] = i; else if (seen.size < 1200000) seen.set(key, i);
              }
            }
            if (i >= want) { finish(); return true; }
            let v;
            if (q) {
              if (i < first) { v = q.o.of(r.starts[i]); digits[i] = lastDigit(r.starts[i]); if (q.early) exact = r.starts[i]; }
              else {
                env.x = x; env.p = p; if (r.uses.n) { env.n = q.o.of(BigInt(n)); env.N = BigInt(n); }
                let w = q.f(env);
                if (q.d !== 1n) { const z = BigInt(w); if (z % q.d !== 0n) fail(`Step ${i + 1} is not a whole number: it does not divide by ${q.d}. Use // to round down.`); w = q.W <= 67108864n ? Number(z / q.d) : z / q.d; }
                v = w; digits[i] = Number(typeof w === 'bigint' ? w % 10n : w % 10);
                if (i < q.early) { exact = r.direct(exact, 0, n); digits[i] = lastDigit(exact); }
              }
            } else {
              if (i < first) { const s = r.starts[i]; v = s <= BigInt(MAXS) && s >= -BigInt(MAXS) ? Number(s) : s; } else v = r.direct(x, p, n);
              digits[i] = lastDigit(v);
            }
            p = x; x = v; i += 1;
          }
          const t = performance.now(); if (t > end) return false; stride = t - seenAt < 1 ? Math.min(2048, stride * 2) : 1; seenAt = t;
        }
      } catch (e) {
        if (e === TOOBIG) stop = 'long'; else if (e instanceof RuleError) { if (i < 2) throw e; stop = e.message; } else throw e;
        finish(); return true;
      }
    }
    return { advance, cut() { if (!done) { stop = 'time'; finish(); } }, get done() { return done; }, result: () => ({ digits: digits.subarray(0, i), count: i, cycle, stop, route: r.kind === 'list' ? 'list' : q ? 'residue' : 'direct', proved: !!cycle }) };
  }
  function runNow(r, want, ms = 4000) { const j = run(r, want); if (!j.advance(ms)) j.cut(); return j.result(); }
  // both routes, compared term by term
  function agree(r, k = 60) {
    const v = values(r, k), d = runNow(r, v.list.length);
    for (let i = 0; i < Math.min(v.list.length, d.count); i += 1) {
      const a = r.kind === 'list' ? v.list[i].charCodeAt(v.list[i].length - 1) - 48 : lastDigit(v.list[i]);
      if (a !== d.digits[i]) return { ok: false, at: i, compared: i };
    }
    return { ok: true, compared: Math.min(v.list.length, d.count) };
  }

  const PRESETS = {
    pow2: { name: 'Powers of 2 (2ⁿ)', f: '2^n', n0: 0 },
    pow3: { name: 'Powers of 3 (3ⁿ)', f: '3^n', n0: 0 },
    pow7: { name: 'Powers of 7 (7ⁿ)', f: '7^n', n0: 0 },
    fib: { name: 'Fibonacci Sequence', f: 'x + p', s: '0, 1', n0: 0 },
    squares: { name: 'Squares (n²)', f: 'n^2', n0: 1 },
    mult7: { name: 'Multiples of 7', f: '7*n', n0: 1 },
    mult9: { name: 'Multiples of 9', f: '9*n', n0: 1 },
    tri: { name: 'Triangle numbers 1, 3, 6, 10…', f: 'n*(n+1)/2', n0: 1 },
    primes: { name: 'Prime numbers, last digit', f: 'prime(n)', n0: 1 },
    ismask: { name: 'Where the primes are (1 = prime)', f: 'isprime(n)', n0: 1 },
    collatz: { name: 'Collatz steps from 27', f: 'x % 2 == 0 ? x / 2 : 3*x + 1', s: '27', n0: 0 },
    custom: { name: 'Your own formula', f: '3*x + 1', s: '1', n0: 0 },
  };

  CM.module({
    id: 'math.rule', rack: 'math', name: 'Formula engine', icon: '∑', locked: true,
    what: 'Reads any whole-number rule or pasted list, works out exact last digits, and proves when they repeat forever.',
    how: ['Type a rule in the formula bar: 3^n, n^2, x^2 + 1, x + p, or x % 2 == 0 ? x/2 : 3x + 1.',
      'x is the last number, p is the one before it, n is the step.',
      'You can also paste a list like 1, 4, 9, 16 or a long number like the digits of pi.',
      '"Proved" means the page found the exact same situation twice, so the digits must repeat forever. "Measured" means it only looked at the terms it has.'],
    health: () => {
      const want = { pow2: [1, 4], pow3: [0, 4], pow7: [0, 4], fib: [0, 60], squares: [0, 10], mult7: [0, 10], mult9: [0, 10], tri: [0, 20] };
      for (const [k, [mu, lam]] of Object.entries(want)) {
        const q = PRESETS[k], r = make(q.f, q.s, q.n0), d = runNow(r, 400), a = agree(r);
        if (!d.cycle || d.cycle.mu !== mu || d.cycle.lam !== lam) return { ok: false, msg: `${q.f} should repeat every ${lam}` };
        if (!a.ok) return { ok: false, msg: `the two routes disagree on ${q.f} at term ${a.at + 1}` };
      }
      return { ok: true, msg: 'eight known cycles proved again, both routes agree' };
    },
  });
  return { make, oneNumber, run, runNow, values, agree, parse, uses, show, lastDigit, isPrime, nthPrime, PRESETS, RuleError, MAX_LIST };
})();
