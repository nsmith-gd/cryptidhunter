// The #199 scare-event sounds and the swipe thud, softened for #266 (creepy, not jump scares).
// No oscillator screeches: the sawtooth growl and the square-wave chitter/buzz are gone. Each sound
// fades in over at least 150 ms, sits low, is low-passed (more when it's far), and is trimmed by the
// one-shot ceiling (oneShotCeiling.js) against the beds you hear at that moment.
//
//   growl    a low breath from a side passage: notices/intake slowed and low-passed, over a soft noise swell
//   clatter  a few dull pebbles trickling from the roof, rising then falling
//   scuttle  something padding past in the dark: dull, low-passed patter that arrives and fades
//   flicker  a failing lamp: a soft low mains hum that swells, wavers and dies (was square-wave ticks)
//   thud     the swipe connecting (kept: it's contact, not a startle from nothing)
import { ceiling } from './oneShotCeiling.js';

export const SCARE_SOUNDS = {
  attack: 0.15,                          // s: the shortest fade-in any of them has
  growl: { breathRate: 0.72, lowpass: 700, gain: 0.55, bed: 0.12, secs: 2.4 },
  clatter: { ticks: 5, lowpass: 1800, gain: 0.09 },
  scuttle: { steps: 10, lowpass: 600, gain: 0.08 },
  flicker: { hz: 100, lowpass: 380, gain: 0.05, secs: 1.6 },
  thud: { lowpass: 700, gain: 0.7 },
};

const NOISE = new WeakMap();
function noise(c) {
  if (NOISE.has(c)) return NOISE.get(c);
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  NOISE.set(c, b); return b;
}

/**
 * getCtx: () => AudioContext|null. dest: () => AudioNode (the effects bus). clip: (name) => AudioBuffer|null
 * (the creature clips, e.g. 'notices/intake'; null until loaded). Returns { growl, clatter, scuttle, flicker, thud }.
 */
export function scareSounds(getCtx, dest, clip = () => null) {
  const S = SCARE_SOUNDS;
  // A panned output with a fade-in envelope and a low-pass that closes with distance (far: 0..1).
  const out = (c, name, { pan = 0, far = 0, gain = 1, secs = 2, attack = S.attack } = {}) => {
    const t = c.currentTime, lp = c.createBiquadFilter(), env = c.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 4000 / (1 + far * 3);
    const g = gain * ceiling.trim(name, gain) * (1 - far * 0.4);
    env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(Math.max(0.0002, g), t + attack);
    env.gain.setTargetAtTime(0.0001, t + Math.max(attack, secs * 0.6), secs * 0.15);
    const p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (p.pan) p.pan.value = Math.max(-1, Math.min(1, pan));
    lp.connect(env).connect(p).connect(dest() ?? c.destination);
    return lp;
  };
  const tick = (c, to, t, secs, freq, gain, type = 'lowpass') => {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noise(c); f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + secs);
    s.connect(f).connect(g).connect(to); s.start(t, Math.random() * 1.5, secs + 0.02);
  };
  return {
    growl(pan = 0, far = false) {
      const c = getCtx(); if (!c) return; const G = S.growl, t = c.currentTime;
      const o = out(c, 'growl', { pan, far: far ? 0.6 : 0.2, gain: 1, secs: G.secs, attack: 0.5 });
      const b = clip('notices/intake');
      if (b) {
        const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        s.buffer = b; s.playbackRate.value = G.breathRate; f.type = 'lowpass'; f.frequency.value = G.lowpass; g.gain.value = G.gain;
        s.connect(f).connect(g).connect(o); s.start(t + 0.1);
      }
      const n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain();   // a soft, low noise swell under it
      n.buffer = noise(c); n.loop = true; nf.type = 'lowpass'; nf.frequency.value = 260; ng.gain.value = G.bed;
      n.connect(nf).connect(ng).connect(o); n.start(t); n.stop(t + G.secs);
    },
    clatter(pan = 0) {
      const c = getCtx(); if (!c) return; const C = S.clatter, t = c.currentTime;
      const o = out(c, 'clatter', { pan, far: 0.2, secs: 1.4, attack: 0.3 });
      for (let i = 0; i < C.ticks; i++) tick(c, o, t + 0.2 + i * (0.09 + Math.random() * 0.12), 0.05, 700 + Math.random() * (C.lowpass - 700), C.gain * (0.6 + Math.random() * 0.4), 'bandpass');
    },
    scuttle(pan = 0) {
      const c = getCtx(); if (!c) return; const C = S.scuttle, t = c.currentTime;
      const o = out(c, 'scuttle', { pan, far: 0.4, secs: C.steps * 0.09 + 0.3, attack: 0.4 });
      for (let i = 0; i < C.steps; i++) tick(c, o, t + i * (0.08 + Math.random() * 0.03), 0.06, C.lowpass, C.gain);
    },
    flicker(pan = 0) {
      const c = getCtx(); if (!c) return; const C = S.flicker, t = c.currentTime;
      const o = out(c, 'flicker', { pan, far: 0.3, secs: C.secs, attack: 0.3 });
      const g = c.createGain(); g.gain.value = 0; g.connect(o);
      for (const [hz, a] of [[C.hz, 1], [C.hz * 2, 0.4]]) {
        const s = c.createOscillator(), sg = c.createGain(); s.type = 'sine'; s.frequency.value = hz; sg.gain.value = C.gain * a;
        s.connect(sg).connect(g); s.start(t); s.stop(t + C.secs + 0.1);
      }
      for (let k = 0; k < 8; k++) g.gain.setTargetAtTime(Math.random() < 0.7 ? 1 : 0.25, t + k * 0.18, 0.06);   // it wavers, never clicks
    },
    thud() {
      const c = getCtx(); if (!c) return; const C = S.thud, t = c.currentTime;
      const o = out(c, 'thud', { secs: 0.6, attack: 0.03 });   // a blow lands: the one sound here allowed a quick front
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = noise(c); f.type = 'lowpass'; f.frequency.value = C.lowpass; g.gain.value = C.gain;
      s.connect(f).connect(g).connect(o); s.start(t, 0, 0.5);
    },
  };
}
