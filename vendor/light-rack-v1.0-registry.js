// ═══════════════════════════════════════════════════════════════════
// LIGHT RACK v1.0 — Standalone Module Registry
// MIT License · Copyright (c) 2026 AiProphet13
//
// Zero DOM, zero dependencies, zero overhead.
// Drop this into any HTML app to get a module registry.
// ═══════════════════════════════════════════════════════════════════

const RACK = (() => {
  const _m = {};          // module store: id -> {name, icon, meta, t, enabled}
  const _o = [];          // install order
  const _ev = {};         // event listeners

  function _emit(event, data) {
    if (_ev[event]) _ev[event].forEach(fn => { try { fn(data); } catch(e) { console.error('RACK event error:', e); } });
  }

  return {
    // ─── CORE REGISTRY ───
    install(id, name, icon, meta) {
      if (_m[id]) { console.warn(`RACK: "${id}" already registered, skipping.`); return false; }
      const entry = {
        id,
        name: name || id,
        icon: icon || '📦',
        meta: Object.assign({ version: '1.0.0', description: '', author: '', deps: [] }, meta || {}),
        t: Date.now(),
        enabled: true
      };
      _m[id] = entry;
      _o.push(id);
      console.log(`%c📦 +${id}`, 'color:#EF9F27;font-weight:bold');
      _emit('install', entry);
      return true;
    },

    uninstall(id) {
      if (!_m[id]) return false;
      const entry = _m[id];
      delete _m[id];
      const idx = _o.indexOf(id);
      if (idx !== -1) _o.splice(idx, 1);
      console.log(`%c📦 -${id}`, 'color:#f04040;font-weight:bold');
      _emit('uninstall', entry);
      return true;
    },

    has(id) { return id in _m; },
    get(id) { return _m[id] ? { ..._m[id] } : null; },
    list() { return [..._o]; },
    count() { return _o.length; },

    status() {
      const total = _o.length;
      const enabled = _o.filter(id => _m[id] && _m[id].enabled).length;
      const disabled = total - enabled;
      let s = `RACK: ${total} module${total !== 1 ? 's' : ''}`;
      if (disabled > 0) s += ` (${enabled} on, ${disabled} off)`;
      s += ` [${_o.join(', ')}]`;
      return s;
    },

    // ─── ENABLE / DISABLE ───
    enable(id) {
      if (!_m[id] || _m[id].enabled) return false;
      _m[id].enabled = true;
      _emit('enable', _m[id]);
      return true;
    },

    disable(id) {
      if (!_m[id] || !_m[id].enabled) return false;
      _m[id].enabled = false;
      _emit('disable', _m[id]);
      return true;
    },

    enabled(id) { return !!(_m[id] && _m[id].enabled); },

    // ─── EVENTS ───
    on(event, fn) {
      if (!_ev[event]) _ev[event] = [];
      _ev[event].push(fn);
    },

    off(event, fn) {
      if (!_ev[event]) return;
      _ev[event] = _ev[event].filter(f => f !== fn);
    },

    // ─── MANIFEST / EXPORT ───
    manifest() {
      return {
        rack: 'light-rack',
        version: '1.0.0',
        exported: new Date().toISOString(),
        modules: _o.map(id => {
          const m = _m[id];
          return { id, name: m.name, icon: m.icon, enabled: m.enabled, meta: { ...m.meta }, installedAt: m.t };
        })
      };
    },

    // ─── HEALTH CHECK ───
    check() {
      const report = { ok: true, modules: _o.length, issues: [] };
      for (const id of _o) {
        const m = _m[id];
        if (!m) { report.issues.push({ id, type: 'ghost', msg: `"${id}" in order list but missing from store` }); report.ok = false; continue; }
        if (m.meta && m.meta.deps) {
          for (const dep of m.meta.deps) {
            if (!_m[dep]) { report.issues.push({ id, type: 'missing_dep', msg: `"${id}" depends on "${dep}" which is not installed` }); report.ok = false; }
            else if (!_m[dep].enabled) { report.issues.push({ id, type: 'disabled_dep', msg: `"${id}" depends on "${dep}" which is disabled` }); }
          }
        }
      }
      // Check for orphan keys
      for (const key of Object.keys(_m)) {
        if (!_o.includes(key)) { report.issues.push({ id: key, type: 'orphan', msg: `"${key}" in store but not in order list` }); report.ok = false; }
      }
      return report;
    },

    // ─── CLEAR ───
    clear() {
      const ids = [..._o];
      _o.length = 0;
      for (const k of Object.keys(_m)) delete _m[k];
      console.log('%c📦 RACK cleared', 'color:#f04040');
      _emit('clear', { ids });
    }
  };
})();
