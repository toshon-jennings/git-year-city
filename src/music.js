// The score is made from the history: each new floor is a soft pluck, each new project a bell.
import {projects, LAST, rnd} from './world.js';
const SCALE = [0, 2, 4, 7, 9], CH = [[41, 53, 60, 64, 67], [45, 52, 60, 64, 71], [38, 50, 57, 62, 65], [43, 50, 59, 62, 69], [41, 48, 57, 60, 64], [40, 52, 55, 62, 67], [36, 48, 55, 64, 67], [36, 48, 60, 64, 72]];
const hz = m => 440 * 2 ** ((m - 69) / 12);
export function score(ctx, from, timeOf, total) {
  const out = ctx.createGain(), comp = ctx.createDynamicsCompressor(), wet = ctx.createConvolver(), wg = ctx.createGain(), n = ctx.sampleRate * 3.2, ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (rnd(i + c * .5) * 2 - 1) * (1 - i / n) ** 3.2; }
  wet.buffer = ir; wg.gain.value = .5; out.gain.value = .8; out.connect(comp); out.connect(wet).connect(wg).connect(comp); comp.connect(ctx.destination);
  const T0 = ctx.currentTime + .06, note = (at, f, len, vol, type, pan = 0, att = .006) => {
    const s = at - from; if (s < 0) return; const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(); o.type = type; o.frequency.value = f; p.pan.value = pan;
    g.gain.setValueAtTime(0, T0 + s); g.gain.linearRampToValueAtTime(vol, T0 + s + att); g.gain.exponentialRampToValueAtTime(.0001, T0 + s + len); o.connect(g).connect(p).connect(out); o.start(T0 + s); o.stop(T0 + s + len + .05); };
  const L = 6.4;
  for (let k = 0; k * L < total - 4; k++) { const at = k * L, chord = at > total - 9 ? CH[7] : CH[k % 8]; if (at + 1 < from) continue; chord.forEach((m, i) => { note(at, hz(m), L * 1.35, i ? .028 : .06, 'triangle', (i - 2) * .3, 1.9); note(at + .1, hz(m) * 1.003, L * 1.35, .014, 'sine', (2 - i) * .3, 2.3); }); }
  projects.forEach((p, i) => p.floors.forEach(([d], j) => { if (d < 0) return; const at = timeOf(d), pan = Math.max(-1, Math.min(1, p.x / 90)), deg = Math.floor(rnd(i * 3.7) * 10 + (j % 4)), m = 60 + SCALE[deg % 5] + 12 * Math.floor(deg / 5);
    if (!j) { note(at, hz(m + 12), 3.2, .05, 'sine', pan); note(at, hz(m + 24.02), 1.7, .017, 'sine', pan); } else note(at + rnd(i + j) * .12, hz(m), .7, .019, 'triangle', pan); }));
  [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => note(total - 8 + i * .24, hz(m + 12), 5, .035, 'sine', (i - 3) * .2));
  return {stop() { out.gain.setTargetAtTime(0, ctx.currentTime, .12); wg.gain.setTargetAtTime(0, ctx.currentTime, .12); setTimeout(() => { comp.disconnect(); out.disconnect(); }, 900); }};
}
