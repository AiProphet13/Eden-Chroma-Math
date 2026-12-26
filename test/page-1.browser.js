// Page checks in real Chrome, one for every page defect the reviewers found. Run, no window opens:
//   node test/chrome-file.js "file:///C:/.../dist/chromamath-racked.html" test/page-1.browser.js,test/page-2.browser.js
// page-2 runs after a reload and looks at what was remembered.
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (i) => document.getElementById(i), S = CM.state, bad = [], good = [];
const is = (name, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) good.push(name); else bad.push(`${name}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); };
const hid = (i) => $(i).classList.contains('hidden'), go = (t) => { $('rule').value = t; $('ruleGo').click(); }, pick = (p) => { $('preset').value = p; $('preset').dispatchEvent(new Event('change')); }, vals = (k) => CM.rule.values(S.rule, k).list.map(String).join();
const slide = (i, v) => { $(i).value = String(v); $(i).dispatchEvent(new Event('input')); };
if ($('intro').open) $('introSkip').click();
pick('pow3'); go('x + p'); is('x + p from the first screen', [vals(6), hid('startBox')], ['0,1,1,2,3,5', false]);
pick('pow3'); go('x + n'); const a = [vals(6), hid('n0Box')]; pick('squares'); go('x + n'); is('x + n shows where n starts', [a, hid('n0Box')], [['1,2,4,7,11,16', false], false]);
pick('fib'); go('x + n'); is('a one-number rule after a two-number rule', $('ruleSay').className + (hid('startBox') ? ' hidden' : ''), $('ruleSay').className === 'hint' ? 'hint' : 'bad');
pick('pow3'); const code = CM.share.encode(S); go(`${code.slice(0, -3)}AAA`); is('a damaged code is refused', $('ruleSay').className, 'bad'); pick('fib'); is('the menu works after a damaged code', [S.preset, $('ruleSay').className], ['fib', 'hint']);
pick('pow3'); go('2^(3^n)'); is('a power of a power reads right', /\^\(/.test($('ruleSay').textContent), true); is('its label', CM.seq.label(2).includes('2³²'), false);
pick('pow3'); go('n = 5 ? 1 : 0'); is('a question with one =', [...CM.seq.digits(8)].slice(0, 8).join(''), '00000100');
go('x^2 + 1'); $('btnFull').click(); $('btnSeqAll').click(); await wait(100); $('btnSeqPlay').click(); await wait(300); is('whole numbers can be played again', [S.seqShown < 16, $('seqCount').textContent.replace(/^\d+/, '#')], [true, '# / 16']);
$('btnIntro').click(); slide('introSlider', 4); await wait(400); $('introReveal').click(); $('introLab').click(); is('the intro opens the grid', [S.seqMode, hid('wrapBox'), S.wrapWidth], ['mod10', false, 4]);
go([...Array(10000)].map((_, i) => i % 7).join(',')); await wait(700); is('a long list leaves no old link', location.hash, ''); is('a long list counts itself', $('patternText').textContent.includes('10,000'), true);
go('1, 2'); is('two numbers make no claim', /beats luck/.test($('seqMeter').textContent), false);
pick('pow3'); await wait(700); is('the link comes back', location.hash, `#${CM.share.encode(S)}`);
$('btnShare').click(); $('copyCode').click(); await wait(200); is('the message shows inside the open window', $('toast').parentElement.id, 'dlgShare'); $('dlgShare').close(); CM.shell.toast('x'); is('and goes back to the page', $('toast').parentElement, document.body);
$('btnHide').click(); is('Hide digits', [$('btnHide').textContent, $('btnHide').getAttribute('aria-pressed')], ['Hide digits', 'true']); $('btnHide').click();
CM.shell.go('satellite'); await CM.zoom.ready(); $('satSource').value = '1'; $('satSource').dispatchEvent(new Event('change')); await wait(400); const cv = $('satCanvas'), look = async (rows) => { const c = rows / cv.height; Object.assign(CM.zoom.view, { c, y: 0, x: (-cv.width * c) / 2 }); CM.zoom.draw(); await wait(200); return $('satCount').textContent; };
is('cells of rows 0 to 9, counted by hand', await look(10), '55 of 8,390,656 cells in view'); is('cells of rows 0 to 99', await look(100), '5,050 of 8,390,656 cells in view'); is('cells of the whole pyramid', await look(4100), 'All 8,390,656 cells in view');
is('painter', CM.zoom.name, CM.zoom.name || 'one'); const t0 = performance.now(); pick('pow3'); go('isprime(288999999999961)+n'); is('a slow rule does not freeze the page', performance.now() - t0 < 1500, true); pick('pow3');
CM.shell.go('orbits'); const o = S.orbitStart; $('orbitCanvas').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); is('arrow keys choose the orbit', S.orbitStart, (o + 1) % S.orbitN);
is('modules off', [CM.setEnabled('views.satellite', false), CM.setEnabled('sense.snap', false), hid('btnPascalSat')], ['', '', true]); CM.shell.go('satellite'); is('says why satellite does not open', /turned off/.test($('toast').textContent) && S.tab === 'sequence', true);
await wait(700); is('problems', [CM.problems, CM.check().problems], [[], []]);
return { passed: good.length, failed: bad, drawnBy: CM.zoom.name };
