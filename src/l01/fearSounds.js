// #301 Hear your fear: so you can tell the fear band by ear without watching the bar.
//   heartbeat  starts faintly at the uneasy band (fear ~35) and gets faster and louder up to terrified;
//              when it hisses its warning (the bluff), it jumps (a jolt: faster and harder for a few seconds)
//   breathing  your own: slow and quiet when calm, shallower and quicker as fear rises; it settles when
//              you step into a lamp or bulb (IN LIGHT), before the fear number has even come down
//   band cues  a short LOW sting (a soft sub thump and swell, never a shriek) when you move up a band
//              (calm -> uneasy -> terrified), and a soft exhale when you drop back to calm
// All synthesised (no files). Everything sits on the effects bus, under the creature's cues: the levels
// are low and it ducks while one of its sounds plays. The stings go through #266's one-shot ceiling.
// The pure model (FearModel) is what the tests and the listening page drive; FearAudio plays it.

export const FEAR_SOUND = {
  bands: { uneasy: 35, terrified: 70 },   // as the HUD's bands (FEAR.swayStart, 70)
  hyst: 4,                 // fear units past a band edge before it counts as a change (no flapping)
  stingGap: 4,             // s: at most one band cue this often
  heart: { from: 31, full: 100, bpm: [62, 124], gain: [0.010, 0.08], jolt: { bpm: 28, gain: 0.04, secs: 6 }, terror: { bpm: 80, gain: 0.03 },   // #331 the terror countdown: faster and harder over its whole length
           frayed: { bpm: 16, gain: 0.008 } },   // #321 hungry and thirsty: faster   // ~-40 dB at uneasy to ~-29 dB terrified (loudest 50 ms)
  breath: { rate: [12, 32], depth: [1, 0.4], gain: [0.035, 0.11], inLight: 0.3, rise: 0.5, settle: 0.35 },
  sting: { gain: 0.05 }, exhale: { gain: 0.09 },   // ~-29 dB and ~-31 dB: under its cues and the one-shot ceiling (tools/check-t301.mjs)
  duck: { to: 0.4, secs: 1.6 },   // under a creature cue: down to 40% for this long
};

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/** Band for a fear value with hysteresis around the edges (prev: the band you were in). Pure. */
export function fearBandOf(v, prev = 'calm', T = FEAR_SOUND) {
  const { uneasy, terrified } = T.bands, h = T.hyst;
  const order = ['calm', 'uneasy', 'terrified'], raw = v < uneasy ? 'calm' : v < terrified ? 'uneasy' : 'terrified';
  if (raw === prev) return prev;
  const up = order.indexOf(raw) > order.indexOf(prev);
  const edge = up ? (raw === 'terrified' ? terrified : uneasy) + h : (prev === 'terrified' ? terrified : uneasy) - h;
  return (up ? v >= edge : v < edge) ? raw : prev;
}

/** Heartbeat for a fear value (+ a jolt 0..1): { bpm, gain } (gain 0 below the uneasy band). Pure. */
export function heartFor(fear, jolt = 0, T = FEAR_SOUND, frayed = 0, terror = 0) {
  const H = T.heart, k = clamp((fear - H.from) / (H.full - H.from));
  const on = clamp((fear - H.from) / 4);   // fades in across the band edge
  const fr = H.frayed ?? { bpm: 0, gain: 0 };   // #321 frayed nerves (hungry/thirsty): a faster, slightly harder beat
  const tr = H.terror ?? { bpm: 0, gain: 0 }, tp = clamp(terror);
  return { bpm: lerp(H.bpm[0], H.bpm[1], k) + H.jolt.bpm * jolt + fr.bpm * frayed + tr.bpm * tp, gain: on * (lerp(H.gain[0], H.gain[1], k) + fr.gain * frayed) + H.jolt.gain * jolt + tr.gain * tp };
}

/** Breathing for a level 0..1 (how frightened your breath is): { rate /min, depth 0..1, gain }. Pure. */
export function breathFor(level, T = FEAR_SOUND) {
  const B = T.breath, k = clamp(level);
  return { rate: lerp(B.rate[0], B.rate[1], k), depth: lerp(B.depth[0], B.depth[1], k), gain: lerp(B.gain[0], B.gain[1], k) };
}

/** The state over time: band changes (and their cues), the jolt, your breath level. Pure (no audio). */
export class FearModel {
  constructor(T = FEAR_SOUND) { this.T = T; this.band = 'calm'; this.breath = 0; this.jolt = 0; this.sinceCue = 99; this.fear = 0; this.inLight = false; this.frayed = 0; this.terror = 0; }
  /** The warning hiss: the heart jumps. */
  startle() { this.jolt = 1; }
  /** dt s; fear 0..100; inLight: standing in a lamp or bulb. Returns the cues to play now: 'sting:uneasy' | 'sting:terrified' | 'exhale'. */
  update(dt, { fear = 0, inLight = false, frayed = 0, terror = 0 } = {}) {
    const T = this.T, cues = [];
    this.terror = terror;   // #331 0..1 through the terror countdown
    this.fear = fear; this.inLight = inLight; this.sinceCue += dt;
    this.frayed += clamp(frayed - this.frayed, -dt / 3, dt / 3);   // #321 eases in and out over ~3 s
    this.jolt = Math.max(0, this.jolt - dt / T.heart.jolt.secs);
    const want = clamp(fear / 100) * (inLight ? T.breath.inLight : 1);
    this.breath += clamp(want - this.breath, -T.breath.settle * dt, T.breath.rise * dt);
    const next = fearBandOf(fear, this.band, T);
    if (next !== this.band) {
      const order = ['calm', 'uneasy', 'terrified'], up = order.indexOf(next) > order.indexOf(this.band);
      if (this.sinceCue >= T.stingGap && (up || next === 'calm')) { cues.push(up ? `sting:${next}` : 'exhale'); this.sinceCue = 0; }
      this.band = next;
    }
    return cues;
  }
  get heart() { return heartFor(this.fear, this.jolt, this.T, this.frayed, this.terror); }
  get breathing() { return breathFor(this.breath, this.T); }
  line() { const h = this.heart, b = this.breathing; return `fear band ${this.band} · heart ${Math.round(h.bpm)} bpm ×${h.gain.toFixed(2)}${this.jolt > 0 ? ' (jolt)' : ''}${this.frayed > 0.05 ? ' (frayed)' : ''} · breath ${b.rate.toFixed(0)}/min depth ${b.depth.toFixed(2)} ×${b.gain.toFixed(2)}${this.inLight ? ' (in light)' : ''}`; }
}

// ---- synthesis --------------------------------------------------------------------------------------------
let noiseBuf = null;
const noise = (ctx) => {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
  const n = Math.floor(ctx.sampleRate * 2), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  let last = 0; for (let i = 0; i < n; i++) { last = 0.92 * last + 0.08 * (Math.random() * 2 - 1); d[i] = last * 3; }   // soft (brownish) noise
  return (noiseBuf = b);
};

/** One heartbeat ("lub-dub") at time t into dest: two low thumps, gain g. */
export function playBeat(ctx, dest, t, g, bpm) {
  const gap = Math.min(0.32, 60 / bpm * 0.3);
  for (const [dt, f0, f1, amp, len] of [[0, 62, 40, 1, 0.13], [gap, 54, 36, 0.7, 0.11]]) {
    const o = ctx.createOscillator(), e = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t + dt); o.frequency.exponentialRampToValueAtTime(f1, t + dt + len);
    lp.type = 'lowpass'; lp.frequency.value = 140;
    e.gain.setValueAtTime(0, t + dt); e.gain.linearRampToValueAtTime(g * amp, t + dt + 0.018); e.gain.exponentialRampToValueAtTime(0.0005, t + dt + len);
    o.connect(lp).connect(e).connect(dest); o.start(t + dt); o.stop(t + dt + len + 0.05);
    // ...and a soft, dull thud on top (low-passed noise ~200 Hz) so it still reads on laptop speakers.
    const n = ctx.createBufferSource(), nl = ctx.createBiquadFilter(), ne = ctx.createGain();
    n.buffer = noise(ctx); nl.type = 'lowpass'; nl.frequency.value = 260; nl.Q.value = 1.2;
    ne.gain.setValueAtTime(0, t + dt); ne.gain.linearRampToValueAtTime(g * amp * 0.9, t + dt + 0.012); ne.gain.exponentialRampToValueAtTime(0.0005, t + dt + len * 0.7);
    n.connect(nl).connect(ne).connect(dest); n.start(t + dt, Math.random()); n.stop(t + dt + len);
  }
}

/** One breath (in, then out) at t: rate /min, depth 0..1 (shallow = short, thin), gain g. Returns its length (s). */
export function playBreath(ctx, dest, t, { rate, depth, gain }) {
  const period = 60 / rate, inT = period * 0.38 * (0.6 + 0.4 * depth), outT = period * 0.5 * (0.6 + 0.4 * depth);
  const src = ctx.createBufferSource(); src.buffer = noise(ctx); src.loop = true;
  const bp = ctx.createBiquadFilter(), e = ctx.createGain();
  bp.type = 'bandpass'; bp.Q.value = 0.7;
  // In: brighter and rising; out: lower and falling. Shallow breaths sit higher (tighter throat).
  const fi = 900 + (1 - depth) * 500, fo = 620 + (1 - depth) * 300;
  bp.frequency.setValueAtTime(fi * 0.8, t); bp.frequency.linearRampToValueAtTime(fi, t + inT); bp.frequency.linearRampToValueAtTime(fo, t + inT + 0.05); bp.frequency.linearRampToValueAtTime(fo * 0.7, t + inT + outT);
  e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(gain * 0.7, t + inT * 0.7); e.gain.linearRampToValueAtTime(gain * 0.15, t + inT);
  e.gain.linearRampToValueAtTime(gain, t + inT + 0.08); e.gain.linearRampToValueAtTime(0, t + inT + outT);
  src.connect(bp).connect(e).connect(dest); src.start(t, Math.random()); src.stop(t + inT + outT + 0.05);
  return period;
}

/** The band-up sting: low, short, soft-edged (a sub thump that swells and goes), never a shriek. */
export function playSting(ctx, dest, t, g, band = 'uneasy') {
  const base = band === 'terrified' ? 46 : 55;
  for (const [f, a] of [[base, 1], [base * 1.5, 0.35], [base * 0.5, 0.6]]) {
    const o = ctx.createOscillator(), e = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f * 1.06, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.4);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g * a, t + 0.12); e.gain.exponentialRampToValueAtTime(0.0005, t + 1.5);
    o.connect(e).connect(dest); o.start(t); o.stop(t + 1.6);
  }
  const src = ctx.createBufferSource(); src.buffer = noise(ctx);
  const lp = ctx.createBiquadFilter(), e = ctx.createGain();
  lp.type = 'lowpass'; lp.frequency.value = 220;
  e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g * 0.5, t + 0.25); e.gain.exponentialRampToValueAtTime(0.0005, t + 1.4);
  src.connect(lp).connect(e).connect(dest); src.start(t); src.stop(t + 1.5);
}

/** The exhale back to calm: one long, low, falling breath out. */
export function playExhale(ctx, dest, t, g) {
  const src = ctx.createBufferSource(); src.buffer = noise(ctx);
  const lp = ctx.createBiquadFilter(), e = ctx.createGain();
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(1300, t); lp.frequency.exponentialRampToValueAtTime(380, t + 1.8);
  e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.25); e.gain.linearRampToValueAtTime(g * 0.5, t + 1.0); e.gain.linearRampToValueAtTime(0, t + 1.9);
  src.connect(lp).connect(e).connect(dest); src.start(t, Math.random()); src.stop(t + 2);
}

/**
 * Plays a FearModel. getCtx(): the AudioContext (or null); dest(): the bus to play into (effects).
 * trim(name, gain): #266's one-shot ceiling (optional). update(dt, { fear, inLight }) each sim step.
 */
export class FearAudio {
  constructor({ getCtx = () => null, dest = () => null, trim = (n, g) => g, model = new FearModel(), offline = false } = {}) {
    this.offline = offline;   // an OfflineAudioContext (the measuring tool): schedule while it's suspended
    this.getCtx = getCtx; this.dest = dest; this.trim = trim; this.model = model;
    this.out = null; this.nextBeat = 0; this.nextBreath = 0; this.duckLeft = 0; this.played = [];
  }
  bus() {
    const ctx = this.getCtx(), d = this.dest();
    if (!ctx || !d || (ctx.state !== 'running' && !this.offline)) return null;
    if (!this.out || this.out.context !== ctx) { this.out = ctx.createGain(); this.out.connect(d); }
    return ctx;
  }
  /** The warning hiss: the heart jumps. */
  startle() { this.model.startle(); this.nextBeat = Math.min(this.nextBeat, (this.getCtx()?.currentTime ?? 0) + 0.12); }
  /** One of the creature's sounds is playing: sit under it for a moment. */
  duck(secs = FEAR_SOUND.duck.secs) { this.duckLeft = Math.max(this.duckLeft, secs); }
  update(dt, s) {
    const cues = this.model.update(dt, { ...s, terror: this.terror ?? 0 });
    this.duckLeft = Math.max(0, this.duckLeft - dt);
    const ctx = this.bus(); if (!ctx) return cues;
    const now = ctx.currentTime, T = FEAR_SOUND;
    this.out.gain.setTargetAtTime(this.duckLeft > 0 ? T.duck.to : 1, now, 0.15);
    const h = this.model.heart, b = this.model.breathing;
    if (h.gain > 0.004) {
      if (this.nextBeat < now) this.nextBeat = now + 0.05;
      while (this.nextBeat < now + 0.25) { playBeat(ctx, this.out, this.nextBeat, h.gain, h.bpm); this.nextBeat += 60 / h.bpm; }
    } else this.nextBeat = 0;
    if (this.nextBreath < now) this.nextBreath = now + 0.1;
    while (this.nextBreath < now + 0.25) this.nextBreath += playBreath(ctx, this.out, this.nextBreath, b);
    for (const c of cues) {
      if (c.startsWith('sting')) playSting(ctx, this.out, now + 0.02, this.trim('fear:sting', T.sting.gain), c.split(':')[1]);
      else playExhale(ctx, this.out, now + 0.02, this.trim('fear:exhale', T.exhale.gain));
      this.played.push({ cue: c, t: +now.toFixed(2) });
    }
    return cues;
  }
}
