// After the reload: both modules must still be off, and turning them on again must work.
const bad = [], is = (name, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${name}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); };
is('both stay off after a reload', [RACK.enabled('sense.snap'), RACK.enabled('views.satellite')], [false, false]);
is('on again', [CM.setEnabled('sense.snap', true), CM.setEnabled('views.satellite', true)], ['', '']);
CM.shell.go('satellite'); await CM.zoom.ready(); await new Promise((r) => setTimeout(r, 600));
is('satellite draws', /cells in view/.test(document.getElementById('satCount').textContent), true); is('problems', [CM.problems, CM.check().problems], [[], []]);
return { afterReload: bad.length ? bad : 'all good', drawnBy: CM.zoom.name };
