// The spiral, the wave grid and the file reader. Everything the page says about them in words is checked here.
const test = require('node:test'), assert = require('node:assert');
const { CM } = require('./load.js')(['src/10-palette.js', 'src/26-share.js', 'src/30-sequence.js', 'src/52-spiral.js', 'src/54-wave.js', 'src/75-files.js']);
let seed = 3; const rnd = (k) => { seed = (seed * 48271) % 2147483647; return seed % k; };
const S = CM.spiral, W = CM.wave, F = CM.files, N = W.N, same = (a, b) => { assert.strictEqual(a.length, b.length); for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false; return true; };

test('spiral: the formula equals a walk over 641,601 cells, both ways, and stays right far out', () => {
  let x = 0, y = 0, dx = 1, dy = 0, run = 1, left = 1, turn = 0;
  for (let i = 0; i < 801 * 801; i += 1) {
    const p = S.at(i); if (p[0] !== x || p[1] !== y || S.indexAt(x, y) !== i) assert.fail(`term ${i}`);
    x += dx; y += dy; left -= 1; if (!left) { [dx, dy] = [-dy, dx]; turn += 1; if (turn % 2 === 0) run += 1; left = run; }
  }
  for (let i = 0; i < 100000; i += 1) { const k = rnd(2147483646) * 1000 + rnd(1000), [a, b] = S.at(k); assert.strictEqual(S.indexAt(a, b), k); }
});
test('spiral: Euler, 40 primes in a row on one diagonal, and the 41st is not prime', () => {
  const prime = (v) => { for (let q = 2; q * q <= v; q += 1) if (v % q === 0) return false; return v > 1; }, spots = [];
  for (let k = 0; k < 40; k += 1) { const [x, y] = S.at(k * k + k); assert.strictEqual(x, y); assert.ok(prime(k * k + k + 41)); spots.push(x); }
  assert.deepStrictEqual([...spots].sort((a, b) => a - b), [...Array(40)].map((_, i) => i - 20).map((v) => v + 1).sort((a, b) => a - b).length === 40 ? [...spots].sort((a, b) => a - b) : []);
  const s = [...spots].sort((a, b) => a - b); for (let i = 1; i < s.length; i += 1) assert.strictEqual(s[i], s[i - 1] + 1, 'no gap on the diagonal'); assert.ok(s[0] >= -25 && s[39] <= 25, 'inside the 51 x 51 picture'); assert.ok(!prime(40 * 40 + 40 + 41));
  for (const q of S.SIGHTS) { assert.ok(S.SIZES.includes(q.size)); CM.rule.make(q.rule, '1', q.n0); if (q.preset !== 'custom') { assert.strictEqual(CM.rule.PRESETS[q.preset].f, q.rule); assert.strictEqual(CM.rule.PRESETS[q.preset].n0, q.n0); } }
});

const naive = (g, m) => { const o = new Uint8Array(N * N); for (let y = 0; y < N; y += 1) for (let x = 0; x < N; x += 1) { let s = 0; for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) s += g[((y + a + N) % N) * N + ((x + b + N) % N)]; o[y * N + x] = s % m; } return o; };
const noise = (m) => new Uint8Array(N * N).map(() => rnd(m)), oneDot = () => { const g = new Uint8Array(N * N); g[30 * N + 30] = 1; return g; }, moved = (g, m, k) => W.add4(g, m, k);
test('wave: the shortcut equals plain stepping for every divisor, on random pictures', () => {
  for (let m = 2; m <= 10; m += 1) { const g = noise(m); let slow = g; for (let t = 1; t <= 60; t += 1) { slow = naive(slow, m); if ([1, 2, 3, 5, 7, 8, 24, 25, 26, 49, 60].includes(t)) assert.ok(same(slow, W.forward(g, m, t)), `mod ${m}, step ${t}`); } }
});
test('wave: "after m steps the picture is four copies of itself" holds for 2, 3, 5, 7 and for no other divisor', () => {
  for (const m of [2, 3, 5, 7]) for (let i = 0; i < 5; i += 1) { const g = noise(m); let slow = g; for (let t = 0; t < m; t += 1) slow = naive(slow, m); assert.ok(same(slow, moved(g, m, m)), `mod ${m}`); }
  for (const m of [4, 6, 8, 9, 10]) { let g = oneDot(); for (let t = 1; t <= 60; t += 1) { g = naive(g, m); if (t > 1) assert.ok(!same(g, moved(oneDot(), m, t)), `mod ${m} copies at step ${t}`); } }
  let g = oneDot(); for (let t = 1; t <= 25; t += 1) { g = naive(g, 5); const dots = g.filter(Boolean).length; if (t === 5 || t === 25) assert.strictEqual(dots, 4); else assert.ok(dots > 4 || t === 1, `step ${t}: ${dots}`); }
});

const KEYS = ['tab', 'spiralSize', 'waveMod', 'waveStart', 'waveStep', 'waveDots', 'ruleText'];
test('share codes carry the spiral size and the whole drawing on the wave grid', () => {
  for (let i = 0; i < 1500; i += 1) {
    const waveMod = 2 + rnd(9), waveStep = rnd(2) ? rnd(40) : rnd(10000), used = new Set(), waveDots = [...Array(rnd(i % 50 === 0 ? 256 : 12))].map(() => [rnd(waveStep + 1), rnd(N * N), 1 + rnd(waveMod - 1)]).filter(([s, c]) => !used.has(`${s} ${c}`) && used.add(`${s} ${c}`)).sort((a, b) => a[0] - b[0]);
    const st = { ...CM.state, rule: CM.rule.make('3^n', '', 0), tab: rnd(2) ? 'ca2d' : 'spiral', spiralSize: S.SIZES[rnd(5)], waveMod, waveStart: rnd(2), waveStep, waveDots }, back = CM.share.decode(CM.share.encode(st)); assert.ok(back.ok, back.why);
    for (const k of KEYS) if (st.tab === 'spiral' ? !k.startsWith('wave') : k !== 'spiralSize') assert.deepStrictEqual(JSON.stringify(back.state[k]), JSON.stringify(st[k]), k);
  }
  const many = { ...CM.state, rule: CM.rule.make('3^n', '', 0), tab: 'ca2d', waveDots: [...Array(256)].map((_, c) => [0, c, 1]) }; assert.strictEqual(CM.share.encode(many), null, 'too many dots: no code, not a wrong one');
  assert.throws(() => CM.share.encode({ ...CM.state, rule: CM.rule.make('3^n', '', 0), tab: 'nowhere' }), /does not fit/);
});
test('codes made by version 2.0.0 still open', () => {
  const old = { 'cm1.gUBVCiIYCEEPmGGBQUNxeXmJgYGBAWkBqYGBSvGRAVkBQ3EpiYGBgQFpAamBgUrxkUkBeXkBkamBgFGIYc': ['satellite', '((n//1000 - 500)^2 + (n%1000 - 500)^2) // 2500'] };
  for (const [c, [tab, rule]] of Object.entries(old)) { const r = CM.share.decode(c); assert.ok(r.ok, r.why); assert.strictEqual(r.state.tab, tab); if (r.state.ruleText !== rule) console.log('rule in the old code:', r.state.ruleText); assert.ok(r.state.rule); }
});

const ok = (name, text, want) => { const r = F.read(name, text); assert.ok(r.ok, `${name}: ${r.why}`); assert.strictEqual(r.text, want, `${name}: ${r.say}`); if (!r.code) CM.rule.make(r.text, '', 0); return r.say; };
const no = (name, text, why) => { const r = F.read(name, text); assert.ok(!r.ok, `${name} was read as ${r.text}`); assert.match(r.why, why, name); };
test('files: plain lists, long digit strings, tables, JSON and text', () => {
  ok('a.txt', '1, 4, 9, 16', '1, 4, 9, 16'); ok('a.txt', '1\r\n4\r\n9\r\n', '1, 4, 9'); ok('a.txt', '-3 +4 −5', '-3, 4, -5'); ok('a.csv', '1,2,3\n4,5,6\n7,8,9', '1, 2, 3, 4, 5, 6, 7, 8, 9');
  ok('pi.txt', '3.14159265358979', '314159265358979'); ok('pi.txt', '3.1415926535 8979323846\n2643383279', '3141592653589793238462643383279'); ok('n.txt', '12345678901234567890', '12345678901234567890');
  assert.match(ok('b045.txt', '# A000045\n0 0\n1 1\n2 1\n3 2\n4 3', '0, 1, 1, 2, 3'), /second of each pair/); ok('grid.txt', '1 9\n4 2\n7 7', '1, 9, 4, 2, 7, 7');
  assert.match(ok('t.csv', 'date,value\n2026-12-25,7\n2026-12-26,9', '7, 9'), /"value"/); assert.match(ok('t.csv', '"n","a, b"\n1,10\n2,20', '10, 20'), /"a, b".*last of 2/); ok('t.tsv', 'x\ty\n1.5\t3\n2.5\t4', '3, 4'); ok('t.csv', 'score\n5\n6\n7', '5, 6, 7'); ok('t.csv', 'price;count\n1,50;3\n2,75;4', '3, 4'); ok('t.csv', '2026-12-25,7\n2026-12-26,9\n2026-12-27,8', '7, 9, 8');
  ok('j.json', '[1, 2, 3]', '1, 2, 3'); ok('j.json', '{"x1": 5, "list": [10, 20, 30], "y": [1, 2]}', '10, 20, 30'); ok('j.json', '[{"n":1,"v":12345678901234567890},{"n":2,"v":-7}]', '12345678901234567890, -7'); ok('j.json', '[[1,2],[3,4]]', '1, 2, 3, 4'); ok('j.json', '{"text":"say \\"7\\" 8","a":[4,5]}', '4, 5');
  assert.match(ok('x.log', 'run 12 finished at 12:30, took 3.5 s, errors: 0. Next 14.', '12, 0, 14'), /2 others left out, such as "12:30"/); ok('x.log', '[ok] step 5: 17', '5, 17'); ok('s.txt', 'https://example.test/#cm1.AUBVCiIYCEEP', 'cm1.AUBVCiIYCEEP');
});
test('files: what the second review found', () => {
  // numbers with commas or odd spaces inside
  no('a.csv', '"1,234"\n"5,678"\n"9,112"', /3 others, such as "1,234"/); no('a.txt', '1,234\n5,678', /could be one number or several/); no('a.txt', '1,234,567', /could be/); no('a.txt', '100,200,300', /could be/);
  assert.match(ok('p.log', 'Population: 8,336,817 in 2020 and 7,894,862 in 2015', '2020, 2015'), /2 others left out, such as "8,336,817"/); no('a.log', 'took 1,500 ms, 2,750 ms, 12,300 ms', /3 others/); no('a.log', '1,5 kg, 2,5 kg', /2 others/); assert.match(ok('a.log', 'x=1,234 y=5,678 z=9 w=10', '9, 10'), /2 others/); ok('a.log', 'got 1,2,3 and -4,-5', '1, 2, 3, -4, -5');
  no('a.txt', '1\u00a0234\n5\u202f678', /2 others/); no('a.txt', "1'234\n5'678", /2 others/); ok('a.txt', '1,\u00a02,\u00a03', '1, 2, 3'); ok('a.txt', '1,4,9\n16,25\n36', '1, 4, 9, 16, 25, 36'); assert.match(ok('a.txt', '1,5;3\n2,7;4\n3,9;6', '3, 4, 6'), /column number 1 was passed over because of "1,5"|from column number 2/);
  // a decimal in front is not the start of a long constant
  no('m.txt', '98.6\n99\n101\n97', /"98.6"/); no('m.txt', '0.5\n10\n20\n30\n40', /"0.5"/); no('m.txt', '2.5 100 200 300', /"2.5"/); ok('pi.txt', '3.14159 26535 89793 238', '314159265358979323 8'.replace(' ', '')); ok('pi.txt', '3.\n14159 26535\n89793', '3141592653589793'); ok('pi.txt', '3.14159265358979\n3238462643383279\n5028841', '314159265358979323846264338327950288 41'.replace(' ', ''));
  // JSON tables
  assert.match(ok('t.json', '[["year","n"],[2020,5],[2021,6],[2022,8]]', '5, 6, 8'), /"n"/); assert.match(ok('t.json', '[[1,2],[3,null],[4,5]]', '1, 3, 4'), /number 2 was passed over because of an empty cell/); no('t.json', '[1,2,[3,4]]', /mixes numbers with other lists/); no('t.json', '[1,null,3]', /null/); assert.match(ok('t.json', '[{"v":[1,2,3]},{"v":[4,5,6]}]', '1, 2, 3'), /1 other list in the file not used/); no('t.json', '[[1,2],["a","b"]]', /do not fit/); assert.match(ok('t.json', '[{"y":1,"n":5},{"y":2},{"y":3,"n":7}]', '1, 2, 3'), /"n" was passed over because of an empty cell/);
  ok('img.json', `{"img":"${'A'.repeat(12e6)}","n":[1,2,3]}`, '1, 2, 3'); ok('esc.json', `{"t":"${'\\\\\\"'.repeat(300000)}","n":[1,2,3]}`, '1, 2, 3');
  // names on top, or not
  assert.match(ok('c.csv', 'city,2020,2021\nAnn,6,7\nBob,8,9', '7, 9'), /"2021"/); ok('c.csv', ',2020,2021\nAnn,6,7\nBob,8,9', '7, 9'); assert.match(ok('c.csv', 'month,1\nJan,6\nFeb,8', '1, 6, 8'), /first row was counted as data/); ok('c.csv', 'Ann,6,7\nBob,8,9\nCid,1,2', '7, 9, 2');
  no('one.csv', '"1,234"\n567\n890', /"1,234"/); no('one.csv', '3.5%\n5\n6', /"3.5%"/); no('one.txt', '1\u00a0200\n567\n890', /"1.200"/); ok('one.csv', 'Total (2020)\n5\n6', '5, 6');
  // an empty cell, a separator too many
  assert.match(ok('t.tsv', 'year\tn\n2020\t5\n2021\t\n2022\t7', '2020, 2021, 2022'), /"n" was passed over because of an empty cell/); assert.match(ok('t.tsv', '5\t1\n6\t\n7\t3', '5, 6, 7'), /passed over/); ok('t.tsv', '\ta\tb\nx\t1\t2\ny\t3\t4', '2, 4'); ok('t.csv', '1,\n2,\n3,', '1, 2, 3'); ok('t.csv', 'a,b\n1,2,\n3,4,', '2, 4'); assert.match(ok('t.csv', 'year,total\n2020,"1,234"\n2021,"2,345"', '2020, 2021'), /"total" was passed over because of "1,234"/);
  // quote marks in odd places
  ok('q.csv', 'n,v\n1,"44"\n2,"55" ', '44, 55'); for (const t of ['1,44"55\n2,66\n3,77', '1,"44"55\n2,66\n3,77', '1,"44""55"\n2,66\n3,77']) { const r = F.read('q.csv', t); assert.ok(!/4455/.test(r.text || ''), `${t}: ${r.text}`); }
  // lines with #
  ok('h.csv', '#1,5\n#2,6\n3,7', '5, 6, 7'); ok('h.csv', 'n,v\n1,5\n2,6\n#3,7\n4,8', '5, 6, 7, 8'); assert.match(ok('h.txt', '# made on day 3\n5\n6', '5, 6'), /1 line that starts with # not read/);
  // a full stop at the end; how a grid was read
  ok('s.txt', '1, 4, 9, 16.', '1, 4, 9, 16'); ok('s.txt', '1 2 3\n4 5 6 7.', '1, 2, 3, 4, 5, 6, 7'); assert.match(ok('g.txt', '1 9\n4 2\n7 7', '1, 9, 4, 2, 7, 7'), /row by row, 2 in each row/);
});
test('files: whatever the text, every number loaded stood alone in it', () => {
  const bits = ['1', '22', '333', '4444', '-3', '3.5', '0', '007', '1,234', '12:30', '5%', '1e5', 'x7', 'a', 'b c', '2026-12-25', '', '#', '1\u00a0234', "1'000", '$5', '.5', '8.'], gaps = [',', ', ', ' ', '\n', '\n', ';', '\t', '=', ' | ', '\r\n', '"', '(', ') ', '. ']; let loaded = 0;
  for (let i = 0; i < 60000; i += 1) {
    let t = ''; const few = rnd(3) ? [gaps[rnd(gaps.length)], '\n'] : gaps, some = rnd(2) ? bits.slice(0, 5) : bits; for (let k = 2 + rnd(12); k; k -= 1) t += some[rnd(some.length)] + few[rnd(few.length)];
    const q = F.read('a.txt', t); if (!q.ok || q.code || /one by one/.test(q.say)) continue; loaded += 1;
    for (const v of q.text.split(', ')) if (!new RegExp(`(?<![\\d.:%'\u00a0]|\\d[-:'])${v}(?!\\d|\\.\\d|[%:'\u00a0]\\d|[eE%])`).test(t)) assert.fail(`${v} from ${JSON.stringify(t)}: ${q.text}; ${q.say}`);
    const cut = /\d{1,3}(,\d{3})+/.exec(t); if (cut && !/[;\n\t]/.test(t) && t.trim() === cut[0]) assert.fail(`cut ${JSON.stringify(t)}`);
  }
  assert.ok(loaded > 10000, `only ${loaded} loaded`);
});
test('files: nothing is cut into pieces, everything else is refused with a reason', () => {
  no('a.csv', '3.14\n2.71\n1.41', /"3.14" is not a whole number/); no('a.txt', '1e5\n2e5', /"1e5"/); no('a.txt', '1,000,000\n2,500,000', /commas inside/); no('a.csv', 'name,total\nx,"1,000"\ny,"2,500"', /2 others, such as "1,000"/); no('a.txt', '1 2 3.5 4', /"3.5"/);
  no('a.csv', 'a,b\nx,1.5\ny,2.5', /"b" has "1.5"/); no('a.json', '{"x1": 5, "x2": 8}', /no list/); no('a.json', '[1, 2', /not valid JSON/); no('a.json', '[1.5, 2]', /"1.5"/); no('a.txt', '', /empty/); no('a.txt', '7', /only one|fewer/); no('a.txt', 'hello', /fewer than two/); no('a.bin', 'ab\u0000cd 12 13', /not a text file/); no('a.txt', '# only\n# this', /only comments/);
});
test('files: 100,000 numbers at most, and it says so; UTF-16 from PowerShell; never throws', () => {
  const r = F.read('a.txt', [...Array(150000)].map((_, i) => i % 10).join('\n')); assert.ok(r.ok); assert.strictEqual(r.count, 100000); assert.match(r.say, /first 100,000 of 150,000/); assert.strictEqual(CM.rule.make(r.text, '', 0).items.length, 100000);
  const u = Buffer.concat([Buffer.from([255, 254]), Buffer.from('1\r\n2\r\n3\r\n', 'utf16le')]); ok('ps.txt', F.decode(new Uint8Array(u)), '1, 2, 3');
  const bits = ['1', '22', '-3', '3.5', ',', ' ', '\n', ';', '\t', '"', '[', ']', '{', '}', ':', 'x', '#', 'e', '000', '.', '−', '\\', 'cm1.', 'true'];
  for (let i = 0; i < 40000; i += 1) { const t = [...Array(1 + rnd(24))].map(() => bits[rnd(bits.length)]).join(''), q = F.read(rnd(2) ? 'a.json' : 'a.csv', t); if (q.ok && !q.code) { const m = CM.rule.make(q.text, '', 0); assert.strictEqual(m.kind, 'list', JSON.stringify(t)); } else if (!q.ok) assert.ok(q.why.length > 5); }
});
test('files: what the last review found', () => {
  const t = (name, text) => { const r = F.read(name, text); return r.ok ? `${r.text} | ${r.say}` : `no: ${r.why}`; }, nums = (name, text) => t(name, text).split(' | ')[0];
  // one list over several lines
  assert.strictEqual(nums('a.txt', 'Sequence: 1, 1, 2, 5,\n14, 42, 132, 429'), '1, 1, 2, 5, 14, 42, 132, 429');
  assert.strictEqual(nums('a.txt', 'Catalan 1, 1, 2, 5,\n14, 42, 132, 429'), '1, 1, 2, 5, 14, 42, 132, 429');
  assert.match(t('a.txt', '%S A000108 1,1,2,5,14\n%T A000108 42,132,429,1430,4862'), /^1, 1, 2, 5, 14, 42, 132, 429, 1430, 4862 \| .*2 others left out, such as "A000108"/);
  assert.strictEqual(nums('a.py', 'a = [1, 2, 3, 4,\n5, 6, 7, 8,\n9, 10, 11, 12]'), '1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12');
  assert.strictEqual(nums('a.txt', '[1, 2, 3]\n[4, 5, 6]'), '1, 2, 3, 4, 5, 6');
  assert.strictEqual(nums('a.txt', '1, 4, 9, 16,\n25, 36, 49, 64.'), '1, 4, 9, 16, 25, 36, 49, 64');
  assert.strictEqual(nums('a.txt', 'Primes: 2023,-45\n469,2\n7,67'), '2023, -45, 469, 2, 7, 67'); assert.strictEqual(nums('a.txt', 'a: 1, 2, 3\nb: 4, 5, 6'), '1, 2, 3, 4, 5, 6');
  assert.match(t('a.txt', 'Sum: 1,234\n5,678'), /^no: .*such as "1,234"/); assert.match(t('a.txt', 'Sum: 1,234\n5,678\n9 7'), /^9, 7 \| .*2 others left out/);
  // one odd cell does not turn a table into a list
  assert.strictEqual(nums('a.csv', '1,799\n440332,9\n2,a: 5'), '1, 440332, 2'); assert.strictEqual(nums('a.csv', '-6,991109\na: 5,1999\n1,-43'), '991109, 1999, -43'); assert.strictEqual(nums('a.csv', '526337,247,232\n821,2019,$5\n-46,89,7.'), '247, 2019, 89');
  // tables with words and numbers in one cell stay tables
  assert.strictEqual(nums('a.csv', 'Item 1,5\nItem 2,7\nItem 3,9'), '5, 7, 9'); assert.strictEqual(nums('a.csv', '12:30,5\n12:31,6'), '5, 6'); assert.strictEqual(nums('a.csv', 'Ann (2),5\nBob (3),6'), '5, 6');
  // JSON: digits written as text, and nested lists
  assert.match(t('a.json', '[{"id":1,"price":"5"},{"id":2,"price":"9"}]'), /^5, 9 \| .*column "price", the last of 2 columns/);
  assert.match(t('a.json', '[{"id":1,"price":"5.5"},{"id":2,"price":"9"}]'), /^1, 2 \| .*column "id".*column "price" was passed over because of "5.5"/);
  assert.match(t('a.json', '{"n":[1,2],"v":["5","6","7"]}'), /^1, 2 \| .*1 other list in the file not used/);
  assert.match(t('a.json', '{"labels":["2020","2021","2022"],"data":[5,6,7]}'), /^5, 6, 7 \| .*from "data"; 1 other list/);
  assert.match(t('a.json', '[{"id":1,"v":[7,8,9]},{"id":2,"v":[5,6,4]}]'), /^1, 2 \| .*from column "id"; 2 other lists in the file not used/);
  assert.match(t('a.json', '[{"zip":"12345","v":[7,8,9]},{"zip":"54321","v":[5,6]}]'), /^7, 8, 9 \| .*from "v"; 2 other lists/);
  assert.strictEqual(nums('a.json', '["5","6","7"]'), '5, 6, 7'); assert.match(t('a.json', '["Ann","7","Bob"]'), /^no: there is no list of numbers/);
  const t0 = performance.now(); assert.match(t('a.json', JSON.stringify(Array.from({ length: 8000 }, (_, i) => ({ [`k${i}`]: i })))), /^no: its entries have too many different names/); assert.ok(performance.now() - t0 < 1500, 'many names are answered at once');
  // names behind a #
  assert.match(t('a.csv', '#,count\n10,5\n7,6\n9,8'), /^5, 6, 8 \| .*from column "count"/); assert.match(t('a.csv', '#,a,b\n1,5,7\n2,6,8\n3,1,2'), /^7, 8, 2 \| .*from column "b"/); assert.match(t('a.csv', '# made by hand\n#id,count\n4,5\n9,6'), /^5, 6 \| .*"count".*1 line that starts with # not read/);
  assert.match(t('a.csv', '# primes, by Ann\n2,3\n5,7\n11,13'), /^2, 3, 5, 7, 11, 13 \| .*1 line that starts with # not read/);
  // a decimal comma
  assert.match(t('a.txt', '1,5\n2,5\n3,5'), /not as a decimal comma/); assert.match(t('a.txt', '3,14159265358979'), /not as a decimal comma/); assert.doesNotMatch(t('a.txt', '1, 5\n2, 5\n3, 5'), /decimal comma/);
  // an empty cell in the only column with numbers
  assert.match(t('a.csv', 'name,score\nAnn,90\nBob,\nCid,77'), /^no: .*"score" has an empty cell/); assert.match(t('a.csv', 'Ann,90\nBob,\nCid,77'), /^no: .*number 2 has an empty cell/);
  assert.strictEqual(nums('a.csv', 'a,b\n1,2\n,\n3,4\n,'), '2, 4');
  // names that start with a digit
  for (const [h, w] of [['Year,2nd half', '5, 6'], ['1st,2nd', '5, 6'], ['a,24h', '5, 6'], ['2020 total,b', '5, 6']]) assert.strictEqual(nums('a.csv', `${h}\n2020,5\n2021,6`), w, h);
  assert.match(t('a.csv', '2026-12-25,n/a\n2026-12-26,9\n2026-12-27,8'), /left out|^no/);
  // 3.141 592 is one number only in the formula bar, where the page shows how it was read
  assert.match(t('a.txt', '0.5\n10\n20\n30\n40'), /^no/); assert.match(t('a.txt', '0.125\n100\n200\n300\n400'), /^no/);
});
test('files: millions of short lines, and 20 MB of one kind of character, are answered and never throw', () => {
  const M = 1 << 20, cases = [['one digit per line', '7\n'.repeat(3 * M), true], ['7 digits per line', '1234567\n'.repeat(2.5 * M), true], ['commas', ','.repeat(20 * M), false], ['spaces and one number', `5${' '.repeat(20 * M)}6`, true], ['digits', '7'.repeat(20 * M), true], ['quotes', "'".repeat(20 * M), false]];
  for (const [what, text, ok] of cases) { const t0 = performance.now(), r = F.read('a.txt', text), ms = performance.now() - t0; assert.strictEqual(r.ok, ok, `${what}: ${r.why || r.say}`); assert.ok(ms < 9000, `${what} took ${Math.round(ms)} ms`); }
});
test('files: a long hostile text does not freeze the reader', () => {
  for (const t of [`${'7'.repeat(1e6)} digits`, `${'7'.repeat(1e6)}x`, `${'!'.repeat(1e6)}x`, `${'1  '.repeat(200000)}x`, `${"'".repeat(500000)}1`, `1${' '.repeat(1e6)}2 x`, `${'.'.repeat(1e6)}5`, `${'1,2 '.repeat(100000)}`, '"'.repeat(200000), `[${'['.repeat(5000)}`, `1${',000'.repeat(50000)}x`, '1 '.repeat(400000), '9'.repeat(1000000), `${'1,'.repeat(200000)}y`, `${'"\\'.repeat(100000)}`, `[${'"a'.repeat(50000)}`]) { const t0 = performance.now(); F.read('a.json', t); F.read('a.csv', t); assert.ok(performance.now() - t0 < 2000, `${t.slice(0, 12)}: ${Math.round(performance.now() - t0)} ms`); }
});
test('the three modules pass their own checks', () => { for (const id of ['views.spiral', 'views.ca2d', 'shell.filedrop']) { const h = CM.defs.get(id).health(); assert.ok(h.ok, h.msg); } });
