/* 80-shell.js -- the page around the views: tabs, filter, palettes, the formula bar, share links, and the three windows every racked app has: Help, Report a bug, Rack. */
CM.shell = (() => {
  'use strict';
  const { $, el, state, fmt } = CM;
  let toastT = 0, linkT = 0, wrote = ''; const BAR = ['sequence', 'satellite', 'spiral'];      // the tabs that show the current rule
  // an open window covers everything outside it, so the message moves into that window
  function toast(t) { const b = $('toast'), home = document.querySelector('dialog[open]') || document.body; if (b.parentElement !== home) home.append(b); b.textContent = t; b.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => b.classList.remove('on'), 4200); }

  /* ---------- tabs, filter, palettes ---------- */
  const OWNER = { satellite: 'views.satellite', spiral: 'views.spiral', ca2d: 'views.ca2d' };      // tabs that can be turned off, and their module
  function go(tab) {
    if (OWNER[tab] && !RACK.enabled(OWNER[tab])) { toast(`${CM.nameOf(OWNER[tab])} is turned off. Press Rack to turn it on.`); tab = 'sequence'; } state.tab = tab;
    document.querySelectorAll('[data-tab]').forEach((b) => { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }); document.querySelectorAll('.view').forEach((v) => v.classList.toggle('hidden', v.id !== `tab-${tab}`));
    $('rulebar').classList.toggle('hidden', !BAR.includes(tab)); CM.emit('view', tab); legend(); CM.emit('changed');
  }
  // a list or code that comes from a file goes the same way as a typed one
  // looked at first, so a refused file changes nothing. True only if the page really shows it
  function feed(text) {
    const code = /^cm1\./.test(text), r = code ? CM.share.decode(text) : null; let why = code && !r.ok ? r.why : ''; if (!code) try { CM.rule.make(text, '', 0); } catch (e) { why = e.message; }
    if (why) { toast(`Not loaded: ${why}`); return false; } if (code) return openCode(text) && state.tab === r.state.tab;
    if (!BAR.includes(state.tab)) go('sequence'); $('rule').value = text; useRule(); const ok = $('ruleSay').className !== 'bad'; if (!ok) toast(`Not loaded: ${$('ruleSay').textContent}`); return ok;
  }
  CM.views.go = go; CM.views.showTab = (tab, on) => { document.querySelector(`[data-tab="${tab}"]`).classList.toggle('hidden', !on); if (!on && state.tab === tab) go('sequence'); };
  // the name has ten letters, one for each digit: C is 0, h is 1, and so on to the last h, which is 9. It follows the palette
  const NAME = 'ChromaMath';
  function brand() { const b = $('brand'); if (!b.childElementCount) [...NAME].forEach((c, d) => b.append(el('span', { text: c, title: `${c} has the color of digit ${d}` }))); [...b.children].forEach((s, d) => { s.style.color = CM.palette.pen(d); }); }
  function legend() {
    brand();
    const box = $('legend'); if (!box.childElementCount) for (let d = 0; d < 10; d += 1) box.append(el('button', { type: 'button', class: 'bubble pick', onclick: () => { state.filterDigit = state.filterDigit === d ? null : d; look(); } }));
    [...box.children].forEach((b, d) => { const st = CM.palette.style(d), on = state.filterDigit === d; b.style.background = st.bg; b.style.color = st.text; b.style.boxShadow = `0 0 ${on ? 16 : 8}px ${st.glow}`; b.textContent = state.hideDigits ? '' : String(d); b.className = `bubble pick${state.filterDigit !== null && !on ? ' dim' : ''}${on ? ' on' : ''}`; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', `Show only digit ${d}`); });
    $('btnClear').classList.toggle('hidden', state.filterDigit === null); $('btnHide').setAttribute('aria-pressed', String(state.hideDigits)); 
    document.querySelectorAll('[data-palette]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.palette === state.palette))); $('btnZero').setAttribute('aria-pressed', String(CM.zeroDark()));
  }
  function look() { legend(); CM.emit('look'); CM.emit('changed'); }

  /* ---------- the formula bar ---------- */
  function syncRule() {
    const r = state.rule; $('preset').value = state.preset; $('rule').value = state.ruleText; $('start').value = state.startText; $('n0').value = String(state.n0);
    $('startBox').classList.toggle('hidden', !r.feeds); $('n0Box').classList.toggle('hidden', !r.uses.n); $('ruleSay').className = 'hint'; $('ruleSay').textContent = `Read as: ${CM.seq.pretty(r.reads)}`;
  }
  function complain(m) { $('ruleSay').className = 'bad'; $('ruleSay').textContent = m; }
  function useRule(preset) {
    const typed = $('rule').value; if (!preset && /cm1\./.test(typed)) { openCode(typed); return; }
    // the start box belongs to the rule before this one: use it only if it was on screen and fits
    let need = null, start = $('startBox').classList.contains('hidden') ? '' : $('start').value; try { need = CM.rule.uses(CM.rule.parse(typed)); } catch (e) { /* make() says what is wrong */ }
    if (need && start === state.startText && need.p !== /\S[\s,;]+\S/.test(start.trim())) start = '';
    try { if (preset) { const q = CM.rule.PRESETS[preset]; CM.seq.set(q.f, q.s, q.n0, preset); } else { const u = state.preset, q = CM.rule.PRESETS[u], same = u !== 'custom' && typed.trim() === q.f && ($('startBox').classList.contains('hidden') || $('start').value === (q.s || '1')) && Number($('n0').value) === q.n0; CM.seq.set(typed, start, Number($('n0').value), same ? u : 'custom'); } syncRule(); if (state.tab === 'satellite') { if (state.satSource) { state.satSource = 0; CM.zoom.controls(); CM.zoom.fit(); } CM.seq.million(); } CM.emit('changed'); }
    catch (e) { if (e instanceof CM.rule.RuleError) { complain(e.message); if (need && (need.x || need.p)) $('startBox').classList.remove('hidden'); } else { CM.report('formula', e); complain('That rule broke something in the page. Please report it as a bug.'); } }
  }
  function openCode(text) {
    const r = CM.share.decode(text); if (!r.ok) { complain(r.why); toast(r.why); return false; }
    const { rule, ...rest } = r.state, was = CM.mine.now(); Object.assign(state, rest); if (rest.palette === 'mine') CM.mine.opened(was); CM.seq.sync(); CM.seq.set(rest.ruleText, rest.startText, rest.n0, rest.preset); CM.views.syncAll(); CM.wave.sync(); CM.zoom.controls(); syncRule(); legend(); go(state.tab); CM.emit('look'); if (state.tab === 'satellite') CM.zoom.ready().then(CM.zoom.fit); if (state.palette === 'mine' && !RACK.enabled('sense.mycolors')) { state.palette = 'even'; look(); toast('My colors is turned off, so this setup is shown in Even light. Press Rack to turn it on.'); } return true;
  }

  /* ---------- share ---------- */
  // four tabs do not show the rule. If a long list in the formula bar is too much for a code, their link goes out without it
  function code() { const c = CM.share.encode(state); if (c || BAR.includes(state.tab)) return c; return CM.share.encode({ ...state, preset: 'pow3', n0: CM.rule.PRESETS.pow3.n0 }); }
  function keepLink() { clearTimeout(linkT); linkT = setTimeout(() => { const c = state.rule && code(); wrote = c ? `#${c}` : ''; try { history.replaceState(null, '', wrote || location.pathname + location.search); } catch (e) { /* some browsers refuse this for files; Share still works */ } }, 500); }
  async function copy(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { const a = el('textarea', { class: 'offscreen' }); a.value = t; (document.querySelector('dialog[open]') || document.body).append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (x) { ok = false; } a.remove(); return ok; } }
  function share() {
    const c = code(); if (!c) { toast(state.tab === 'ca2d' ? 'You drew more than 255 dots, too many for a link.' : 'This list is too long for a link. Up to about 4,000 characters fit.'); return; } const file = location.protocol === 'file:', link = `${location.href.split('#')[0]}#${c}`;
    $('shareCode').value = c; $('shareLink').value = link; $('shareSay').textContent = file ? 'This page is a file on your computer, so the link only opens on this computer. For someone else: send them the page file and this code. They paste the code into the formula bar.' : 'Anyone who opens this link sees exactly what you see now.';
    $('shareSize').textContent = `The whole setup is ${fmt(c.length)} characters.`; $('shareLinkBox').open = !file; $('dlgShare').showModal();
  }

  /* ---------- rack, help, bug report ---------- */
  let health = null;
  function rackList() {
    const box = $('rackList'); box.textContent = ''; const on = RACK.list().filter((id) => RACK.enabled(id)).length;
    $('rackSay').textContent = `${RACK.count()} modules, ${on} on. ${health ? (health.ok ? 'Every check passes.' : `${health.problems.length} problem${health.problems.length > 1 ? 's' : ''}: ${health.problems[0]}`) : ''}`;
    for (const [g, name] of Object.entries(CM.GROUPS)) {
      box.append(el('h3', { text: name })); for (const d of CM.defs.values()) {
        if (d.rack !== g) continue; const live = RACK.enabled(d.id), h = health && health.health.find((x) => x.id === d.id), why = d.locked ? '' : CM.whyNot(d.id, !live);
        box.append(el('div', { class: `mod${live ? '' : ' isoff'}` }, el('span', { class: `dot ${h ? (h.ok ? 'ok' : 'no') : ''}`, text: d.icon }), el('div', { class: 'grow' }, el('b', { text: d.name }), el('p', { text: d.what }), h ? el('p', { class: h.ok ? 'hint' : 'bad', text: `Check: ${h.msg}` }) : null),
          d.locked ? el('span', { class: 'hint', text: 'always on' }) : el('button', { type: 'button', class: 'btn', disabled: !!why, title: why ? `Not now: ${why}` : null, text: live ? 'Turn off' : 'Turn on', onclick: () => { const w = CM.setEnabled(d.id, !live); if (w) toast(`Can't do that: ${w}.`); health = CM.check(); rackList(); } })));
      }
    }
  }
  function save(name, type, text) { const u = URL.createObjectURL(new Blob([text], { type })), a = el('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
  const manifest = () => ({ schema: 'eden.chromamath-rack.v1', version: CM.VERSION, light_rack: RACK.manifest(), ultra_light_rack: CM.ultra.flatten() });
  function help() { const b = $('helpList'); if (!b.childElementCount) for (const d of CM.defs.values()) if (d.how) b.append(el('details', {}, el('summary', { text: `${d.icon}  ${d.name}` }), el('p', { text: d.what }), el('ul', {}, ...d.how.map((t) => el('li', { text: t }))))); $('dlgHelp').showModal(); }
  // the file path of this page holds the computer's user name, so it never goes into a file made for someone else
  const scan = () => { const name = decodeURIComponent(location.pathname.split('/').pop() || 'page'), h = window.EdenHelp.generate({ readOnly: true }); return h.split(location.href).join(name).split(location.href.split('#')[0]).join(name).split(location.href.replace(/&/g, '&amp;')).join(name); };
  function report() { const h = CM.check(); return JSON.stringify({ schema: 'eden.chromamath-bug.v1', version: CM.VERSION, when: new Date().toISOString(), what_happened: $('bugText').value.slice(0, 5000), setup: code(), drawn_by: CM.zoom.name, check: h, browser: navigator.userAgent, window: `${innerWidth} x ${innerHeight} at ${devicePixelRatio}` }, null, 1); }

  function init() {
    for (const [id, p] of Object.entries(CM.palette.PALETTES)) $('palettes').append(el('button', { type: 'button', class: 'seg', 'data-palette': id, title: p.tip, text: p.name, onclick: () => { CM.mine.chosen(id, id === state.palette); state.palette = id; look(); } }));
    for (const [id, p] of Object.entries(CM.rule.PRESETS)) $('preset').append(el('option', { value: id, text: p.name }));
    const tabs = [...document.querySelectorAll('[data-tab]')]; tabs.forEach((b) => { b.addEventListener('click', () => go(b.dataset.tab)); b.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const live = tabs.filter((x) => !x.classList.contains('hidden')), n = live[(live.indexOf(b) + d + live.length) % live.length]; n.focus(); go(n.dataset.tab); }); });
    $('btnClear').addEventListener('click', () => { state.filterDigit = null; look(); }); $('btnHide').addEventListener('click', () => { state.hideDigits = !state.hideDigits; look(); }); $('btnZero').addEventListener('click', () => { state.darkZero = CM.zeroDark() ? 2 : 1; look(); });
    $('preset').addEventListener('change', (e) => { if (e.target.value === 'custom') { state.preset = 'custom'; $('rule').focus(); $('rule').select(); } else useRule(e.target.value); }); $('ruleForm').addEventListener('submit', (e) => { e.preventDefault(); useRule(); }); $('n0').addEventListener('change', () => useRule());
    $('btnShare').addEventListener('click', share); $('copyCode').addEventListener('click', async () => toast((await copy($('shareCode').value)) ? 'Code copied.' : 'Copying was refused. Select the code and copy it by hand.')); $('copyLink').addEventListener('click', async () => toast((await copy($('shareLink').value)) ? 'Link copied.' : 'Copying was refused. Select the link and copy it by hand.'));
    $('btnHelp').addEventListener('click', help); $('btnRack').addEventListener('click', () => { health = CM.check(); rackList(); $('dlgRack').showModal(); }); $('rackCopy').addEventListener('click', async () => toast((await copy(JSON.stringify(manifest(), null, 1))) ? 'Manifest copied.' : 'Copying was refused.'));
    $('helpScan').addEventListener('click', () => { try { save('chromamath-HELP.html', 'text/html', scan()); } catch (e) { CM.report('self-scan', e); toast('The self-scan did not finish.'); } }); $('btnBug').addEventListener('click', () => { $('dlgHelp').close(); $('dlgBug').showModal(); }); $('bugSave').addEventListener('click', () => { save('chromamath-bug-report.json', 'application/json', report()); $('dlgBug').close(); toast('Report saved to your downloads. Nothing was sent.'); });
    document.querySelectorAll('dialog [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close())); document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d && d.id !== 'intro') d.close(); }));
    CM.on('rule', legend); CM.on('changed', () => { $('btnZero').setAttribute('aria-pressed', String(CM.zeroDark())); keepLink(); }); window.addEventListener('hashchange', () => { if (location.hash !== wrote && /cm1\./.test(location.hash)) openCode(location.hash); }); window.addEventListener('resize', () => { if (state.tab === 'sequence') CM.emit('look'); });
  }
  CM.module({ id: 'shell.page', rack: 'shell', name: 'Page and formula bar', icon: '▤', locked: true, deps: ['math.rule', 'math.share', 'sense.palette', 'views.sequence'], what: 'Tabs, digit filter, palettes, the formula bar and the share link.', how: ['Type a rule and press Go. The line under it says how the page read your rule.', 'You can paste a share code into the formula bar too.'], health: () => { const ids = ['rule', 'preset', 'legend', 'palettes', 'dlgShare', 'dlgRack', 'dlgHelp', 'dlgBug', 'intro', 'satStage'], gone = ids.filter((i) => !$(i)); return { ok: !gone.length && $('legend').childElementCount === 10, msg: gone.length ? `missing: ${gone.join(', ')}` : 'every control is in place' }; } });
  CM.module({ id: 'shell.rack', rack: 'shell', name: 'Rack panel', icon: '☰', locked: true, what: 'Shows every module of this page, checks each one, and turns the optional ones off or on.', health: () => ({ ok: RACK.count() === CM.defs.size && CM.ultra.list().length === 4, msg: `${RACK.count()} modules in both racks` }) });
  CM.module({ id: 'shell.help', rack: 'shell', name: 'Help and bug report', icon: '?', locked: true, what: 'Explains each module, and writes a bug report file on your computer. Nothing is sent anywhere.', health: () => ({ ok: !!(window.EdenHelp && window.EdenHelp.contract && window.EdenHelp.contract.id === 'eden.help.v1'), msg: 'the EDEN Help module is loaded' }) });
  return { init, toast, look, syncRule, legend, openCode, go, feed, report, scan, manifest };
})();
