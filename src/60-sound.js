/* 60-sound.js -- each digit is a note. Ten notes of one five-note scale over two octaves, so any mix sounds clean and only the RHYTHM tells you about the rule.
   A low note marks the start of every line (tab 1) or every loop (orbit ring): when the line length fits the rule, the tune under it is the same every time. */
CM.sound = (() => {
  'use strict';
  const { $, state } = CM;
  const NOTES = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];      // C D E G A, twice
  let ctx = null, out = null, on = false, level = 0.6, last = 0, played = 0;
  function start() {
    if (ctx) return true; const A = window.AudioContext || window.webkitAudioContext; if (!A) return false;
    ctx = new A(); const soft = ctx.createDynamicsCompressor(); out = ctx.createGain(); out.gain.value = level; out.connect(soft); soft.connect(ctx.destination); return true;
  }
  function tone(freq, type, peak, len, at) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + len); o.connect(g); g.connect(out); o.start(at); o.stop(at + len + 0.03); }
  function beat({ digit, strong }) {
    if (!on || !ctx || !RACK.enabled('sense.sound')) return; const now = ctx.currentTime; if (now - last < 0.015 && !strong) return; last = now; played += 1;
    if (state.filterDigit !== null && state.filterDigit !== digit) { if (strong) tone(98, 'sine', 0.3, 0.2, now); return; }
    tone(NOTES[digit], 'triangle', 0.22, 0.34, now); tone(NOTES[digit] * 2, 'sine', 0.05, 0.2, now); if (strong) tone(98, 'sine', 0.45, 0.24, now);
  }
  function show() { const b = $('btnSound'); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Sound on' : 'Sound off'; $('volume').classList.toggle('hidden', !on); }
  function toggle(want) {
    const next = typeof want === 'boolean' ? want : !on; if (next && !start()) { CM.shell.toast('This browser has no sound engine.'); return; }
    on = next; if (ctx) (on ? ctx.resume() : ctx.suspend()).catch(() => {}); show(); if (on) beat({ digit: 0, strong: true });
  }
  function init() { $('btnSound').addEventListener('click', () => CM.run('sound.toggle')); $('volume').addEventListener('input', (e) => { level = Number(e.target.value) / 100; if (out) out.gain.setTargetAtTime(level, ctx.currentTime, 0.02); }); show(); }
  CM.on('beat', beat);
  CM.module({
    id: 'sense.sound', rack: 'sense', name: 'Sound', icon: '♪', deps: ['views.sequence', 'views.orbits'],
    what: 'Gives each digit a note, so you can hear a rule lock into a loop.',
    how: ['Press Sound, then play the sequence or open the Agent Orbit Ring.', 'The low note marks the start of each line or loop. At the right line length the tune repeats exactly between low notes.', 'Filter one digit to hear only when it comes up.'],
    commands: { 'sound.toggle': toggle },
    onToggle: (yes) => { if (!yes) toggle(false); $('btnSound').classList.toggle('hidden', !yes); },
    health: () => { const up = NOTES.every((f, i) => i === 0 || f > NOTES[i - 1]); return { ok: up && NOTES.length === 10, msg: ctx ? `sound engine ${ctx.state}, ${played} notes played` : 'ten notes ready; the sound engine starts when you press Sound' }; },
  });
  return { init, toggle, get on() { return on; }, get played() { return played; } };
})();
