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
}
