// Counts the notes at top speed: every bubble must sound. Volume 0, and Chrome runs muted. Needs the flag --autoplay-policy=no-user-gesture-required
const $ = (i) => document.getElementById(i), wait = (ms) => new Promise((r) => setTimeout(r, ms)); if ($('intro').open) $('introSkip').click();
$('volume').value = '0'; $('volume').dispatchEvent(new Event('input')); const heard = [], set = AudioParam.prototype.setValueAtTime, real = OscillatorNode.prototype.start;
OscillatorNode.prototype.start = function start(...a) { heard.push(Math.round(this.frequency.value)); return real.apply(this, a); };
$('preset').value = 'pow7'; if (!$('preset').value) { $('rule').value = '7^n'; $('ruleGo').click(); } else $('preset').dispatchEvent(new Event('change'));
$('wrapWidth').value = '4'; $('wrapWidth').dispatchEvent(new Event('input')); $('btnSound').click(); await wait(300);
$('seqSpeed').value = '10'; $('seqSpeed').dispatchEvent(new Event('input')); $('btnSeqReset').click(); const n0 = CM.state.seqShown; heard.length = 0; if (/Play/.test($('btnSeqPlay').textContent)) $('btnSeqPlay').click(); await wait(1500); $('btnSeqPlay').click();
$('btnSound').click(); return { bubblesShown: CM.state.seqShown - n0, notesStarted: heard.length, differentNotes: new Set(heard).size, first: heard.slice(0, 14).join(' '), problems: CM.problems };
