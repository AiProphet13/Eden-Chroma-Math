/* 62-mycolors.js -- My colors: a sixth palette, made by whoever sits at the page. Two ways: turn the wheel (you choose the color of 0, the other nine follow in
   order, so close digits keep close colors), or give each digit its own color. The two are kept apart: trying one never loses the other,
   and Undo goes back step by step, also past a share code with other people's colors.
   Colors only paint. Digits, repeats, proofs and notes never look at them. */
CM.mine = (() => {
  'use strict';
  const { $, el, state } = CM, P = CM.palette, ID = 'sense.mycolors', HEX = /^#[0-9a-f]{6}$/, hueOk = (h) => Number.isInteger(h) && h >= 0 && h < 360, picksOk = (p) => Array.isArray(p) && p.length === 10 && p.every((h) => HEX.test(h));
  let open = false, frame = 0, saveT = 0, past = [], doing = '', at = 0;                           // past: earlier colors, for Undo. One turn of the wheel or one color being chosen is one step
  const wheel = () => P.ring(state.myHue).map((c) => c.bg), now = () => ({ myMode: state.myMode, myHue: state.myHue, myPicks: state.myPicks });
  const same = (a, b) => a.myHue === b.myHue && String(a.myPicks) === String(b.myPicks), older = () => past.some((p) => !same(p, now())), keep = (was) => { past.push(was); if (past.length > 60) past.shift(); };
  const atStart = () => (state.myMode === 'each' ? !state.myPicks : state.myHue === P.HUE), off = (id, yes) => $(id).setAttribute('aria-disabled', String(yes));      // not the real disabled: that would drop the keyboard focus

  // what color-blind eyes make of these ten colors. Worked out again for every change
  const pairs = (list) => { const one = ([a, b]) => `${a} and ${b}`; return list.length > 3 ? `${list.length} pairs look almost the same, like ${one(list[0])}` : `${list.map(one).join(', ')} look almost the same`; };
  function blind(colors) { return [['Red-green', 'red-green'], ['Blue-yellow', 'blue-yellow']].map(([name, eyes]) => { const l = P.alike(colors, eyes); return l.length ? `${name} color blindness: ${pairs(l)}.` : ''; }).filter(Boolean).join(' '); }
  // one sentence beside the colors: which digits are hard to tell apart, or what to do
  function judge(colors) {
    const twins = P.alike(colors), dark = P.lost(colors), out = [];
    if (twins.length) out.push(`Almost the same color: ${twins.slice(0, 3).map(([a, b]) => `${a} and ${b}`).join(', ')}${twins.length > 3 ? ` and ${twins.length - 3} more pair${twins.length > 4 ? 's' : ''}` : ''}.`);
    if (dark.length) out.push(`Almost as dark as the page: ${dark.join(', ')}.`);
    return out.join(' ');
  }
  function show() {
    const on = open && state.palette === 'mine' && RACK.enabled(ID), each = state.myMode === 'each', seg = document.querySelector('[data-palette="mine"]');
    $('myBox').classList.toggle('hidden', !on); if (seg) seg.setAttribute('aria-expanded', String(on)); if (!on) return;
    $('myWheel').setAttribute('aria-pressed', String(!each)); $('myEach').setAttribute('aria-pressed', String(each)); $('myHueBox').classList.toggle('hidden', each); $('myPicks').classList.toggle('hidden', !each);
    if ($('myHue').value !== String(state.myHue)) $('myHue').value = String(state.myHue);
    const colors = P.PALETTES.mine.colors; if (each) [...$('myPicks').children].forEach((w, d) => { const i = w.lastChild, c = colors[d]; if (i.value !== c.bg) i.value = c.bg; w.style.background = c.bg; w.style.color = c.text; w.style.boxShadow = `0 0 8px ${c.glow}`; });
    const bad = judge(colors.map((c) => c.bg)), text = bad || (each ? 'Click a digit to give it another color.' : 'The other nine follow in order, all equally bright.');
    if ($('mySay').textContent !== text) $('mySay').textContent = text; $('mySay').className = bad ? 'amber' : 'hint';
    const eyes = blind(colors.map((c) => c.bg)), good = 'Color-blind check: all ten stay apart, for red-green and for blue-yellow.'; if ($('myBlind').textContent !== (eyes || good)) $('myBlind').textContent = eyes || good; off('mySafe', !eyes && !bad);
    off('myReset', atStart()); off('myUndo', !older());
  }
  function save() { CM.store.set('mine', JSON.stringify({ mode: state.myMode, hue: state.myHue, picks: state.myPicks })); }
  function paint() { if (!frame) frame = requestAnimationFrame(() => { frame = 0; CM.shell.look(); }); clearTimeout(saveT); saveT = setTimeout(save, 300); }      // dragging sends many changes: one picture per frame is enough
  function change(what, step = '') { const t = performance.now(); if (!step || step !== doing || t - at > 1000) keep(now()); doing = step; at = t; Object.assign(state, what); paint(); }
  function mode(m) { doing = ''; if (m !== state.myMode) { state.myMode = m; paint(); } }      // until a digit gets its own color, Pick each one shows the wheel
  function reset() { if (!atStart()) change(state.myMode === 'each' ? { myPicks: null } : { myHue: P.HUE }); }
  function undo() { doing = ''; while (past.length) { const p = past.pop(); if (!same(p, now())) { Object.assign(state, p); paint(); return; } } }
  function opened(was) { doing = ''; if (!same(was, now())) keep(was); }                          // a share code came in: the colors before it are one step back
  // keeps the hues, changes how light they are. The result is a set of picked colors, and Undo brings the old ones back
  function help() { if ($('mySafe').getAttribute('aria-disabled') === 'true') return; const ten = P.safe(P.PALETTES.mine.colors.map((c) => c.bg)); if (!ten) { CM.shell.toast('No safe version of these ten colors was found. Give some digits a clearly lighter or darker color, then try again.'); return; } change({ myMode: 'each', myPicks: [...ten] }); if (ten.pale) CM.shell.toast('These ten were too much alike, so some of their color had to go. Undo brings them back.'); }
  function load() {
    let s = null; try { s = JSON.parse(CM.store.get('mine')); } catch (e) { return; } if (!s || typeof s !== 'object') return;
    if (hueOk(s.hue)) state.myHue = s.hue; if (picksOk(s.picks)) state.myPicks = s.picks; if (s.mode === 'each') state.myMode = 'each';
  }
  // a palette button was pressed. My colors a second time opens or closes the panel
  function chosen(id, again) { open = id === 'mine' && !(again && open); }

  function init() {
    load();
    for (let d = 0; d < 10; d += 1) $('myPicks').append(el('label', { class: 'bubble well', title: `Color of digit ${d}` }, el('span', { text: String(d) }), el('input', { type: 'color', 'aria-label': `Color of digit ${d}`, oninput: (e) => { const h = String(e.target.value).toLowerCase(); if (HEX.test(h)) change({ myPicks: (state.myPicks || wheel()).map((c, i) => (i === d ? h : c)) }, `digit ${d}`); } })));
    $('myHue').style.background = `linear-gradient(90deg, ${[...Array(25).keys()].map((k) => P.ring((k * 15) % 360)[0].bg).join(', ')})`;
    $('myHue').addEventListener('input', (e) => change({ myHue: Number(e.target.value) }, 'wheel')); $('myWheel').addEventListener('click', () => mode('wheel')); $('myEach').addEventListener('click', () => mode('each'));
    $('myReset').addEventListener('click', reset); $('myUndo').addEventListener('click', undo); $('mySafe').addEventListener('click', help); $('myDone').addEventListener('click', () => { open = false; show(); document.querySelector('[data-palette="mine"]').focus(); });
    show();
  }
  CM.on('look', show);
  CM.module({
    id: ID, rack: 'sense', name: 'My colors', icon: '◑', deps: ['sense.palette'],
    what: 'Your own ten colors. Turn the whole wheel, or give each digit the color you like. The math stays the same.',
    how: ['Press My colors at the top right. Press it again to open or close the panel.', 'Turn the wheel: you choose the color of 0, the other nine follow in order, so close digits keep close colors.', 'Pick each one: click a digit and choose. The page tells you when two digits look almost the same.', 'Under the colors it says which digits people with color blindness would mix up. Make it color-blind safe keeps your hues and makes some digits lighter or darker until all ten stay apart. The check is a simulation.', 'Undo goes back step by step, also after you opened a share code with other colors. Start again goes back to the first colors. Your colors go into the share code, and this browser remembers them.'],
    onToggle: (yes) => { const seg = document.querySelector('[data-palette="mine"]'); if (seg) seg.classList.toggle('hidden', !yes); if (!yes && state.palette === 'mine') { state.palette = 'even'; CM.shell.look(); } show(); },
    health: () => {
      if (!hueOk(state.myHue) || !(state.myPicks === null || picksOk(state.myPicks))) return { ok: false, msg: 'the saved colors are damaged' };
      for (let h = 0; h < 360; h += 45) { const c = P.ring(h).map((x) => x.bg), bad = judge(c); if (bad) return { ok: false, msg: `wheel at ${h}: ${bad}` }; }
      const ten = P.safe(wheel()); if (!ten || blind(ten) || judge(ten)) return { ok: false, msg: 'the color-blind help did not find ten safe colors' };
      return { ok: judge(['#ff0000', '#f80000', ...wheel().slice(2)]).startsWith('Almost the same color: 0 and 1'), msg: 'the wheel keeps all ten digits apart, and two reds are noticed' };
    },
  });
  return { init, load, now, opened, chosen, judge, blind, show, reset, undo, help };
})();
