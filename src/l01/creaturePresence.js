// #267 Creature presence: you hear where it is before you see it. Slow breathing, a low wet exhale, a
// faint wordless murmur or hum, soft shuffles (CC0, pitched down so nothing reads as a word: presence/*),
// each played from the creature's real position and carried along the tunnels the way #214 carries the
// grate and exit-shaft loops: louder and clearer the fewer metres of passage between you, low-passed
// with that distance, and heard from the opening it comes through (the panner sits down the next cell
// on the way to it, so it comes around corners, never through rock).
//
// How often and how close follows what it is doing:
//   hidden   resting in a side chamber (den / hidden)        rare, far, muffled
//   creep    heading for a vantage ahead of you (creep, lure, stalk)   more often, clearer, from the
//            passage you are walking into
//   linger   at the edge of your light (linger, reveal, backoff, warn)   close slow breathing that
//            stops when you stop (it holds its breath while you listen)
//   retreat  going back to a den (withdraw, startled, duck)   breaths that fade away down a branch
// (flinch, lunge, charge and swipe have their own cues in creatureVoice.js and main.js.)
//
// Every presence sound is a trace event (creature-presence: the source, what it was, where it was
// heard from) and a caption with a direction, e.g. "[slow breathing, around the corner: left]".
import { worldToCell, distances, W, H } from './tunnelLayout.js';
import { falloff, soundFrom } from './areaSounds.js';

export const PRESENCE = {
  cue: 'presence',
  sounds: {
    'breath-slow': 'slow breathing', 'breath-deep': 'slow breathing', 'exhale-wet': 'a low wet exhale',
    murmur: 'a low murmur, almost a voice', hum: 'a faint hum, almost a voice', shuffle: 'something shuffling', 'shuffle-b': 'something shuffling',
  },
  // every: [min, max] s between sounds; gain at its own spot, falling with metres of passage (#214's falloff)
  // to `floor` of that at `reach`, silent past it (in its den it carries far, faint and muffled); cut: low-pass
  // (Hz) at 0 m, halving every `halve` m of passage; mix: which sounds, weighted.
  modes: {
    hidden: { every: [12, 22], gain: 0.45, floor: 0.25, cut: 1000, halve: 40, reach: 260, mix: { 'breath-deep': 3, murmur: 2, hum: 2 } },
    creep: { every: [3.5, 6.5], gain: 0.85, floor: 0.15, cut: 4000, halve: 32, reach: 160, mix: { 'breath-slow': 3, shuffle: 2, 'shuffle-b': 2, 'exhale-wet': 1, murmur: 1 } },
    linger: { every: [3.6, 4.8], gain: 1.0, floor: 0, cut: 8000, halve: 30, reach: 44, stillStops: true, mix: { 'breath-slow': 3, 'breath-deep': 2, 'exhale-wet': 1 } },
    retreat: { every: [1.8, 2.8], gain: 0.8, floor: 0.1, cut: 2600, halve: 28, reach: 120, fade: 8, mix: { 'breath-slow': 2, shuffle: 2, 'shuffle-b': 1 } },
  },
  states: {
    den: 'hidden', hidden: 'hidden',
    creep: 'creep', lure: 'creep', stalk: 'creep',
    linger: 'linger', reveal: 'linger', backoff: 'linger', warn: 'linger',
    withdraw: 'retreat', startled: 'retreat', duck: 'retreat',
  },
  minCut: 350,          // Hz: never duller than this
  y: 1.0,               // its breath at about chest height when crouched
  stillSpeed: 0.35,     // m/s: under this you are standing still
  priority: 9,          // under the creature's own cues (5-8), over the beds
};

/** The presence mode for a creature state, or null when it is silent. Pure. */
export const modeFor = (state) => PRESENCE.states[state] ?? null;

/** Loudness and low-pass for a sound m metres of tunnel away in a mode. Pure. */
export function shape(mode, m, P = PRESENCE) {
  const M = P.modes[mode]; if (!M || m < 0 || m > M.reach) return { gain: 0, cut: P.minCut };
  return { gain: +(M.gain * (M.floor + (1 - M.floor) * falloff(m, M.reach))).toFixed(3), cut: Math.round(Math.max(P.minCut, M.cut * Math.pow(0.5, m / M.halve))) };
}

/** Words for where a sound is: how it reaches you (seen: a straight run of passage between you) and which side (bearing 0 = ahead, + = right). Pure. */
export function whereWords(m, seen, bearing) {
  const side = Math.abs(bearing) < 0.6 ? 'ahead' : Math.abs(bearing) > 2.5 ? 'behind you' : bearing > 0 ? 'right' : 'left';
  const how = !seen ? (m > 40 ? 'far off, around the corner' : 'around the corner') : m < 8 ? 'close' : m > 36 ? 'far down the passage' : 'down the passage';
  return { how, side, words: `${how}: ${side}` };
}

/** Is there open passage all the way along the straight line from a to b (world x, z)? grid: open cells truthy. Pure. */
export function clearLine(grid, a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1) + 1;
  for (let i = 0; i <= n; i++) {
    const c = worldToCell(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n);
    if (c.x < 0 || c.y < 0 || c.x >= W || c.y >= H || !grid[c.y * W + c.x]) return false;
  }
  return true;
}

/** Pick one sound from a weighted mix with r in [0, 1). Pure. */
export function pick(mix, r) {
  const e = Object.entries(mix), tot = e.reduce((s, [, w]) => s + w, 0);
  let x = r * tot; for (const [k, w] of e) if ((x -= w) < 0) return k;
  return e[e.length - 1][0];
}

export class CreaturePresence {
  /**
   * sound: the SoundPlayer; grid: the tunnel grid; log(type, data): the trace; captions: { say(text, at, secs, opts) } or null;
   * rand: a seeded stream.
   */
  constructor({ sound, grid, log = () => {}, captions = null, rand = Math.random, gate = null }) {
    Object.assign(this, { sound, grid, log, captions, rand, gate });   // #273 gate: the calm-in (none in the first 20 s, then gradually)
    this.field = null; this.fieldKey = ''; this.mode = null; this.next = 2; this.retreatFor = 0;
    this.quiet = false;   // #268 hushed by a tension build's peak
    this.heard = [];      // recent sounds (for the debug overlay), newest last
    this.voices = [];     // { voice, mode } presence sounds playing now (linger breaths cut when you stop)
    this.last = null;
    sound.whenReady(() => { for (const f of Object.keys(PRESENCE.sounds)) sound.load(PRESENCE.cue, f); });
  }

  /** The tunnel field from the creature's cell (recomputed when it moves to another cell). */
  fieldFor(c) {
    const k = `${c.x},${c.y}`;
    if (k !== this.fieldKey) { this.fieldKey = k; this.field = distances(this.grid, c); }
    return this.field;
  }

  /**
   * dt: s; at: the creature {x, z}; state: its AI state; pos: you; yaw: your view; moving: you are walking;
   * down: past the stair.
   */
  update(dt, { at, state, pos, yaw, speed = 0, down = true }) {
    const mode = down ? modeFor(state) : null;
    if (mode !== this.mode) {
      if (mode === 'retreat') this.retreatFor = 0;
      // A new mode comes in soon (a retreat at once), not after the old mode's long wait.
      this.next = mode === 'retreat' ? 0.3 : mode ? Math.min(this.next, PRESENCE.modes[mode].every[0] * (0.4 + 0.6 * this.rand())) : this.next;
      this.mode = mode;
    }
    this.voices = this.voices.filter((v) => v.voice.endsAt > (this.sound.now?.() ?? 0));
    if (!mode || !at) return;
    const M = PRESENCE.modes[mode], still = speed < PRESENCE.stillSpeed;
    if (mode === 'retreat') this.retreatFor += dt;
    // Lingering: it breathes while you move, and stops when you stop (the breath in progress dies away).
    if (M.stillStops && still) {
      for (const v of this.voices) if (v.mode === 'linger' && !v.held) { v.held = true; this.fadeOut(v.voice, 0.35); }
      this.next = Math.max(this.next, 0.8);   // the first breath after you move on comes a moment later
      return;
    }
    if ((this.next -= dt) > 0 || this.quiet) return;   // #268 quiet: a tension build's hush
    const [a, b] = M.every; this.next = a + this.rand() * (b - a);
    if (mode === 'retreat' && this.retreatFor > M.fade) return;
    if (this.gate && !this.gate.allow(this.rand)) return;
    this.emit(mode, pick(M.mix, this.rand()), { at, pos, yaw });
  }

  /** Play one presence sound now (also used by the gym and the checks). Returns what was heard or null. */
  emit(mode, file, { at, pos, yaw, tag = null }) {
    const S = this.sound, M = PRESENCE.modes[mode];
    const cc = worldToCell(at.x, at.z);
    if (cc.x < 0 || cc.y < 0 || cc.x >= W || cc.y >= H) return null;
    const f = soundFrom(this.fieldFor(cc), cc, pos);
    if (f.m < 0) return null;
    const m = f.m;   // metres by tunnel, cell to cell
    let { gain, cut } = shape(mode, m);
    if (mode === 'retreat') gain *= Math.max(0, 1 - this.retreatFor / M.fade);
    if (gain <= 0.005) return null;
    const seen = clearLine(this.grid, pos, at);
    const world = Math.atan2(f.x - pos.x, -(f.z - pos.z)), heading = -(yaw ?? 0);
    let bearing = world - heading; bearing = Math.atan2(Math.sin(bearing), Math.cos(bearing));
    const where = whereWords(m, seen, bearing), name = PRESENCE.sounds[file];
    const caption = `${name}, ${where.words}`;
    const heard = { t: S.now?.() ?? 0, mode, file, name, m: Math.round(m), gain: +gain.toFixed(2), cut, side: where.side, how: where.how, caption, from: { x: +f.x.toFixed(1), z: +f.z.toFixed(1) } };
    const voice = S.play({ cue: PRESENCE.cue, file, bus: 'creature', priority: PRESENCE.priority, volume: gain, position: { x: f.x, y: PRESENCE.y, z: f.z } });
    if (voice) {
      if (voice.panner) {
        voice.panner.rolloffFactor = 0;   // loudness is ours (by tunnel); the panner gives the direction
        // The low-pass for distance, between the clip's gain and its panner.
        try {
          const lp = S.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cut; lp.Q.value = 0.5;
          voice.gain.disconnect(); voice.gain.connect(lp).connect(voice.panner); voice.lp = lp;
        } catch { /* a stub context: no filter */ }
      }
      this.voices.push({ voice, mode });
    }
    heard.played = !!voice;
    this.last = heard; this.heard.push(heard); if (this.heard.length > 6) this.heard.shift();
    this.log('creature-presence', { source: 'creature', sound: file, mode, m: heard.m, gain: heard.gain, cut, side: where.side, how: where.how, caption, at: { x: +at.x.toFixed(1), z: +at.z.toFixed(1) }, from: heard.from, ...(tag ? { build: tag } : {}) });
    this.captions?.say(caption, { x: f.x, z: f.z }, 3.5, { plain: true });
    return heard;
  }

  fadeOut(voice, secs) {
    const g = voice.gain?.gain, c = this.sound.ctx; if (!g || !c) return;
    try { g.setTargetAtTime(0, c.currentTime, secs / 3); } catch { g.value = 0; }
  }

  /** ?audio=debug: its mode, and the recent presence sounds ranked loudest first, named, with where they came from. */
  lines() {
    const now = this.sound.now?.() ?? 0;
    const head = `presence (#267) ${this.mode ?? 'silent'}${this.mode ? ` · next in ${Math.max(0, this.next).toFixed(1)} s` : ''}`;
    const rows = this.heard.filter((h) => now - h.t < 12).sort((a, b) => b.gain - a.gain)
      .map((h, i) => `${i + 1}. ${h.name.padEnd(28).slice(0, 28)} ${String(h.m).padStart(3)} m ${'#'.repeat(Math.round(h.gain * 10)).padEnd(10, '.')} ${h.how}: ${h.side} (${Math.round(now - h.t)} s ago)`);
    return [head, ...rows].join('\n');
  }
}
