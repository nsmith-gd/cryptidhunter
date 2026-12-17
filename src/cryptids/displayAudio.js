// #345 The personal-space display's sound: a short nasal huff (filtered noise) then two hoof stamps (low thumps),
// panned toward the creature and quieter with distance. Synthesised, so no assets. The context unlocks on the first
// key or click, like the wood knocks.
export class DisplayAudio {
  constructor() {
    this.ctx = null;
    const unlock = () => { this.ensure(); this.ctx?.resume?.(); };
    addEventListener('keydown', unlock, { once: true }); addEventListener('pointerdown', unlock, { once: true });
  }
  ensure() {
    if (this.ctx) return this.ctx;
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!AC) return null;
    try { this.ctx = new AC(); } catch { this.ctx = null; }
    return this.ctx;
  }
  /** pan -1..1, distance in metres. */
  play({ pan = 0, distance = 5 } = {}) {
    const ctx = this.ensure(); if (!ctx) return;
    const t0 = ctx.currentTime + 0.02, vol = Math.max(0.15, 1 - distance / 30);
    let out = ctx.createGain(); out.gain.value = 0.6 * vol; out.connect(ctx.destination);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(out); out = p; }
    // Huff: 0.35 s of noise through a band-pass sweeping down, fast attack, breathy tail.
    const n = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = n;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2.5;
    bp.frequency.setValueAtTime(900, t0); bp.frequency.exponentialRampToValueAtTime(320, t0 + 0.35);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(1, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.38);
    src.connect(bp).connect(g).connect(out); src.start(t0); src.stop(t0 + 0.4);
    // Two stamps: a sine thump dropping 110 -> 45 Hz, 0.45 s and 0.8 s in.
    for (const at of [0.45, 0.8]) {
      const o = ctx.createOscillator(), og = ctx.createGain(), s = t0 + at;
      o.frequency.setValueAtTime(110, s); o.frequency.exponentialRampToValueAtTime(45, s + 0.12);
      og.gain.setValueAtTime(0.0001, s); og.gain.exponentialRampToValueAtTime(1.2, s + 0.008); og.gain.exponentialRampToValueAtTime(0.0001, s + 0.18);
      o.connect(og).connect(out); o.start(s); o.stop(s + 0.2);
    }
  }
  /** #356 Something taking your bait out of sight: a scrabble in the litter (brushy noise bursts) and a few crunches. */
  rustle({ pan = 0, distance = 15 } = {}) {
    const ctx = this.ensure(); if (!ctx) return;
    const t0 = ctx.currentTime + 0.02, vol = Math.max(0.2, 1 - distance / 60);
    let out = ctx.createGain(); out.gain.value = 0.55 * vol; out.connect(ctx.destination);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(out); out = p; }
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(900, 5000 - distance * 80); lp.connect(out);   // further: duller
    const n = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.6), ctx.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Rustle: 6 short brushy bursts over ~1.4 s.
    for (let k = 0; k < 6; k++) {
      const s = t0 + k * 0.22 + Math.random() * 0.08, len = 0.12 + Math.random() * 0.1;
      const src = ctx.createBufferSource(); src.buffer = n;
      const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 2200 + Math.random() * 1500; hp.Q.value = 0.8;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.9, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + len);
      src.connect(hp).connect(g).connect(lp); src.start(s, Math.random()); src.stop(s + len + 0.02);
    }
    // Crunch: 3 sharp clicks of low noise (bait being bitten).
    for (const at of [0.5, 0.78, 1.1]) {
      const s = t0 + at, src = ctx.createBufferSource(); src.buffer = n;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 1.5;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(1.4, s + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.07);
      src.connect(bp).connect(g).connect(lp); src.start(s, Math.random()); src.stop(s + 0.09);
    }
  }
  /** #434 The alert: a soft double flick of its ears (two quick dry flutters), panned toward it. */
  flick({ pan = 0, distance = 10 } = {}) {
    const ctx = this.ensure(); if (!ctx) return;
    const t0 = ctx.currentTime + 0.02, vol = Math.max(0.1, 1 - distance / 30);
    let out = ctx.createGain(); out.gain.value = 0.35 * vol; out.connect(ctx.destination);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(out); out = p; }
    const n = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.2), ctx.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    for (const at of [0, 0.11]) {
      const st = t0 + at, src = ctx.createBufferSource(); src.buffer = n;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 1.2;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(1, st + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.05);
      src.connect(bp).connect(g).connect(out); src.start(st); src.stop(st + 0.06);
    }
  }
  /** #434 One hoof stamp and a short huff (the display's beat). */
  stamp({ pan = 0, distance = 8 } = {}) {
    const ctx = this.ensure(); if (!ctx) return;
    const s = ctx.currentTime + 0.02, vol = Math.max(0.15, 1 - distance / 30);
    let out = ctx.createGain(); out.gain.value = 0.6 * vol; out.connect(ctx.destination);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(out); out = p; }
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.frequency.setValueAtTime(110, s); o.frequency.exponentialRampToValueAtTime(45, s + 0.12);
    og.gain.setValueAtTime(0.0001, s); og.gain.exponentialRampToValueAtTime(1.2, s + 0.008); og.gain.exponentialRampToValueAtTime(0.0001, s + 0.18);
    o.connect(og).connect(out); o.start(s); o.stop(s + 0.2);
  }
  /** #484 It runs round you: four heavy hoof thuds in a gallop's rhythm and a crash of brush, from where it is. */
  hoofbeats({ pan = 0, distance = 10 } = {}) {
    const ctx = this.ensure(); if (!ctx) return;
    const t0 = ctx.currentTime + 0.02, vol = Math.max(0.2, 1 - distance / 40);
    let out = ctx.createGain(); out.gain.value = 0.7 * vol; out.connect(ctx.destination);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(out); out = p; }
    for (const at of [0, 0.09, 0.27, 0.36]) {
      const s = t0 + at, o = ctx.createOscillator(), og = ctx.createGain();
      o.frequency.setValueAtTime(95, s); o.frequency.exponentialRampToValueAtTime(40, s + 0.1);
      og.gain.setValueAtTime(0.0001, s); og.gain.exponentialRampToValueAtTime(1, s + 0.006); og.gain.exponentialRampToValueAtTime(0.0001, s + 0.14);
      o.connect(og).connect(out); o.start(s); o.stop(s + 0.16);
    }
    const n = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = n;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
    src.connect(bp).connect(g).connect(out); src.start(t0); src.stop(t0 + 0.5);
  }
  /** #492 The Igopogo's tell: a low surge rolling across the water (a deep swell of filtered noise under a slow 38 Hz throb). */
  surge({ pan = 0, distance = 30 } = {}) {
    const ctx = this.ensure(); if (!ctx) return;
    const t0 = ctx.currentTime + 0.02, vol = Math.max(0.3, 1 - distance / 120), len = 3;
    let out = ctx.createGain(); out.gain.value = 0.8 * vol; out.connect(ctx.destination);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(out); out = p; }
    const n = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = n;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(120, t0); lp.frequency.linearRampToValueAtTime(260, t0 + 1.4); lp.frequency.linearRampToValueAtTime(90, t0 + len);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(1.2, t0 + 1.2); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    src.connect(lp).connect(g).connect(out); src.start(t0); src.stop(t0 + len);
    const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = 38;
    og.gain.setValueAtTime(0.0001, t0); og.gain.exponentialRampToValueAtTime(0.7, t0 + 1); og.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    o.connect(og).connect(out); o.start(t0); o.stop(t0 + len);
  }
}
