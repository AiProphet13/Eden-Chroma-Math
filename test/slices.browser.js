// The processor paints its exact picture in slices. The finished picture must equal the one painted in one go, and a move must interrupt it.
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), Z = CM.zoom, S = CM.state, cv = document.getElementById('satCanvas'), out = {};
if (document.getElementById('intro').open) document.getElementById('introSkip').click();
CM.shell.go('satellite'); await Z.ready(); out.painter = await Z.use('the processor'); S.satSource = 1; S.satCells = 0; S.pascalMod = 5;
// a real processor cannot share a canvas that a graphics chip has used, so look at whichever canvas is on screen now
const now = () => document.getElementById('satCanvas') || cv;
Object.assign(Z.view, { x: -400, y: 0, c: 1.7 }); let t = performance.now(); Z.draw(); await wait(50); out.quickDrawMs = Math.round(performance.now() - t - 50);
Object.assign(Z.view, { x: -330.3, y: 11.2, c: 1.3 }); Z.draw();                                      // a second move before the first exact picture is done
const w = now().width, h = now().height, want = Z.pixels(w, h), same = () => { const g = now().getContext('2d').getImageData(0, 0, w, h).data; let off = 0; for (let i = 0; i < g.length; i += 1) if (Math.abs(g[i] - want[i]) > 1) off += 1; return off; };
t = performance.now(); while (same() && performance.now() - t < 30000) await wait(250);
out.wrongBytesWhenDone = same(); out.secondsToExact = +((performance.now() - t) / 1000).toFixed(1); out.size = `${w} x ${h}`; out.problems = CM.problems; return out;
