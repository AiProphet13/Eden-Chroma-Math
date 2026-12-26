/* 00-core.js -- the ChromaMath spine: shared state, a small event bus, and one helper that racks a module.
   Every module below calls CM.module({...}). That one call installs it in BOTH of the owner's racks:
     Light RACK v1.0        (RACK)            flat registry: dependencies, on/off, manifest, check
     Ultra-Light RACK v0.1  (UltraLightRack)  racks inside a rack: math, sense, views, shell; commands are routed through it
   Neither rack is changed; both are carried byte for byte. */
const CM = (() => {
  'use strict';
  const VERSION = '2.2.0';
  const subs = Object.create(null);
  const problems = [];
  const report = (where, e) => {
    const msg = `${where}: ${e && e.message ? e.message : String(e)}`;
    if (problems.length < 50) problems.push(msg);
    console.error('ChromaMath', where, e);
  };
  const on = (ev, fn) => { (subs[ev] = subs[ev] || []).push(fn); };
  const emit = (ev, data) => { for (const fn of (subs[ev] || []).slice()) { try { fn(data); } catch (e) { report(ev, e); } } };

  const GROUPS = { math: 'Exact math', sense: 'Eyes and ears', views: 'Views', shell: 'Page' };
  const ultra = new UltraLightRack.UltraRack({ id: 'chromamath' });
  const child = {};
  for (const g of Object.keys(GROUPS)) { child[g] = new UltraLightRack.UltraRack({ id: g }); ultra.mount(g, child[g], { name: GROUPS[g] }); }

  const defs = new Map();
  function module(def) {
    const need = ['id', 'rack', 'name', 'icon', 'what', 'health'];
    for (const k of need) if (!def[k]) throw new Error(`module ${def.id || '?'} has no ${k}`);
    if (!child[def.rack]) throw new Error(`module ${def.id}: no rack called ${def.rack}`);
    const ok = RACK.install(def.id, def.name, def.icon, { version: VERSION, description: def.what, author: 'The Omegai Group', deps: def.deps || [], healthCheck: def.health });
    if (!ok) throw new Error(`module ${def.id} is installed twice`);
    child[def.rack].install({ id: def.id, name: def.name, version: VERSION, provides: Object.keys(def.commands || {}), requires: def.deps || [], commands: def.commands || {}, metadata: { locked: !!def.locked } });
    defs.set(def.id, Object.freeze({ ...def }));
    return def;
  }
  // every button that belongs to an optional module goes through the rack, so "off" really is off
  function run(command, payload) {
    for (const g of Object.keys(GROUPS)) {
      const r = ultra.routeCommand(`${g}::${command}`, payload);
      if (r.handled) return r;
    }
    return { handled: false };
  }
  const nameOf = (id) => (defs.get(id) ? defs.get(id).name : id);
  function whyNot(id, wantOn) {
    const d = defs.get(id);
    if (!d) return 'there is no such module';
    if (d.locked) return 'the page cannot run without it';
    if (wantOn) {
      const off = (d.deps || []).filter((x) => !RACK.enabled(x));
      return off.length ? `it needs ${off.map(nameOf).join(', ')} switched on first` : '';
    }
    const users = [...defs.values()].filter((x) => (x.deps || []).includes(id) && RACK.enabled(x.id)).map((x) => x.name);
    return users.length ? `${users.join(', ')} ${users.length > 1 ? 'need' : 'needs'} it` : '';
  }
  function setEnabled(id, want) {
    if (RACK.enabled(id) === want) return '';
    const why = whyNot(id, want);
    if (why) return why;
    const d = defs.get(id);
    if (want) { RACK.enable(id); child[d.rack].enable(id); } else { RACK.disable(id); child[d.rack].disable(id); }
    if (d.onToggle) { try { d.onToggle(want); } catch (e) { report(id, e); } }
    store.set('off', [...defs.keys()].filter((x) => !RACK.enabled(x)).join(','));
    emit('rack', id);
    return '';
  }
  function check() {
    const deps = RACK.check();
    const tree = ultra.check();
    const health = [...defs.values()].map((d) => {
      let r;
      try { r = d.health(); } catch (e) { r = { ok: false, msg: `its check stopped with: ${e && e.message ? e.message : e}` }; }
      return { id: d.id, name: d.name, on: RACK.enabled(d.id), ok: !!(r && r.ok), msg: (r && r.msg) || '' };
    });
    const flat = ultra.flatten().filter((u) => u.kind === 'module').length;
    const bad = [
      ...deps.issues.filter((i) => i.type !== 'disabled_dep').map((i) => i.msg),
      ...(tree.verdict === 'PASS' ? [] : tree.failures),
      ...(flat === RACK.count() ? [] : [`the two racks disagree: ${RACK.count()} and ${flat} modules`]),
      ...health.filter((h) => !h.ok).map((h) => `${h.name}: ${h.msg}`),
      ...problems.map((p) => `caught while running: ${p}`),
    ];
    return { ok: bad.length === 0, modules: RACK.count(), health, problems: bad };
  }

  // the browser may refuse storage (private window, file rules); the page works without it
  const KEY = 'chromamath.';
  const store = {
    get(k) { try { return localStorage.getItem(KEY + k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(KEY + k, v); return true; } catch (e) { return false; } },
  };

  const state = {
    tab: 'sequence', palette: 'even', hideDigits: false, filterDigit: null, darkZero: 0,      // darkZero: 0 = the page decides, 1 = on, 2 = off
    myMode: 'wheel', myHue: 20, myPicks: null,                                                // My colors: the wheel (color of 0, in degrees) or ten picked colors
    preset: 'pow3', rule: null, ruleText: '3^n', startText: '1', n0: 0,
    seqMode: 'mod10', wrapWidth: 7, seqPlaying: true, seqSpeed: 6, seqShown: 0,
    tableOp: 'mul', tableMode: 'mod10', tableSize: 12,
    pascalMod: 10, pascalRows: 25,
    orbitType: 'linear', orbitA: 3, orbitB: 0, orbitN: 10, orbitPaused: false, orbitSpeed: 2, orbitStart: 1,
    satSource: 0, satWidth: 1024, satCells: 0,
    spiralSize: 51, waveMod: 5, waveStart: 0, waveStep: 0, waveDots: [],                      // waveDots: [step, cell, how much was added]
  };

  const $ = (id) => document.getElementById(id);
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'text') n.textContent = v;
      else if (k === 'class') n.className = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids) if (kid !== null && kid !== undefined) n.append(kid);
    return n;
  }
  const fmt = (n) => Number(n).toLocaleString('en-US');
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

  return { VERSION, GROUPS, state, on, emit, report, problems, module, run, setEnabled, whyNot, nameOf, check, defs, ultra, store, $, el, fmt, calm };
})();
