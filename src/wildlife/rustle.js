// #419 Soft leaf and undergrowth sounds (WebAudio), shared by the forest bed, the critters and the Gouger.
// #414 The critters, canopy gusts, birds and creek now use recorded CC0 clips (woodsClips.js); these stay for the wind
// bed, the undergrowth stirs, the thuds, and as the fallback until the clips load.
// #419 Generic sounds, synthesised: the CC0 libraries (freesound, OpenGameArt, Kenney, Pixabay) can't be reached from the
// build machine's agent session, so no recorded clips are used yet (see CREDITS.md). Nothing here is a call or a tone:
// filtered noise shaped like dry leaves being stirred, with sparse crackles (single leaves snapping), always rolled
// off at the top so it sits back in the woods instead of hissing.

/** A rustle starting at time t into dest: dur seconds of stirred leaves. bright 0..1 lifts the band (crisp, dry
 *  litter) or drops it (damp, muffled). crackle 0..1: how many single leaf snaps. vol: peak gain. */
export function rustle(ctx, dest, t, { dur = 0.6, bright = 0.5, crackle = 0.5, vol = 0.3, random = Math.random, swells = 1 } = {}) {
  const sr = ctx.sampleRate, n = Math.max(1, Math.ceil(sr * dur)), buf = ctx.createBuffer(1, n, sr), ch = buf.getChannelData(0);
  // the envelope: `swells` soft rises and falls across the sound (a foot or a body pushing through, then settling)
  const peaks = Array.from({ length: swells }, (_, i) => (i + 0.3 + random() * 0.4) / swells);
  let snap = 0, lp = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    let env = 0; for (const p of peaks) env = Math.max(env, Math.exp(-(((u - p) * swells * 3.2) ** 2)));
    env *= Math.min(1, u * 40) * Math.min(1, (1 - u) * 12);   // no clicks at either end
    const w = random() * 2 - 1;
    lp += (w - lp) * 0.35;                                    // a touch of body under the hiss
    if (snap <= 0 && random() < crackle * 0.0009 * env) snap = Math.floor(sr * (0.002 + random() * 0.004));
    const s = snap-- > 0 ? (random() * 2 - 1) * 2.2 : 0;     // a leaf snapping: a short bright burst
    ch[i] = (w * 0.45 + lp * 0.8 + s) * env * 0.6;
  }
  const src = ctx.createBufferSource(); src.buffer = buf;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900 + bright * 1800 + random() * 300; bp.Q.value = 0.6;
  const top = ctx.createBiquadFilter(); top.type = 'lowpass'; top.frequency.value = 2600 + bright * 2400;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(bp).connect(top).connect(g).connect(dest);
  src.start(t);
  return src;
}

/** A soft, heavy thud on leaf litter at t: a low muffled body (no pitched boom) and the leaves crushed under it. */
export function litterThud(ctx, dest, t, { vol = 0.6, weight = 1, random = Math.random } = {}) {
  const sr = ctx.sampleRate, dur = 0.16 + weight * 0.06, n = Math.ceil(sr * dur), buf = ctx.createBuffer(1, n, sr), ch = buf.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < n; i++) { const u = i / n; lp += ((random() * 2 - 1) - lp) * 0.08; ch[i] = lp * 3.2 * Math.min(1, u * 60) * Math.pow(1 - u, 2.4); }
  const src = ctx.createBufferSource(); src.buffer = buf;
  const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 220 + weight * 60;
  const g = ctx.createGain(); g.gain.value = vol * (0.8 + weight * 0.4);
  src.connect(low).connect(g).connect(dest); src.start(t);
  rustle(ctx, dest, t + 0.005, { dur: 0.18 + random() * 0.12, bright: 0.25, crackle: 0.8, vol: vol * 0.35, random });
  return src;
}
