// #228 Level 1 interaction sounds: every action you take makes a sound. These are short Web Audio
// synths (no clips: none of the CC0 picks on the listening page covers them), played on the effects
// bus so the Settings "Effects volume" slider turns them down with the footsteps and the collapse.
//   torch      a two-part switch click (on: click-clack up, off: a lower clack)
//   shutter    the camera: a sharp shutter slap, then a short film-advance whirr
//   raise      lifting the camera: a strap rustle
//   pickup     something into the pack: a zip and a soft cloth thump
//   grate      tugging the fur off the grate: a rattle of loose iron bars
//   eat        #330: a short wrapper tear and one clean bite (about half a second, at the drink's level)
//   drink      bottle: a cap twist and gulps; tap / standpipe: a valve squeak, running water, gulps
//   clothes    changing: a long cloth rustle
//   notes      the field notes: a page turn
//   battery-low #330 the battery warning: two soft falling beeps and a weak flicker of the switch
//   grate-open the creature lifting a floor drain grate: an iron scrape and a clank (#297)
//   grate-slam the grate dropping shut behind it: a heavy iron slam (#297)
//   hatch      the exit: iron rungs (the ladder clip, played by main.js) and the street hatch clanking open
//   collapse   the stair caving in: rubble and grit raining down all round you and a low rumble, on top of
//              #212's cave-in clip at the stair (which is positional, so a few metres off it was faint)
// Pure helpers aside, everything here needs an AudioContext; play() quietly does nothing before one exists.

export const INTERACTION = {
  gain: 0.8,                 // all of them, before the effects bus
  sounds: ['collapse', 'torch', 'shutter', 'raise', 'pickup', 'grate', 'eat', 'drink', 'clothes', 'notes', 'battery-low', 'hatch', 'grate-open', 'grate-slam'],
};

/** Which interaction sound a game event makes (trace type + data), or null. Pure. */
export function soundForEvent(type, d = {}) {
  if (type === 'photo') return 'shutter';
  if (type === 'pickup') return /fur/.test(d.item ?? '') ? 'grate' : 'pickup';
  if (type === 'eat') return 'eat';
  if (type === 'drink') return d.src === 'bottle' ? 'drink' : 'drink-tap';
  if (type === 'dry-clothes') return 'clothes';
  if (type === 'escaped') return 'hatch';
  if (type === 'entrance-collapsed') return 'collapse';
  return null;
}

export function makeInteractionSounds({ ctx, dest }) {
  const noiseBuf = new Map();
  const noise = (c) => {
    if (noiseBuf.has(c)) return noiseBuf.get(c);
    const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseBuf.set(c, b); return b;
  };
  // A burst of filtered noise: at (s from now), len (s), filter type/freq/Q, peak gain, attack.
  const burst = (c, out, at, len, type, freq, q, peak, attack = 0.002, freqTo = null) => {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
    s.buffer = noise(c); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.5, len + 0.05);
  };
  const tone = (c, out, at, len, type, f0, f1, peak) => {
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
  };
  const SYNTH = {
    torch: (c, o, { on = true } = {}) => {
      burst(c, o, 0, 0.018, 'bandpass', on ? 3800 : 2600, 4, 0.9);
      burst(c, o, 0.035, 0.025, 'bandpass', on ? 2400 : 1500, 3, 0.6);
      tone(c, o, 0, 0.03, 'square', on ? 1900 : 1200, on ? 1500 : 900, 0.05);
    },
    shutter: (c, o) => {
      burst(c, o, 0, 0.02, 'highpass', 3000, 1, 1.0);
      burst(c, o, 0.06, 0.03, 'bandpass', 1800, 2, 0.7);
      burst(c, o, 0.14, 0.28, 'bandpass', 900, 6, 0.18, 0.02, 1400);     // film advance
      tone(c, o, 0.14, 0.28, 'sawtooth', 70, 95, 0.03);
    },
    raise: (c, o) => { burst(c, o, 0, 0.22, 'bandpass', 1300, 1.2, 0.25, 0.04, 2200); },
    pickup: (c, o) => {
      for (let i = 0; i < 7; i++) burst(c, o, i * 0.03, 0.025, 'bandpass', 2600 + i * 120, 5, 0.35);   // zip teeth
      burst(c, o, 0.28, 0.12, 'lowpass', 500, 1, 0.6, 0.004);                                           // into the pack
    },
    grate: (c, o) => {
      for (let i = 0; i < 6; i++) { const at = i * (0.05 + Math.random() * 0.05); burst(c, o, at, 0.12, 'bandpass', 700 + Math.random() * 900, 14, 0.5); tone(c, o, at, 0.15, 'triangle', 420 + Math.random() * 300, 380, 0.05); }
      SYNTH.pickup(c, o);
    },
    eat: (c, o) => {
      for (let i = 0; i < 4; i++) burst(c, o, i * 0.03, 0.035, 'bandpass', 3200 + i * 300, 1.5, 0.45);   // a quick wrapper tear
      burst(c, o, 0.2, 0.06, 'bandpass', 1500, 1.4, 0.95, 0.001);                                       // the bite: a crisp snap...
      burst(c, o, 0.21, 0.12, 'lowpass', 260, 0.8, 0.75, 0.003);                                         // ...and its soft thump
    },
    drink: (c, o, { tap = false } = {}) => {
      let at = 0;
      if (tap) { tone(c, o, 0, 0.25, 'sawtooth', 600, 900, 0.03); burst(c, o, 0.05, 0.7, 'bandpass', 1100, 0.8, 0.35, 0.08); at = 0.75; }   // valve squeak, running water
      else { for (let i = 0; i < 4; i++) burst(c, o, i * 0.025, 0.02, 'bandpass', 3000, 6, 0.4); at = 0.2; }                               // cap twist
      for (let i = 0; i < 3; i++) { tone(c, o, at + i * 0.36, 0.12, 'sine', 180, 120, 0.35); burst(c, o, at + i * 0.36, 0.1, 'lowpass', 400, 1, 0.25); }   // gulps
    },
    clothes: (c, o) => { for (let i = 0; i < 6; i++) burst(c, o, i * 0.22 + Math.random() * 0.08, 0.3, 'bandpass', 1400 + Math.random() * 800, 1.1, 0.3, 0.05); },
    'battery-low': (c, o) => {
      tone(c, o, 0, 0.09, 'sine', 1320, 1240, 0.12); tone(c, o, 0.14, 0.14, 'sine', 990, 880, 0.12);   // two falling beeps
      burst(c, o, 0.33, 0.015, 'bandpass', 2600, 4, 0.25); burst(c, o, 0.38, 0.015, 'bandpass', 2600, 4, 0.18);   // a weak flicker
    },
    notes: (c, o) => { burst(c, o, 0, 0.18, 'highpass', 2500, 0.7, 0.3, 0.03); burst(c, o, 0.14, 0.05, 'bandpass', 1600, 2, 0.25); },
    collapse: (c, o) => {
      burst(c, o, 0, 3.2, 'lowpass', 180, 0.7, 1.2, 0.05);                                                   // the rumble
      tone(c, o, 0, 2.6, 'sawtooth', 48, 30, 0.12);
      for (let i = 0; i < 40; i++) { const at = 0.1 + Math.pow(Math.random(), 1.6) * 2.8; burst(c, o, at, 0.05 + Math.random() * 0.1, 'bandpass', 600 + Math.random() * 2600, 3, 0.25 + Math.random() * 0.45); }   // rubble
      for (let i = 0; i < 25; i++) burst(c, o, 1.2 + Math.random() * 2.5, 0.02, 'highpass', 5000, 1, 0.12);    // grit settling
    },
    'grate-open': (c, o) => {
      burst(c, o, 0, 0.3, 'bandpass', 1800, 5, 0.25, 0.04, 900);                                                // iron dragging on iron
      burst(c, o, 0.3, 0.25, 'bandpass', 700, 9, 0.7, 0.003); tone(c, o, 0.3, 0.5, 'triangle', 340, 300, 0.08);  // the clank as it tips up
    },
    'grate-slam': (c, o) => {
      burst(c, o, 0, 0.45, 'bandpass', 420, 7, 1.0, 0.002); tone(c, o, 0, 0.7, 'triangle', 190, 150, 0.14);    // the slam
      burst(c, o, 0.08, 0.15, 'bandpass', 1300, 6, 0.3, 0.002);                                                 // a rattle of the bars settling
    },
    hatch: (c, o) => {
      burst(c, o, 0.9, 0.5, 'bandpass', 500, 8, 0.8, 0.004); tone(c, o, 0.9, 0.9, 'triangle', 210, 160, 0.12);   // the hatch slams open
      burst(c, o, 1.0, 1.4, 'lowpass', 900, 0.5, 0.3, 0.3);                                                       // street air
    },
  };
  return {
    stats: { played: 0, byName: {} },
    play(name, opts = {}) {
      const c = ctx(), d = dest(); if (!c || !d || c.state !== 'running') return false;
      const key = name === 'drink-tap' ? 'drink' : name, fn = SYNTH[key]; if (!fn) return false;
      const out = c.createGain(); out.gain.value = INTERACTION.gain * (opts.gain ?? 1); out.connect(d);
      fn(c, out, name === 'drink-tap' ? { tap: true } : opts);
      this.stats.played++; this.stats.byName[name] = (this.stats.byName[name] ?? 0) + 1;
      setTimeout(() => { try { out.disconnect(); } catch { /* fine */ } }, 4000);
      return true;
    },
  };
}
