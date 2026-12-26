/* 50-zoom.js -- the satellite view: from 100 numbered bubbles to millions of cells, smoothly.
   The graphics chip works out every cell itself from the recipe (22-recipe.js), so there is no picture to load or scale.
   Zoomed far out, one screen pixel covers many cells. Showing just one of them would draw waves that are not in the math (moire), so each pixel is the exact
   area average of ALL the cells under it, mixed as light. What you see from far away is really there.
   You can go out until the whole picture is a speck. Where that is too many cells to visit one by one, how() picks a shortcut that gives the same average:
   whole self-similar blocks for the sum pyramid, the repeat of ten for the tables, and 12 whole lines per pixel for a sequence of 4 billion cells.
   Drawn by WebGPU; if the browser has none, by WebGL2; if it has neither, by the processor. All three run the same rule. */
CM.zoom = (() => {
  'use strict';
  const NEAR = 6, BUDGET = 24e6, MOST = [100, 24], LINES = 12;      // up to 6 cells per screen pixel side, or 24 million cells in view, every cell is visited one by one. Never more than 100 x 100 (pyramid: 24 x 24) for one pixel, or graphics drivers stutter and give up
  const { $, state } = CM;
  let canvas, over, wrap, octx, dpr = 1, W = 1, H = 1;
  let engine = null, engineName = 'not started', starting = null;
  let recipe = null, dataKey = '', dirty = true, live = false;
  const view = { x: 0, y: 0, c: 1 };                       // top-left corner in cells, and cells per screen pixel
  const goal = { x: 0, y: 0, c: 1, on: false };
  const SOURCES = ['Your sequence, wrapped', 'Sum pyramid (Pascal)', 'Times table, last digit', 'Plus table, last digit'];
  const TOTALS = [1048576, 16777216, 4294967295];
  const BG = CM.palette.unhex('#0b101b');

  /* ---------- the world: how big it is and what stands at a place ---------- */
  function world() {
    const s = state.satSource;
    if (s === 0) {
      const w = state.satWidth; let total = recipe ? Math.min(recipe.total, TOTALS[state.satCells]) : 0;
      if (total > 4294000000) total = Math.floor(total / w) * w;                   // whole lines only, so the cell number never passes 2^32
      return { kind: 0, w, total, rows: Math.ceil(total / w), x0: 0, x1: w };
    }
    if (s === 1) { const rows = [4096, 65536, 2000000000][state.satCells]; return { kind: 1, w: 0, total: 0, rows, x0: -rows / 2 - 0.5, x1: rows / 2 + 0.5 }; }
    const n = [1024, 4096, 65536][state.satCells]; return { kind: s, w: n, total: n * n, rows: n, x0: 0, x1: n };
  }
  function digitAt(w, col, row) {
    if (row < 0 || row >= w.rows) return -1;
    if (w.kind === 1) return CM.recipe.pascal(row, col, state.pascalMod);
    if (col < 0 || col >= w.w) return -1;
    if (w.kind === 0) { const i = row * w.w + col; return i < w.total ? CM.recipe.at(recipe, i) : -1; }
    return w.kind === 2 ? ((row + 1) % 10) * ((col + 1) % 10) % 10 : (row + col + 2) % 10;
  }
  // the way to average at c cells per pixel. plain: every cell. block: the pyramid in blocks of p^J cells, at least two to a pixel. both: the same for mod 6 and 10,
  // where the two primes have blocks of different sizes and are looked at apart. ten: tables repeat every ten cells. lines: whole lines, picked evenly
  function how(c, coarse) {
    const w = world(), wide = Math.max(0, Math.min(w.x1, view.x + W * view.c) - Math.max(w.x0, view.x)), high = Math.max(0, Math.min(w.rows, view.y + H * view.c) - Math.max(0, view.y));
    if (c <= NEAR) return { mode: 0 }; if (w.kind > 1) return { mode: 3 };
    if ((!coarse && c <= MOST[w.kind] && wide * high <= BUDGET) || (w.kind === 0 && c <= LINES)) return { mode: 0 }; if (!w.kind) return { mode: 4 };
    const parts = CM.recipe.plan(state.pascalMod).parts.map((p) => { const J = Math.floor(Math.log(c / (coarse ? 1 : 2)) / Math.log(p.p) + 1e-9), s = p.p ** J; return { p, J, s, lean: 0.25 + 0.25 / s, edge: (s + 1) / (2 * s), end: w.rows / s }; });
    return parts.some((q) => q.J < q.p.q - 1) ? { mode: 0 } : { mode: parts.length, parts };
  }
  // light. Far out nearly every cell of the pyramid is 0, and zeros are dark: the true average fades to black. So the cells that are lit get as much more light as
  // they get rarer, counted from 6 cells per pixel, like a longer exposure on a telescope. The page says how much
  function exposure(c) {
    const w = world(), M = state.pascalMod; if (w.kind !== 1 || c <= NEAR || !CM.dimmed(0)) return 1; const parts = CM.recipe.plan(M).parts;
    const seen = (at) => {
      const h = parts.map((p) => { const x = Math.log(at) / Math.log(p.p), J = Math.floor(x), [a, b] = [J, J + 1].map((j) => { const s = p.p ** j, o = CM.recipe.block(p, j, 0, 0); return o.map((v) => (v * 2 * s) / (s + 1)); }), t = x - J, o = a.map((v, i) => (v && b[i] ? Math.exp(Math.log(v) * (1 - t) + Math.log(b[i]) * t) : v * (1 - t) + b[i] * t)); o[0] = Math.max(0, 1 - o.reduce((s, v) => s + v, 0)); return o; });
      let lit = 0; for (let d = 0; d < M; d += 1) if (!CM.dimmed(d)) lit += h.reduce((s, q, i) => s * q[d % parts[i].P], 1); return lit;
    };
    const far = seen(c); return far > 0 ? Math.max(1, seen(NEAR) / far) : 1;
  }
  // what a graphics painter draws now. If this computer was too slow for a big picture, then while it moves every pixel is two wide and two high, and a moment after it stops it is sharp again
  let heavy = false, calm = true, restT = 0, slow = 0;
  function stir(gap = 0) {                                                                // called for every step of a movement, gap: milliseconds since the last one
    slow = gap > 45 && gap < 1500 ? slow + 1 : 0; if (slow > 1) heavy = true; if (!heavy) return;
    calm = false; clearTimeout(restT); restT = setTimeout(() => { calm = true; redraw(); }, 160);
  }
  function shot(sharp) {
    const k = !sharp && heavy && !calm && state.satSource && view.c > 3 && W * H > 5e5 ? 2 : 1, v = { x: view.x, y: view.y, c: view.c * k }; return { v, way: how(v.c, k > 1), w: Math.ceil(W / k), h: Math.ceil(H / k) };
  }
  const suit = (cv, s) => { if (cv.width !== s.w || cv.height !== s.h) { cv.width = s.w; cv.height = s.h; } };
  const shift = (w, row) => (w.kind === 1 ? row / 2 + 0.5 : 0);         // the pyramid leans half a cell per row to stand up straight
  function cellAt(px, py) {
    const w = world(), row = Math.floor(view.y + py * dpr * view.c), col = Math.floor(view.x + px * dpr * view.c + shift(w, row));
    return { w, row, col, d: digitAt(w, col, row) };
  }

  /* ---------- the shader, once in each language ---------- */
  const WAYS = ['plain', 'blocks', 'tables', 'lines'], kindOf = (mode) => [0, 1, 1, 2, 3][mode];       // one small program for each way to average: together they would take seconds to start
  const body = (g, kind = 0) => {                          // g = true for GLSL, false for WGSL; the arithmetic is written once
    const u = (n) => `${n}u`, let_ = g ? (t, n) => `${t} ${n}` : (t, n) => `var ${n}`;
    const F = (n, a, r, b) => (g ? `${r} ${n}(${a.map(([t, k]) => `${t} ${k}`).join(', ')}) {${b}}` : `fn ${n}(${a.map(([t, k]) => `${k}_: ${t === 'uint' ? 'u32' : t === 'int' ? 'i32' : t}`).join(', ')}) -> ${r === 'uint' ? 'u32' : r === 'int' ? 'i32' : r} {${a.map(([, k]) => `var ${k} = ${k}_;`).join('')}${b}}`);
    const U = 'uint', I = 'int', cu = g ? 'uint' : 'u32', ci = g ? 'int' : 'i32', cf = g ? 'float' : 'f32';
    const V2 = g ? 'vec2' : 'vec2f', V3 = g ? 'vec3' : 'vec3f';
    const sel = (no, yes, c) => (g ? `((${c}) ? (${yes}) : (${no}))` : `select(${no}, ${yes}, ${c})`);
    return [
      F('part', [[U, 'n'], [U, 'k'], [U, 'z']], U, `
        ${let_(U, 'p')} = TAB(z, ${u(9)}).x; ${let_(U, 'q')} = TAB(z, ${u(9)}).y; ${let_(U, 'P')} = TAB(z, ${u(10)}).x;
        ${let_(U, 'a')} = k; ${let_(U, 'b')} = n - k; ${let_(U, 'm')} = n; ${let_(U, 'c')} = ${u(0)}; ${let_(U, 'e')} = ${u(0)}; ${let_(U, 't')} = ${u(0)}; ${let_(U, 'v')} = ${u(1)};
        for (${let_(U, 'j')} = ${u(0)}; j < ${u(32)}; j++) {
          if (m == ${u(0)}) { break; }
          c = ${sel(u(0), u(1), '(a % p) + (b % p) + c >= p')};
          e += c; if (e >= q) { return ${u(0)}; }
          if (j + ${u(1)} >= q) { t += c; }
          v = (((v * TAB(z, m % P).x) % P) * ((TAB(z, a % P).y * TAB(z, b % P).y) % P)) % P;
          m = m / p; a = a / p; b = b / p;
        }
        for (${let_(U, 'j')} = ${u(0)}; j < e; j++) { v = (v * p) % P; }
        if ((t & ${u(1)}) == ${u(1)} && !(p == ${u(2)} && q >= ${u(3)})) { v = (P - v) % P; }
        return v;`),
      F('digit', [[I, 'col'], [I, 'row']], I, `
        if (row < 0 || row >= S.rows) { return -1; }
        ${let_(U, 'r')} = ${cu}(row);
        if (S.kind == 1) {
          if (col < 0 || col > row) { return -1; }
          ${let_(U, 's')} = part(r, ${cu}(col), ${u(0)}) * TAB(${u(0)}, ${u(10)}).y;
          if (S.parts > 1) { s += part(r, ${cu}(col), ${u(1)}) * TAB(${u(1)}, ${u(10)}).y; }
          return ${ci}(s % ${cu}(S.mod_));
        }
        if (col < 0 || col >= S.w) { return -1; }
        ${let_(U, 'k')} = ${cu}(col);
        if (S.kind == 2) { return ${ci}((((r + ${u(1)}) % ${u(10)}) * ((k + ${u(1)}) % ${u(10)})) % ${u(10)}); }
        if (S.kind == 3) { return ${ci}((r + k + ${u(2)}) % ${u(10)}); }
        ${let_(U, 'i')} = r * ${cu}(S.w) + k;
        if (i >= S.total) { return -1; }
        if (i >= S.mu) { if (S.lam == ${u(0)}) { return -1; } i = S.mu + (i - S.mu) % S.lam; }
        return ${ci}((WORD(i / ${u(8)}) >> ((i % ${u(8)}) * ${u(4)})) & ${u(15)});`),
      F('plain', [[V2, 'px']], V3, `
        ${let_('vec2', 'a')} = S.frac_ + (px - 0.5) * S.cell; ${let_('vec2', 'b')} = a + S.cell;
        ${let_('vec3', 'sum')} = ${g ? 'vec3' : 'vec3f'}(0.0); ${let_('float', 'got')} = 0.0;
        ${let_(I, 'y0')} = max(${ci}(floor(a.y)), -S.oy); ${let_(I, 'y1')} = min(${ci}(floor(b.y)), S.rows - 1 - S.oy);
        for (${let_(I, 'j')} = y0; j <= y1; j++) {
          ${let_('float', 'wy')} = min(b.y, ${cf}(j) + 1.0) - max(a.y, ${cf}(j)); if (wy <= 0.0) { continue; }
          ${let_(I, 'row')} = S.oy + j; ${let_('float', 'h')} = 0.0; ${let_(I, 'q')} = S.ox;
          if (S.kind == 1) { q += (row >> ${g ? '1' : '1u'}); h = 0.5 + ${sel('0.0', '0.5', '(row & 1) == 1')}; }
          ${let_('float', 'xa')} = a.x + h; ${let_('float', 'xb')} = b.x + h;
          ${let_(I, 'x0')} = max(${ci}(floor(xa)), -q); ${let_(I, 'x1')} = min(${ci}(floor(xb)), ${sel('S.w - 1', 'row', 'S.kind == 1')} - q);
          for (${let_(I, 'i')} = x0; i <= x1; i++) {
            ${let_('float', 'wx')} = min(xb, ${cf}(i) + 1.0) - max(xa, ${cf}(i)); if (wx <= 0.0) { continue; }
            ${let_(I, 'd')} = digit(q + i, row); ${let_('vec3', 'c')} = S.bg.rgb;
            if (d >= 0) {
              c = PAL(d).rgb;
              if (S.round_ > 0.0) {
                ${let_('vec2', 'f')} = ${g ? 'vec2' : 'vec2f'}(a.x + 0.5 * S.cell + h - ${cf}(i), a.y + 0.5 * S.cell - ${cf}(j)) - 0.5;
                ${let_('float', 'cover')} = clamp((0.43 - length(f)) / S.cell + 0.5, 0.0, 1.0);
                c = mix(c, mix(S.bg.rgb, c, cover), S.round_);
              }
            }
            sum += c * (wx * wy); got += wx * wy;
          }
        }
        ${let_('float', 'all')} = S.cell * S.cell; return (sum + S.bg.rgb * max(0.0, all - got)) / max(all, got);`),
      // the upper part of a block of the pyramid, as in CM.recipe.upper
      F('upper', [[U, 'z'], [U, 'n'], [U, 'k'], [U, 'bo']], I, `
        ${let_(U, 'p')} = TAB(z, ${u(9)}).x; ${let_(U, 'q')} = TAB(z, ${u(9)}).y; ${let_(U, 'P')} = TAB(z, ${u(10)}).x; ${let_(U, 'f')} = TAB(z, ${u(9)}).z;
        ${let_(U, 'a')} = k; ${let_(U, 'b')} = n - k - bo; ${let_(U, 'm')} = n; ${let_(U, 'c')} = bo; ${let_(U, 'e')} = ${u(0)}; ${let_(U, 'v')} = ${u(1)};
        for (${let_(U, 'j')} = ${u(0)}; j < ${u(32)}; j++) {
          if (m == ${u(0)}) { break; }
          c = ${sel(u(0), u(1), '(a % p) + (b % p) + c >= p')}; e += c; if (e >= q) { return ${ci}(q * f); }
          v = (((v * TAB(z, m % P).x) % P) * ((TAB(z, a % P).y * TAB(z, b % P).y) % P)) % P;
          m = m / p; a = a / p; b = b / p;
        }
        if ((e & ${u(1)}) == ${u(1)} && !(p == ${u(2)} && q >= ${u(3)})) { v = (P - v) % P; }
        return ${ci}(e * f + TAB(z, v).z);`),
      F('blocks', [[V2, 'px']], V3, `
        ${let_('vec3', 'sum')} = ${V3}(0.0); ${g ? 'float acc[10]; float ins[2]; float ful[2]; for (int i = 0; i < 10; i++) { acc[i] = 0.0; } ins[0] = 0.0; ins[1] = 0.0; ful[0] = 1.0; ful[1] = 1.0;' : 'var acc: array<f32, 10>; var ins: array<f32, 2>; var ful: array<f32, 2>;'}
        for (${let_(I, 'z')} = 0; z < S.parts; z++) {
          ${let_('vec4', 'A')} = S.pv[z]; ${let_('vec4', 'E')} = S.pe[z]; ${let_(I, 'ox')} = S.pi[z].x; ${let_(I, 'oy')} = S.pi[z].y; ${let_(I, 'one')} = S.pi[z].z; ${let_(I, 'none')} = S.pi[z].w; ${let_(U, 'zu')} = ${cu}(z);
          ${let_('vec2', 'a')} = A.xy + (px - 0.5) * A.z; ${let_('vec2', 'b')} = a + A.z; ful[z] = A.z * A.z; ${let_('float', 'got')} = 0.0;
          ${let_(I, 'y0')} = max(${ci}(floor(a.y)), -oy); ${let_(I, 'y1')} = min(${ci}(floor(b.y)), ${ci}(ceil(E.x)) - 1);
          for (${let_(I, 'j')} = y0; j <= y1; j++) {
            ${let_('float', 'wy')} = min(min(b.y, ${cf}(j) + 1.0), E.x) - max(a.y, ${cf}(j)); if (wy <= 0.0) { continue; }
            ${let_(I, 'row')} = oy + j; ${let_('float', 'h')} = A.w + ${sel('0.0', '0.5', '(row & 1) == 1')}; ${let_(I, 'q')} = ox + (row >> ${g ? '1' : '1u'});
            ${let_('float', 'xa')} = a.x + h; ${let_('float', 'xb')} = b.x + h; ${let_(I, 'x0')} = max(${ci}(floor(xa)), -q); ${let_(I, 'x1')} = min(${ci}(floor(xb)), row - q);
            for (${let_(I, 'i')} = x0; i <= x1; i++) {
              ${let_('float', 'wx')} = min(xb, ${cf}(i) + 1.0) - max(xa, ${cf}(i)); if (wx <= 0.0) { continue; }
              ${let_('float', 'w')} = wx * wy; ${let_(U, 'n')} = ${cu}(row); ${let_(U, 'k')} = ${cu}(q + i); ${let_(I, 's')} = upper(zu, n, k, ${u(0)}); ${let_('float', 'part_')} = ${sel('1.0', 'E.y', 'q + i == row')};
              if (S.parts == 1) {
                ${let_(I, 'base')} = ((row % one) * one + ((q + i) % one)) * 2 * (none + 1); sum += S.low[base + s].rgb * w; got += w * part_;
                if (q + i < row) { sum += S.low[base + none + 1 + upper(zu, n, k, ${u(1)})].rgb * w; }
              } else { ins[z] += w * part_; if (s < none) { acc[z * 5 + s] += w; } }
            }
          }
          if (S.parts == 1) { sum += S.bg.rgb * max(0.0, ful[0] - got); }
        }
        if (S.parts == 1) { return sum / ful[0]; }
        if (ins[0] < 0.001 * ful[0] || ins[1] < 0.001 * ful[1]) { return S.bg.rgb; }
        ${g ? 'float r[10]; for (int i = 0; i < 10; i++) { r[i] = 0.0; }' : 'var r: array<f32, 10>;'}
        for (${let_(I, 'z')} = 0; z < 2; z++) {
          ${let_(I, 'P')} = ${ci}(TAB(${cu}(z), ${u(10)}).x); ${let_('float', 'rest')} = 1.0;
          for (${let_(I, 'v')} = 1; v < P; v++) { ${let_('float', 't')} = 0.0; for (${let_(I, 's')} = 0; s < P - 1; s++) { t += acc[z * 5 + s] * S.low[z * 25 + s * 5 + v].x; } r[z * 5 + v] = t / ins[z]; rest -= t / ins[z]; }
          r[z * 5] = max(0.0, rest);
        }
        for (${let_(I, 'v')} = 0; v < S.mod_; v++) { ${let_(I, 'x')} = v % ${ci}(TAB(${u(0)}, ${u(10)}).x); ${let_(I, 'y')} = v % ${ci}(TAB(${u(1)}, ${u(10)}).x); sum += PAL(v).rgb * (r[x] * r[5 + y]); }
        return mix(S.bg.rgb, sum, clamp(0.5 * (ins[0] / ful[0] + ins[1] / ful[1]), 0.0, 1.0));`),
      // how much of a .. b lies in cells whose number ends in r
      F('tens', [[cf, 'a'], [cf, 'b'], [cf, 'r']], cf, `
        ${let_('float', 'A')} = floor(a / 10.0); ${let_('float', 'B')} = floor(b / 10.0); return B - A + clamp(b - 10.0 * B - r, 0.0, 1.0) - clamp(a - 10.0 * A - r, 0.0, 1.0);`),
      F('tables', [[V2, 'px']], V3, `
        ${let_('vec2', 'a')} = S.frac_ + (px - 0.5) * S.cell; ${let_('vec2', 'b')} = a + S.cell; ${let_('vec3', 'sum')} = ${V3}(0.0);
        ${let_('vec2', 'o')} = ${V2}(${cf}(S.ox), ${cf}(S.oy)); a = max(a, -o); b = min(b, ${V2}(${cf}(S.w), ${cf}(S.rows)) - o); if (a.x >= b.x || a.y >= b.y) { return S.bg.rgb; }
        ${let_('vec2', 't')} = ${V2}(${cf}(((S.ox % 10) + 10) % 10), ${cf}(((S.oy % 10) + 10) % 10)); ${let_('vec2', 'k')} = floor((a + t) / 10.0) * 10.0 - t; ${let_('float', 'got')} = (b.x - a.x) * (b.y - a.y); a -= k; b -= k;
        for (${let_(I, 'r')} = 0; r < 10; r++) {
          ${let_('float', 'wy')} = tens(a.y, b.y, ${cf}(r));
          for (${let_(I, 'i')} = 0; i < 10; i++) { ${let_(I, 'd')} = ${sel('(r + i + 2) % 10', '(((r + 1) % 10) * ((i + 1) % 10)) % 10', 'S.kind == 2')}; sum += PAL(d).rgb * (wy * tens(a.x, b.x, ${cf}(i))); }
        }
        ${let_('float', 'all')} = S.cell * S.cell; return (sum + S.bg.rgb * max(0.0, all - got)) / max(all, got);`),
      F('lines', [[V2, 'px']], V3, `
        ${let_('vec2', 'a')} = S.frac_ + (px - 0.5) * S.cell; ${let_('float', 'xb')} = a.x + S.cell; ${let_('vec3', 'sum')} = ${V3}(0.0); ${let_('float', 'got')} = 0.0;
        ${let_(I, 'x0')} = max(${ci}(floor(a.x)), -S.ox); ${let_(I, 'x1')} = min(${ci}(floor(xb)), S.w - 1 - S.ox); if (x0 > x1) { return S.bg.rgb; }
        for (${let_(I, 'j')} = 0; j < ${LINES}; j++) {
          ${let_(U, 'n')} = ${cu}(px.x) * ${u(374761393)} + ${cu}(px.y) * ${u(668265263)} + ${cu}(j) * ${u(2246822519)}; n = (n ^ (n >> ${u(13)})) * ${u(1274126177)}; n = n ^ (n >> ${u(16)});
          ${let_(I, 'row')} = S.oy + ${ci}(floor(a.y + ((${cf}(j) + ${cf}(n & ${u(1023)}) / 1024.0) * S.cell) / ${LINES}.0)); if (row < 0 || row >= S.rows) { continue; }
          for (${let_(I, 'i')} = x0; i <= x1; i++) { ${let_('float', 'wx')} = min(xb, ${cf}(i) + 1.0) - max(a.x, ${cf}(i)); ${let_(I, 'd')} = digit(S.ox + i, row); if (wx > 0.0 && d >= 0) { sum += PAL(d).rgb * wx; got += wx; } }
        }
        ${let_('float', 'all')} = S.cell * ${LINES}.0; return (sum + S.bg.rgb * max(0.0, all - got)) / max(all, got);`),
      F('shade', [[V2, 'px']], V3, `
        ${let_('vec3', 'sum')} = ${WAYS[kind]}(px);
        sum = clamp(sum, ${g ? 'vec3(0.0), vec3(1.0)' : 'vec3f(0.0), vec3f(1.0)'});
        return ${g ? 'mix(sum * 12.92, 1.055 * pow(sum, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), sum))' : 'mix(sum * 12.92, 1.055 * pow(sum, vec3f(1.0 / 2.4)) - 0.055, step(vec3f(0.0031308), sum))'};`),
    ].join('\n');
  };
  // one block of numbers for both languages: 16 floats/ints, then 11 colours (background + ten), then the pyramid tables, then what the far view needs
  const LOW = 416;                                         // the largest block table: 16 classes, with and without a borrow, 13 kinds (mod 8)
  const WGSL = (kind) => `
    struct Set { frac_: vec2f, cell: f32, round_: f32, ox: i32, oy: i32, kind: i32, w: i32, total: u32, mu: u32, lam: u32, rows: i32, mod_: i32, parts: i32, mode: i32, pad1: i32, bg: vec4f, pal: array<vec4f, 10>, tab: array<vec4u, 22>, pv: array<vec4f, 2>, pi: array<vec4i, 2>, pe: array<vec4f, 2>, low: array<vec4f, ${LOW}> };
    @group(0) @binding(0) var<uniform> S: Set;
    @group(0) @binding(1) var<storage, read> words: array<u32>;
    fn TAB(z: u32, i: u32) -> vec4u { return S.tab[z * 11u + i]; }
    fn PAL(d: i32) -> vec4f { return S.pal[d]; }
    fn WORD(i: u32) -> u32 { return words[i]; }
    ${body(false, kind)}
    @vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
    @fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f { return vec4f(shade(p.xy), 1.0); }`;
  const GLSL = (kind) => `#version 300 es
    precision highp float; precision highp int; precision highp usampler2D;
    layout(std140) uniform Set { vec2 frac_; float cell; float round_; int ox; int oy; int kind; int w; uint total; uint mu; uint lam; int rows; int mod_; int parts; int mode; int pad1; vec4 bg; vec4 pal[10]; uvec4 tab[22]; vec4 pv[2]; ivec4 pi[2]; vec4 pe[2]; vec4 low[${LOW}]; } S;
    uniform usampler2D words; uniform float tall; out vec4 ink;
    uvec4 TAB(uint z, uint i) { return S.tab[z * 11u + i]; }
    vec4 PAL(int d) { return S.pal[d]; }
    uint WORD(uint i) { return texelFetch(words, ivec2(int(i & 1023u), int(i >> 10u)), 0).r; }
    ${body(true, kind)}
    void main() { ink = vec4(shade(vec2(gl_FragCoord.x, tall - gl_FragCoord.y)), 1.0); }`;

  // what the block tables look like in today's colors. One prime: the average color of every kind of block. Two: how often each remainder occurs, to be joined later
  function lowColors(q, f, at, col) {
    const { p, J, edge } = q, U = CM.recipe.units(p), n = U.length, per = p.q * n, one = p.p ** (p.q - 1), h = CM.recipe.lower(p, J);
    for (let k = 0; k < one * one; k += 1) for (let bo = 0; bo < 2; bo += 1) for (let s = 0; s <= per; s += 1) {
      const o = at + ((k * 2 + bo) * (per + 1) + s) * 4, base = (k * 2 + bo) * per; let rest = bo ? 1 - edge : edge;
      if (s < per) for (let i = 0; i < per; i += 1) { const e = Math.floor(s / n) + Math.floor(i / n), x = h[base + i]; if (!x || e >= p.q) continue; const c = col[(p.p ** e * U[s % n] * U[i % n]) % p.P]; rest -= x; for (let r = 0; r < 3; r += 1) f[o + r] += c[r] * x; }
      for (let r = 0; r < 3; r += 1) f[o + r] += col[0][r] * Math.max(0, rest);
    }
  }
  const SIZE = 16 * 4 + 11 * 16 + 22 * 16 + 6 * 16 + LOW * 16;
  function settings(v = view, way = how(v.c), shown = v.c) {
    const w = world(), buf = new ArrayBuffer(SIZE), f = new Float32Array(buf), i = new Int32Array(buf), u = new Uint32Array(buf);
    const ox = Math.floor(v.x), oy = Math.floor(v.y), size = 1 / v.c / dpr;                       // size of one cell in page pixels
    f[0] = v.x - ox; f[1] = v.y - oy; f[2] = v.c; f[3] = Math.min(1, Math.max(0, (size - 7) / 5));
    i[4] = ox; i[5] = oy; i[6] = w.kind; i[7] = w.w; u[8] = w.total; u[9] = recipe ? recipe.mu : 0; u[10] = recipe ? recipe.lam : 0; i[11] = w.rows;
    const pl = CM.recipe.plan(state.pascalMod); i[12] = pl.M; i[13] = pl.parts.length; i[14] = way.mode;
    BG.forEach((c, k) => { f[16 + k] = c; }); f[19] = 1;
    const light = exposure(shown);
    for (let d = 0; d < 10; d += 1) {
      const c = CM.palette.unhex(CM.palette.style(d).bg), dim = CM.dimmed(d) ? 0.03 : 1;
      for (let k = 0; k < 3; k += 1) f[20 + d * 4 + k] = dim === 1 ? BG[k] + (c[k] - BG[k]) * light : c[k] * dim + BG[k] * (1 - dim); f[23 + d * 4] = 1;
    }
    pl.parts.forEach((c, z) => { const o = 60 + z * 44; for (let k = 0; k < c.P; k += 1) { u[o + k * 4] = c.F[k]; u[o + k * 4 + 1] = c.I[k]; } CM.recipe.units(c).forEach((k, n) => { u[o + k * 4 + 2] = n; }); u[o + 36] = c.p; u[o + 37] = c.q; u[o + 38] = CM.recipe.units(c).length; u[o + 40] = c.P; u[o + 41] = c.join; });
    if (way.parts) {
      const col = [...Array(10)].map((_, d) => [f[20 + d * 4], f[21 + d * 4], f[22 + d * 4]]);
      way.parts.forEach((q, z) => {
        const o = 148, x = v.x / q.s, y = v.y / q.s, gx = Math.floor(x), gy = Math.floor(y), U = CM.recipe.units(q.p); f.set([x - gx, y - gy, v.c / q.s, q.lean], o + z * 4); i.set([gx, gy, q.p.p ** (q.p.q - 1), q.p.q * U.length], o + 8 + z * 4); f.set([q.end - gy, q.edge], o + 16 + z * 4);
        if (way.parts.length === 1) lowColors(q, f, o + 24, col); else { const h = CM.recipe.lower(q.p, q.J); U.forEach((a, s) => U.forEach((b, k) => { f[o + 24 + (z * 25 + s * 5 + ((a * b) % q.p.P)) * 4] = h[k]; })); }
      });
    }
    return buf;
  }

  /* ---------- three painters ---------- */
  async function webgpu(cv) {
    if (!navigator.gpu) return null;
    const ad = await navigator.gpu.requestAdapter(); if (!ad) return null;
    const dev = await ad.requestDevice(), ctx = cv.getContext('webgpu'); if (!ctx) { dev.destroy(); return null; }
    let gone = false; const format = navigator.gpu.getPreferredCanvasFormat(); ctx.configure({ device: dev, format, alphaMode: 'opaque' });
    const group = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } }, { binding: 1, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } }] }), layout = dev.createPipelineLayout({ bindGroupLayouts: [group] });
    const make = (k) => { const module = dev.createShaderModule({ code: WGSL(k) }); return dev.createRenderPipelineAsync({ layout, vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fs', targets: [{ format }] }, primitive: { topology: 'triangle-list' } }); };
    let near; try { near = await make(0); } catch (e) { dev.destroy(); throw e; }
    const pipes = [near], coming = [near, ...[1, 2, 3].map((k) => make(k).then((p) => { pipes[k] = p; if (live) redraw(); return p; }, (e) => { if (!gone) { console.warn('ChromaMath zoom: WebGPU:', e.message); lost('WebGPU'); } }))];
    const ub = dev.createBuffer({ size: SIZE, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    let sb = null, bind = null;
    dev.lost.then((i) => { gone = true; if (i.reason !== 'destroyed') lost('WebGPU'); });
    const paint = (viewTex, pipe) => { const e = dev.createCommandEncoder(), p = e.beginRenderPass({ colorAttachments: [{ view: viewTex, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] }); p.setPipeline(pipe); p.setBindGroup(0, bind); p.draw(3); p.end(); return e; };
    return {
      name: 'WebGPU', data(words) { if (sb) sb.destroy(); sb = dev.createBuffer({ size: words.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); dev.queue.writeBuffer(sb, 0, words); bind = dev.createBindGroup({ layout: group, entries: [{ binding: 0, resource: { buffer: ub } }, { binding: 1, resource: { buffer: sb } }] }); },
      draw() { if (gone) return; const s = shot(), pipe = pipes[kindOf(s.way.mode)]; if (!pipe) return; suit(cv, s); dev.queue.writeBuffer(ub, 0, settings(s.v, s.way, view.c)); dev.queue.submit([paint(ctx.getCurrentTexture().createView(), pipe).finish()]); },      // a program that is still coming calls for a new picture when it is there
      async read(w, h) {                                                             // draw the same view into memory and hand back its pixels (used by the tests)
        const t = dev.createTexture({ size: [w, h], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC }), row = Math.ceil((w * 4) / 256) * 256, b = dev.createBuffer({ size: row * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
        const way = how(view.c), pipe = await coming[kindOf(way.mode)]; dev.queue.writeBuffer(ub, 0, settings(view, way)); const e = paint(t.createView(), pipe); e.copyTextureToBuffer({ texture: t }, { buffer: b, bytesPerRow: row }, [w, h]); dev.queue.submit([e.finish()]);
        await b.mapAsync(GPUMapMode.READ); const s = new Uint8Array(b.getMappedRange()), o = new Uint8Array(w * h * 4), sw = format.startsWith('bgra');
        for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const a = y * row + x * 4, c = (y * w + x) * 4; o[c] = s[a + (sw ? 2 : 0)]; o[c + 1] = s[a + 1]; o[c + 2] = s[a + (sw ? 0 : 2)]; o[c + 3] = 255; }
        b.unmap(); b.destroy(); t.destroy(); return o;
      },
      stop() { gone = true; dev.destroy(); },
    };
  }
  function webgl(cv) {
    const gl = cv.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true }); if (!gl) return null;
    const side = gl.getExtension('KHR_parallel_shader_compile'), sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }, made = [];
    const make = (k) => { if (made[k]) return; const pr = gl.createProgram(), fs = sh(gl.FRAGMENT_SHADER, GLSL(k)); gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(float(gl_VertexID & 1) * 4.0 - 1.0, float(gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }')); gl.attachShader(pr, fs); gl.linkProgram(pr); made[k] = { pr, fs, ok: false }; };
    // the program for this way of averaging, or null while the browser is still building it on the side
    const use = (k, now) => {
      make(k); const m = made[k]; if (!m.ok) { if (side && !now && !gl.getProgramParameter(m.pr, side.COMPLETION_STATUS_KHR)) return null; if (!gl.getProgramParameter(m.pr, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(m.fs) || gl.getProgramInfoLog(m.pr) || 'link'); gl.uniformBlockBinding(m.pr, gl.getUniformBlockIndex(m.pr, 'Set'), 0); m.tall = gl.getUniformLocation(m.pr, 'tall'); m.ok = true; }
      gl.useProgram(m.pr); return m;
    };
    use(0, true); if (side) for (const k of [1, 2, 3]) make(k); gl.bindVertexArray(gl.createVertexArray());
    const ub = gl.createBuffer(), tex = gl.createTexture(); let soonT = 0; gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost('WebGL2'); });
    const draw = (now) => { const s = shot(now), m = use(kindOf(s.way.mode), now); if (!m) { clearTimeout(soonT); soonT = setTimeout(() => { if (live) redraw(); }, 60); return; } suit(cv, s); gl.viewport(0, 0, cv.width, cv.height); gl.bindBuffer(gl.UNIFORM_BUFFER, ub); gl.bufferData(gl.UNIFORM_BUFFER, settings(s.v, s.way, view.c), gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ub); gl.uniform1f(m.tall, cv.height); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    return {
      name: 'WebGL2', data(words) { const r = Math.ceil(words.length / 1024), full = new Uint32Array(1024 * r); full.set(words); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32UI, 1024, r, 0, gl.RED_INTEGER, gl.UNSIGNED_INT, full); },
      draw() { try { draw(); } catch (e) { console.warn('ChromaMath zoom: WebGL2:', e.message); lost('WebGL2'); } },
      async read(w, h) { draw(true); const o = new Uint8Array(w * h * 4), t = new Uint8Array(w * h * 4); gl.readPixels(0, cv.height - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, t); for (let y = 0; y < h; y += 1) o.set(t.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); return o; },
      stop() { clearTimeout(soonT); const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); },
    };
  }
  // the same rule on the processor: the fallback painter, and the referee for the other two
  function pixels(w, h, step = 1, from = 0, to = h) {          // rows from..to only, so a slow processor can paint in slices
    const way = how(view.c * step, step > 1); if (way.mode) return farPixels(way, w, h, step, from, to);
    const f = new Float32Array(settings(view, way)), W0 = world(), o = new Uint8ClampedArray(w * (to - from) * 4), col = [...Array(10)].map((_, d) => [f[20 + d * 4], f[21 + d * 4], f[22 + d * 4]]), c = view.c * step, rnd = f[3];
    for (let y = from; y < to; y += 1) {
      const ya = view.y + y * c, yb = ya + c;
      for (let x = 0; x < w; x += 1) {
        let r = 0, g = 0, b = 0, got = 0;
        for (let j = Math.max(0, Math.floor(ya)), last = Math.min(W0.rows - 1, Math.floor(yb)); j <= last; j += 1) {
          const wy = Math.min(yb, j + 1) - Math.max(ya, j); if (wy <= 0) continue;
          const s = shift(W0, j), xa = view.x + x * c + s, xb = xa + c;
          for (let i = Math.max(0, Math.floor(xa)), end = Math.min(W0.kind === 1 ? j : W0.w - 1, Math.floor(xb)); i <= end; i += 1) {
            const wx = Math.min(xb, i + 1) - Math.max(xa, i); if (wx <= 0) continue;
            const d = digitAt(W0, i, j); let k = d < 0 ? BG : col[d];
            if (d >= 0 && rnd > 0) { const cv = Math.min(1, Math.max(0, (0.43 - Math.hypot((xa + xb) / 2 - i - 0.5, (ya + yb) / 2 - j - 0.5)) / c + 0.5)), t = 1 - rnd + rnd * cv; k = k.map((v, q) => BG[q] + (v - BG[q]) * t); }
            const q = wx * wy; r += k[0] * q; g += k[1] * q; b += k[2] * q; got += q;
          }
        }
        const rest = Math.max(0, c * c - got), all = Math.max(c * c, got); ink(o, ((y - from) * w + x) * 4, (r + BG[0] * rest) / all, (g + BG[1] * rest) / all, (b + BG[2] * rest) / all);
      }
    }
    return o;
  }
  const ink = (o, a, r, g, b) => { const t = (v) => CM.palette.gam(Math.min(1, Math.max(0, v))) * 255; o[a] = t(r); o[a + 1] = t(g); o[a + 2] = t(b); o[a + 3] = 255; };
  const tens = (a, b, r) => { const A = Math.floor(a / 10), B = Math.floor(b / 10), k = (v) => Math.min(1, Math.max(0, v)); return B - A + k(b - 10 * B - r) - k(a - 10 * A - r); };
  function farPixels(way, w, h, step, from, to) {
    const c = view.c * step, f = new Float32Array(settings({ x: view.x, y: view.y, c }, way, view.c)), W0 = world(), o = new Uint8ClampedArray(w * (to - from) * 4), pal = [...Array(10)].map((_, d) => [f[20 + d * 4], f[21 + d * 4], f[22 + d * 4]]);
    const { upper } = CM.recipe, sum = [0, 0, 0], add = (k, t) => { sum[0] += k[0] * t; sum[1] += k[1] * t; sum[2] += k[2] * t; }, low = way.parts && [...Array(LOW)].map((_, k) => [f[172 + k * 4], f[173 + k * 4], f[174 + k * 4]]);
    const over = (q, xa, ya, visit) => {                                                // every block of size q.s under a pixel, with the area they share
      const xb = xa + c, yb = Math.min(W0.rows, ya + c); for (let n = Math.max(0, Math.floor(ya / q.s)); n * q.s < yb; n += 1) { const wy = Math.min(yb, (n + 1) * q.s) - Math.max(ya, n * q.s), s = (n / 2 + q.lean) * q.s; if (wy <= 0) continue; for (let k = Math.max(0, Math.floor((xa + s) / q.s)); k <= n && k * q.s < xb + s; k += 1) { const wx = Math.min(xb + s, (k + 1) * q.s) - Math.max(xa + s, k * q.s); if (wx > 0) visit(n, k, (wx * wy) / (c * c)); } }
    };
    for (let y = from; y < to; y += 1) for (let x = 0; x < w; x += 1) {
      const xa = view.x + x * c, ya = view.y + y * c; let got = 0; sum.fill(0);
      if (way.mode === 1) {
        const q = way.parts[0], one = q.p.p ** (q.p.q - 1), per = q.p.q * q.p.U.length + 1;
        over(q, xa, ya, (n, k, a) => { const base = ((n % one) * one + (k % one)) * 2 * per; add(low[base + upper(q.p, n, k, 0)], a); if (k < n) add(low[base + per + upper(q.p, n, k, 1)], a); got += a * (k === n ? q.edge : 1); });
      } else if (way.mode === 2) {
        const parts = way.parts.map((q, z) => { const acc = new Float64Array(5), r = new Float64Array(5), none = q.p.U.length; let ins = 0; over(q, xa, ya, (n, k, a) => { ins += a * (k === n ? q.edge : 1); const s = upper(q.p, n, k, 0); if (s < none) acc[s] += a; }); r[0] = 1; if (ins) for (let v = 1; v < q.p.P; v += 1) { let t = 0; for (let s = 0; s < none; s += 1) t += acc[s] * low[z * 25 + s * 5 + v][0]; r[v] = t / ins; r[0] -= r[v]; } r[0] = Math.max(0, r[0]); return { ins, r }; });
        if (parts[0].ins >= 0.001 && parts[1].ins >= 0.001) { got = Math.min(1, (parts[0].ins + parts[1].ins) / 2); for (let v = 0; v < state.pascalMod; v += 1) add(pal[v], got * parts[0].r[v % way.parts[0].p.P] * parts[1].r[v % way.parts[1].p.P]); }
      } else if (way.mode === 3) {
        const a0 = Math.max(0, xa), a1 = Math.min(W0.w, xa + c), b0 = Math.max(0, ya), b1 = Math.min(W0.rows, ya + c);
        if (a0 < a1 && b0 < b1) { got = ((a1 - a0) * (b1 - b0)) / (c * c); for (let r = 0; r < 10; r += 1) for (let i = 0; i < 10; i += 1) add(pal[digitAt(W0, i, r)], (tens(b0, b1, r) * tens(a0, a1, i)) / (c * c)); }
      } else for (let j = 0; j < LINES; j += 1) {
        let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(j, 2246822519)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16; const row = Math.floor(ya + ((j + (n & 1023) / 1024) * c) / LINES); if (row < 0 || row >= W0.rows) continue;
        for (let i = Math.max(0, Math.floor(xa)), end = Math.min(W0.w - 1, Math.floor(xa + c)); i <= end; i += 1) { const wx = Math.min(xa + c, i + 1) - Math.max(xa, i), d = digitAt(W0, i, row); if (wx > 0 && d >= 0) { add(pal[d], wx / c / LINES); got += wx / c / LINES; } }
      }
      const rest = Math.max(0, 1 - got); ink(o, ((y - from) * w + x) * 4, sum[0] + BG[0] * rest, sum[1] + BG[1] * rest, sum[2] + BG[2] * rest);
    }
    return o;
  }
  function processor(cv) {
    const ctx = cv.getContext('2d'); if (!ctx) return null; let later = 0;
    // while you move: one cell at each corner of a big pixel. When you stop: the exact picture, in slices, so the next move can interrupt it
    const rough = (w, h, step) => {
      const f = new Float32Array(settings()), W0 = world(), o = new Uint8ClampedArray(w * h * 4), c = view.c * step;
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
        let r = 0, g = 0, b = 0; for (let k = 0; k < 4; k += 1) { const j = Math.floor(view.y + (y + 0.25 + 0.5 * (k >> 1)) * c), d = digitAt(W0, Math.floor(view.x + (x + 0.25 + 0.5 * (k & 1)) * c + shift(W0, j)), j), q = d < 0 ? 16 : 20 + d * 4; r += f[q]; g += f[q + 1]; b += f[q + 2]; }
        const a = (y * w + x) * 4; o[a] = CM.palette.gam(r / 4) * 255; o[a + 1] = CM.palette.gam(g / 4) * 255; o[a + 2] = CM.palette.gam(b / 4) * 255; o[a + 3] = 255;
      }
      return o;
    };
    const quick = () => { const step = 6, w = Math.ceil(cv.width / step), h = Math.ceil(cv.height / step), t = document.createElement('canvas'); t.width = w; t.height = h; t.getContext('2d').putImageData(new ImageData(view.c * step > 1.5 && !how(view.c * step, true).mode ? rough(w, h, step) : pixels(w, h, step), w, h), 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(t, 0, 0, w * step, h * step); };
    const exact = (y, rows) => { if (!live || y >= cv.height) return; const t0 = performance.now(), to = Math.min(cv.height, y + rows); ctx.putImageData(new ImageData(pixels(cv.width, cv.height, 1, y, to), cv.width, to - y), 0, y); const ms = performance.now() - t0; later = setTimeout(() => exact(to, Math.max(1, Math.min(64, Math.round((rows * 25) / Math.max(1, ms))))), 0); };
    return { name: 'the processor', data() {}, draw() { clearTimeout(later); quick(); later = setTimeout(() => exact(0, 2), 220); }, async read(w, h) { return new Uint8Array(pixels(w, h).buffer); }, stop() { clearTimeout(later); } };
  }
  function freshCanvas() { const n = canvas.cloneNode(false); canvas.replaceWith(n); canvas = n; return n; }       // a canvas can only ever have one kind of context
  let first = true, avoid = [];
  // a graphics driver can hang while it starts: after 5 seconds the next painter gets its turn, and a late one is shut down again
  function soon(p, name) { let late = false; return new Promise((yes, no) => { const t = setTimeout(() => { late = true; no(new Error(`${name} took too long to start`)); }, 5000); p.then((e) => { clearTimeout(t); if (late) { if (e) e.stop(); } else yes(e); }, (e) => { clearTimeout(t); if (!late) no(e); }); }); }
  async function start() {
    for (const [name, make] of [['WebGPU', webgpu], ['WebGL2', webgl], ['the processor', processor]]) {
      if (avoid.includes(name)) continue;
      if (!first) { freshCanvas(); size(); } first = false;
      $('satEngine').textContent = `Starting ${name}…`;
      try { const e = await soon(Promise.resolve(make(canvas)), name); if (e) { engine = e; engineName = e.name; dataKey = ''; $('satEngine').textContent = `Drawn by ${e.name}`; return e; } } catch (e) { console.warn('ChromaMath zoom:', name, 'did not start:', e.message); }
    }
    engineName = 'nothing'; $('satEngine').textContent = 'This browser cannot draw this view'; return null;
  }
  function lost(name) { if (engineName !== name) return; avoid.push(name); engine = null; starting = null; if (live) ready().then(redraw); }
  function ready() { if (!starting) starting = start(); return starting; }

  /* ---------- drawing ---------- */
  function size() {
    dpr = Math.min(2, window.devicePixelRatio || 1); const r = wrap.getBoundingClientRect(); if (r.width < 2) return false;
    W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr));
    for (const c of [canvas, over]) if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } return true;
  }
  function resized() {
    const w = W, h = H, whole = !!engine && Math.abs(view.c / widest() - 1) < 1e-6; if (!size()) return false; if (!engine || (w === W && h === H)) return true;
    const l = limits(), fits = (c) => Math.min(l.hi, Math.max(l.lo, c)); goal.c = fits(goal.c);
    if (fly) { const now = { ...view }; place(widest()); fly.b = { ...view }; Object.assign(view, now); } else if (whole && !goal.on) place(widest()); else { view.c = fits(view.c); keepIn(); }
    return true;
  }
  function inView() {
    const w = world(), x0 = Math.max(w.x0, view.x), x1 = Math.min(w.x1, view.x + W * view.c), y0 = Math.max(0, view.y), y1 = Math.min(w.rows, view.y + H * view.c);
    if (x1 <= x0 || y1 <= y0) return 0; if (x0 === w.x0 && x1 === w.x1 && y0 === 0 && y1 === w.rows) return w.kind === 1 ? (w.rows * (w.rows + 1)) / 2 : w.total;
    if (w.kind !== 1) return Math.round((x1 - x0) * (y1 - y0) - (w.kind === 0 && y1 >= w.rows ? Math.max(0, x1 - Math.max(x0, w.total - (w.rows - 1) * w.w)) * Math.min(1, y1 - y0) : 0));      // the last line may be cut short
    let s = 0; const wide = (half) => Math.max(0, Math.min(x1, half) - Math.max(x0, -half));                 // row r holds r + 1 cells
    if (y1 - y0 <= 5000) { for (let r = Math.floor(y0); r < y1; r += 1) s += wide((r + 1) / 2) * (Math.min(y1, r + 1) - Math.max(y0, r)); return Math.round(s); }
    const n = 2000; for (let i = 0; i < n; i += 1) s += wide((y0 + ((i + 0.5) * (y1 - y0)) / n) / 2 + 0.25); return Math.round((s * (y1 - y0)) / n);
  }
  function labels() {
    octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, W, H); const s = 1 / view.c;               // screen pixels per cell
    if (s / dpr < 17 || state.hideDigits) return;
    const w = world(); octx.font = `700 ${Math.floor(s * 0.42)}px "Cascadia Mono", Consolas, monospace`; octx.textAlign = 'center'; octx.textBaseline = 'middle';
    for (let r = Math.floor(view.y); r <= view.y + H * view.c; r += 1) {
      const h = shift(w, r); for (let c = Math.floor(view.x + h); c <= view.x + W * view.c + h; c += 1) {
        const d = digitAt(w, c, r); if (d < 0) continue; const dim = CM.dimmed(d);
        octx.globalAlpha = dim ? 0.25 : 1; octx.fillStyle = dim ? '#94a3b8' : CM.palette.style(d).text; octx.fillText(String(d), (c + 0.5 - h - view.x) * s, (r + 0.54 - view.y) * s);
      }
    }
  }
  function facts() {
    const n = inView(), per = view.c * view.c, w = world();
    const all = w.kind === 1 ? (w.rows * (w.rows + 1)) / 2 : w.total; $('satCount').textContent = n < all ? `${CM.fmt(n)} of ${CM.fmt(all)} cells in view` : `All ${CM.fmt(all)} cells in view`;
    $('satScale').textContent = view.c <= 1 ? `1 cell = ${(1 / view.c).toFixed(1 / view.c < 10 ? 1 : 0)} pixels wide` : `1 pixel = the average of ${per < 10 ? per.toFixed(1) : CM.fmt(Math.round(per))} cells`; const way = how(view.c), light = exposure(view.c);
    $('satWay').textContent = [way.mode === 4 ? `Each pixel averages ${LINES} whole lines out of the ${CM.fmt(Math.round(view.c))} under it, picked evenly.` : way.mode === 2 ? `A very close estimate: remainders by ${way.parts[0].p.P} and by ${way.parts[1].p.P} are averaged apart, then joined.` : '', light < 1.5 ? '' : state.filterDigit === null ? `The dark zeros take over out here, so the other digits get ${CM.fmt(Math.round(light))} times more light.` : `Only the ${state.filterDigit} is lit, and out here it is rare, so it gets ${CM.fmt(Math.round(light))} times more light.`].filter(Boolean).join(' ');
    let t;
    if (w.kind === 0 && recipe) t = recipe.kind === 'cycle' ? `${CM.fmt(w.total)} cells kept in ${CM.fmt(recipe.bytes)} byte${recipe.bytes === 1 ? '' : 's'}: only the ${CM.fmt(recipe.mu + recipe.lam)} digits that repeat` : `${CM.fmt(w.total)} cells kept in ${CM.fmt(recipe.bytes)} bytes: this rule has no proved repeat, so every digit is stored`;
    else if (w.kind === 0) t = 'Working out the digits…';
    else if (w.kind === 1) t = `${CM.fmt(w.rows)} rows, nothing stored: each cell is worked out from its row and place`;
    else t = `${CM.fmt(w.w)} × ${CM.fmt(w.rows)} cells, nothing stored: each cell is worked out from its row and column`;
    $('satBytes').textContent = t;
  }
  function draw() {
    dirty = false; if (!engine || !live) return;
    const key = recipe ? `${recipe.kind}${recipe.mu}/${recipe.lam}/${recipe.serial}` : 'none';
    if (key !== dataKey) { engine.data(recipe ? CM.recipe.nibbles(recipe.store) : new Uint32Array(1)); dataKey = key; }
    engine.draw(); labels(); facts();
  }
  const redraw = () => { dirty = true; wake(); };
  let ticking = false, last = 0;
  function wake() { if (ticking || !live) return; ticking = true; last = performance.now(); requestAnimationFrame(tick); }
  function tick(now) {
    ticking = false; if (!live) return; const gap = now - last, dt = Math.min(0.05, gap / 1000); last = now; if (fly || goal.on) stir(gap);
    if (fly) flyStep(now);
    else if (goal.on) {
      const k = 1 - Math.exp(-dt * 16), px = goal.px * W, py = goal.py * H, ax = view.x + px * view.c, ay = view.y + py * view.c;
      view.c *= (goal.c / view.c) ** k; if (Math.abs(Math.log(goal.c / view.c)) < 0.002) { view.c = goal.c; goal.on = false; }
      view.x = ax - px * view.c; view.y = ay - py * view.c; keepIn(); dirty = true;
    }
    if (dirty) draw();
    if (goal.on || fly || dirty) { ticking = true; requestAnimationFrame(tick); }
  }
  // all the way out: the longer side is 12 pixels. A long thin strip stops where it is 2 pixels wide
  const limits = () => { const w = world(), a = w.x1 - w.x0, b = w.rows; return { lo: 1 / (72 * dpr), hi: Math.max(widest(), Math.min(Math.max(a, b) / (12 * dpr), Math.min(a, b) / (2 * dpr))) }; };
  const widest = () => { const w = world(), c = fitC(); return w.kind ? c : Math.max(Math.min(c, w.w / (12 * dpr)), (w.w / W) * 1.03); };      // everything, but a strip at least 12 pixels wide
  const fitC = () => { const w = world(); return Math.max((w.x1 - w.x0) / W, w.rows / H) * 1.03; };
  function keepIn() {                                                                      // a quarter of the picture always stays on screen, and all of it once it fits
    const w = world(), mx = W * view.c, my = H * view.c, part = (all, seen) => Math.min(all, seen) * Math.min(1, Math.max(0.25, 1 - 0.75 * (all / seen - 1))), gx = part(w.x1 - w.x0, mx), gy = part(w.rows, my);
    view.x = Math.min(w.x1 - gx, Math.max(w.x0 - mx + gx, view.x)); view.y = Math.min(w.rows - gy, Math.max(-my + gy, view.y));
    if (w.kind === 1) { const half = Math.min(w.rows, view.y + my) / 2 + 0.5, some = Math.min(2 * half, mx) / 4; view.x = Math.min(half - some, Math.max(some - half - mx, view.x)); }      // the pyramid leaves the corners of its box empty: go by its width at the lowest row on screen
  }
  function zoomBy(f, px = 0.5, py = 0.5) { stopFly(); const l = limits(); goal.c = Math.min(l.hi, Math.max(l.lo, (goal.on ? goal.c : view.c) * f)); goal.px = px; goal.py = py; goal.on = true; wake(); }
  const shape = () => { const w = world(); return `${w.kind}/${w.w}/${w.rows}`; };
  function place(c, whole) {
    const w = world(); framed = shape(); view.c = c; goal.on = false;
    view.x = whole || (w.x1 - w.x0) < W * c ? (w.x0 + w.x1) / 2 - (W * c) / 2 : w.kind === 1 ? -(W * c) / 2 : w.x0 - W * c * 0.02;
    view.y = w.rows < H * c ? (w.rows - H * c) / 2 : -H * c * 0.02; redraw();
  }
  function fit() { stopFly(); place(widest()); }
  function near() { stopFly(); place(Math.min(10 / H, 10 / W) * 1.6 < 1 / (72 * dpr) ? 1 / (72 * dpr) : Math.max(1 / (72 * dpr), 10.6 / H)); }
  let fly = null;
  function stopFly() { fly = null; }
  function flyOut() { near(); const c1 = widest(); if (CM.calm()) { place(c1); return; } const a = { ...view }; place(c1); const b = { ...view }; Object.assign(view, a); fly = { a, b, t0: performance.now(), ms: 2800 + 600 * Math.log(Math.max(1, b.c / a.c)) }; wake(); }
  function flyStep(now) {
    const t = Math.min(1, (now - fly.t0) / fly.ms), e = t * t * (3 - 2 * t), { a, b } = fly; view.c = a.c * (b.c / a.c) ** e;
    const k = b.c === a.c ? e : (view.c - a.c) / (b.c - a.c); view.x = a.x + (b.x - a.x) * k; view.y = a.y + (b.y - a.y) * k; dirty = true; if (t >= 1) { Object.assign(view, b); fly = null; }
  }

  /* ---------- hands ---------- */
  function hands() {
    const at = (e) => { const r = wrap.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, e.clientX - r.left, e.clientY - r.top]; };
    const held = new Map(); let pinch = 0;
    wrap.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = at(e), d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY; zoomBy(Math.exp(Math.max(-240, Math.min(240, d)) * (e.ctrlKey ? 0.01 : 0.0022)), x, y); }, { passive: false });
    wrap.addEventListener('pointerdown', (e) => { if (e.button) return; stopFly(); wrap.setPointerCapture(e.pointerId); held.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; wrap.classList.add('drag'); });
    wrap.addEventListener('pointermove', (e) => {
      const was = held.get(e.pointerId);
      if (!was) { const [, , x, y] = at(e); say(x, y); return; }
      held.set(e.pointerId, [e.clientX, e.clientY]);
      if (held.size === 1) { goal.on = false; view.x -= (e.clientX - was[0]) * dpr * view.c; view.y -= (e.clientY - was[1]) * dpr * view.c; keepIn(); stir(); redraw(); return; }
      const [p, q] = [...held.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]), r = wrap.getBoundingClientRect(); if (pinch) { zoomBy(pinch / d, ((p[0] + q[0]) / 2 - r.left) / r.width, ((p[1] + q[1]) / 2 - r.top) / r.height); } pinch = d;
    });
    const up = (e) => { held.delete(e.pointerId); pinch = 0; if (!held.size) wrap.classList.remove('drag'); };
    wrap.addEventListener('pointerup', up); wrap.addEventListener('pointercancel', up);
    wrap.addEventListener('dblclick', (e) => { const [x, y] = at(e); zoomBy(0.35, x, y); });
    wrap.addEventListener('keydown', (e) => {
      const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (go) { stopFly(); goal.on = false; view.x += go[0] * W * view.c * 0.12; view.y += go[1] * H * view.c * 0.12; keepIn(); redraw(); } else if (e.key === '+' || e.key === '=') zoomBy(0.6); else if (e.key === '-') zoomBy(1 / 0.6); else if (e.key === '0') fit(); else return;
      e.preventDefault();
    });
  }
  function say(x, y) {
    const c = cellAt(x, y), o = $('satReadout'); if (c.d < 0) { o.textContent = 'Point at a cell to read it'; return; }
    if (c.w.kind === 0) o.textContent = `${CM.seq.label(c.row * c.w.w + c.col)} ends in ${c.d}  (row ${CM.fmt(c.row + 1)}, column ${CM.fmt(c.col + 1)})`;
    else if (c.w.kind === 1) o.textContent = `Row ${CM.fmt(c.row)}, place ${CM.fmt(c.col)}: ${c.d} (mod ${state.pascalMod})`;
    else o.textContent = `${CM.fmt(c.row + 1)} ${c.w.kind === 2 ? '×' : '+'} ${CM.fmt(c.col + 1)} ends in ${c.d}`;
  }

  /* ---------- things to see ---------- */
  // with line length 1000, n//1000 is the row and n%1000 is the column, so a rule in row and column paints a picture
  const SIGHTS = [
    ['Rings', { f: '((n//1000 - 500)^2 + (n%1000 - 500)^2) // 2500', w: 1000 }], ['Fan', { f: '(n//1000) * (n%1000) // 1000', w: 1000 }], ['Saddle', { f: '(n//1000 - 500)^2 * (n%1000 - 500) // 100000', w: 1000 }],
    ['Prime stripes', { preset: 'ismask', w: 1050 }], ['Fractal pyramid', { source: 1, mod: 7, cells: 0 }], ['2 billion rows', { source: 1, mod: 5, cells: 2 }],
  ];
  function sight(s) {
    Object.assign(state, { filterDigit: null, darkZero: 0, satSource: s.source || 0, satCells: s.cells || 0 });
    if (s.mod) CM.views.setPascalMod(s.mod);
    if (s.f || s.preset) { const q = s.preset ? CM.rule.PRESETS[s.preset] : { f: s.f, s: '1', n0: 0 }; CM.seq.set(q.f, q.s, q.n0, s.preset || 'custom'); CM.shell.syncRule(); CM.seq.million(); state.satWidth = s.w; if (meter) meter.mark(); }
    CM.shell.legend(); controls(); fit(); CM.emit('changed');
  }

  /* ---------- the panel ---------- */
  let serial = 0, meter = null, unfit = true, framed = '';              // unfit: the digits were not ready when the picture was framed. framed: which size of picture the view was set for
  function setRecipe(r) { recipe = r ? { ...r, serial: (serial += 1) } : null; if (!r) unfit = true; controls(); if (live) { if (r && unfit && engine) frame(); redraw(); } }
  function frame() { unfit = false; fit(); }
  function controls() {
    const s = state.satSource, proved = recipe && recipe.kind === 'cycle';
    $('satWidthBox').classList.toggle('hidden', s !== 0); $('satModBox').classList.toggle('hidden', s !== 1); $('satMeter').classList.toggle('hidden', s !== 0);
    const names = s === 0 ? ['1 million cells', '16 million cells', '4 billion cells'] : s === 1 ? ['4,096 rows', '65,536 rows', '2 billion rows'] : ['1 million cells', '16 million cells', '4 billion cells'];
    if (s === 0 && recipe && !proved && state.satCells) state.satCells = 0;
    [...$('satCells').options].forEach((o, i) => { o.textContent = names[i]; o.disabled = s === 0 && !!recipe && !proved && i > 0; }); if (s === 0 && recipe && !proved) $('satCells').options[0].textContent = `${CM.fmt(recipe.total)} cells`;
    $('satCells').value = String(state.satCells); $('satSource').value = String(s); $('satWidth').value = String(state.satWidth); $('satMod').value = String(state.pascalMod);
    $('satWhy').textContent = s === 0 && recipe && !proved ? 'More cells need a rule with a proved repeat.' : '';
  }
  function setWidth(n) { state.satWidth = Math.min(4096, Math.max(2, Math.round(n) || 2)); controls(); if (meter) meter.mark(); fit(); CM.emit('changed'); }
  function open() {
    live = true; if (!resized()) return Promise.resolve(); CM.seq.million(); if (meter) meter.load();
    const isNew = !engine; return ready().then(() => { controls(); if (recipe && (isNew || unfit)) frame(); else if (isNew || framed !== shape()) fit(); redraw(); });
  }
  function init() {
    wrap = $('satStage'); canvas = $('satCanvas'); over = $('satOver'); octx = over.getContext('2d'); hands();
    SOURCES.forEach((t, i) => $('satSource').append(CM.el('option', { value: i, text: t }))); for (let i = 0; i < 3; i += 1) $('satCells').append(CM.el('option', { value: i })); for (let m = 2; m <= 10; m += 1) $('satMod').append(CM.el('option', { value: m, text: `mod ${m}` }));
    $('satSource').addEventListener('change', (e) => { state.satSource = Number(e.target.value); controls(); fit(); CM.emit('changed'); });
    $('satCells').addEventListener('change', (e) => { state.satCells = Number(e.target.value); controls(); fit(); CM.emit('changed'); });
    $('satMod').addEventListener('change', (e) => { CM.views.setPascalMod(Number(e.target.value)); fit(); });
    $('satWidth').addEventListener('change', (e) => setWidth(Number(e.target.value)));
    $('satIn').addEventListener('click', () => zoomBy(0.45)); $('satOut').addEventListener('click', () => zoomBy(1 / 0.45)); $('satFit').addEventListener('click', fit); $('satNear').addEventListener('click', near);
    $('satFly').addEventListener('click', () => CM.run('satellite.fly'));
    for (const [name, s] of SIGHTS) $('sights').append(CM.el('button', { type: 'button', class: 'btn', text: name, onclick: () => sight(s) }));
    meter = CM.snap.mount($('satMeter'), { get: () => state.satWidth, set: setWidth, max: 2048, sample: 24576, glide: false });
    if ('ResizeObserver' in window) new ResizeObserver(() => { if (live && resized()) redraw(); }).observe(wrap);
    controls();
  }
  CM.on('view', (tab) => { if (tab === 'satellite') open(); else { live = false; stopFly(); } });
  CM.on('look', () => { if (live) redraw(); });
  CM.on('recipe', setRecipe);

  CM.module({
    id: 'views.satellite', rack: 'views', name: 'Satellite zoom', icon: '⊕', deps: ['math.rule', 'math.recipe', 'sense.palette', 'sense.snap', 'views.sequence'],
    what: 'Scroll from numbered bubbles out to millions of cells, drawn by the graphics chip straight from the rule.',
    how: ['Scroll to zoom, drag to move, double-click to go in. Fly out goes from about 100 cells to the widest view. You can go on from there with − or the wheel, until the whole picture is a speck.',
      'Far out, each pixel is the exact average of every cell under it, so the page never draws a pattern that is not in the math. For the pyramid mod 6 and 10 it is a very close estimate from there on. For 4 billion cells it averages 12 whole lines per pixel.',
      'Far out nearly all of the sum pyramid is 0. The other digits then get more light, like a long exposure, and the page says how much.',
      'Pick a digit in the filter at the top to see only that digit. It works best far out.',
      'Paint your own picture: at line length 1000, n//1000 is the row and n%1000 is the column. Try (n//1000)*(n%1000) // 500.'],
    commands: { 'satellite.fly': flyOut },
    onToggle: (on) => { CM.views.showTab('satellite', on); $('btnPascalSat').classList.toggle('hidden', !on); },
    health: () => {
      const a = body(true), b = body(false, 1);
      if (!a.includes('plain(px);') || !b.includes('blocks(px);')) return { ok: false, msg: 'the drawing rule is missing' };
      return { ok: engineName !== 'nothing', msg: engine ? `drawn by ${engineName}` : 'ready; it starts when you open the tab' };
    },
  });
  return { init, fit, near, view, setWidth, controls, pixels, world, digitAt, ready, get engine() { return engine; }, get name() { return engineName; }, async use(name) { avoid = ['WebGPU', 'WebGL2', 'the processor'].filter((n) => n !== name); if (engine) engine.stop(); engine = null; starting = null; await ready(); draw(); return engineName; }, how, exposure, widest, limits, shaders: (kind = 0) => ({ wgsl: WGSL(kind), glsl: GLSL(kind) }), draw };
})();
