// Player footsteps on Level 1 (#211): one step sound per stride, so they stop when you stop and come
// faster when you run. The surface comes from where you stand: the entrance stair (hollow treads),
// water (wading, whenever thermo.inWater isn't 'dry'), or the dry tunnel floor (concrete), with its
// own clips for crouching (soft, quieter) and sprinting (heavy). The dry floor (#265) is a set of
// single clean steps on concrete (`files`: one clip = one step); the stair and water clips (CC0) are
// sequences of several steps, cut into single steps when they load (sliceSteps). Each step plays a
// random step (never the same one twice running) at a slightly varied pitch and level.

/** gait/surface → the clip, its level, the distance between steps and the shortest gap between two steps in the clip (s; heel and toe stay one step) (stride in m, for the tunnel's real pace: walk ~2.0 m/s, sprint ~3.7, crouch ~1.0, wading ~1.4: about 1.9, 2.7, 1.3 and 1.4 steps a second). */
export const FOOTSTEP_CUES = {
  stair:  { cue: 'footsteps-stair',  file: 'hollow-treads',  gain: 0.6,  stride: 0.9,  minGap: 0.3 },
  wet:    { cue: 'footsteps-wet',    file: 'wading-a',       gain: 0.55, stride: 1.0,  minGap: 0.3 },
  // #265: single clean heel-and-toe steps (Kenney Impact Sounds, CC0), five per gait; the strides are #211's.
  crouch: { cue: 'footsteps-crouch', files: ['soft-1', 'soft-2', 'soft-3', 'soft-4', 'soft-5'],      gain: 0.8,  stride: 0.75, jitter: 0.04 },
  sprint: { cue: 'footsteps-sprint', files: ['heavy-1', 'heavy-2', 'heavy-3', 'heavy-4', 'heavy-5'], gain: 0.7,  stride: 1.35, jitter: 0.04 },
  walk:   { cue: 'footsteps-walk',   files: ['step-1', 'step-2', 'step-3', 'step-4', 'step-5'],      gain: 0.5,  stride: 1.05, jitter: 0.04 },
};

/** Which footstep cue: the stair first, then water, then the gait on dry floor. */
export function pickFootstepCue({ onStair = false, inWater = 'dry', crouching = false, sprinting = false } = {}) {
  if (onStair) return 'stair';
  if (inWater && inWater !== 'dry') return 'wet';
  if (crouching) return 'crouch';
  if (sprinting) return 'sprint';
  return 'walk';
}

/**
 * Cut a clip of several footsteps into single steps: an energy envelope in short windows, an onset
 * wherever it rises past a share of the loudest window after a quiet gap, and each step running from
 * just before its onset to just before the next one (at most maxLen seconds).
 * Returns [{ start, end }] in seconds.
 */
export function sliceSteps(data, sampleRate, { win = 0.01, minGap = 0.14, rise = 0.22, quiet = 0.1, maxLen = 0.5, pre = 0.008 } = {}) {
  const n = Math.max(1, Math.round(win * sampleRate)), frames = Math.floor(data.length / n);
  const env = new Float32Array(frames);
  let peak = 0;
  for (let f = 0; f < frames; f++) {
    let s = 0; for (let i = f * n; i < (f + 1) * n; i++) s += data[i] * data[i];
    env[f] = Math.sqrt(s / n); if (env[f] > peak) peak = env[f];
  }
  if (peak <= 0) return [];
  const onsets = [];
  let armed = true, last = -Infinity;
  for (let f = 0; f < frames; f++) {
    const v = env[f] / peak;
    if (v < quiet) armed = true;
    if (armed && v >= rise && (f - last) * win >= minGap) { onsets.push(f); last = f; armed = false; }
  }
  const total = data.length / sampleRate;
  return onsets.map((f, k) => {
    const start = Math.max(0, f * win - pre);
    const next = k + 1 < onsets.length ? onsets[k + 1] * win - pre * 2 : total;
    return { start, end: Math.min(next, start + maxLen, total) };
  }).filter((s) => s.end - s.start > 0.05);
}

/** The point on the stair test: inside the stair's box, grown a little (feet just above the treads). */
export function onStairBox(box, p) {
  return !!box && p.x >= box.min.x && p.x <= box.max.x && p.z >= box.min.z && p.z <= box.max.z && p.y >= box.min.y - 0.05 && p.y <= box.max.y + 0.5;
}

export class Footsteps {
  /** ctx: () => AudioContext | null (shared with the rest of the level's sound); base: the app's base URL. */
  constructor({ ctx, dest = null, base = '/', rand = Math.random } = {}) {
    // dest: () => the node to play into (a mixer bus), else the speakers
    this.ctx = ctx; this.dest = dest; this.base = base; this.rand = rand;
    this.clips = {};          // key → { buffer, slices } once loaded
    this.loading = null;
    this.acc = 0; this.moving = false;
    this.cue = null;          // the cue of the last step (for the debug overlay)
    this.lastSlice = {};
    this.steps = 0;
    this.out = null;
  }

  load() {
    if (this.loading) return this.loading;
    const c = this.ctx(); if (!c) return null;
    this.out = c.createGain(); this.out.gain.value = 1; this.out.connect(this.dest?.() ?? c.destination);
    const get = async (d, file) => c.decodeAudioData(await (await fetch(`${this.base}audio/l01/${d.cue}/${file}.ogg`)).arrayBuffer());
    this.loading = Promise.all(Object.entries(FOOTSTEP_CUES).map(async ([key, d]) => {
      try {
        if (d.files) {
          // one clip per step: each whole buffer is one slice
          const bufs = await Promise.all(d.files.map((f) => get(d, f).catch(() => null)));
          const slices = bufs.map((buffer, k) => buffer && { buffer, file: d.files[k], start: 0, end: buffer.duration }).filter(Boolean);
          if (slices.length) this.clips[key] = { slices };
          return;
        }
        const buffer = await get(d, d.file);
        const slices = sliceSteps(buffer.getChannelData(0), buffer.sampleRate, { minGap: d.minGap })
          .map((sl) => ({ ...sl, buffer, file: d.file }));
        this.clips[key] = { slices: slices.length ? slices : [{ buffer, file: d.file, start: 0, end: Math.min(0.5, buffer.duration) }] };
      } catch { /* missing clip: that surface stays silent */ }
    }));
    return this.loading;
  }

  /** Call every sim step. s: { speed (horizontal m/s), grounded, onStair, inWater, crouching, sprinting }. */
  update(dt, s) {
    const key = pickFootstepCue(s), d = FOOTSTEP_CUES[key];
    const moving = s.grounded !== false && s.speed > 0.35;
    if (!moving) { this.moving = false; this.acc = 0; return null; }
    if (!this.moving) { this.moving = true; this.acc = d.stride * 0.6; }   // the first step comes soon after you set off
    this.acc += s.speed * dt;
    if (this.acc < d.stride) return null;
    this.acc -= d.stride;
    this.play(key);
    return key;
  }

  play(key) {
    this.cue = key; this.steps++; this.file = null;
    const c = this.ctx(); if (!c) return;
    if (!this.loading) this.load();
    const clip = this.clips[key]; if (!clip) return;
    let i = Math.floor(this.rand() * clip.slices.length);
    if (clip.slices.length > 1 && i === this.lastSlice[key]) i = (i + 1) % clip.slices.length;
    this.lastSlice[key] = i;
    const sl = clip.slices[i], d = FOOTSTEP_CUES[key], j = d.jitter ?? 0.07;
    this.file = sl.file;
    const src = c.createBufferSource(), g = c.createGain();
    src.buffer = sl.buffer;
    src.playbackRate.value = 1 - j + this.rand() * 2 * j;            // ±4% pitch on the clean steps, ±7% on the sequences
    g.gain.value = d.gain * (0.8 + this.rand() * 0.2);                // up to -2 dB quieter
    src.connect(g).connect(this.out);
    src.start(c.currentTime, sl.start, sl.end - sl.start);
  }

  /** For the debug overlay: "footsteps-walk/step-3" (the step that last played). */
  get cueName() { const d = this.cue && FOOTSTEP_CUES[this.cue]; return d ? `${d.cue}/${this.file ?? d.file ?? d.files[0]}` : '-'; }
}
