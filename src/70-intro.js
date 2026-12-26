/* 70-intro.js -- the 30-second opener: colors only, one slider. Drag until stripes appear; only then do the numbers show. */
CM.intro = (() => {
  'use strict';
  const { $, el, state } = CM;
  const ROUNDS = [
    { preset: 'pow3', start: 7, max: 12, lam: 4, found: 'Those are the powers of 3: 1, 3, 9, 27, 81… Only the last digit of each is shown. They go 1, 3, 9, 7 and then start over, forever.' },
    { preset: 'mult9', start: 8, max: 14, lam: 10, found: 'That was the 9 times table: 9, 18, 27, 36… The last digits count down from 9 to 0, then start over.' },
    { preset: 'ismask', start: 8, max: 16, lam: 6, soft: true, found: 'Every number from 1 up, with the primes lit. After 2 and 3, a prime can only stand right before or right after a multiple of 6. That is why whole columns stay dark.' },
  ];
  let round = 0, width = 7, lit = false, hold = 0, dlg = null, digits = null, hint = 0;
  const solved = () => width % ROUNDS[round].lam === 0;
  function paint() {
    const g = $('introGrid'), rows = 9; g.style.gridTemplateColumns = `repeat(${width}, var(--bub))`; g.textContent = '';
    for (let i = 0; i < width * rows; i += 1) { const st = CM.palette.style(digits[i]), b = el('div', { class: 'bubble', text: lit ? digits[i] : '' }); b.style.background = st.bg; b.style.color = st.text; b.style.boxShadow = `0 0 8px ${st.glow}`; if (ROUNDS[round].soft && digits[i] === 0) b.classList.add('dim'); g.append(b); }
    $('introWidthVal').textContent = String(width); g.classList.toggle('locked', solved());
  }
  function load(n) {
    round = n; const r = ROUNDS[n], p = CM.rule.PRESETS[r.preset]; digits = CM.rule.runNow(CM.rule.make(p.f, p.s, p.n0), 200).digits; width = r.start; lit = false; clearTimeout(hold); clearTimeout(hint);
    $('introSlider').max = String(r.max); $('introSlider').value = String(width); $('introAsk').textContent = n === 0 ? 'There is a rule hiding in these colors. Drag the slider until the colors stand in straight columns.' : 'Another one. Find the line length that makes columns.';
    $('introStep').textContent = `${n + 1} of ${ROUNDS.length}`; $('introTell').textContent = ''; $('introReveal').classList.add('hidden'); $('introNext').classList.add('hidden'); $('introLab').classList.add('hidden'); $('introSkip').classList.remove('hidden'); paint();
    hint = setTimeout(() => { if (!lit && !solved()) $('introTell').textContent = width > r.lam ? 'Try a smaller number.' : 'Try a bigger number.'; }, 12000);
  }
  function moved() {
    width = Number($('introSlider').value); paint(); clearTimeout(hold); if (lit) return; $('introReveal').classList.add('hidden'); $('introTell').textContent = '';
    if (solved()) hold = setTimeout(() => { $('introTell').textContent = 'You found it. Your eyes beat the numbers to it.'; $('introReveal').classList.remove('hidden'); $('introReveal').focus({ preventScroll: true }); }, 450);
  }
  function reveal() { lit = true; const r = ROUNDS[round]; paint(); $('introTell').textContent = `${r.found}${width !== r.lam ? ` You stopped at ${width}, which works because it is ${width / r.lam} times ${r.lam}.` : ''}`; $('introReveal').classList.add('hidden'); $('introSkip').classList.add('hidden'); if (round < ROUNDS.length - 1) $('introNext').classList.remove('hidden'); $('introLab').classList.remove('hidden'); $('introLab').focus({ preventScroll: true }); }
  function done(open) { CM.store.set('introSeen', '1'); clearTimeout(hold); clearTimeout(hint); if (open) { const p = CM.rule.PRESETS[ROUNDS[round].preset]; state.seqMode = 'mod10'; CM.seq.sync(); CM.seq.set(p.f, p.s, p.n0, ROUNDS[round].preset); CM.seq.setWidth(width); CM.shell.syncRule(); CM.views.go('sequence'); } if (dlg.open) dlg.close(); }
  function show() { load(0); if (!dlg.open) dlg.showModal(); $('introSlider').focus({ preventScroll: true }); }
  function init(auto) {
    dlg = $('intro'); $('introSlider').addEventListener('input', moved); $('introReveal').addEventListener('click', reveal); $('introNext').addEventListener('click', () => load(round + 1)); $('introLab').addEventListener('click', () => done(true)); $('introSkip').addEventListener('click', () => done(false)); dlg.addEventListener('cancel', () => done(false));
    $('btnIntro').addEventListener('click', () => CM.run('intro.show')); if (auto && RACK.enabled('sense.intro') && !CM.store.get('introSeen')) show();
  }
  CM.module({
    id: 'sense.intro', rack: 'sense', name: '30-second intro', icon: '◎', deps: ['math.rule', 'sense.palette', 'views.sequence'],
    what: 'Colors first, numbers after: find the rule with your eyes, then see what it was.', how: ['It opens by itself the first time. Press 30-second intro to see it again.', 'It never opens on top of a shared link.'],
    commands: { 'intro.show': show }, onToggle: (on) => { $('btnIntro').classList.toggle('hidden', !on); if (!on && dlg && dlg.open) dlg.close(); },
    health: () => { for (const r of ROUNDS) { const p = CM.rule.PRESETS[r.preset], d = CM.rule.runNow(CM.rule.make(p.f, p.s, p.n0), 400); if (!r.soft && (!d.cycle || d.cycle.lam !== r.lam)) return { ok: false, msg: `${p.name} does not repeat every ${r.lam}` }; if (r.start % r.lam === 0) return { ok: false, msg: `${p.name} starts already solved` }; } return { ok: true, msg: `${ROUNDS.length} puzzles, each with the right answer` }; },
  });
  return { init, show };
})();
