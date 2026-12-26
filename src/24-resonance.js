/* 24-resonance.js -- finds the magic line lengths. For every width L it counts how often a digit equals the digit straight above it
   (whole-number counting, no rounding), then asks how far that is above plain luck:
     lock(L) = (matches - luck) / (1 - luck)      1 = every column is one solid colour, 0 = no better than chance, below 0 = worse than chance */
CM.resonance = (() => {
  'use strict';
  function spectrum(d, maxLag) {
    const n = d.length, L = Math.min(maxLag, Math.floor(n / 2)), count = new Float64Array(10);
    for (let i = 0; i < n; i += 1) count[d[i]] += 1;
    let luck = 0; for (let k = 0; k < 10; k += 1) luck += (count[k] / n) ** 2;
    const lock = new Float64Array(L + 1), match = new Int32Array(L + 1);
    for (let g = 1; g <= L; g += 1) {
      let m = 0; for (let i = n - g - 1; i >= 0; i -= 1) if (d[i] === d[i + g]) m += 1;
      match[g] = m; lock[g] = luck >= 1 ? 1 : (m / (n - g) - luck) / (1 - luck);
    }
    const noise = luck >= 1 ? 0 : Math.sqrt(luck / ((1 - luck) * (n - L)));
    return { n, L, luck, lock, match, noise, same: luck >= 1 };
  }
  // spikes worth clicking: clearly above noise, a local top, and not just a multiple of a shorter one that is as good
  function spikes(s, most = 6) {
    if (s.same || s.L < 2) return [];
    const floor = Math.max(0.04, 5 * s.noise), slack = 3 * s.noise + 1e-9, got = [];
    const tops = [];
    for (let g = 2; g <= s.L; g += 1) if (s.lock[g] >= floor && s.lock[g] >= s.lock[g - 1] && (g === s.L || s.lock[g] >= s.lock[g + 1])) tops.push(g);
    for (const g of tops) if (!got.some((h) => g % h === 0 && s.lock[g] <= s.lock[h] + slack)) got.push(g);
    return got.sort((a, b) => (Math.abs(s.lock[a] - s.lock[b]) <= slack ? a - b : s.lock[b] - s.lock[a])).slice(0, most).map((g) => ({ lag: g, lock: s.lock[g], match: s.match[g], of: s.n - g, solid: s.match[g] === s.n - g }));
  }

  CM.module({
    id: 'math.resonance', rack: 'math', name: 'Resonance meter', icon: '⌁', locked: true, deps: ['math.rule'],
    what: 'Counts, for every line length, how often a digit matches the one above it, and marks the lengths that beat luck.',
    how: ['A tall spike means that line length makes stripes. 100% means every column is one solid color.'],
    health: () => {
      const R = CM.rule, one = (f, s, n0) => spikes(spectrum(R.runNow(R.make(f, s, n0), 2048).digits, 256))[0];
      const a = one('3^n', '', 0), b = one('x + p', '0, 1', 0);
      return { ok: !!a && a.lag === 4 && a.lock > 0.999 && !!b && b.lag === 60, msg: 'finds 4 for powers of 3 and 60 for Fibonacci' };
    },
  });
  return { spectrum, spikes };
})();
