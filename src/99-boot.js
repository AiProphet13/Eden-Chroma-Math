/* 99-boot.js -- start: wire the modules, open a shared setup if the link carries one, otherwise the default, then re-apply what was turned off last time. */
(() => {
  'use strict';
  const { state } = CM;
  window.addEventListener('error', (e) => CM.report('page', e.error || e.message));
  window.addEventListener('unhandledrejection', (e) => CM.report('page', e.reason));
  CM.shell.init(); CM.seq.init(); CM.views.initTables(); CM.zoom.init(); CM.spiral.init(); CM.wave.init(); CM.files.init(); CM.sound.init(); CM.mine.init();
  const q = CM.rule.PRESETS[state.preset]; CM.seq.sync(); CM.seq.set(q.f, q.s, q.n0, state.preset); CM.views.syncAll(); CM.shell.syncRule(); CM.shell.legend();
  const linked = /cm1\./.test(location.hash);
  // a module that others need can only go off after them, so try again until nothing changes
  let left = (CM.store.get('off') || '').split(',').filter(Boolean), before = -1; while (left.length && left.length !== before) { before = left.length; left = left.filter((id) => CM.setEnabled(id, false)); }
  if (!linked || !CM.shell.openCode(location.hash)) CM.shell.go('sequence');
  CM.intro.init(!linked);
  document.documentElement.dataset.ready = '1';
})();
