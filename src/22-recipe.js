/* 22-recipe.js -- keep the recipe, not the picture.
   From the lab's Memory Lab line (V4 periodic recipes, Vision V13 "answer without unpacking"): when the digits provably repeat,
   a million cells are stored as the few digits that repeat, and any cell is read straight from them.
   The sum pyramid needs no storage at all: C(row, column) mod M comes from the digits of row and column
   (Lucas 1878 for primes, Granville 1997 for prime powers, joined by remainders for 6 and 10), so row 2,000,000,000 costs the same as row 20. */
CM.recipe = (() => {
  'use strict';
  const MILLION = 1048576, MAXCELLS = 4294967295;
  const packedBytes = (n) => Math.ceil((Math.floor(n / 3) * 10 + [0, 4, 7][n % 3]) / 8);       // three digits in ten bits

  function from(result) {
    const d = result.digits;
    if (result.cycle) {
      const { mu, lam } = result.cycle;
      if (mu + lam <= d.length) return { kind: 'cycle', mu, lam, store: d.slice(0, mu + lam), total: MAXCELLS, bytes: packedBytes(mu + lam) };
    }
    return { kind: 'list', mu: d.length, lam: 0, store: d, total: d.length, bytes: packedBytes(d.length) };
  }
  const at = (r, i) => (i < r.mu ? r.store[i] : r.lam ? r.store[r.mu + ((i - r.mu) % r.lam)] : -1);
  function nibbles(store) {                                                                     // eight digits per 32-bit word, for the graphics chip
    const w = new Uint32Array(Math.max(1, Math.ceil(store.length / 8)));
    for (let i = 0; i < store.length; i += 1) w[i >> 3] |= store[i] << ((i & 7) * 4);
    return w;
  }

  // M = product of at most two prime powers for M = 2..10
  const PARTS = { 2: [[2, 1]], 3: [[3, 1]], 4: [[2, 2]], 5: [[5, 1]], 6: [[2, 1], [3, 1]], 7: [[7, 1]], 8: [[2, 3]], 9: [[3, 2]], 10: [[2, 1], [5, 1]] };
  const plans = {};
  function plan(M) {
    if (plans[M]) return plans[M];
    const parts = PARTS[M].map(([p, q]) => {
      const P = p ** q, F = [1 % P], I = [];
      for (let k = 1; k < P; k += 1) F.push(k % p === 0 ? F[k - 1] : (F[k - 1] * k) % P);       // k! without its multiples of p
      for (let k = 0; k < P; k += 1) { let v = 1; while ((F[k] * v) % P !== 1 % P) v += 1; I.push(v % P); }
      let join = M / P; while (join % P !== 1 % P) join += M / P;                                // 1 mod this part, 0 mod the other
      return { p, q, P, F, I, join: join % M };
    });
    plans[M] = { M, parts };
    return plans[M];
  }
  function part(n, k, c) {
    let a = k, b = n - k, m = n, carry = 0, e = 0, top = 0, j = 0, v = 1 % c.P;
    while (m > 0) {
      carry = (a % c.p) + (b % c.p) + carry >= c.p ? 1 : 0;
      e += carry; if (e >= c.q) return 0;
      if (j >= c.q - 1) top += carry;
      v = (((v * c.F[m % c.P]) % c.P) * ((c.I[a % c.P] * c.I[b % c.P]) % c.P)) % c.P;
      m = Math.floor(m / c.p); a = Math.floor(a / c.p); b = Math.floor(b / c.p); j += 1;
    }
    for (let i = 0; i < e; i += 1) v = (v * c.p) % c.P;
    return top % 2 && !(c.p === 2 && c.q >= 3) ? (c.P - v) % c.P : v;
  }
  /* Whole blocks at once, for looking from very far away. Cut the pyramid into blocks of p^J rows by p^J places. Cell (N p^J + n, K p^J + k) is a product of two
     things: one that only the block (N, K) decides, and one that only the place inside the block decides. (For prime powers the last q - 1 digits of N and K and
     the borrow from the lower digits link the two.) So one small table tells what is inside every block, however big: how often each remainder occurs. */
  const units = (c) => c.U || (c.U = [...Array(c.P).keys()].filter((v) => v % c.p));
  // which of the q * |units| kinds of upper part this is: p^e times a unit. The last number means: all zeros
  function upper(c, n, k, borrow) {
    const U = units(c); let a = k, b = n - k - borrow, m = n, carry = borrow, e = 0, v = 1 % c.P;
    while (m > 0) {
      carry = (a % c.p) + (b % c.p) + carry >= c.p ? 1 : 0; e += carry; if (e >= c.q) return c.q * U.length;
      v = (((v * c.F[m % c.P]) % c.P) * ((c.I[a % c.P] * c.I[b % c.P]) % c.P)) % c.P; m = Math.floor(m / c.p); a = Math.floor(a / c.p); b = Math.floor(b / c.p);
    }
    if (e % 2 && !(c.p === 2 && c.q >= 3)) v = (c.P - v) % c.P;
    return e * U.length + U.indexOf(v);
  }
  // how often each kind of lower part occurs among the p^2J places: [class of the block][borrow][kind], as fractions of the block
  function lower(c, J) {
    if (!c.low) c.low = [];
    const U = units(c), f = U.length, per = c.q * f, one = c.p ** (c.q - 1), size = one * one * 2 * per;
    if (!c.low.length) { const h = new Float64Array(size); for (let k = 0; k < one * one; k += 1) h[k * 2 * per + U.indexOf(1 % c.P)] = 1; c.low.push(h); }
    while (c.low.length <= J) {
      const old = c.low[c.low.length - 1], h = new Float64Array(size), flips = c.low.length - 1 >= c.q - 1 && !(c.p === 2 && c.q >= 3);
      for (let N = 0; N < one; N += 1) for (let K = 0; K < one; K += 1) for (let out = 0; out < 2; out += 1) for (let x = 0; x < c.p; x += 1) for (let y = 0; y < c.p; y += 1) for (let inn = 0; inn < 2; inn += 1) {
        let z = x - y - inn; if ((z < 0) !== (out === 1)) continue; z += out * c.p; const B = (((N - K - out) % one) + one) % one, from = ((((N * c.p + x) % one) * one + ((K * c.p + y) % one)) * 2 + inn) * per, to = ((N * one + K) * 2 + out) * per;
        let g = (c.F[(N * c.p + x) % c.P] * ((c.I[(K * c.p + y) % c.P] * c.I[(B * c.p + z) % c.P]) % c.P)) % c.P; if (out && flips) g = (c.P - g) % c.P;
        for (let e = 0; e + out < c.q; e += 1) for (let i = 0; i < f; i += 1) { const w = old[from + e * f + i]; if (w) h[to + (e + out) * f + U.indexOf((U[i] * g) % c.P)] += w / (c.p * c.p); }
      }
      c.low.push(h);
    }
    return c.low[J];
  }
  // what stands in block (N, K) of p^J rows and places: how often each remainder 1 .. P - 1 occurs, as fractions of the block. The rest is 0, or outside the pyramid
  function block(c, J, N, K) {
    const out = new Float64Array(c.P); if (K < 0 || K > N) return out; const U = units(c), f = U.length, per = c.q * f, one = c.p ** (c.q - 1), h = lower(c, J);
    for (let bo = 0; bo < 2 && bo <= N - K; bo += 1) { const s = upper(c, N, K, bo), base = (((N % one) * one + (K % one)) * 2 + bo) * per; if (s < per) for (let i = 0; i < per; i += 1) { const e = Math.floor(s / f) + Math.floor(i / f); if (e < c.q) out[(c.p ** e * U[s % f] * U[i % f]) % c.P] += h[base + i]; } }
    return out;
  }
  function pascal(n, k, M) {
    if (k < 0 || k > n) return -1;
    let s = 0; for (const c of plan(M).parts) s += part(n, k, c) * c.join;
    return s % M;
  }

  CM.module({
    id: 'math.recipe', rack: 'math', name: 'Recipe store', icon: '◆', locked: true, deps: ['math.rule'],
    what: 'Stores the few digits that repeat instead of a million cells, and reads any cell straight from them.',
    how: ['The Satellite tab shows how small the picture is: the number of cells and the bytes that hold them.',
      'Rules that never settle, like the primes, have to be stored digit by digit. The page says so.'],
    health: () => {
      for (const M of [2, 3, 4, 5, 6, 7, 8, 9, 10]) {
        let row = [1 % M];
        for (let n = 0; n < 60; n += 1) {
          for (let k = 0; k <= n; k += 1) if (pascal(n, k, M) !== row[k]) return { ok: false, msg: `the pyramid shortcut is wrong at row ${n}, place ${k}, mod ${M}` };
          const next = [1 % M]; for (let k = 1; k <= n; k += 1) next.push((row[k - 1] + row[k]) % M); next.push(1 % M); row = next;
        }
      }
      return { ok: true, msg: 'the pyramid shortcut matches plain adding for 60 rows and every M from 2 to 10' };
    },
  });
  return { from, at, nibbles, plan, pascal, units, upper, lower, block, packedBytes, MILLION, MAXCELLS };
})();
