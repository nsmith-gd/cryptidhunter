// #266 'before': main's #243 fauna synths, verbatim (for tools/dejump-measure.mjs).
const NOISE = new WeakMap();
function noiseBuf(c) {
  if (NOISE.has(c)) return NOISE.get(c);
  const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  NOISE.set(c, b); return b;
}
export const FAUNA_SOUNDS = {
  /** 2-3 sharp squeaks, 3.5-6 kHz. */
  squeak(c, out, at = 0) {
    const n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      const t = c.currentTime + at + i * (0.07 + Math.random() * 0.05), o = c.createOscillator(), g = c.createGain(), f0 = 3400 + Math.random() * 1200;
      o.type = 'triangle'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.45, t + 0.025); o.frequency.linearRampToValueAtTime(f0 * 1.1, t + 0.055);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      o.connect(g).connect(out); o.start(t); o.stop(t + 0.07);
    }
  },
  /** A scrabble of claws on concrete: fast bright ticks for secs. */
  scrabble(c, out, secs = 0.8, at = 0) {
    const t0 = c.currentTime + at;
    for (let t = 0; t < secs; t += 0.035 + Math.random() * 0.04) {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), tt = t0 + t;
      s.buffer = noiseBuf(c); f.type = 'bandpass'; f.frequency.value = 3000 + Math.random() * 3000; f.Q.value = 3;
      g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.18 * (1 - t / secs * 0.6), tt + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.018);
      s.connect(f).connect(g).connect(out); s.start(tt, Math.random() * 0.8, 0.03);
    }
  },
  /** Wing flutter: band-passed noise chopped at ~18 Hz, plus a few very high chirps. */
  flutter(c, out, secs = 2.2, at = 0) {
    const t0 = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    s.buffer = noiseBuf(c); s.loop = true; f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 500; f.Q.value = 0.9;
    lfo.type = 'square'; lfo.frequency.value = 15 + Math.random() * 6; lg.gain.value = 0.16; g.gain.value = 0;
    lfo.connect(lg).connect(g.gain);
    const env = c.createGain(); env.gain.setValueAtTime(0.0001, t0); env.gain.exponentialRampToValueAtTime(1, t0 + 0.05); env.gain.setValueAtTime(1, t0 + secs * 0.5); env.gain.exponentialRampToValueAtTime(0.0001, t0 + secs);
    s.connect(f).connect(g).connect(env).connect(out); s.start(t0); lfo.start(t0); s.stop(t0 + secs + 0.05); lfo.stop(t0 + secs + 0.05);
    for (let i = 0; i < 4; i++) {
      const t = t0 + Math.random() * secs * 0.7, o = c.createOscillator(), og = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(7000 + Math.random() * 2500, t); o.frequency.exponentialRampToValueAtTime(5200, t + 0.03);
      og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.08, t + 0.004); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
      o.connect(og).connect(out); o.start(t); o.stop(t + 0.04);
    }
  },
};

