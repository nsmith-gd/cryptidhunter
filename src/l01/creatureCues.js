// The tunnel creature's sound cues (#201), from the Level 1 CC0 set (public/audio/l01, credits in each
// folder's CREDITS.md; listen to them all on gyms/audio-l01.html) with greybox placeholders where the
// set has nothing yet:
//   hiss      the lunge                                        flinch/hiss-spit (CC0), faded in, low-passed (#266)
//   warn      the warning before a charge (#266)               a low breath (notices/intake, slowed) and a grunt: no screech
//   roar      the charge                                       notices/intake slowed + a low grunt under collapse/low-rumbling (CC0); #266: no sawtooth
//   step      its footsteps behind you while it stalks          footsteps-crouch/concrete-soft, one step (CC0)
//   debris    something thrown or knocked down the tunnel       collapse/cave-in, the first clatter (CC0)
//   buzz      a work lamp failing                               #266: a soft low hum that swells and wavers (was a square-wave buzz)
// play(name, { pan, muffled, gain, dest, dist }): pan -1 (left) .. 1 (right); muffled = behind you (duller);
// dist (m) closes a low-pass with distance. #266: every cue fades in over at least 150 ms and is trimmed
// by the one-shot ceiling (oneShotCeiling.js); the footstep 'step' is the creature's padding and keeps its front.
// Clips load on first use; until a clip has loaded, its synthesized stand-in plays instead.

import { ceiling } from './oneShotCeiling.js';

export const CUE_SHAPE = { attack: 0.18, lowpassNear: 9000, lowpassFar: 1200, farAt: 25 };   // #266

const CLIPS = {
  hiss: { file: 'flinch/hiss-spit', gain: 0.45 },
  intake: { file: 'notices/intake', gain: 0.8 },
  rumbleLayer: { file: 'collapse/low-rumbling', gain: 0.5, dur: 1.6 },
  step: { file: 'footsteps-crouch/concrete-soft', gain: 1.4, dur: 0.38 },
  debris: { file: 'collapse/cave-in', gain: 0.9, dur: 1.4 },
};

export function creatureCues(getCtx, base = import.meta.env?.BASE_URL ?? '/') {
  const buffers = {}, loading = {};
  const load = (key) => {
    const c = getCtx(); if (!c || buffers[key] || loading[key]) return;
    loading[key] = fetch(`${base}audio/l01/${CLIPS[key].file}.ogg`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
      .then((a) => c.decodeAudioData(a)).then((b) => { buffers[key] = b; }).catch(() => { /* the stand-in keeps playing */ });
  };
  const chain = (c, { pan = 0, muffled = false, gain = 1, dest = null, dist = 0, attack = CUE_SHAPE.attack } = {}) => {
    const f = c.createBiquadFilter(), S = CUE_SHAPE; f.type = 'lowpass';
    const k = Math.min(1, Math.max(0, dist) / S.farAt);
    f.frequency.value = muffled ? 900 : S.lowpassNear * (S.lowpassFar / S.lowpassNear) ** k;   // duller behind you, and with distance
    const g = c.createGain(), t = c.currentTime;
    if (attack > 0) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); } else g.gain.value = gain;   // a real fade-in, not a click
    const p = c.createStereoPanner ? c.createStereoPanner() : null;
    if (p) p.pan.value = Math.max(-1, Math.min(1, pan));
    f.connect(g); (p ? g.connect(p) : g).connect(dest ?? c.destination);
    return f;
  };
  const clip = (c, key, opts, at = 0) => {
    const b = buffers[key]; if (!b) { load(key); return false; }
    const s = c.createBufferSource(); s.buffer = b; if (opts.rate) s.playbackRate.value = opts.rate;   // #227 rate: the scramble's quicker steps
    s.connect(chain(c, { ...opts, gain: (opts.gain ?? 1) * CLIPS[key].gain }));
    s.start(c.currentTime + at, 0, CLIPS[key].dur ?? b.duration);   // (dur is in clip time)
    return true;
  };
  const noise = (c, secs, freq, gain, opts, type = 'lowpass') => {
    const b = c.createBuffer(1, Math.floor(c.sampleRate * secs), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    const s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = b; f.type = type; f.frequency.value = freq;
    s.connect(f).connect(chain(c, { ...opts, gain: (opts.gain ?? 1) * gain })); s.start();
  };
  // #266 (replaces the sawtooth growl): a low grunt, a short swell of low-passed noise, never a screech.
  const grunt = (c, opts, at = 0, secs = 0.55, gain = 0.5) => {
    const b = c.createBuffer(1, Math.floor(c.sampleRate * secs), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) { const x = i / d.length; d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * x) ** 2; }   // swells in and out
    const s = c.createBufferSource(), f = c.createBiquadFilter(), f2 = c.createBiquadFilter(); s.buffer = b;
    f.type = 'lowpass'; f.frequency.value = 220; f2.type = 'peaking'; f2.frequency.value = 110; f2.gain.value = 6;
    s.connect(f).connect(f2).connect(chain(c, { ...opts, gain: (opts.gain ?? 1) * gain })); s.start(c.currentTime + at);
  };
  const breath = (c, opts, rate = 0.75) => clip(c, 'intake', { ...opts, rate, gain: (opts.gain ?? 1) * 0.8 }) || noise(c, 1.2, 500, 0.3, opts);
  const hum = (c, opts) => {   // #266 a failing lamp: a soft 100 Hz hum that swells and wavers (was a square-wave buzz)
    const t = c.currentTime, g = c.createGain(); g.gain.value = 0; g.connect(chain(c, { ...opts, attack: 0.3 }));
    for (const [hz, a] of [[100, 0.05], [200, 0.02]]) { const o = c.createOscillator(), og = c.createGain(); o.type = 'sine'; o.frequency.value = hz; og.gain.value = a; o.connect(og).connect(g); o.start(t); o.stop(t + 1.7); }
    for (let k = 0; k < 8; k++) g.gain.setTargetAtTime(Math.random() < 0.7 ? 1 : 0.25, t + k * 0.18, 0.06);
    g.gain.setTargetAtTime(0, t + 1.4, 0.08);
  };
  const CUES = {
    hiss: (c, o) => clip(c, 'hiss', o) || noise(c, 0.7, 2600, 0.25, o, 'highpass'),
    warn: (c, o) => { breath(c, o, 0.7); grunt(c, o, 0.9, 0.6, 0.45); },
    roar: (c, o) => { breath(c, o, 0.8); grunt(c, o, 0.35, 0.8, 0.7); clip(c, 'rumbleLayer', o, 0.05) || noise(c, 1.4, 320, 1.0, o); },
    step: (c, o) => clip(c, 'step', { attack: 0, ...o }) || noise(c, 0.09, 600, 0.35, { attack: 0, ...o }),
    debris: (c, o) => clip(c, 'debris', o) || noise(c, 1.2, 1800, 0.8, o),
    buzz: (c, o) => hum(c, o),
  };
  return {
    names: Object.keys(CUES),
    /** Start loading the clips (call once the audio context exists). */
    preload() { for (const k of Object.keys(CLIPS)) load(k); return Promise.all(Object.values(loading)); },   // #253: resolves when all are decoded
    get loaded() { return Object.keys(buffers); },
    /** A decoded clip by file ('notices/intake'), or null (#266: the scare growl's breath). */
    buffer(file) { const k = Object.keys(CLIPS).find((n) => CLIPS[n].file === file); if (k) load(k); return (k && buffers[k]) ?? null; },
    play(name, opts = {}) {
      const c = getCtx(); if (!c || !CUES[name]) return;
      const gain = opts.gain ?? 1;
      CUES[name](c, { ...opts, gain: gain * ceiling.trim(`cue:${name}`, gain) });   // #266 the one-shot ceiling
    },
  };
}
