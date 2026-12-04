// #266 "before": main's creatureCues.js before the de-jump pass, verbatim (for tools/dejump-measure.mjs).
// The tunnel creature's sound cues (#201), from the Level 1 CC0 set (public/audio/l01, credits in each
// folder's CREDITS.md; listen to them all on gyms/audio-l01.html) with greybox placeholders where the
// set has nothing yet:
//   hiss      the warning before a charge, and the lunge       flinch/hiss-spit (CC0)
//   roar      the charge                                       notices/intake + a synthesized growl (placeholder) under collapse/low-rumbling (CC0)
//   step      its footsteps behind you while it stalks          footsteps-crouch/concrete-soft, one step (CC0)
//   debris    something thrown or knocked down the tunnel       collapse/cave-in, the first clatter (CC0)
//   buzz      a work lamp failing                               a synthesized mains buzz with flicker (placeholder)
// play(name, { pan, muffled, gain, dest }): pan -1 (left) .. 1 (right); muffled = behind you (duller).
// Clips load on first use; until a clip has loaded, its synthesized stand-in plays instead.

const CLIPS = {
  hiss: { file: 'flinch/hiss-spit', gain: 0.9 },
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
  const chain = (c, { pan = 0, muffled = false, gain = 1, dest = null } = {}) => {
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = muffled ? 900 : 16000;
    const g = c.createGain(); g.gain.value = gain;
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
  const growl = (c, opts) => {   // placeholder: a falling sawtooth growl
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(55, t + 1.2);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
    o.connect(g).connect(chain(c, opts)); o.start(t); o.stop(t + 1.35);
  };
  const CUES = {
    hiss: (c, o) => clip(c, 'hiss', o) || noise(c, 0.7, 2600, 0.5, o, 'highpass'),
    roar: (c, o) => { clip(c, 'intake', o); growl(c, o); clip(c, 'rumbleLayer', o, 0.05) || noise(c, 1.4, 320, 1.0, o); },
    step: (c, o) => clip(c, 'step', o) || noise(c, 0.09, 600, 0.35, o),
    debris: (c, o) => clip(c, 'debris', o) || noise(c, 1.2, 1800, 0.8, o),
    buzz: (c, o) => {   // a failing lamp: 100 Hz mains buzz, stuttering, for about 1.5 s
      const osc = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      osc.type = 'square'; osc.frequency.value = 100;
      g.gain.setValueAtTime(0, t);
      for (let k = 0; k < 14; k++) g.gain.setValueAtTime(Math.random() < 0.7 ? 0.05 : 0, t + k * 0.1);
      g.gain.setValueAtTime(0, t + 1.5);
      osc.connect(g).connect(chain(c, o)); osc.start(t); osc.stop(t + 1.55);
    },
  };
  return {
    names: Object.keys(CUES),
    /** Start loading the clips (call once the audio context exists). */
    preload() { for (const k of Object.keys(CLIPS)) load(k); return Promise.all(Object.values(loading)); },   // #253: resolves when all are decoded
    get loaded() { return Object.keys(buffers); },
    play(name, opts = {}) { const c = getCtx(); if (!c || !CUES[name]) return; CUES[name](c, opts); },
  };
}
