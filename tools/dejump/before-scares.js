// #266 "before": main's #199 scare synths, the swipe thud and the unused chitter, verbatim from
// src/l01/main.js makeAudio() before the de-jump pass (for tools/dejump-measure.mjs).
export function beforeScares(get, FX, CR = FX) {
  const noise = (secs, freq, gain) => {
    const c = get(); if (!c) return;
    const b = c.createBuffer(1, Math.floor(c.sampleRate * secs), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = gain;
    src.connect(f).connect(g).connect(FX()); src.start();
  };
  return {
    ...(() => {
      const panned = (c, pan) => { const p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (p.pan) p.pan.value = pan; p.connect(FX()); return p; };
      const burst = (c, dest, t, secs, freq, gain, type = 'lowpass') => {
        const b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * secs)), c.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
        const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        src.buffer = b; f.type = type; f.frequency.value = freq; g.gain.value = gain;
        src.connect(f).connect(g).connect(dest); src.start(t);
      };
      return {
        growl: (pan = 0, chit = false) => {
          const c = get(); if (!c) return; const out = panned(c, pan), t0 = c.currentTime;
          const o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
          o.type = 'sawtooth'; o.frequency.setValueAtTime(72, t0); o.frequency.linearRampToValueAtTime(58, t0 + 1.6);
          lp.type = 'lowpass'; lp.frequency.value = 420; lfo.frequency.value = 9; lg.gain.value = 0.05; lfo.connect(lg).connect(g.gain);
          g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.8);
          o.connect(lp).connect(g).connect(out); o.start(t0); lfo.start(t0); o.stop(t0 + 1.9); lfo.stop(t0 + 1.9);
          if (chit) for (let i = 0; i < 4; i++) { const q = c.createOscillator(), qg = c.createGain(), t = t0 + 1.7 + i * 0.07; q.type = 'square'; q.frequency.setValueAtTime(800 + Math.random() * 400, t); qg.gain.setValueAtTime(0.0001, t); qg.gain.exponentialRampToValueAtTime(0.03, t + 0.01); qg.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); q.connect(qg).connect(out); q.start(t); q.stop(t + 0.06); }
        },
        clatter: (pan = 0) => { const c = get(); if (!c) return; const out = panned(c, pan); for (let i = 0; i < 9; i++) burst(c, out, c.currentTime + 0.25 + i * (0.05 + Math.random() * 0.09), 0.03, 2500 + Math.random() * 2500, 0.25 - i * 0.02, 'bandpass'); },
        scuttle: (pan = 0) => { const c = get(); if (!c) return; const out = panned(c, pan); for (let i = 0; i < 14; i++) burst(c, out, c.currentTime + i * 0.075, 0.04, 900, 0.18); },
        flicker: (pan = 0) => { const c = get(); if (!c) return; const out = panned(c, pan); for (let i = 0; i < 6; i++) burst(c, out, c.currentTime + i * 0.2 + Math.random() * 0.1, 0.05, 5000, 0.05, 'highpass'); },
      };
    })(),
    thud: () => noise(0.5, 900, 1.0),
    chitter: () => {
      const c = get(); if (!c) return;
      for (let i = 0; i < 5; i++) {
        const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.07;
        o.type = 'square'; o.frequency.setValueAtTime(900 + Math.random() * 500, t);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
        o.connect(g).connect(CR()); o.start(t); o.stop(t + 0.07);
      }
    },
  };
}
