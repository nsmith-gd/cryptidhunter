// L01 clip player (#210): loads sound cues from public/audio/l01/<cue>/<file>.ogg and plays them on
// three buses (ambience, effects, creature) under a master volume. Positional sounds go through a
// PannerNode; the listener follows the camera. The AudioContext is made on the first click or key
// (browsers won't start audio before a gesture). A cue whose file fails to load plays its synth
// fallback instead, so the level is never silent.
//
// Priority numbers come from docs/audio/l01-tunnel-priorities.md: lower = more important. When the
// voice budget is full, a new sound steals the least important voice, or is dropped if it is itself
// the least important.

/** #273 Schedule a gain envelope from t0: steps [[dt, value], ...] (the first is set, the rest are linear ramps). */
export function ramp(param, t0, steps, reset = true) {
  if (!param.setValueAtTime) { param.value = steps[steps.length - 1][1]; return; }
  if (reset) param.cancelScheduledValues?.(t0);
  let t = t0;
  steps.forEach(([dt, v], i) => { t += dt; if (i === 0) param.setValueAtTime(v, t); else param.linearRampToValueAtTime(v, t); });
}

export const SOUND = {
  base: 'audio/l01/',
  buses: { ambience: 0.8, effects: 0.9, creature: 1.0, music: 0.8 },   // #254 music: the title and story-card bed
  master: 0.9,
  // #273 No clicks: every voice goes through its own envelope. Loops fade in (a bed never cuts in), a clip
  // started mid-file or cut short gets a few ms of attack/release, and a stopped or stolen voice fades out.
  env: { loopIn: 1.0, attack: 0.006, release: 0.015, stop: 0.05 },
  maxVoices: 24,
  panner: { refDistance: 2, rolloffFactor: 1.2, maxDistance: 40, distanceModel: 'inverse', panningModel: 'HRTF' },
};

/** Onset times (s) in a mono buffer: where the level jumps well above the running floor. Pure. */
export function findOnsets(data, sampleRate, { win = 0.01, jump = 4, minGap = 0.12, floor = 0.004 } = {}) {
  const n = Math.max(1, Math.floor(sampleRate * win)), out = [];
  let avg = 0, last = -Infinity;
  for (let i = 0; i + n <= data.length; i += n) {
    let s = 0; for (let j = i; j < i + n; j++) s += data[j] * data[j];
    const rms = Math.sqrt(s / n), t = i / sampleRate;
    if (rms > floor && rms > avg * jump && t - last >= minGap) { out.push(t); last = t; }
    avg = avg * 0.9 + rms * 0.1;
  }
  return out;
}

/** Pick which voice (if any) to steal for a new sound of priority p. Pure: returns index, -1 (none needed) or null (drop). */
export function pickVictim(voices, p, max) {
  if (voices.length < max) return -1;
  let worst = -1;
  for (let i = 0; i < voices.length; i++) if (!voices[i].loop && (worst < 0 || voices[i].priority > voices[worst].priority)) worst = i;
  return worst >= 0 && voices[worst].priority > p ? worst : null;
}

export class SoundPlayer {
  constructor({ base = SOUND.base, fetchFn = (u) => fetch(u), AudioContextCtor = globalThis.AudioContext, now = () => performance.now() / 1000 } = {}) {
    this.base = base; this.fetchFn = fetchFn; this.Ctor = AudioContextCtor; this.now = now;
    this.ctx = null; this.buses = {}; this.master = null;
    this.buffers = new Map();     // 'cue/file' -> AudioBuffer | 'loading' | 'failed'
    this.onsets = new Map();
    this.voices = [];             // { id, cue, file, bus, priority, volume, loop, src, gain, panner, endsAt, synth }
    this.volumes = { master: SOUND.master, ...SOUND.buses };
    this.stats = { played: 0, dropped: 0, stolen: 0, fallback: 0 };
    this.listeners = [];
    this.faderLevels = {};        // #254 bus -> 0..1, a fade on top of the bus volume (crossfades)
  }

  /** Make the AudioContext (call from a click/key handler). Safe to call again. */
  unlock() {
    if (!this.ctx) {
      if (!this.Ctor) return null;
      try { this.ctx = new this.Ctor(); } catch { return null; }
      const c = this.ctx;
      this.master = c.createGain(); this.master.gain.value = this.volumes.master; this.master.connect(c.destination);
      // Each bus: its volume (settings) -> its fader (crossfades, #254) -> master.
      this.faders = {};
      for (const b of Object.keys(SOUND.buses)) {
        const g = c.createGain(), f = c.createGain(); g.gain.value = this.volumes[b]; f.gain.value = this.faderLevels[b] ?? 1;
        g.connect(f).connect(this.master); this.buses[b] = g; this.faders[b] = f;
      }
      for (const f of this.listeners.splice(0)) f(c);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume?.();
    return this.ctx;
  }
  /** Run f(ctx) once the context exists (now if it already does). */
  whenReady(f) { if (this.ctx) f(this.ctx); else this.listeners.push(f); }
  get running() { return !!this.ctx && this.ctx.state === 'running'; }

  /** The node a sound on this bus should connect to (null before unlock). */
  out(bus = 'effects') { return this.buses[bus] ?? null; }
  /** #254 Fade a bus to `to` (0..1) over `secs` (0: at once). Works before the context exists (applied when it is made). */
  fade(bus, to, secs = 0) {
    this.faderLevels[bus] = to;
    const f = this.faders?.[bus], c = this.ctx; if (!f || !c) return;
    const t = c.currentTime; f.gain.cancelScheduledValues(t); f.gain.setValueAtTime(f.gain.value, t);
    if (secs > 0) f.gain.linearRampToValueAtTime(to, t + secs); else f.gain.setValueAtTime(to, t);
  }
  setVolume(bus, v) { this.volumes[bus] = v; const n = bus === 'master' ? this.master : this.buses[bus]; if (n) n.gain.value = v; }

  /** Load cue/file (once). Resolves to the buffer, or null when it failed. */
  load(cue, file) {
    const key = `${cue}/${file}`, have = this.buffers.get(key);
    if (have && have !== 'loading') return Promise.resolve(have === 'failed' ? null : have);
    if (this._pending?.[key]) return this._pending[key];
    this._pending ??= {};
    this.buffers.set(key, 'loading');
    const p = new Promise((res) => this.whenReady(res))
      .then(() => this.fetchFn(`${this.base}${cue}/${file}.ogg`))
      .then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); })
      .then((ab) => this.ctx.decodeAudioData(ab))
      .then((b) => { this.buffers.set(key, b); this.onsets.set(key, findOnsets(b.getChannelData(0), b.sampleRate)); return b; })
      .catch(() => { this.buffers.set(key, 'failed'); return null; })
      .finally(() => { delete this._pending[key]; });
    this._pending[key] = p;
    return p;
  }
  state(cue, file) { const b = this.buffers.get(`${cue}/${file}`); return b == null ? 'unloaded' : typeof b === 'string' ? b : 'ready'; }

  /** Move the listener to the camera. */
  setListener(camera) {
    const c = this.ctx; if (!c) return;
    const L = c.listener, p = camera.position, e = camera.matrixWorld.elements;
    const fx = -e[8], fy = -e[9], fz = -e[10], ux = e[4], uy = e[5], uz = e[6];
    if (L.positionX) { L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z; L.forwardX.value = fx; L.forwardY.value = fy; L.forwardZ.value = fz; L.upX.value = ux; L.upY.value = uy; L.upZ.value = uz; }
    else { L.setPosition?.(p.x, p.y, p.z); L.setOrientation?.(fx, fy, fz, ux, uy, uz); }
  }

  /**
   * Play a sound. opts: { cue, file, bus, priority, volume, loop, position:{x,y,z}, offset, duration,
   * fallback: (dest) => void (synth when the file failed), id }. Returns the voice, or null if dropped
   * or not playable yet (a missing buffer starts loading and the sound is skipped this time, unless
   * it failed, when the fallback plays).
   */
  play(opts) {
    const c = this.ctx; if (!c) return null;
    const { cue, file, bus = 'effects', priority = 10, volume = 1, loop = false, position = null, offset = 0, duration, fallback, id = null } = opts;
    this.reap();
    const st = this.state(cue, file);
    if (st === 'unloaded' || st === 'loading') { this.load(cue, file); return null; }   // skipped until it has loaded
    const v = pickVictim(this.voices, priority, SOUND.maxVoices);
    if (v === null) { this.stats.dropped++; return null; }
    if (v >= 0) { this.stop(this.voices[v]); this.stats.stolen++; }
    const gain = c.createGain(); gain.gain.value = volume;
    const env = c.createGain(), E = SOUND.env, t0 = c.currentTime ?? 0, len = loop ? Infinity : (duration ?? null);
    ramp(env.gain, t0, [[0, 0], [loop ? (opts.fadeIn ?? E.loopIn) : E.attack, 1]]);
    if (Number.isFinite(len) && len > E.attack + E.release) ramp(env.gain, t0 + len - E.release, [[0, 1], [E.release, 0]], false);
    env.connect(gain);
    let panner = null, head = gain;
    if (position) {
      panner = c.createPanner(); Object.assign(panner, SOUND.panner);
      if (panner.positionX) { panner.positionX.value = position.x; panner.positionY.value = position.y; panner.positionZ.value = position.z; } else panner.setPosition(position.x, position.y, position.z);
      gain.connect(panner); head = panner;
    }
    head.connect(this.out(bus));
    const voice = { id, cue, file, bus, priority, volume, loop, gain, env, panner, position, src: null, synth: false, endsAt: Infinity };
    if (st === 'failed') {
      this.stats.fallback++; voice.synth = true; voice.endsAt = this.now() + (opts.synthSecs ?? 1.5);
      try { fallback?.(env); } catch { /* a bad synth never breaks the game */ }
    } else {
      const b = this.buffers.get(`${cue}/${file}`), src = c.createBufferSource();
      src.buffer = b; src.loop = loop; src.connect(env);
      if (loop) src.start(0, offset % b.duration); else src.start(0, offset, duration ?? b.duration - offset);
      voice.src = src; voice.endsAt = loop ? Infinity : this.now() + (duration ?? b.duration - offset);
      src.onended = () => { voice.endsAt = 0; };
    }
    this.voices.push(voice); this.stats.played++;
    return voice;
  }

  /** Stop a voice, fading it out over `fade` s (#273: never a hard cut, which clicks). */
  stop(voice, fade = SOUND.env.stop) {
    if (!voice) return;
    const c = this.ctx, t = c?.currentTime ?? 0, ended = voice.endsAt <= this.now();
    const out = voice.panner ?? voice.gain;
    if (ended || !voice.env?.gain?.setValueAtTime || !(fade > 0)) {
      try { voice.src?.stop(); } catch { /* already stopped */ }
      try { out.disconnect(); } catch { /* fine */ }
    } else {
      const g = voice.env.gain; g.cancelScheduledValues?.(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + fade);
      try { voice.src?.stop(t + fade + 0.01); } catch { /* already stopped */ }
      setTimeout(() => { try { out.disconnect(); } catch { /* fine */ } }, (fade + 0.1) * 1000);
    }
    voice.endsAt = 0; this.voices = this.voices.filter((v) => v !== voice);
  }
  byId(id) { return this.voices.find((v) => v.id === id) ?? null; }
  /** Drop voices that have finished. */
  reap() { const t = this.now(); for (const v of this.voices.filter((v) => v.endsAt <= t)) this.stop(v); }
  /** What is playing now, for the debug overlay: most important first. */
  playing() { this.reap(); return this.voices.map((v) => ({ cue: v.cue, file: v.file, bus: v.bus, priority: v.priority, volume: +(v.gain.gain.value * (this.volumes[v.bus] ?? 1)).toFixed(2), synth: v.synth, loop: v.loop })).sort((a, b) => a.priority - b.priority); }
}
