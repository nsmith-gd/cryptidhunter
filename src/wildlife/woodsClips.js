// #414 Recorded woods sounds (CC0, see CREDITS.md "Audio: Oro-Medonte woods"): songbird calls, a red squirrel's
// chatter, wingbeats, leaf-litter rustles and skitters, canopy gusts and a creek loop, all in public/audio/oro/.
// Loaded once per AudioContext (fetch + decode); until they arrive, or if they can't load, the callers fall back to
// the synthesised rustles in rustle.js (#419), never to a made-up call.

/** The clips by group (file names in public/audio/oro/, .ogg). */
export const ORO_CLIPS = {
  birds: ['bird-chickadee-1', 'bird-chickadee-2', 'bird-whitethroat-1', 'bird-whitethroat-2', 'bird-robin-1', 'bird-vireo-1', 'bird-songsparrow-1'],
  alarm: ['bird-chickadee-alarm', 'bird-chickadee-2'],   // the short calls a bird gives as it flies off
  squirrel: ['squirrel-chatter-1', 'squirrel-chatter-2'],
  wings: ['wings-1', 'wings-2'],
  rustle: ['rustle-1', 'rustle-2', 'rustle-3', 'rustle-4'],
  skitter: ['skitter-1', 'skitter-2', 'skitter-3'],
  gust: ['gust-1', 'gust-2', 'gust-3'],
  creek: ['creek-loop'],
  snap: ['twig-snap-1', 'twig-snap-2', 'twig-snap-3', 'twig-snap-4'],   // #443 the stalking Gouger: recorded wood cracks in leaf litter
};
/** The creek loop plays whole: it was cut with its last 2 s crossfaded into its head (LOOP: 0-20 s). */
export const CREEK_LOOP = { start: 0, end: 20 };

/** Where public/ is served from: the build's base when it is absolute, else relative to this page (the game at the
 *  site root, or one folder down for the gyms/ pages). */
export function audioRoot(base = import.meta.env?.BASE_URL, path = globalThis.location?.pathname ?? '/') {
  if (typeof base === 'string' && base.startsWith('/')) return base;
  return /\/gyms\//.test(path) ? '../' : './';
}
export const clipUrl = (name, root = audioRoot()) => `${root}audio/oro/${name}.ogg`;

const banks = new WeakMap();
/** The clip bank for ctx: { get(name), pick(group, random), ready, loaded }. Starts loading at once. */
export function clipBank(ctx, { fetchFn = globalThis.fetch, root } = {}) {
  if (banks.has(ctx)) return banks.get(ctx);
  const bufs = new Map(), names = [...new Set(Object.values(ORO_CLIPS).flat())];
  const bank = {
    get: (name) => bufs.get(name) ?? null,
    /** A random loaded clip of the group, or null while none has loaded. */
    pick(group, random = Math.random) {
      const got = (ORO_CLIPS[group] ?? []).map((n) => bufs.get(n)).filter(Boolean);
      return got.length ? got[Math.floor(random() * got.length) % got.length] : null;
    },
    get loaded() { return bufs.size; },
    ready: null,
  };
  bank.ready = typeof fetchFn !== 'function' ? Promise.resolve(bank) : Promise.all(names.map(async (n) => {
    try {
      const r = await fetchFn(clipUrl(n, root ?? audioRoot())); if (!r.ok) return;
      const ab = await r.arrayBuffer();
      bufs.set(n, await new Promise((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); p?.then?.(res, rej); }));
    } catch { /* that clip stays synthesised */ }
  })).then(() => bank);
  banks.set(ctx, bank);
  return bank;
}

/** Play buf into dest at t. vol: gain; rate: playback rate (lower is heavier and slower); dur: cut short with a fade;
 *  offset: where in the clip to start; fadeIn: seconds of fade in. Returns the source, or null. */
export function playClip(ctx, dest, buf, t, { vol = 1, rate = 1, dur = null, offset = 0, fadeIn = 0.01, loop = false } = {}) {
  if (!buf) return null;
  const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate; src.loop = loop;
  const g = ctx.createGain(); const len = dur ?? (buf.duration - offset) / rate;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + fadeIn);
  if (dur != null && !loop) { g.gain.setValueAtTime(vol, t + Math.max(fadeIn, len - 0.12)); g.gain.linearRampToValueAtTime(0, t + len); }
  src.connect(g).connect(dest);
  src.start(t, offset); if (!loop) src.stop(t + len + 0.05);
  return src;
}
