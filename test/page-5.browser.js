// My colors in the real page, then a reload:  node test/chrome-file.js FILE test/page-5.browser.js,test/page-6.browser.js
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (i) => document.getElementById(i), S = CM.state, P = CM.palette, bad = [], good = [];
const is = (name, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) good.push(name); else bad.push(`${name}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); };
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }, css = (h) => `rgb(${rgb(h).join(', ')})`, seg = (id) => document.querySelector(`[data-palette="${id}"]`), legend = () => [...$('legend').children].map((b) => b.style.backgroundColor), ten = () => P.PALETTES.mine.colors.map((c) => c.bg);
const mouse = async (type, x, y, more = {}) => cdp('Input.dispatchMouseEvent', { type, x, y, ...more }), left = { button: 'left', buttons: 1, clickCount: 1 };
const click = async (e) => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, left); await mouse('mouseReleased', x, y, left); await wait(80); };
const key = async (k, n) => { await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: n }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: n }); await wait(60); };
const size = async (width) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height: 950, deviceScaleFactor: 1, mobile: width < 700 }); await wait(80); };
const pick = async (d, h) => { const i = $('myPicks').children[d].lastChild; i.value = h; i.dispatchEvent(new Event('input', { bubbles: true })); await wait(60); };
const rule = async (f) => { $('rule').value = f; $('ruleGo').click(); await wait(60); };
// how much of a canvas has exactly this color (or is within 2 of it)
const share = (cv, h) => { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const g = c.getContext('2d'); g.drawImage(cv, 0, 0); const q = g.getImageData(0, 0, c.width, c.height).data, w = rgb(h); let n = 0; for (let i = 0; i < q.length; i += 4) if (q[i + 3] > 250 && Math.abs(q[i] - w[0]) < 3 && Math.abs(q[i + 1] - w[1]) < 3 && Math.abs(q[i + 2] - w[2]) < 3) n += 1; return n; };
if ($('intro').open) $('introSkip').click(); await size(1366); $('btnSeqAll').click();

// ---- the panel
is('closed at first', $('myBox').classList.contains('hidden'), true); await click(seg('mine'));
is('one press opens it', [S.palette, $('myBox').classList.contains('hidden'), seg('mine').getAttribute('aria-expanded'), seg('mine').getAttribute('aria-pressed')], ['mine', false, 'true', 'true']);
is('it starts as Even light', ten(), P.PALETTES.even.colors.map((c) => c.bg)); const dead = (i) => $(i).getAttribute('aria-disabled') === 'true'; is('nothing to start again or undo', [dead('myReset'), dead('myUndo')], [true, true]);
await click(seg('mine')); is('a second press closes it and keeps the colors', [S.palette, $('myBox').classList.contains('hidden')], ['mine', true]); await click(seg('mine'));
await click(seg('even')); is('another palette closes it', [S.palette, $('myBox').classList.contains('hidden')], ['even', true]); await click(seg('mine'));

// ---- turn the wheel, with a real mouse and real keys
const bar = $('myHue').getBoundingClientRect(), y = bar.top + bar.height / 2, before = $('seqOutput').querySelector('.bubble').style.backgroundColor;
await mouse('mouseMoved', bar.left + 24, y); await mouse('mousePressed', bar.left + 24, y, left); for (let k = 1; k <= 8; k += 1) await mouse('mouseMoved', bar.left + 24 + k * 18, y, { button: 'left', buttons: 1 }); await mouse('mouseReleased', bar.left + 168, y, left); await wait(120);
is('dragging turns it', S.myHue > 150 && S.myHue < 300, true); is('digit 0 has the color of the wheel, the rest follow', [ten(), legend()], [P.ring(S.myHue).map((c) => c.bg), ten().map(css)]);
is('the bubbles follow at once', [$('seqOutput').querySelector('.bubble').style.backgroundColor === before, $('seqOutput').querySelector('.bubble').style.backgroundColor], [false, css(ten()[1])]);
is('so does the name', [...$('brand').children].map((s) => s.style.color), [...Array(10).keys()].map((d) => css(P.pen(d))));
const h0 = S.myHue; $('myHue').focus(); await key('ArrowRight', 39); await key('ArrowRight', 39); await key('ArrowLeft', 37); is('arrow keys, one degree each', S.myHue, h0 + 1);

// ---- pick each one
await click($('myEach')); is('ten colors to click, starting from the wheel', [$('myPicks').children.length, $('myPicks').classList.contains('hidden'), $('myHueBox').classList.contains('hidden'), ten()], [10, false, true, P.ring(S.myHue).map((c) => c.bg)]);
S.myHue = (S.myHue + 90) % 360; is('colors nobody picked follow the wheel', [S.myPicks, ten()], [null, P.ring(S.myHue).map((c) => c.bg)]); S.myHue = h0 + 1; CM.shell.look();
const was = ten(); await pick(3, '#ff2020'); is('one digit changes, nine stay', ten(), was.map((c, d) => (d === 3 ? '#ff2020' : c))); is('it shows', [legend()[3], $('myPicks').children[3].style.backgroundColor], [css('#ff2020'), css('#ff2020')]);
await pick(5, '#fa1c1c'); is('two reds are noticed', [$('mySay').textContent, $('mySay').className], ['Almost the same color: 3 and 5.', 'amber']); await pick(0, '#101010'); is('and a color as dark as the page', $('mySay').textContent, 'Almost the same color: 3 and 5. Almost as dark as the page: 0.');
await pick(5, '#2040ff'); await pick(0, '#ffffff'); is('and both warnings go away', [$('mySay').textContent, $('mySay').className], ['Click a digit to give it another color.', 'hint']);
const mine = ten(); await click($('myWheel')); is('the wheel is as it was', ten(), P.ring(h0 + 1).map((c) => c.bg)); await click($('myEach')); is('and so are the picked colors', ten(), mine);

// ---- color blindness, worked out again for every change
const eyes = () => $('myBlind').textContent; await click($('myReset')); await wait(80); const first = eyes(); is('ten colors of equal brightness are hard for color-blind eyes', [/^Red-green color blindness: \d+ pairs/.test(first), /Blue-yellow color blindness: \d+ pairs/.test(first), dead('mySafe')], [true, true, false]);
await pick(1, '#000060'); await pick(2, '#fffff0'); is('the check follows the colors', eyes() === first, false); const mixed = ten();
await click($('mySafe')); is('the button makes them safe', [eyes(), dead('mySafe'), P.alike(ten()).length + P.alike(ten(), 'red-green').length + P.alike(ten(), 'blue-yellow').length, P.lost(ten())], ['Color-blind check: all ten stay apart, for red-green and for blue-yellow.', true, 0, []]);
await click($('myWheel')); await click($('myEach')); await click($('myUndo')); is('Undo brings mine back, also after a look at the wheel', [ten(), dead('mySafe')], [mixed, false]); await click($('myWheel')); await click($('mySafe')); is('from the wheel it goes to picked colors', [S.myMode, P.alike(ten(), 'red-green').length], ['each', 0]); await click($('myWheel')); await click($('myUndo')); is('and Undo goes back to the wheel, with the picked colors kept', [S.myMode, S.myPicks], ['wheel', mixed]);
await click($('myEach')); await click($('myReset')); is('Start again: the colors of the wheel', ten(), P.ring(S.myHue).map((c) => c.bg)); is('Undo is offered, Start again is done', [dead('myUndo'), dead('myReset')], [false, true]); await click($('myUndo')); is('Undo', ten(), mixed); $('mySafe').focus(); await key('Enter', 13); await cdp('Input.dispatchKeyEvent', { type: 'char', text: '\r' }); is('the focus stays on the button', document.activeElement, $('mySafe')); while (!dead('myUndo') && ten().join() !== mixed.join()) await click($('myUndo'));

// ---- every tab paints with them
const own = ['#0a64ff', '#ff5a00', '#00c853', '#ffd600', '#d500f9', '#00e5ff', '#ff1744', '#7c4dff', '#c6ff00', '#ff80ab']; for (let d = 0; d < 10; d += 1) await pick(d, own[d]); is('ten own colors', ten(), own);
CM.shell.go('sequence'); await rule('n*0 + 7'); $('btnSeqAll').click(); is('sequence', [...new Set([...$('seqOutput').querySelectorAll('.bubble')].map((b) => b.style.backgroundColor))], [css(own[7])]);
CM.shell.go('spiral'); await wait(250); is('spiral', share($('spiralCanvas'), own[7]) > 20000, true); await pick(7, '#118822'); await wait(100); is('spiral, right after a change', [share($('spiralCanvas'), own[7]), share($('spiralCanvas'), '#118822') > 20000], [0, true]); await pick(7, own[7]);
CM.shell.go('ca2d'); $('waveDot').click(); $('waveOne').click(); await wait(120); is('wave grid', share($('waveCanvas'), own[1]) > 20, true);
CM.shell.go('pascal'); await wait(250); is('pyramid', share(document.querySelector('#tab-pascal canvas'), own[1]) > 100, true); CM.shell.go('orbits'); await wait(250); is('orbit ring', share(document.querySelector('#tab-orbits canvas'), own[3]) > 50, true);
CM.shell.go('tables'); await wait(100); is('tables', [...document.querySelectorAll('#tableBox .bubble')].every((b) => own.map(css).includes(b.style.backgroundColor)), true);
CM.shell.go('satellite'); S.satSource = 0; CM.zoom.controls(); await CM.zoom.ready(); await wait(300); CM.zoom.fit(); await wait(200); Object.assign(CM.zoom.view, { x: 0, y: 0, c: 1 }); const px = async () => { const T = CM.zoom.pixels(40, 30), G = CM.zoom.engine && CM.zoom.engine.read ? await CM.zoom.engine.read(40, 30) : T, n = (40 * 15 + 20) * 4; return [T, G].every((q) => rgb(own[7]).every((v, i) => Math.abs(q[n + i] - v) < 3)); }; is(`satellite, ${CM.zoom.name} and processor`, await px(), true);

// ---- share codes
const code = CM.share.encode(S); CM.shell.go('sequence'); await click(seg('parity')); const keep = [...S.myPicks]; S.myPicks = [...P.ring(77).map((c) => c.bg)]; is('a code brings the ten colors', [CM.shell.openCode(code), S.palette, ten()], [true, 'mine', keep]);
S.myMode = 'wheel'; S.myHue = 359; const c2 = CM.share.encode(S); S.myHue = 5; is('a code brings the wheel, and leaves picked colors alone', [CM.shell.openCode(c2), S.myMode, S.myHue, S.myPicks], [true, 'wheel', 359, keep]); is('ten picked colors make the code longer, not the wheel', [code.length - c2.length > 30, c2.length < 60], [true, true]);

S.myMode = 'each'; S.myPicks = keep; CM.mine.chosen('mine', false); CM.shell.look(); const mineNow = CM.mine.now(); S.myPicks = P.ring(140).map((c) => c.bg); const theirs = CM.share.encode(S); S.myPicks = keep; CM.shell.openCode(theirs); await wait(80); is('after a code from someone else, Undo is offered', [ten()[0], dead('myUndo')], [P.ring(140)[0].bg, false]); CM.shell.openCode(theirs); S.myPicks = P.ring(200).map((c) => c.bg); const third = CM.share.encode(S); S.myPicks = P.ring(140).map((c) => c.bg); CM.shell.openCode(third); await wait(60); await click($('myUndo')); is('two codes: one step back is the first', ten()[0], P.ring(140)[0].bg); await click($('myUndo')); is('the next brings my own colors back', CM.mine.now(), mineNow);
CM.shell.openCode(theirs); await pick(2, '#abcdef'); await pick(2, '#abcd00'); await click($('myUndo')); await click($('myUndo')); is('changes on top of a code: still all the way back', CM.mine.now(), mineNow);

// ---- turned off in the rack
CM.shell.go('sequence'); CM.setEnabled('sense.mycolors', false); is('off: gone, and Even light is back', [S.palette, seg('mine').classList.contains('hidden'), $('myBox').classList.contains('hidden')], ['even', true, true]); $('toast').textContent = '';
is('a code with own colors opens in Even light and says why', [CM.shell.openCode(c2), S.palette, /My colors is turned off/.test($('toast').textContent)], [true, 'even', true]); CM.setEnabled('sense.mycolors', true); is('on again', seg('mine').classList.contains('hidden'), false);

// ---- small screens, damaged memory
S.palette = 'mine'; CM.mine.chosen('mine', false); CM.shell.look(); for (const w of [360, 412, 768, 1024, 1366]) for (const m of ['myWheel', 'myEach']) { await size(w); $(m).click(); await wait(80); is(`${m} at ${w}`, document.documentElement.scrollWidth <= innerWidth, true); } await size(1366);
await wait(500); const saved = CM.store.get('mine'), now = JSON.stringify([S.myMode, S.myHue, S.myPicks]); for (const s of ['{"hue":999,"mode":"each","picks":["x"]}', 'null', '[]', '{', '{"mode":"each"}', '{"hue":"20","picks":[1,2,3,4,5,6,7,8,9,0]}']) { CM.store.set('mine', s); CM.mine.load(); } is('damaged memory changes nothing', JSON.stringify([S.myMode, S.myHue, S.myPicks]), now); CM.store.set('mine', saved);
await click($('myDone')); is('Done closes it, the focus stays near', [$('myBox').classList.contains('hidden'), document.activeElement === seg('mine')], [true, true]);
await click(seg('mine')); S.myPicks = own; await pick(4, '#123abc'); await wait(450); await click(seg('even')); await wait(700); is('problems', [CM.problems, CM.check().problems], [[], []]);
return { passed: good.length, failed: bad };
