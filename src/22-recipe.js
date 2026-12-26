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
  return { from, at, nibbles, plan, pascal, packedBytes, MILLION, MAXCELLS };
})();
