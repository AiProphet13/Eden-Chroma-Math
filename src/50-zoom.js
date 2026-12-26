/* 50-zoom.js -- the satellite view: from 100 numbered bubbles to millions of cells, smoothly.
   The graphics chip works out every cell itself from the recipe (22-recipe.js), so there is no picture to load or scale.
   Zoomed far out, one screen pixel covers many cells. Showing just one of them would draw waves that are not in the math (moire), so each pixel is the exact
   area average of ALL the cells under it, mixed as light. What you see from far away is really there.
   Drawn by WebGPU; if the browser has none, by WebGL2; if it has neither, by the processor. All three run the same rule. */
CM.zoom = (() => {
  'use strict';
  const MAXC = 6;                                          // at most 6 cells per screen pixel side, so the average always sees every cell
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
  const shift = (w, row) => (w.kind === 1 ? row / 2 + 0.5 : 0);         // the pyramid leans half a cell per row to stand up straight
  function cellAt(px, py) {
    const w = world(), row = Math.floor(view.y + py * dpr * view.c), col = Math.floor(view.x + px * dpr * view.c + shift(w, row));
    return { w, row, col, d: digitAt(w, col, row) };
  }

  /* ---------- the shader, once in each language ---------- */
  const body = (g) => {                                    // g = true for GLSL, false for WGSL; the arithmetic is written once
    const u = (n) => `${n}u`, let_ = g ? (t, n) => `${t} ${n}` : (t, n) => `var ${n}`;
    const F = (n, a, r, b) => (g ? `${r} ${n}(${a.map(([t, k]) => `${t} ${k}`).join(', ')}) {${b}}` : `fn ${n}(${a.map(([t, k]) => `${k}_: ${t === 'uint' ? 'u32' : t === 'int' ? 'i32' : t}`).join(', ')}) -> ${r === 'uint' ? 'u32' : r === 'int' ? 'i32' : r} {${a.map(([, k]) => `var ${k} = ${k}_;`).join('')}${b}}`);
    const U = 'uint', I = 'int', cu = g ? 'uint' : 'u32', ci = g ? 'int' : 'i32', cf = g ? 'float' : 'f32';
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
      F('shade', [[g ? 'vec2' : 'vec2f', 'px']], g ? 'vec3' : 'vec3f', `
        ${let_('vec2', 'a')} = S.frac_ + (px - 0.5) * S.cell; ${let_('vec2', 'b')} = a + S.cell;
        ${let_('vec3', 'sum')} = ${g ? 'vec3' : 'vec3f'}(0.0); ${let_('float', 'got')} = 0.0;
        ${let_(I, 'y0')} = ${ci}(floor(a.y)); ${let_(I, 'y1')} = ${ci}(floor(b.y));
        for (${let_(I, 'j')} = y0; j <= y1; j++) {
          ${let_('float', 'wy')} = min(b.y, ${cf}(j) + 1.0) - max(a.y, ${cf}(j)); if (wy <= 0.0) { continue; }
          ${let_(I, 'row')} = S.oy + j; ${let_('float', 'h')} = 0.0; ${let_(I, 'q')} = S.ox;
          if (S.kind == 1) { q += (row >> ${g ? '1' : '1u'}); h = 0.5 + ${sel('0.0', '0.5', '(row & 1) == 1')}; }
          ${let_('float', 'xa')} = a.x + h; ${let_('float', 'xb')} = b.x + h;
          ${let_(I, 'x0')} = ${ci}(floor(xa)); ${let_(I, 'x1')} = ${ci}(floor(xb));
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
        sum = clamp(sum / got, ${g ? 'vec3(0.0), vec3(1.0)' : 'vec3f(0.0), vec3f(1.0)'});
        return ${g ? 'mix(sum * 12.92, 1.055 * pow(sum, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), sum))' : 'mix(sum * 12.92, 1.055 * pow(sum, vec3f(1.0 / 2.4)) - 0.055, step(vec3f(0.0031308), sum))'};`),
    ].join('\n');
  };
  // one block of numbers for both languages: 16 floats/ints, then 11 colours (background + ten), then the pyramid tables
  const WGSL = () => `
    struct Set { frac_: vec2f, cell: f32, round_: f32, ox: i32, oy: i32, kind: i32, w: i32, total: u32, mu: u32, lam: u32, rows: i32, mod_: i32, parts: i32, pad0: i32, pad1: i32, bg: vec4f, pal: array<vec4f, 10>, tab: array<vec4u, 22> };
    @group(0) @binding(0) var<uniform> S: Set;
    @group(0) @binding(1) var<storage, read> words: array<u32>;
    fn TAB(z: u32, i: u32) -> vec4u { return S.tab[z * 11u + i]; }
    fn PAL(d: i32) -> vec4f { return S.pal[d]; }
    fn WORD(i: u32) -> u32 { return words[i]; }
    ${body(false)}
    @vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
    @fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f { return vec4f(shade(p.xy), 1.0); }`;
  const GLSL = () => `#version 300 es
    precision highp float; precision highp int; precision highp usampler2D;
    layout(std140) uniform Set { vec2 frac_; float cell; float round_; int ox; int oy; int kind; int w; uint total; uint mu; uint lam; int rows; int mod_; int parts; int pad0; int pad1; vec4 bg; vec4 pal[10]; uvec4 tab[22]; } S;
    uniform usampler2D words; uniform float tall; out vec4 ink;
    uvec4 TAB(uint z, uint i) { return S.tab[z * 11u + i]; }
    vec4 PAL(int d) { return S.pal[d]; }
    uint WORD(uint i) { return texelFetch(words, ivec2(int(i & 1023u), int(i >> 10u)), 0).r; }
    ${body(true)}
    void main() { ink = vec4(shade(vec2(gl_FragCoord.x, tall - gl_FragCoord.y)), 1.0); }`;

  function settings(v = view) {
    const w = world(), buf = new ArrayBuffer(16 * 4 + 11 * 16 + 22 * 16), f = new Float32Array(buf), i = new Int32Array(buf), u = new Uint32Array(buf);
    const ox = Math.floor(v.x), oy = Math.floor(v.y), size = 1 / v.c / dpr;                       // size of one cell in page pixels
    f[0] = v.x - ox; f[1] = v.y - oy; f[2] = v.c; f[3] = Math.min(1, Math.max(0, (size - 7) / 5));
    i[4] = ox; i[5] = oy; i[6] = w.kind; i[7] = w.w; u[8] = w.total; u[9] = recipe ? recipe.mu : 0; u[10] = recipe ? recipe.lam : 0; i[11] = w.rows;
    const pl = CM.recipe.plan(state.pascalMod); i[12] = pl.M; i[13] = pl.parts.length;
    BG.forEach((c, k) => { f[16 + k] = c; }); f[19] = 1;
    for (let d = 0; d < 10; d += 1) {
      const c = CM.palette.unhex(CM.palette.style(d).bg), dim = CM.dimmed(d) ? 0.03 : 1;
      for (let k = 0; k < 3; k += 1) f[20 + d * 4 + k] = c[k] * dim + BG[k] * (1 - dim); f[23 + d * 4] = 1;
    }
    pl.parts.forEach((c, z) => { const o = 60 + z * 44; for (let k = 0; k < c.P; k += 1) { u[o + k * 4] = c.F[k]; u[o + k * 4 + 1] = c.I[k]; } u[o + 36] = c.p; u[o + 37] = c.q; u[o + 40] = c.P; u[o + 41] = c.join; });
    return buf;
  }

  /* ---------- three painters ---------- */
  async function webgpu(cv) {
    if (!navigator.gpu) return null;
    const ad = await navigator.gpu.requestAdapter(); if (!ad) return null;
    const dev = await ad.requestDevice(), ctx = cv.getContext('webgpu'); if (!ctx) { dev.destroy(); return null; }
    const format = navigator.gpu.getPreferredCanvasFormat(); ctx.configure({ device: dev, format, alphaMode: 'opaque' });
    dev.pushErrorScope('validation');
    const mod = dev.createShaderModule({ code: WGSL() });
    const pipe = await dev.createRenderPipelineAsync({ layout: 'auto', vertex: { module: mod, entryPoint: 'vs' }, fragment: { module: mod, entryPoint: 'fs', targets: [{ format }] }, primitive: { topology: 'triangle-list' } });
    const err = await dev.popErrorScope(); if (err) { dev.destroy(); throw new Error(err.message); }
    const ub = dev.createBuffer({ size: 592, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    let sb = null, bind = null, gone = false;
    dev.lost.then((i) => { gone = true; if (i.reason !== 'destroyed') lost('WebGPU'); });
    const paint = (viewTex) => { const e = dev.createCommandEncoder(), p = e.beginRenderPass({ colorAttachments: [{ view: viewTex, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] }); p.setPipeline(pipe); p.setBindGroup(0, bind); p.draw(3); p.end(); return e; };
    return {
      name: 'WebGPU', data(words) { if (sb) sb.destroy(); sb = dev.createBuffer({ size: words.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); dev.queue.writeBuffer(sb, 0, words); bind = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ub } }, { binding: 1, resource: { buffer: sb } }] }); },
      draw() { if (gone) return; dev.queue.writeBuffer(ub, 0, settings()); dev.queue.submit([paint(ctx.getCurrentTexture().createView()).finish()]); },
      async read(w, h) {                                                             // draw the same view into memory and hand back its pixels (used by the tests)
        const t = dev.createTexture({ size: [w, h], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC }), row = Math.ceil((w * 4) / 256) * 256, b = dev.createBuffer({ size: row * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
        dev.queue.writeBuffer(ub, 0, settings()); const e = paint(t.createView()); e.copyTextureToBuffer({ texture: t }, { buffer: b, bytesPerRow: row }, [w, h]); dev.queue.submit([e.finish()]);
        await b.mapAsync(GPUMapMode.READ); const s = new Uint8Array(b.getMappedRange()), o = new Uint8Array(w * h * 4), sw = format.startsWith('bgra');
        for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const a = y * row + x * 4, c = (y * w + x) * 4; o[c] = s[a + (sw ? 2 : 0)]; o[c + 1] = s[a + 1]; o[c + 2] = s[a + (sw ? 0 : 2)]; o[c + 3] = 255; }
        b.unmap(); b.destroy(); t.destroy(); return o;
      },
      stop() { gone = true; dev.destroy(); },
    };
  }
  function webgl(cv) {
    const gl = cv.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true }); if (!gl) return null;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o) || 'shader'); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(float(gl_VertexID & 1) * 4.0 - 1.0, float(gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, GLSL())); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) || 'link');
    gl.useProgram(pr); gl.bindVertexArray(gl.createVertexArray()); gl.uniformBlockBinding(pr, gl.getUniformBlockIndex(pr, 'Set'), 0);
    const ub = gl.createBuffer(), tex = gl.createTexture(), tall = gl.getUniformLocation(pr, 'tall'); gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost('WebGL2'); });
    const draw = (h) => { gl.viewport(0, 0, cv.width, cv.height); gl.bindBuffer(gl.UNIFORM_BUFFER, ub); gl.bufferData(gl.UNIFORM_BUFFER, settings(), gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ub); gl.uniform1f(tall, h); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    return {
      name: 'WebGL2', data(words) { const r = Math.ceil(words.length / 1024), full = new Uint32Array(1024 * r); full.set(words); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32UI, 1024, r, 0, gl.RED_INTEGER, gl.UNSIGNED_INT, full); },
      draw() { draw(cv.height); },
      async read(w, h) { draw(cv.height); const o = new Uint8Array(w * h * 4), t = new Uint8Array(w * h * 4); gl.readPixels(0, cv.height - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, t); for (let y = 0; y < h; y += 1) o.set(t.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); return o; },
      stop() { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); },
    };
  }
  // the same rule on the processor: the fallback painter, and the referee for the other two
  function pixels(w, h, step = 1, from = 0, to = h) {          // rows from..to only, so a slow processor can paint in slices
    const f = new Float32Array(settings()), W0 = world(), o = new Uint8ClampedArray(w * (to - from) * 4), col = [...Array(10)].map((_, d) => [f[20 + d * 4], f[21 + d * 4], f[22 + d * 4]]), c = view.c * step, rnd = f[3];
    for (let y = from; y < to; y += 1) {
      const ya = view.y + y * c, yb = ya + c;
      for (let x = 0; x < w; x += 1) {
        let r = 0, g = 0, b = 0, got = 0;
        for (let j = Math.floor(ya); j <= Math.floor(yb); j += 1) {
          const wy = Math.min(yb, j + 1) - Math.max(ya, j); if (wy <= 0) continue;
          const s = shift(W0, j), xa = view.x + x * c + s, xb = xa + c;
          for (let i = Math.floor(xa); i <= Math.floor(xb); i += 1) {
            const wx = Math.min(xb, i + 1) - Math.max(xa, i); if (wx <= 0) continue;
            const d = digitAt(W0, i, j); let k = d < 0 ? BG : col[d];
            if (d >= 0 && rnd > 0) { const cv = Math.min(1, Math.max(0, (0.43 - Math.hypot((xa + xb) / 2 - i - 0.5, (ya + yb) / 2 - j - 0.5)) / c + 0.5)), t = 1 - rnd + rnd * cv; k = k.map((v, q) => BG[q] + (v - BG[q]) * t); }
            const q = wx * wy; r += k[0] * q; g += k[1] * q; b += k[2] * q; got += q;
          }
        }
        const a = ((y - from) * w + x) * 4; o[a] = CM.palette.gam(r / got) * 255; o[a + 1] = CM.palette.gam(g / got) * 255; o[a + 2] = CM.palette.gam(b / got) * 255; o[a + 3] = 255;
      }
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
    const quick = () => { const step = 6, w = Math.ceil(cv.width / step), h = Math.ceil(cv.height / step), t = document.createElement('canvas'); t.width = w; t.height = h; t.getContext('2d').putImageData(new ImageData(view.c * step > 1.5 ? rough(w, h, step) : pixels(w, h, step), w, h), 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(t, 0, 0, w * step, h * step); };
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
  function inView() {
    const w = world(), x0 = Math.max(w.x0, view.x), x1 = Math.min(w.x1, view.x + W * view.c), y0 = Math.max(0, view.y), y1 = Math.min(w.rows, view.y + H * view.c);
    if (x1 <= x0 || y1 <= y0) return 0;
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
    $('satScale').textContent = view.c <= 1 ? `1 cell = ${(1 / view.c).toFixed(1 / view.c < 10 ? 1 : 0)} pixels wide` : `1 pixel = the average of ${per.toFixed(per < 10 ? 1 : 0)} cells`;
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
    ticking = false; if (!live) return; const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (fly) flyStep(now);
    else if (goal.on) {
      const k = 1 - Math.exp(-dt * 16), px = goal.px * W, py = goal.py * H, ax = view.x + px * view.c, ay = view.y + py * view.c;
      view.c *= (goal.c / view.c) ** k; if (Math.abs(Math.log(goal.c / view.c)) < 0.002) { view.c = goal.c; goal.on = false; }
      view.x = ax - px * view.c; view.y = ay - py * view.c; keepIn(); dirty = true;
    }
    if (dirty) draw();
    if (goal.on || fly || dirty) { ticking = true; requestAnimationFrame(tick); }
  }
  const limits = () => ({ lo: 1 / (72 * dpr), hi: Math.min(MAXC, Math.max(fitC(), 1 / (12 * dpr))) });
  const fitC = () => { const w = world(); return Math.max((w.x1 - w.x0) / W, w.rows / H) * 1.03; };
  function keepIn() {                                                                      // some of the picture always stays on screen
    const w = world(), mx = W * view.c, my = H * view.c, gx = Math.min(mx, w.x1 - w.x0) * 0.25, gy = Math.min(my, w.rows) * 0.25;
    view.x = Math.min(w.x1 - gx, Math.max(w.x0 - mx + gx, view.x)); view.y = Math.min(w.rows - gy, Math.max(-my + gy, view.y));
  }
  function zoomBy(f, px = 0.5, py = 0.5) { stopFly(); const l = limits(); goal.c = Math.min(l.hi, Math.max(l.lo, (goal.on ? goal.c : view.c) * f)); goal.px = px; goal.py = py; goal.on = true; wake(); }
  function place(c, whole) {
    const w = world(); view.c = c; goal.on = false;
    view.x = whole || (w.x1 - w.x0) < W * c ? (w.x0 + w.x1) / 2 - (W * c) / 2 : w.kind === 1 ? -(W * c) / 2 : w.x0 - W * c * 0.02;
    view.y = w.rows < H * c ? (w.rows - H * c) / 2 : -H * c * 0.02; redraw();
  }
  function fit() { stopFly(); place(Math.min(MAXC, fitC())); }
  function near() { stopFly(); place(Math.min(10 / H, 10 / W) * 1.6 < 1 / (72 * dpr) ? 1 / (72 * dpr) : Math.max(1 / (72 * dpr), 10.6 / H)); }
  let fly = null;
  function stopFly() { fly = null; }
  function flyOut() { near(); const c1 = Math.min(MAXC, fitC()); if (CM.calm()) { place(c1); return; } const a = { ...view }; place(c1); const b = { ...view }; Object.assign(view, a); fly = { a, b, t0: performance.now(), ms: 6500 }; wake(); }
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
      if (held.size === 1) { goal.on = false; view.x -= (e.clientX - was[0]) * dpr * view.c; view.y -= (e.clientY - was[1]) * dpr * view.c; keepIn(); redraw(); return; }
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
  let serial = 0, meter = null, unfit = true;              // unfit: the digits were not ready when the picture was framed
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
    live = true; if (!size()) return Promise.resolve(); CM.seq.million(); if (meter) meter.load();
    const isNew = !engine; return ready().then(() => { controls(); if (recipe && (isNew || unfit)) frame(); else if (isNew) fit(); redraw(); });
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
    if ('ResizeObserver' in window) new ResizeObserver(() => { if (live && size()) redraw(); }).observe(wrap);
    controls();
  }
  CM.on('view', (tab) => { if (tab === 'satellite') open(); else { live = false; stopFly(); } });
  CM.on('look', () => { if (live) redraw(); });
  CM.on('recipe', setRecipe);

  CM.module({
    id: 'views.satellite', rack: 'views', name: 'Satellite zoom', icon: '⊕', deps: ['math.rule', 'math.recipe', 'sense.palette', 'sense.snap', 'views.sequence'],
    what: 'Scroll from numbered bubbles out to millions of cells, drawn by the graphics chip straight from the rule.',
    how: ['Scroll to zoom, drag to move, double-click to go in. Fly out goes from about 100 cells to the widest view. The largest sizes are too big to see whole: you move through them.',
      'Far out, each pixel is the exact average of every cell under it, so the page never draws a pattern that is not in the math.',
      'Pick a digit in the filter at the top to see only that digit. It works best far out.',
      'Paint your own picture: at line length 1000, n//1000 is the row and n%1000 is the column. Try (n//1000)*(n%1000) // 500.'],
    commands: { 'satellite.fly': flyOut },
    onToggle: (on) => { CM.views.showTab('satellite', on); $('btnPascalSat').classList.toggle('hidden', !on); },
    health: () => {
      const a = body(true), b = body(false);
      if (!a.includes('part(') || !b.includes('fn shade')) return { ok: false, msg: 'the drawing rule is missing' };
      return { ok: engineName !== 'nothing', msg: engine ? `drawn by ${engineName}` : 'ready; it starts when you open the tab' };
    },
  });
  return { init, fit, near, view, setWidth, controls, pixels, world, digitAt, ready, get engine() { return engine; }, get name() { return engineName; }, async use(name) { avoid = ['WebGPU', 'WebGL2', 'the processor'].filter((n) => n !== name); if (engine) engine.stop(); engine = null; starting = null; await ready(); draw(); return engineName; }, shaders: () => ({ wgsl: WGSL(), glsl: GLSL() }), draw };
})();
