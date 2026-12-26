/* 26-share.js -- the whole setup in one short code: cm1.xxxxx. Settings are packed bit by bit, not written out as text.
   A code comes from anywhere, so it is checked before anything changes: right version, right checksum, every value inside its range, and the
   formula read by the same small parser as a typed one. If one thing is wrong, nothing is applied. */
CM.share = (() => {
  'use strict';
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const TABS = ['sequence', 'tables', 'pascal', 'orbits', 'satellite', 'spiral', 'ca2d'];      // only ever add at the end: old codes hold the place in this list
  const CELLS = 3, SPEEDS = 8, MAXLIST = 4000;
  // name, bits, how to read it from the state, how to write it back (null = refuse)
  const pick = (list) => [(v) => list.indexOf(v), (n) => (n < list.length ? list[n] : null)];
  const span = (lo, hi) => [(v) => v - lo, (n) => (n + lo <= hi ? n + lo : null)];
  const flag = [(v) => (v ? 1 : 0), (n) => n === 1];
  const FIELDS = () => [
    ['tab', 3, ...pick(TABS)], ['palette', 3, ...pick(CM.palette.IDS)], ['hideDigits', 1, ...flag],
    ['filterDigit', 4, (v) => (v === null ? 10 : v), (n) => (n === 10 ? null : n < 10 ? n : undefined)],
    ['darkZero', 2, ...span(0, 2)], ['seqMode', 1, ...pick(['mod10', 'full'])], ['wrapWidth', 6, ...span(2, 64)], ['seqSpeed', 4, ...span(1, 10)],
    ['tableOp', 1, ...pick(['mul', 'add'])], ['tableMode', 1, ...pick(['mod10', 'digroot'])], ['tableSize', 4, ...span(10, 20)],
    ['pascalMod', 4, ...span(2, 10)], ['pascalRows', 5, ...span(8, 32)],
    ['orbitType', 1, ...pick(['linear', 'quad'])], ['orbitA', 5, ...span(0, 19)], ['orbitB', 5, ...span(0, 19)], ['orbitN', 5, ...span(6, 36)], ['orbitSpeed', 3, ...span(1, SPEEDS)], ['orbitStart', 6, ...span(0, 35)],
    ['satSource', 2, ...span(0, 3)], ['satWidth', 12, ...span(2, 4096)], ['satCells', 2, ...span(0, CELLS - 1)], ['n0', 1, ...span(0, 1)],
  ];
  // these two tabs carry a few settings more, written after the rule, so every older code still opens
  const EXTRA = { spiral: () => [['spiralSize', 3, ...pick(CM.spiral.SIZES)]], ca2d: () => [['waveMod', 4, ...span(2, 10)], ['waveStart', 1, ...span(0, 1)], ['waveStep', 14, ...span(0, 9999)]] }, MAXDOTS = 255;
  // a value that does not fit is an error, never a wrong code
  function writer() { const bits = []; return { put(v, n) { if (!(v >= 0 && v < 2 ** n)) throw new Error(`share code: ${v} does not fit in ${n} bits`); for (let i = n - 1; i >= 0; i -= 1) bits.push(Math.floor(v / 2 ** i) % 2); }, bits }; }
  function sum(s) { let h = 2166136261; for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return (h ^ (h >>> 12) ^ (h >>> 24)) & 4095; }

  function encode(st) {
    if (st.tab === 'ca2d' && st.waveDots.length > MAXDOTS) return null;
    const w = writer();
    for (const [k, n, get] of FIELDS()) w.put(get(st[k]), n);
    const ids = Object.keys(CM.rule.PRESETS), at = ids.indexOf(st.preset);
    if (st.preset !== 'custom') { w.put(0, 2); w.put(at, 4); }
    else if (st.rule && st.rule.kind === 'list') {
      const s = st.rule.text.replace(/[\s;]+/g, ',').replace(/,+/g, ',').replace(/,$/, '');
      if (s.length > MAXLIST) return null;
      if (st.rule.digitString) { w.put(1, 2); w.put(s.length, 12); for (let i = 0; i < s.length; i += 3) { const c = s.slice(i, i + 3); w.put(Number(c), [0, 4, 7, 10][c.length]); } }
      else { w.put(2, 2); w.put(s.length, 12); for (const c of s) w.put('0123456789,-'.indexOf(c), 4); }
    } else {
      const s = `${st.ruleText}\n${st.startText}`; if (s.length > 1023) return null; w.put(3, 2); w.put(s.length, 10);
      for (const c of s) { const n = c.codePointAt(0); if (n > 65535) return null; if (n < 128) { w.put(0, 1); w.put(n, 7); } else { w.put(1, 1); w.put(n, 16); } }
    }
    if (EXTRA[st.tab]) for (const [k, n, get] of EXTRA[st.tab]()) w.put(get(st[k]), n);
    if (st.tab === 'ca2d') { w.put(st.waveDots.length, 8); for (const [s, c, a] of st.waveDots) { w.put(s, 14); w.put(c, 12); w.put(a, 4); } }
    if (st.palette === 'mine') { if (st.myMode === 'each' && st.myPicks) { w.put(1, 1); for (const h of st.myPicks) w.put(parseInt(h.slice(1), 16), 24); } else { w.put(0, 1); w.put(st.myHue, 9); } }      // at the very end, so every older code still opens
    while (w.bits.length % 6) w.bits.push(0);
    let body = ''; for (let i = 0; i < w.bits.length; i += 6) body += B64[parseInt(w.bits.slice(i, i + 6).join(''), 2)];
    const c = sum(body); return `cm1.${body}${B64[c >> 6]}${B64[c & 63]}`;
  }
  function decode(text) {
    const m = /cm1\.([A-Za-z0-9_-]{8,12000})\s*$/.exec(String(text).trim());
    if (!m) return { ok: false, why: 'That is not an Eden ChromaMath code. A code starts with cm1.' };
    const body = m[1].slice(0, -2), c = B64.indexOf(m[1].at(-2)) * 64 + B64.indexOf(m[1].at(-1));
    if (sum(body) !== c) return { ok: false, why: 'That code is damaged: a character is missing or changed. Copy it again.' };
    const bits = []; for (const ch of body) { const v = B64.indexOf(ch); for (let i = 5; i >= 0; i -= 1) bits.push((v >> i) & 1); }
    let p = 0; const take = (n) => { if (p + n > bits.length) throw new Error('short'); let v = 0; for (let i = 0; i < n; i += 1) v = v * 2 + bits[p + i]; p += n; return v; };
    try {
      const out = {};
      for (const [k, n, , put] of FIELDS()) { const v = put(take(n)); if (v === undefined || (v === null && k !== 'filterDigit')) throw new Error(k); out[k] = v; }
      const kind = take(2);
      if (kind === 0) {
        const ids = Object.keys(CM.rule.PRESETS), id = ids[take(4)]; if (!id || id === 'custom') throw new Error('preset');
        const q = CM.rule.PRESETS[id]; Object.assign(out, { preset: id, ruleText: q.f, startText: q.s || '1', n0: q.n0 });
      } else if (kind === 3) {
        const n = take(10); let s = ''; for (let i = 0; i < n; i += 1) s += String.fromCharCode(take(1) ? take(16) : take(7));
        const cut = s.lastIndexOf('\n'); if (cut < 0) throw new Error('rule'); Object.assign(out, { preset: 'custom', ruleText: s.slice(0, cut), startText: s.slice(cut + 1) });
      } else {
        const n = take(12); let s = '';
        if (kind === 1) for (let i = 0; i < n; i += 3) { const k = Math.min(3, n - i), v = take([0, 4, 7, 10][k]); if (v >= 10 ** k) throw new Error('digits'); s += String(v).padStart(k, '0'); }
        else for (let i = 0; i < n; i += 1) { const v = take(4); if (v > 11) throw new Error('list'); s += '0123456789,-'[v]; }
        Object.assign(out, { preset: 'custom', ruleText: s, startText: '1' });
      }
      if (EXTRA[out.tab]) for (const [k, n, , put] of EXTRA[out.tab]()) { const v = put(take(n)); if (v === null || v === undefined) throw new Error(k); out[k] = v; }
      if (out.tab === 'ca2d') {
        out.waveDots = []; const seen = new Set(); let was = 0;
        for (let i = take(8); i > 0; i -= 1) { const s = take(14), c = take(12), a = take(4); if (s < was || s > out.waveStep || c >= CM.wave.N ** 2 || a < 1 || a >= out.waveMod || seen.has(`${s} ${c}`)) throw new Error('dots'); seen.add(`${s} ${c}`); was = s; out.waveDots.push([s, c, a]); }
      }
      if (out.palette === 'mine') {
        if (take(1)) { out.myMode = 'each'; out.myPicks = [...Array(10)].map(() => `#${take(24).toString(16).padStart(6, '0')}`); }
        else { out.myMode = 'wheel'; out.myHue = take(9); if (out.myHue > 359) throw new Error('hue'); }
      }
      if (bits.length - p >= 6 || bits.slice(p).some(Boolean)) throw new Error('tail');
      const rule = CM.rule.make(out.ruleText, out.startText, out.n0); CM.rule.runNow(rule, 4, 500);
      out.rule = rule; return { ok: true, state: out };
    } catch (e) { return { ok: false, why: e instanceof CM.rule.RuleError ? `The rule inside that code does not work: ${e.message}` : 'That code holds a setting this page does not know. Nothing was changed.' }; }
  }

  CM.module({
    id: 'math.share', rack: 'math', name: 'Share codes', icon: '⇪', locked: true, deps: ['math.rule', 'sense.palette'],
    what: 'Packs the whole setup (rule, width, palette, hidden digits, every tab) into one short code or link.',
    how: ['Press Share to copy a link. The part after # is the whole setup; nothing is stored anywhere else.',
      'This page is a file on your computer, so a link opens only where the file is. To share with someone: send them the file, then the code. They paste the code into the formula bar.'],
    health: () => {
      const st = { ...CM.state, preset: 'custom', ruleText: 'x² + 1', startText: '3', rule: CM.rule.make('x² + 1', '3', 0) }, code = encode(st), back = decode(code);
      if (!back.ok) return { ok: false, msg: back.why };
      for (const [k] of FIELDS()) if (back.state[k] !== st[k]) return { ok: false, msg: `${k} did not survive the trip` };
      const i = 9, hurt = code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1);
      return { ok: back.state.ruleText === 'x² + 1' && !decode(hurt).ok, msg: `a full setup fits in ${code.length} characters, and a damaged code is refused` };
    },
  });
  return { encode, decode, TABS };
})();
