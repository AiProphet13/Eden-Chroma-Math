/* 30-sequence.js -- tab 1: the sequence and its wrap grid. Holds the current rule and hands its digits to the meter, the satellite view and the sound. */
CM.views = {};
CM.seq = (() => {
  'use strict';
  const { $, el, state, fmt } = CM;
  const NEAR = 4096, MILLION = CM.recipe.MILLION;
  let near = null, exact = null, recipe = null, far = null, meter = null, timer = null, builtFor = '', grid = null, job = 0;

  const NOTES = {
    pow2: 'After the first 1, the last digits go 2, 4, 8, 6 and never show an odd number again.',
    pow3: 'The last digits go 1, 3, 9, 7. At line length 4 the grid turns into four solid columns.',
    pow7: 'Powers of 7 run the powers of 3 backwards: 1, 7, 9, 3.',
    fib: 'The last digits of the Fibonacci numbers take 60 steps to come round (its Pisano period). Length 60 gives solid columns; 20 gives faint ones.',
    squares: 'The last digits of squares read the same both ways: 1, 4, 9, 6, 5, 6, 9, 4, 1, and then a 0. The digits 2, 3, 7 and 8 never show up.',
    mult7: 'Multiples of 7 visit all ten digits before repeating, because 7 and 10 share no factor.',
    mult9: 'Multiples of 9 count down: 9, 8, 7 … 1, 0. A line length of 9 or 11 makes a diagonal rainbow.',
    tri: 'Triangle numbers repeat every 20. The first 18 last digits read the same both ways.',
    primes: 'After 2 and 5, a prime can only end in 1, 3, 7 or 9. No line length makes stripes here.',
    ismask: 'Every number from 1 up, marked 1 if it is prime and 0 if not. After 2 and 3, primes only sit next to a multiple of 6, so length 6 makes stripes. 30 and 210 are stronger still.',
    collatz: 'Halve it if it is even, otherwise times 3 plus 1. From 27 it wanders for 109 steps, then goes 4, 2, 1 forever.',
  };

  /* ---------- the current rule ---------- */
  const SUPS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const pretty = (s) => s.replace(/\^(\d+)/g, (m, d) => [...d].map((c) => SUPS[c]).join('')).replace(/\^n\b/g, 'ⁿ').replace(/ ?\* ?/g, '×').replace(/ ?\/ ?/g, '/').replace(/-/g, '−');
  const put = (e, n) => (e.t === 'var' && e.v === 'n' ? { t: 'num', v: BigInt(n) } : e.t === 'num' || e.t === 'var' ? e : { ...e, ...(e.a ? { a: put(e.a, n) } : {}), ...(e.b ? { b: put(e.b, n) } : {}), ...(e.c ? { c: put(e.c, n) } : {}), ...(e.args ? { args: e.args.map((k) => put(k, n)) } : {}) });
  function label(i) {
    const r = state.rule; if (!r) return '';
    if (r.kind === 'list') return `Item ${fmt(i + 1)}`;
    if (state.preset === 'fib') return `F(${fmt(i)})`;
    if (r.feeds) return i === 0 ? 'Start' : `Step ${fmt(i)}`;
    if (!r.uses.n) return `Term ${fmt(i + 1)}`;
    return pretty(CM.rule.show(put(r.ast, r.n0 + i)));
  }
  // throws RuleError with a plain sentence when the rule cannot be used; nothing has changed then
  function set(text, start, n0, preset) {
    const r = CM.rule.make(text, start, n0), d = CM.rule.runNow(r, NEAR, 400), v = CM.rule.values(r, 260);
    const same = CM.rule.agree(r, 40); if (!same.ok) throw new CM.rule.RuleError('The page got two different answers for this rule, so it will not show it. Please report this rule as a bug.');
    state.rule = r; state.ruleText = r.kind === 'list' ? r.text : String(text).trim(); state.startText = r.feeds ? r.startText : String(start || '1'); state.n0 = n0; state.preset = preset;
    near = d; exact = v; far = null; job += 1; recipe = d.cycle || d.count < NEAR ? CM.recipe.from(d) : null;
    explain(); reset(true); if (meter) meter.load(); CM.emit('rule'); CM.emit('recipe', recipe);
  }
  // digits for the meter: from the recipe when there is one, otherwise what is stored
  function digits(n) {
    if (recipe && recipe.kind === 'cycle') { const o = new Uint8Array(n); for (let i = 0; i < n; i += 1) o[i] = CM.recipe.at(recipe, i); return o; }
    const s = far && far.digits.length ? far.digits : near.digits;
    return s.subarray(0, Math.min(n, s.length));
  }
  // the satellite view needs up to a million digits; without a proved repeat they are worked out in small slices so the page stays smooth
  function million() {
    if (recipe || far) return; const mine = (job += 1), r = CM.rule.run(state.rule, MILLION), t0 = performance.now(); far = { digits: new Uint8Array(0) };
    const go = () => {
      if (mine !== job) return;
      let over; try { over = r.advance(12); } catch (e) { CM.report('million', e); over = true; }
      if (!over && performance.now() - t0 < 20000) { setTimeout(go, 0); return; }
      if (!over) r.cut(); far = r.result(); if (far.cycle && !near.cycle) { near = { ...near, cycle: far.cycle }; explain(); }
      recipe = CM.recipe.from(far); CM.emit('recipe', recipe); CM.emit('million');
    };
    go();
  }

  /* ---------- words ---------- */
  const tenHelps = () => { const r = state.rule; if (r.kind !== 'rule' || r.residue) return false; try { return !!CM.rule.make(`(${r.text}) % 10`, r.startText, r.n0).residue; } catch (e) { return false; } };
  function explain() {
    const c = near.cycle, badge = $('patternBadge'), snap = $('btnSnapWrap'); let t;
    if (c) {
      badge.textContent = c.lam === 1 ? 'Proved: never changes' : `Proved: repeats every ${fmt(c.lam)}`; badge.className = 'badge good';
      t = c.lam === 1 ? `From term ${fmt(c.mu + 1)} on, every number ends in ${near.digits[c.mu] ?? (far && far.digits[c.mu])}.` : `${c.mu ? `From term ${fmt(c.mu + 1)} on, the` : 'The'} last digits repeat every ${fmt(c.lam)} steps, forever. The page met the same situation twice, so it has to go round.`;
    } else {
      badge.textContent = 'Measured, not proved'; badge.className = 'badge';
      const n = state.rule.kind === 'list' ? state.rule.items.length : far && far.count ? far.count : near.count;
      t = state.rule.kind === 'list' ? `A list of ${fmt(n)}. It can be measured, but nobody knows what comes next.` : `No repeat proved in the first ${fmt(n)} terms.`;
      if (near.stop === 'long') t = `Only ${fmt(near.count)} terms: after that the numbers inside the rule are over 6,000 digits long.${tenHelps() ? ' End the rule with % 10 and it can go on.' : ''}`;
      else if (near.stop && near.stop !== 'time' && near.stop !== 'end') t = `It stops after ${fmt(near.count)} terms. ${near.stop}`;
    }
    $('patternText').textContent = NOTES[state.preset] ? `${NOTES[state.preset]} ${t}` : t;
    const can = c && c.lam >= 2 && c.lam <= 64 && state.seqMode === 'mod10' && state.wrapWidth % c.lam !== 0;
    snap.classList.toggle('hidden', !can); if (can) snap.textContent = `Snap line length to ${c.lam}`;
  }

  /* ---------- the grid ---------- */
  const most = () => (state.seqMode === 'full' ? Math.min(near.count, 32, exact.list.length) : Math.min(near.count, Math.max(120, 4 * state.wrapWidth)));
  const valueText = (i) => { const v = exact.list[i]; if (v === undefined) return null; return String(v); };
  const short = (s) => (s.length > 22 ? `${s.slice(0, 10)}…${s.slice(-6)} (${fmt(s.replace('-', '').length)} digits)` : s);
  function paintBubble(b, d, small) {
    const st = CM.palette.style(d), dim = CM.dimmed(d);
    b.className = `bubble${dim ? ' dim' : ''}${small ? ' small' : ''}`; b.style.background = st.bg; b.style.color = st.text; b.style.boxShadow = dim ? 'none' : `0 0 ${small ? 6 : 8}px ${st.glow}`;
    b.textContent = state.hideDigits ? '' : String(d);
  }
  function bubbleSize() { const w = Math.max(200, $('seqOutput').clientWidth - 8), g = state.wrapWidth > 30 ? 3 : 7; return { g, s: Math.max(13, Math.min(32, Math.floor((w - g * (state.wrapWidth - 1)) / state.wrapWidth))) }; }
  function addCell(i) {
    const d = near.digits[i], b = el('div'); paintBubble(b, d);
    b.addEventListener('mouseenter', () => { const v = valueText(i); $('seqReadout').textContent = v === null ? `${label(i)} ends in ${d} (the whole number is too long to write out)` : `${label(i)} = ${short(v)}`; });
    grid.append(b);
  }
  function addRow(i) {
    const v = valueText(i); if (v === null) return;
    const row = el('div', { class: 'numrow' }, el('span', { class: 'numlabel', text: label(i) })), box = el('div', { class: 'numdigits' }), long = v.length > 140;
    for (const ch of long ? `${v.slice(0, 60)}…${v.slice(-60)}` : v) { if (ch === '-' || ch === '…') box.append(el('span', { class: 'numgap', text: ch === '-' ? '−' : `… ${fmt(v.length - 120)} more digits …` })); else { const b = el('span'); paintBubble(b, Number(ch), true); box.append(b); } }
    row.append(box); row.addEventListener('mouseenter', () => { $('seqReadout').textContent = `${label(i)} = ${short(v)}`; }); grid.append(row);
  }
  function render() {
    const out = $('seqOutput'), full = state.seqMode === 'full', key = [job, state.seqMode, state.wrapWidth, CM.palette.stamp(), state.hideDigits, state.filterDigit, CM.zeroDark(), out.clientWidth].join('|');
    state.seqShown = Math.min(state.seqShown, most());
    if (key !== builtFor || !grid || grid.childElementCount > state.seqShown) {
      builtFor = key; out.textContent = ''; grid = el('div', { class: full ? 'numlist' : 'wrapgrid' });
      if (!full) { const { g, s } = bubbleSize(); grid.style.gridTemplateColumns = `repeat(${state.wrapWidth}, ${s}px)`; grid.style.gap = `${g}px`; grid.style.setProperty('--bub', `${s}px`); }
      out.append(grid);
    }
    for (let i = grid.childElementCount; i < state.seqShown; i += 1) { if (full) addRow(i); else addCell(i); }
    if (full && state.seqShown >= most() && most() < Math.min(near.count, 32) && !out.querySelector('.numend')) out.append(el('p', { class: 'numend hint', text: 'After this the numbers get too long to write out. The last digits go on under Last digits.' }));
    $('seqCount').textContent = `${state.seqShown} / ${most()}`;
    const name = state.preset === 'custom' ? (state.rule.kind === 'list' ? 'Your list' : pretty(state.rule.reads)) : CM.rule.PRESETS[state.preset].name;
    $('seqTitle').textContent = state.hideDigits ? 'Colors only: can you see the rule?' : `${name}: ${full ? 'every digit of every number' : 'last digits'}`;
    $('seqSub').textContent = full ? 'Each row is one whole number.' : `${state.wrapWidth} bubbles per line. When the line length fits the rule, the colors stand in columns.`;
  }
  function stop() { if (timer) clearInterval(timer); timer = null; }
  function playing(on) { state.seqPlaying = on; $('btnSeqPlay').textContent = on ? 'Pause' : 'Play'; stop(); if (on) timer = setInterval(step, Math.max(25, 340 - state.seqSpeed * 30)); }
  function step() {
    if (state.tab !== 'sequence' || document.hidden) return;
    if (state.seqShown >= most()) { playing(false); return; }
    const i = state.seqShown; state.seqShown += 1; render(); if (state.seqShown > i) CM.emit('beat', { digit: near.digits[i], strong: state.seqMode === 'mod10' && i % state.wrapWidth === 0, loop: i });
  }
  function reset(play) { state.seqShown = 0; builtFor = ''; render(); playing(play); }
  function setWidth(n) { state.wrapWidth = Math.min(64, Math.max(2, n)); $('wrapWidth').value = String(state.wrapWidth); $('wrapWidthVal').textContent = String(state.wrapWidth); explain(); if (!state.seqPlaying && state.seqShown) state.seqShown = most(); render(); if (meter) meter.mark(); CM.emit('changed'); }
  function setMode(m) { state.seqMode = m; $('btnFull').setAttribute('aria-pressed', String(m === 'full')); $('btnLast').setAttribute('aria-pressed', String(m === 'mod10')); $('wrapBox').classList.toggle('hidden', m !== 'mod10'); $('seqMeter').classList.toggle('hidden', m !== 'mod10'); }

  function init() {
    $('btnFull').addEventListener('click', () => { setMode('full'); explain(); reset(true); CM.emit('changed'); }); $('btnLast').addEventListener('click', () => { setMode('mod10'); explain(); reset(true); CM.emit('changed'); });
    $('wrapWidth').addEventListener('input', (e) => { meter.stop(); setWidth(Number(e.target.value)); });
    $('btnSeqPlay').addEventListener('click', () => { if (!state.seqPlaying && state.seqShown >= most()) { state.seqShown = 0; builtFor = ''; } playing(!state.seqPlaying); });
    $('btnSeqStep').addEventListener('click', () => { playing(false); step(); }); $('btnSeqAll').addEventListener('click', () => { playing(false); state.seqShown = most(); render(); }); $('btnSeqReset').addEventListener('click', () => reset(true));
    $('seqSpeed').addEventListener('input', (e) => { state.seqSpeed = Number(e.target.value); if (state.seqPlaying) playing(true); CM.emit('changed'); });
    $('btnSnapWrap').addEventListener('click', () => { if (near.cycle && !CM.run('snap.to', { meter, lag: near.cycle.lam }).handled) setWidth(near.cycle.lam); });
    meter = CM.snap.mount($('seqMeter'), { get: () => state.wrapWidth, set: setWidth, max: 64, sample: NEAR, glide: true });
  }
  // put every control where the state says (after a share code)
  function sync() { setMode(state.seqMode); $('wrapWidth').value = String(state.wrapWidth); $('wrapWidthVal').textContent = String(state.wrapWidth); $('seqSpeed').value = String(state.seqSpeed); }
  CM.on('look', () => { if (near && state.tab === 'sequence') render(); });
  CM.on('view', (t) => { if (t === 'sequence' && near) { render(); if (meter) meter.load(); } });

  CM.module({
    id: 'views.sequence', rack: 'views', name: 'Sequence and wrap grid', icon: '▦', locked: true, deps: ['math.rule', 'math.recipe', 'sense.palette'],
    what: 'Shows any rule as colored bubbles and wraps them at the line length you choose.',
    how: ['Pick a sequence or type a rule, then drag Line length until the colors stand in columns.', 'Hide digits first if you want to test your eyes.', 'Point at a bubble to read its whole number.'],
    health: () => ({ ok: !!near && near.count > 0 && !!grid, msg: near ? `${fmt(near.count)} digits ready` : 'no rule is loaded' }),
  });
  return { init, set, sync, label, digits, million, setWidth, pretty, explain, get cycle() { return near && near.cycle; }, get recipe() { return recipe; }, get stop() { return far && far.count ? far.stop : near ? near.stop : ''; }, get near() { return near; } };
})();
