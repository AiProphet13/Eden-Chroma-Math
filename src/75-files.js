/* 75-files.js -- load a list from a file on this computer. Idea and first version: Gemini, 2026-12-26.
   The file is only read here, nothing is sent. Two promises: a number is taken as it stands or not at all (3.14 never becomes 3 and 14, 1,234 never becomes 1 and 234),
   and if something was left out or could be meant in two ways, the page says so. Every pattern has only one way to match, so no file can make it try forever. */
CM.files = (() => {
  'use strict';
  const { $, fmt } = CM;
  const LIMIT = 20 * 1024 * 1024, whole = (s) => /^[-+−]?\d+$/.test(s), numeric = (s) => /^[-+−]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(s), clean = (s) => s.replace('−', '-').replace('+', '');
  const GROUPED = /^[-+−]?\d{1,3}(?:,\d{3})+$/, digit = (s) => /\d/.test(s), year = (s) => /^(?:1[5-9]|20|21)\d\d$/.test(s);      // GROUPED: 1,234 can be one number or two
  const isName = (s) => s !== '' && !/^[-+−$€£¥#.(]*\s*\d/.test(s);                                               // can stand on top of a column
  const cut = (s) => (s.length > 24 ? `${s.slice(0, 24)}…` : s), show = (s) => (s === '' ? 'an empty cell' : `"${cut(s)}"`), no = (why) => ({ ok: false, why }), many = (n, one, more) => `${fmt(n)} ${n === 1 ? one : more}`;
  const SP = '\\f\\n\\r\\t\\v \\u1680\\u2000-\\u2006\\u2008\\u200a\\u2028\\u2029\\u205f\\u3000\\ufeff', GAP = new RegExp(`[,;${SP}]+`), WORD = new RegExp(`[;${SP}]+`), SPLIT = new RegExp(`[;=()[\\]{}"|<>${SP}]+`);      // every space except the four that people put inside numbers (1 234)

  function decode(bytes) {                                                                                       // Windows PowerShell writes UTF-16; everything else here is UTF-8
    const enc = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8'; return new TextDecoder(enc).decode(bytes);
  }
  function list(nums, say) {
    if (nums.length < 2) return no('it holds fewer than two whole numbers.');
    const max = CM.rule.MAX_LIST, more = nums.length > max; return { ok: true, count: Math.min(nums.length, max), text: nums.slice(0, max).map(clean).join(', '), say: `${more ? `the first ${fmt(max)} of ${fmt(nums.length)}` : fmt(nums.length)} numbers${say || ''}` };
  }

  /* ---------- rows and columns ---------- */
  function table(lines, sep) {
    const all = lines.map((l) => {
      const out = []; let s = '', quoted = false, shut = false, bare = true;                                                  // shut: the quotes have closed; anything glued on behind them keeps its quote mark, so two numbers never become one
      for (let i = 0; i < l.length; i += 1) {
        const ch = l[i]; if (quoted) { if (ch !== '"') s += ch; else if (l[i + 1] === '"') { s += ch; i += 1; } else { quoted = false; shut = true; } }
        else if (ch === sep) { out.push(s.trim()); s = ''; shut = false; bare = true; } else if (ch === '"' && bare) { quoted = true; bare = false; s = ''; } else { if (ch.trim()) { if (shut) s += '"'; shut = false; bare = false; } s += ch; }
      }
      out.push(s.trim()); return out;
    });
    const rows = all.filter((r) => r.some((s) => s !== '')); if (!rows.length) return null;
    const w = rows.reduce((m, r) => Math.min(m, r.length), Infinity); if (!rows.every((r) => r.slice(w).every((s) => s === ''))) return null;      // extra separators at the end of a line are fine, extra cells are not
    const used = rows[0].slice(0, w).map((_, c) => rows.some((r) => r[c] !== '')); return rows.map((r) => r.slice(0, w).filter((_, c) => used[c]));
  }
  // a column of plain numbers with empty cells between them: the row of an empty cell must not vanish without a word
  const gappy = (rows, may) => rows[0].some((_, c) => may(c) && rows.some((r) => r[c] === '') && rows.some((r) => numeric(r[c])) && rows.every((r) => r[c] === '' || numeric(r[c])));
  // does the first row hold names? years count as names only when they count up, or when the corner is empty; "2nd half" counts when plain numbers stand under it
  function named(rows) {
    const h = rows[0], rest = rows.slice(1); if (!rest.length) return false;
    const name = (s, c) => isName(s) || (/^\d/.test(s) && /\p{L}/u.test(s) && !numeric(s) && rest.some((r) => numeric(r[c])) && rest.every((r) => r[c] === '' || numeric(r[c])));
    const names = h.every((s, c) => s === '' || name(s, c)) && h.some((s) => s !== ''); if (!rest.every((r) => r.some(numeric))) return names && gappy(rest, (c) => h[c] !== '');
    if (names) return true;
    const at = [...h.keys()].filter((c) => h[c] !== '' && !isName(h[c])); if (at.length === h.length || !at.every((c) => numeric(h[c]))) return false;
    if (h[0] === '' && rest.every((r) => r[0] !== '')) return true;
    return at.length > 1 && at.every((c, i) => year(h[c]) && (!i || Number(h[c]) === Number(h[at[i - 1]]) + 1)) && rest.some((r) => at.some((c) => numeric(r[c]) && !year(r[c])));
  }
  // the last column that holds only whole numbers. head: the names, or null
  function column(rows, head, first) {
    const wide = rows[0].length, call = (c) => (head && head[c] ? `"${cut(head[c])}"` : `number ${c + 1}`), odd = (c) => rows.find((r) => !whole(r[c])), over = []; let c = wide - 1;
    for (; c >= 0 && odd(c); c -= 1) if (rows.some((r) => digit(r[c]))) over.push(c);
    if (c < 0) { const b = over.length ? over[0] : wide - 1; return no(`no column holds only whole numbers. Column ${call(b)} has ${show(odd(b)[b])} in it.`); }
    let good = 1; for (let k = 0; k < c; k += 1) if (!odd(k)) good += 1;
    return list(rows.map((r) => r[c]), `${wide > 1 || head ? ` from column ${call(c)}` : ''}${good > 1 ? `, the last of ${good} columns with whole numbers` : ''}${over.length ? `; column ${call(over[0])} was passed over because of ${show(odd(over[0])[over[0]])}` : ''}${first ? '; the first row was counted as data' : ''}`);
  }
  // rows of plain numbers: "place value" pairs (as in the OEIS b-files) give the values, anything else is read in reading order
  function flat(rows) {
    const bad = rows.flat().find((s) => !whole(s)); if (bad !== undefined) return no(`${show(bad)} is not a whole number.`);
    const w = rows[0].length, even = rows.length > 1 && w > 1 && rows.every((r) => r.length === w), n = (s) => (s.length < 25 ? BigInt(clean(s)) : null);
    if (rows.length > 2 && even && w === 2 && rows.every((r, i) => n(r[0]) !== null && (!i || n(r[0]) === n(rows[i - 1][0]) + 1n))) return list(rows.map((r) => r[1]), ' (the second of each pair; the first only counts up)');
    return list(rows.flat(), even ? `, read row by row, ${w} in each row` : '');
  }
  // one list over several lines, not a table: a label, half a bracket or a full stop hangs on one of the numbers
  function wrapped(rows) {
    const half = (s) => (s.match(/[[({]/g) || []).length !== (s.match(/[\])}]/g) || []).length, last = rows[rows.length - 1], end = last.filter((s) => s !== '').pop(), label = (s) => /[\p{L})\]]\s*[:=]\s*[-+−]?\d+$/u.test(s);
    return rows.some((r) => r.some((s) => digit(s) && !numeric(s) && (half(s) || /^%[A-Z] A\d{6}\s/.test(s))))
      || (/^[-+−]?\d+[.!?]$/.test(end) && rows.every((r) => r.every((s) => s === '' || numeric(s) || (r === last && s === end))))
      || (label(rows[0][0]) && rows.every((r) => numeric(r[0]) || label(r[0]))) || (!numeric(rows[0][0]) && /\s[-+−]?\d+$/.test(rows[0][0]) && rows.length > 1 && rows.every((r, i) => !i || numeric(r[0])));
  }
  // a rectangle of cells -> an answer, or null if it is not a table with numbers in every row
  function grid(rows, text) {
    if (named(rows)) return column(rows.slice(1), rows[0]); if (text && wrapped(rows)) return null;
    if (rows.every((r) => r.every(numeric))) return null;
    if (rows.every((r) => r.some(numeric)) || (rows[0].some((_, c) => rows.every((r) => isName(r[c]))) && gappy(rows, () => true))) return column(rows, null, rows[0].some(isName));
    return null;
  }

  /* ---------- JSON: numbers are kept as text, so a long one loses no digits ---------- */
  const MARK = String.fromCharCode(1);
  function quote(text) {
    const out = [], N = text.length; let i = 0, from = 0;
    while (i < N) {
      const ch = text.charCodeAt(i);
      if (ch === 34) { i += 1; while (i < N && text.charCodeAt(i) !== 34) i += text.charCodeAt(i) === 92 ? 2 : 1; i += 1; }
      else if (ch === 45 || (ch >= 48 && ch <= 57)) {
        let j = i + 1; for (; j < N; j += 1) { const c = text.charCodeAt(j); if (!((c >= 48 && c <= 57) || c === 43 || c === 45 || c === 46 || c === 69 || c === 101)) break; }
        const s = text.slice(i, j); if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?$/.test(s)) { out.push(text.slice(from, i), `"\\u0001${s}"`); from = j; } i = j;
      } else i += 1;
    }
    out.push(text.slice(from)); return out.join('');
  }
  function json(text) {
    const num = (v) => typeof v === 'string' && v[0] === MARK, plain = (v) => typeof v === 'string' && whole(num(v) ? v.slice(1) : v), obj = (v) => !!v && typeof v === 'object', val = (v) => (num(v) ? v.slice(1) : v === null || v === undefined ? '' : obj(v) ? '…' : String(v));
    let data; try { data = JSON.parse(quote(text)); } catch (e) { return null; }
    // real: holds numbers, not only digits written as text. spare: lies inside a table that is already in the list, so it is only counted
    const found = []; (function walk(v, name, deep, spare) {
      if (deep > 12 || !obj(v)) return;
      if (Array.isArray(v) && v.length > 1) {
        const from = name ? ` from "${cut(name)}"` : '', add = (real, get) => found.push({ n: spare ? 0 : v.length, real: real && !spare ? 1 : 0, get });
        if (!v.some(obj)) { if (v.some(num) || v.every(plain)) add(v.some(num), () => { const bad = v.find((x) => !plain(x)); return bad === undefined ? list(v.map(val), from) : no(`the list${from} has ${bad === null ? '"null"' : show(val(bad))} in it, which is not a whole number.`); }); return; }
        if (v.every((r) => Array.isArray(r) && !r.some(obj))) {
          const real = v.some((r) => r.some(num)); if (real || v.every((r, i) => !i || r.some(plain))) add(real, () => { const rows = v.map((r) => r.map(val)); return rows.every((r) => r.every(numeric)) ? flat(rows) : (rows.every((r) => r.length === rows[0].length) && grid(rows)) || no('its rows do not fit together as a table.'); }); return;
        }
        if (!v.every(obj)) { if (v.some(num)) { add(true, () => no(`the list${from} mixes numbers with other lists.`)); return; } }
        else if (!v.some(Array.isArray)) {
          const names = new Set(); let real = false, any = false; for (const r of v) for (const [k, x] of Object.entries(r)) { if (num(x)) real = true; if (plain(x)) any = true; if (!names.has(k) && !obj(x) && digit(val(x))) names.add(k); }
          if (real || any) {
            add(real, () => { const keys = [...names]; return keys.length * v.length > 4e6 ? no('its entries have too many different names in them.') : column(v.map((r) => keys.map((k) => val(r[k]))), keys); });
            for (const r of v) for (const [k, x] of Object.entries(r)) walk(x, k, deep + 2, spare || real); return;
          }
        }
      }
      for (const [k, x] of Object.entries(v)) walk(x, Array.isArray(v) ? name : k, deep + 1, spare);
    })(data, '', 0, false);
    if (!found.length) return no('there is no list of numbers in it.');
    const r = found.sort((a, b) => b.real - a.real || b.n - a.n)[0].get(); if (r.ok && found.length > 1) r.say += `; ${many(found.length - 1, 'other list', 'other lists')} in the file not used`; return r;
  }

  /* ---------- plain text: only numbers that stand alone ---------- */
  function words(t) {
    let left = 0, such = ''; const nums = [], ends = (s, set) => { let a = 0, b = s.length; while (a < b && s[a] === ',') a += 1; while (b > a && set.includes(s[b - 1])) b -= 1; return s.slice(a, b); };
    const take = (s) => { if (whole(s)) nums.push(s); else if (digit(s)) { left += 1; such = such || s; } };
    for (const w of t.replace(/(?<!\d)'|'(?!\d)/g, ' ').split(SPLIT)) {
      for (const p of ends(w, ',.:!?').split(/(?<!\d),|,(?!\d)/)) {                                               // a comma between two digits may belong to the number
        const s = ends(p, ',.:!?'), bits = s.split(','); if (bits.length < 3 || GROUPED.test(s) || bits.some((b) => /^0\d\d$/.test(b))) take(s); else bits.forEach(take);
      }
    }
    if (nums.length < 2) return no(left ? `it holds fewer than two plain whole numbers. Left out: ${many(left, 'other', 'others')}, such as "${cut(such)}".` : 'it holds fewer than two whole numbers.');
    return list(nums, ` found in the text${left ? `; ${many(left, 'other', 'others')} left out, such as "${cut(such)}"` : ''}`);
  }

  // text of a file -> { ok, text for the formula bar, say } or { ok: false, why }
  function read(name, raw) {
    const t = String(raw).replace(/^\uFEFF/, '').replace(/(?<!\d)[\u00a0\u2007\u2009\u202f]|[\u00a0\u2007\u2009\u202f](?!\d)/g, ' '), body = t.trim(); if (!body) return no('it is empty.'); if (t.includes('\u0000')) return no('it is not a text file.');
    const code = body.length < 20000 && /^\S*?(cm1\.[\w-]+)$/.exec(body); if (code) return { ok: true, text: code[1], code: true, say: 'a saved setup' };
    if (/^[[{]/.test(body)) { const r = json(body); if (r) return r; if (/\.json$/i.test(name)) return no('it is not valid JSON.'); }
    const all = t.split(/\r\n?|\n/).map((l) => l.replace(/^ +/, '')).filter((l) => l.trim()), remark = (l) => /^#(?![-+−.]?\d)/.test(l); let lines = all.filter((l) => !remark(l)), hid = all.length - lines.length;
    if (!lines.length) return no('it holds only comments.'); const h = crown(all, all.findIndex((l) => !remark(l))); if (h) { lines = [h].concat(lines); hid -= 1; }
    const r = rows(lines); if (r.ok && hid) r.say += `; ${many(hid, 'line that starts', 'lines that start')} with # not read`; return r;
  }
  // a line with # right above a table can hold its names: "#,count" or "#id,count". "# primes, by Ann" above 2,3 is only a remark
  function crown(all, at) {
    if (at < 1) return ''; const h = all[at - 1].replace(/^#\s*(?=[^\s,;])/, ''), d = all[at], sep = ['\t', ';', ','].find((s) => h.includes(s) && d.includes(s)); if (!sep || (/[,;]\s/.test(h) && !/[,;]\s/.test(d))) return '';
    const q = table([h, d], sep); return q && q.length === 2 && q[0].length > 1 && q[0].every(isName) ? h : '';
  }
  function rows(lines) {
    const p = lines.flatMap((l) => l.trim().split(/ +/));
    if (CM.rule.oneNumber(p, true)) {                                                                               // the digits of one number: in one piece, or 3.14159 26535 89793 in equal blocks
      const d = p.join('').replace('.', ''), max = CM.rule.MAX_LIST; return d.length < 8 ? no('it holds only one number.') : { ok: true, text: d.slice(0, max), count: Math.min(d.length, max), say: d.length > max ? `the first ${fmt(max)} of ${fmt(d.length)} digits, one by one` : `${fmt(d.length)} digits, one by one` };
    }
    let spread = false; for (const sep of ['\t', ';', ',']) {
      if (sep !== ',' && !lines.some((l) => l.includes(sep))) continue;      // spread: the commas of a list over several lines are known to stand between numbers
      const q = table(lines, sep), wide = q && q[0].length; if (!q || q.length < 2 || !wide) continue;
      if (wide > 1) { const r = grid(q, true); if (r) return r; spread = sep === ',' && wrapped(q); } else if (sep === ',' && q.length > 2 && !numeric(q[0][0]) && q.slice(1).every((r) => numeric(r[0]))) return isName(q[0][0]) ? column(q.slice(1), q[0]) : no(`${show(q[0][0])} is not a whole number.`);
    }
    const plain = lines.map((l) => l.split(GAP).filter(Boolean)), text = () => words(lines.join('\n'));
    // a comma between digits is a separator in a list of nothing but numbers and in a list over several lines, unless it could just as well stand inside a number
    const tight = lines.flatMap((l) => l.split(WORD)).filter((w) => /\d,\d/.test(w)).map((w) => w.replace(/^,/, '').replace(/,$/, ''));
    const unsure = tight.length > 0 && (tight.every((w) => GROUPED.test(w)) || tight.some((w) => /,0\d\d(?:,|$)/.test(w)));
    if (!plain.every((r) => r.every(numeric))) return spread && !unsure ? words(lines.join('\n').replace(/,/g, ', ')) : text();
    if (unsure) return no(`${show(tight.find((w) => GROUPED.test(w)) || tight[0])} could be one number or several. Put a space after each comma, or save it without commas inside the numbers.`);
    if (tight.length && lines.some((l) => /;|\d[^\S\r\n]+[-+−.]?\d/.test(l))) return text();
    const r = flat(plain); if (r.ok && lines.every((l) => /^[-+−]?\d+,\d+$/.test(l.trim()))) r.say += '; each comma was read as a gap between two numbers, not as a decimal comma'; return r;
  }

  async function take(files) {
    const f = files && files[0]; if (!f) return;
    try {
      if (f.size > LIMIT) { CM.shell.toast(`${cut(f.name)}: it is larger than 20 MB, too large for this page.`); return; }
      const r = read(f.name, decode(new Uint8Array(await f.arrayBuffer()))); if (!r.ok) { CM.shell.toast(`${cut(f.name)} was not loaded: ${r.why}`); return; }
      if (CM.shell.feed(r.text)) CM.shell.toast(`Loaded ${r.say}. File: ${cut(f.name)}${files.length > 1 ? '. Only the first file was read' : ''}.`);
    } catch (e) { CM.shell.toast('That file could not be read.'); }
  }
  const on = () => RACK.enabled('shell.filedrop'), carries = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files'), covered = () => !!document.querySelector('dialog[open]');

  function init() {
    $('ruleFile').addEventListener('click', () => CM.run('filedrop.pick')); $('ruleFileInput').addEventListener('change', (e) => { const l = [...e.target.files]; e.target.value = ''; take(l); });
    // anywhere on the page: a file dropped beside the bar would otherwise replace the whole page
    window.addEventListener('dragover', (e) => { if (!on() || !carries(e)) return; e.preventDefault(); if (!covered()) $('rulebar').classList.add('drop'); });
    window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('rulebar').classList.remove('drop'); });
    window.addEventListener('drop', (e) => { $('rulebar').classList.remove('drop'); if (!on() || !carries(e)) return; e.preventDefault(); if (covered()) CM.shell.toast('Close this window first, then drop the file again.'); else take([...e.dataTransfer.files]); });
  }

  CM.module({
    id: 'shell.filedrop', rack: 'shell', name: 'Load a file', icon: '⇩', deps: ['math.rule', 'views.sequence'],
    what: 'Reads a list of whole numbers from a .txt, .csv or .json file on your computer. Nothing is uploaded.',
    how: ['Press Load file, or drop a file anywhere on the page.', 'In a table, the last column that holds only whole numbers is used, and the page names it.', 'Numbers like 3.14 or 1,000 are never cut into pieces: the page refuses them or says how many it left out.'],
    commands: { 'filedrop.pick': () => $('ruleFileInput').click() },
    onToggle: (is) => $('ruleFile').classList.toggle('hidden', !is),
    health: () => {
      const want = [['a.txt', '1 4 9\n16 25', '1, 4, 9, 16, 25'], ['b.csv', 'date,value\n2026-12-25,7\n2026-12-26,9', '7, 9'], ['c.json', '[{"x1":5},{"x1":12345678901234567890}]', '5, 12345678901234567890'], ['d.txt', '1 2\n2 3\n3 5\n4 7', '2, 3, 5, 7'], ['e.csv', '3.14\n2.71', null], ['f.txt', '1,234\n5,678', null], ['g.log', 'a=12, b=-7; [99 104]', '12, -7, 99, 104']];
      for (const [n, t, w] of want) { const r = read(n, t); if ((r.ok ? r.text : null) !== w) return { ok: false, msg: `${n} was read as ${r.ok ? cut(r.text) : r.why}` }; }
      return { ok: true, msg: `${want.length} small files read right, two of them refused on purpose` };
    },
  });
  return { init, read, decode, take };
})();
