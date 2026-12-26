/* 10-palette.js -- five palettes, and the arithmetic behind a sixth that people make themselves (62-mycolors.js). "Even light" is built here from a formula (OKLCH): ten hues around one circle, every digit with the same lightness and the
   same strength of colour, so no digit shouts. Last digits live on a circle too (9 is next to 0), so close hue = close digit.
   The two colour-blind palettes cannot use equal lightness: with red-green or blue-yellow blindness only ONE hue direction is left, not enough room for ten
   digits. They use two hues and five clear steps of lightness, on purpose. */
CM.palette = (() => {
  'use strict';
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const gam = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
  function oklch(L, C, h) {                                        // -> linear sRGB
    const a = C * Math.cos((h * Math.PI) / 180), b = C * Math.sin((h * Math.PI) / 180);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  }
  function oklab([r, g, b]) {                                      // linear sRGB -> OKLab
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  }
  const inside = (c) => c.every((v) => v >= -1e-4 && v <= 1.0001);
  const hex = (c) => '#' + c.map((v) => Math.round(gam(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, '0')).join('');
  const unhex = (h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));
  const lum = (h) => { const [r, g, b] = unhex(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ink = (h) => { const y = lum(h); return (y + 0.05) / 0.0545 >= 1.05 / (y + 0.05) ? '#0b101b' : '#ffffff'; };   // whichever reads better
  const glow = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const swatch = (h, a = 0.5) => ({ bg: h, text: ink(h), glow: glow(h, a) });

  // ten hues around the circle, all with the same lightness and the same strength. start is the hue of digit 0, each next digit is 36 degrees further
  const HUE = 20;
  function ring(start) {
    const L = 0.76, hues = [...Array(10).keys()].map((d) => (d * 36 + start) % 360);
    let lo = 0, hi = 0.3; for (let i = 0; i < 30; i += 1) { const c = (lo + hi) / 2; if (hues.every((h) => inside(oklch(L, c, h)))) lo = c; else hi = c; }
    return hues.map((h) => swatch(hex(oklch(L, lo, h))));
  }
  function twoHue(cool, warm) {                                    // even digits cool, odd digits warm, darker to lighter as the digit grows
    const strongest = (L, h) => { let lo = 0, hi = 0.3; for (let i = 0; i < 30; i += 1) { const c = (lo + hi) / 2; if (inside(oklch(L, c, h))) lo = c; else hi = c; } return lo; };
    return [...Array(10).keys()].map((d) => { const L = 0.4 + (d >> 1) * 0.13, h = d % 2 ? warm : cool; return swatch(hex(oklch(L, Math.min(strongest(L, h), 0.17), h))); });
  }
  const named = (rows) => rows.map(([bg, , g]) => ({ bg, text: ink(bg), glow: g }));           // the original colors; the digit on top is black or white, whichever reads better
  const PALETTES = {
    even: { name: 'Even light', tip: 'Every digit has the same brightness and color strength, so a pattern you see comes from the math', colors: ring(HUE) },
    wheel: { name: 'Distinct wheel', tip: 'The original ten colors. Easy to tell apart, but some are brighter than others', colors: named([
      ['#334155', '#f8fafc', 'rgba(148,163,184,0.45)'], ['#ef4444', '#ffffff', 'rgba(239,68,68,0.55)'], ['#f97316', '#ffffff', 'rgba(249,115,22,0.55)'], ['#eab308', '#0b101b', 'rgba(234,179,8,0.55)'],
      ['#22c55e', '#0b101b', 'rgba(34,197,94,0.55)'], ['#14b8a6', '#0b101b', 'rgba(20,184,166,0.55)'], ['#0ea5e9', '#ffffff', 'rgba(14,165,233,0.55)'], ['#6366f1', '#ffffff', 'rgba(99,102,241,0.55)'],
      ['#a855f7', '#ffffff', 'rgba(168,85,247,0.55)'], ['#ec4899', '#ffffff', 'rgba(236,72,153,0.55)']]) },
    parity: { name: 'Parity & complement', tip: 'Odd digits warm, even digits cool', colors: named([
      ['#1e293b', '#94a3b8', 'rgba(100,116,139,0.4)'], ['#dc2626', '#ffffff', 'rgba(220,38,38,0.55)'], ['#0284c7', '#ffffff', 'rgba(2,132,199,0.55)'], ['#ea580c', '#ffffff', 'rgba(234,88,12,0.55)'],
      ['#0d9488', '#ffffff', 'rgba(13,148,136,0.55)'], ['#fef08a', '#0b101b', 'rgba(254,240,138,0.75)'], ['#16a34a', '#ffffff', 'rgba(22,163,74,0.55)'], ['#f59e0b', '#0b101b', 'rgba(245,158,11,0.55)'],
      ['#38bdf8', '#0b101b', 'rgba(56,189,248,0.55)'], ['#f43f5e', '#ffffff', 'rgba(244,63,94,0.55)']]) },
    redgreen: { name: 'Red-green safe', tip: 'For red-green color blindness: blue for even, yellow for odd, five steps of brightness', colors: twoHue(255, 85) },
    blueyellow: { name: 'Blue-yellow safe', tip: 'For blue-yellow color blindness: teal for even, red for odd, five steps of brightness', colors: twoHue(195, 15) },
  };
  // the colors a person made. State objects are replaced, never changed in place, so comparing them is enough to know if the ten have to be made again
  let made = null, from = [];
  function mine() { const s = CM.state, own = s.myMode === 'each' && s.myPicks, k = own ? [own] : [s.myHue, 'wheel']; if (!made || k.length !== from.length || k[0] !== from[0]) { from = k; made = own ? own.map((h) => swatch(h)) : ring(s.myHue); } return made; }
  PALETTES.mine = { name: 'My colors', tip: 'Your own ten colors: turn the whole wheel, or choose each one', get colors() { return mine(); } };
  const IDS = Object.keys(PALETTES);                                                             // only ever add at the end: share codes hold the place in this list
  const stamp = () => (CM.state.palette === 'mine' ? mine().map((c) => c.bg).join() : CM.state.palette);      // changes whenever the colors on the page change
  // a digit color used for writing on the dark page: mixed with white, but only as far as it takes to read it (contrast 4.5)
  function pen(d) { const c = unhex(style(d).bg), page = lum('#0b101b') + 0.05; for (let t = 0; ; t += 0.02) { const h = hex(c.map((v) => v + (1 - v) * t)); if (t >= 1 || (lum(h) + 0.05) / page >= 4.5) return h; } }
  const style = (d) => PALETTES[CM.state.palette].colors[((d % 10) + 10) % 10];

  // how a colour looks with each kind of colour blindness (Machado, Oliveira and Fernandes 2009, full strength), and how far apart two digits then are
  const SEE = {
    'red-blind': [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
    'green-blind': [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
    'blue-blind': [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
  };
  const through = (m, [r, g, b]) => [0, 3, 6].map((i) => Math.min(1, Math.max(0, m[i] * r + m[i + 1] * g + m[i + 2] * b)));
  function closest(id, kind) {
    const labs = PALETTES[id].colors.map((c) => oklab(kind ? through(SEE[kind], unhex(c.bg)) : unhex(c.bg)));
    let best = 9; for (let i = 0; i < 10; i += 1) for (let j = 0; j < i; j += 1) best = Math.min(best, Math.hypot(labs[i][0] - labs[j][0], labs[i][1] - labs[j][1], labs[i][2] - labs[j][2]));
    return best;
  }
  // pairs of digits that are hard to tell apart for these eyes ('' = no color blindness), the closest first. In the five palettes above no two are nearer than 0.074
  const NEAR = 0.06, EYES = { '': [''], 'red-green': ['red-blind', 'green-blind'], 'blue-yellow': ['blue-blind'] }, seen = (c, kind) => oklab(kind ? through(SEE[kind], c) : c), gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  function alike(colors, eyes = '', near = NEAR) {
    const labs = EYES[eyes].map((k) => colors.map((h) => seen(unhex(h), k))), out = []; for (let i = 0; i < 10; i += 1) for (let j = i + 1; j < 10; j += 1) { const d = Math.min(...labs.map((l) => gap(l[i], l[j]))); if (d < near) out.push([i, j, d]); }
    return out.sort((a, b) => a[2] - b[2]);
  }
  // the same ten hues, only lighter or darker, until every pair can be told apart by all four kinds of eyes. Brightness is what color-blind eyes keep.
  // Each digit in turn takes the level that hurts least: too close to another digit costs most, moving away from the chosen color, or losing some of its strength, costs a little.
  // Returns ten colors, or null if no arrangement was found; what it returns has passed the same check the page shows. pale: some of the color had to go
  function safe(colors) {
    const kinds = ['', ...Object.keys(SEE)], want = colors.map((h) => { const [L, a, b] = oklab(unhex(h)); return { L, C: Math.hypot(a, b), h: (Math.atan2(b, a) * 180) / Math.PI }; });
    const strongest = (L, C, h) => { if (inside(oklch(L, C, h))) return C; let lo = 0, hi = C; for (let i = 0; i < 16; i += 1) { const c = (lo + hi) / 2; if (inside(oklch(L, c, h))) lo = c; else hi = c; } return lo; };
    // every shade a digit may take: its own color, and its hue at each step of light, at these shares of its strength
    const shades = (shares, top) => want.map((w, d) => [{ hex: colors[d], move: 0 }, ...shares.flatMap((q) => [...Array(Math.round((top - 0.36) / 0.02) + 1).keys()].map((k) => { const L = 0.36 + k * 0.02, C = strongest(L, w.C * q, w.h); return { hex: hex(oklch(L, C, w.h)), move: Math.abs(L - w.L) + 2 * (w.C - C) }; }))].filter((o) => !lost(Array(10).fill(o.hex)).length).map((o) => ({ ...o, labs: kinds.map((k) => seen(unhex(o.hex), k)) })));
    const apart = (a, b, enough) => { let m = 9; for (let k = 0; k < kinds.length; k += 1) { m = Math.min(m, gap(a.labs[k], b.labs[k])); if (m === 0) break; } return Math.min(m, enough); };
    const fine = (ten) => Object.keys(EYES).every((e) => !alike(ten, e).length) && !lost(ten).length;
    let seed = 7; const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; }, strong = shades([1], 0.92);
    // first with full strength, wide apart. If that cannot be done, closer together. Last, a longer try that may also use softer shades of the same hue
    for (const [goal, rounds, all] of [[0.085, 14, strong], [0.075, 14, strong], [0.065, 14, strong], [0.063, 40, null]]) {
      let best = null, cost = Infinity; const pool = all || shades([1, 0.6, 0.3], 0.96);
      for (let round = 0; round < rounds && !(!all && best); round += 1) {
        const now = pool.map((o) => (round ? o[rnd(o.length)] : o[0]));
        for (let sweep = 0, moved = true; moved && sweep < 25; sweep += 1) { moved = false; for (let d = 0; d < 10; d += 1) { let low = Infinity, pick = null; for (const o of pool[d]) { let c = o.move * 0.05; for (let j = 0; j < 10 && c < low; j += 1) if (j !== d) { const s = goal - apart(o, now[j], goal); if (s > 0) c += 1 + s * 20; } if (c < low) { low = c; pick = o; } } if (pick !== now[d]) { now[d] = pick; moved = true; } } }
        const c = now.reduce((s, o) => s + o.move, 0); if (c < cost && now.every((a, i) => now.every((b, j) => j <= i || apart(a, b, 9) >= goal))) { cost = c; best = now.map((o) => o.hex); }
      }
      if (best && fine(best)) return best;
    }
    // colors too much alike to begin with (ten reds): ten even steps from dark to light, in the order they had, with as much of the color as the steps allow. With no color left it is ten grays, and those always pass
    const rank = [...Array(10).keys()].sort((a, b) => want[a].L - want[b].L || a - b);
    for (const part of [1, 0.8, 0.6, 0.4, 0.2, 0.1, 0]) { const ten = want.map((w, d) => { const L = 0.36 + rank.indexOf(d) * 0.0675; return hex(oklch(L, strongest(L, w.C * part, w.h), w.h)); }); if (fine(ten)) { ten.pale = part < 1; return ten; } }
    return null;
  }
  const lost = (colors) => { const page = lum('#0b101b') + 0.05; return [...Array(10).keys()].filter((d) => (lum(colors[d]) + 0.05) / page < 1.25); };      // digits that sink into the dark page
  function spread(id) { const Ls = PALETTES[id].colors.map((c) => oklab(unhex(c.bg))[0]); return Math.max(...Ls) - Math.min(...Ls); }

  CM.module({
    id: 'sense.palette', rack: 'sense', name: 'Palettes', icon: '◐', locked: true,
    what: 'Five ready palettes: one with even brightness (the default), the two originals, and two for color blindness.',
    how: ['Pick a palette at the top right. It changes every tab at once.',
      'Even light gives each digit the same brightness. The two color-blind palettes use brightness on purpose, because ten hues do not fit in the colors that are left.'],
    health: () => {
      const s = spread('even'); if (s > 0.006) return { ok: false, msg: `even light is off by ${s.toFixed(3)} in brightness` };
      const need = [['redgreen', 'red-blind'], ['redgreen', 'green-blind'], ['blueyellow', 'blue-blind']];
      for (const [p, k] of need) { const c = closest(p, k); if (c < 0.07) return { ok: false, msg: `${p}: two digits are only ${c.toFixed(3)} apart when ${k}` }; }
      return { ok: true, msg: `brightness is even to ${s.toFixed(4)}; the color-blind palettes keep all ten digits apart in simulation` };
    },
  });
  return { PALETTES, IDS, HUE, ring, stamp, alike, safe, lost, style, pen, unhex, gam, lin, closest, spread, SEE };
})();

// With every digit equally bright, a picture that is nearly all zeros is one flat block. "Dark zeros" lets the rest stand out. By itself it is on for the pyramid, the wave grid, the prime map, and a spiral that is mostly zeros.
CM.zeroDark = () => { const s = CM.state; return s.darkZero === 1 || (s.darkZero === 0 && (s.tab === 'pascal' || s.tab === 'ca2d' || (s.tab === 'spiral' && CM.spiral.mostlyZeros) || (s.tab === 'satellite' && s.satSource === 1) || (s.preset === 'ismask' && (s.tab === 'sequence' || (s.tab === 'satellite' && s.satSource === 0))))); };
CM.dimmed = (d) => (CM.state.filterDigit !== null ? CM.state.filterDigit !== d : d === 0 && CM.zeroDark());
