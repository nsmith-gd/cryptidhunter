// #268 Slow tension builds that end in silence, not a sting. Three places on the L0 route:
//   pump-passage   the passage from the heron-mural junction to the pump room (up to the reveal)
//   culvert        the culvert detour south of the pump room
//   east-passage   the east side passage from the junction toward the grate
// Walk into one in the dark (torch off, out of every light pool) and over 24-32 s:
//   the dread bed thickens (tension.boost), the drips thin out (ambience.dripGapScale), the creature's
//   presence breathing (#267) closes in from behind in steps (56, 40, 24, 12 m by tunnel), and once,
//   a far metal knock ahead. Then every bed ducks to near silence (#212's silence on purpose) and nothing
//   hits: the hush holds, then the tunnel comes back. No sting at the peak, ever.
// Each build runs at most once per run. Torch on while it rises lets it fall back at once (it is spent);
// in a light pool it holds, and falls back if you stay in the light (lightHold s): walking through a lamp's
// pool on the way doesn't break it. Start, peak, release and fall-back are trace events (tension-build); ?audio=debug
// shows the build and its stage.
import { cellToWorld, worldToCell, distances, PLACES, W, H, CELL } from './tunnelLayout.js';

export const BUILDS = {
  list: [
    { id: 'pump-passage', title: 'junction to the pump room', from: 'junction', to: 'pumpRoom', start: [0.12, 0.6], secs: 32 },
    { id: 'culvert', title: 'the culvert detour', from: 'pumpRoom', to: 'culvert', start: [0.05, 0.55], secs: 24 },
    { id: 'east-passage', title: 'the east side passage to the grate', from: 'junction', to: 'grate', start: [0.12, 0.6], secs: 28 },
  ],
  steps: [{ at: 0.2, m: 56, mode: 'creep', file: 'breath-deep' }, { at: 0.45, m: 40, mode: 'creep', file: 'breath-slow' },
    { at: 0.68, m: 24, mode: 'creep', file: 'exhale-wet' }, { at: 0.88, m: 12, mode: 'linger', file: 'breath-slow' }],   // breaths from behind, closing in
  knock: { at: 0.6, cue: 'ladder', file: 'rungs', volume: 0.22, secs: 0.45, ahead: 40 },   // one far iron knock, ahead
  boost: [0.35, 0.95],   // the dread bed: lifted to this from start to peak
  drips: [1, 5],         // drip gaps this many times longer from start to peak (8 in the hush)
  hush: 5.5,             // s of near-silence at the peak
  release: 4,            // s for the tunnel to come back
  lightHold: 2.5,        // s in a light pool before it falls back (it holds meanwhile)
};

/** Where you are on a build's route: 0 at its start place, 1 at its end, or -1 off the route. Pure. */
export function routeShare(fa, fb, cell) {
  if (cell.x < 0 || cell.y < 0 || cell.x >= W || cell.y >= H) return -1;
  const i = cell.y * W + cell.x, a = fa[i], b = fb[i];
  if (a < 0 || b < 0) return -1;
  const total = fb[cellIndexOfZero(fa)] ?? -1;
  if (total <= 0 || a + b > total + 1) return -1;
  return a / (a + b);
}
const zeroCache = new WeakMap();
function cellIndexOfZero(f) { if (!zeroCache.has(f)) zeroCache.set(f, f.indexOf(0)); return zeroCache.get(f); }

/**
 * A cell about k cells of passage behind you: of the cells that far away by tunnel (or the farthest there
 * are, up to k), the one farthest from where you're heading (`ahead`: distances() from the route's end). Pure.
 */
export function behind(grid, ahead, cell, k) {
  const mine = distances(grid, cell), here = ahead[cell.y * W + cell.x];
  let best = null;
  for (let i = 0; i < W * H; i++) {
    const d = mine[i]; if (d < 0 || d > k || ahead[i] <= here) continue;
    const score = d * 1000 + ahead[i];
    if (!best || score > best.score) best = { i, score };
  }
  return best ? { x: best.i % W, y: Math.floor(best.i / W) } : cell;
}

const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));

export class TensionBuilds {
  /** tension: #212 Tension; ambience: #210 TunnelAmbience; presence: #267 CreaturePresence; sound: SoundPlayer; grid; log(type, data). */
  constructor({ tension, ambience, presence, sound, grid, log = () => {} }) {
    Object.assign(this, { tension, ambience, presence, sound, grid, log });
    this.fields = {}; for (const b of BUILDS.list) for (const p of [b.from, b.to]) this.fields[p] ??= distances(grid, PLACES[p]);
    this.state = Object.fromEntries(BUILDS.list.map((b) => [b.id, 'ready']));
    this.active = null;   // { b, stage: 'rising'|'hush'|'release'|'falling', t, steps, knocked }
  }

  /** pos, yaw: you; torch: your torch is on; inLight: you stand in a light pool; down: past the stair. (dark = neither) */
  update(dt, { pos, yaw = 0, torch = false, inLight = false, dark = !torch && !inLight, down = true }) {
    const cell = worldToCell(pos.x, pos.z);
    if (!this.active) {
      if (!dark || !down) return this.apply(0, 1);
      for (const b of BUILDS.list) {
        if (this.state[b.id] !== 'ready') continue;
        const f = routeShare(this.fields[b.from], this.fields[b.to], cell);
        if (f >= b.start[0] && f <= b.start[1]) { this.begin(b, f); break; }
      }
      return this.active ? this.update(0, { pos, yaw, torch, inLight, dark, down }) : this.apply(0, 1);
    }
    const A = this.active, b = A.b;
    if (A.stage === 'rising' && !dark) {
      A.lit += dt;
      if (torch || A.lit >= BUILDS.lightHold) { this.stage('falling', { why: torch ? 'torch' : 'light pool' }); return this.apply(this.tension.boost, 1); }
      return;   // holding in a pool
    }
    A.lit = 0; A.t += dt;
    if (A.stage === 'rising') {
      const k = A.t / b.secs;
      for (const s of BUILDS.steps) if (!A.steps.has(s.at) && k >= s.at) {
        A.steps.add(s.at);
        const at = cellToWorld(behind(this.grid, this.fields[b.to], cell, Math.round(s.m / CELL)));
        this.presence?.emit(s.mode, s.file, { at, pos, yaw, tag: b.id });
      }
      if (!A.knocked && k >= BUILDS.knock.at) { A.knocked = true; this.knock(b, cell, pos); }
      this.apply(lerp(BUILDS.boost[0], BUILDS.boost[1], k), lerp(BUILDS.drips[0], BUILDS.drips[1], k));
      if (k >= 1) { this.tension.silence(`build:${b.id}`, BUILDS.hush); this.stage('peak'); A.stage = 'hush'; }
      return;
    }
    if (A.stage === 'hush') { this.apply(BUILDS.boost[1], 8); if (A.t >= BUILDS.hush) this.stage('release'); return; }
    // release / falling: the tunnel comes back.
    this.apply(0, lerp(4, 1, A.t / BUILDS.release));
    if (A.t >= BUILDS.release) { this.state[b.id] = A.stage === 'falling' ? 'fell back' : 'done'; this.active = null; this.apply(0, 1); }
  }

  begin(b, f) {
    this.state[b.id] = 'running';
    this.active = { b, stage: 'rising', t: 0, lit: 0, steps: new Set(), knocked: false };
    this.log('tension-build', { build: b.id, stage: 'start', share: +f.toFixed(2) });
  }
  stage(name, extra = {}) {
    const A = this.active; A.t = 0;
    if (name === 'release' || name === 'falling') A.stage = name;
    this.log('tension-build', { build: A.b.id, stage: name === 'falling' ? 'fallback' : name, ...extra });
  }
  apply(boost, drips) {
    if (this.presence) this.presence.quiet = this.active?.stage === 'hush';   // nothing breaks the hush
    if (this.tension) this.tension.boost = boost;
    if (this.ambience) this.ambience.dripGapScale = drips;
  }
  knock(b, cell, pos) {
    const K = BUILDS.knock, ahead = cellToWorld(behind(this.grid, this.fields[b.from], cell, Math.round(K.ahead / CELL)));   // 'behind' from the far end: ahead of you
    const v = this.sound?.play?.({ cue: K.cue, file: K.file, bus: 'effects', priority: 12, volume: K.volume, duration: K.secs, position: { x: ahead.x, y: 2.4, z: ahead.z } });
    if (v?.panner) v.panner.rolloffFactor = 0.4;
    this.log('tension-build', { build: b.id, stage: 'knock', played: !!v, at: { x: +ahead.x.toFixed(1), z: +ahead.z.toFixed(1) }, dist: Math.round(Math.hypot(ahead.x - pos.x, ahead.z - pos.z)) });
  }

  /** ?audio=debug: the build running and its stage, else each build's state. */
  line() {
    const A = this.active;
    if (!A) return `builds (#268) ${BUILDS.list.map((b) => `${b.id} ${this.state[b.id]}`).join(' · ')}`;
    const secs = A.stage === 'rising' ? A.b.secs : A.stage === 'hush' ? BUILDS.hush : BUILDS.release;
    const next = A.stage === 'rising' ? BUILDS.steps.find((s) => !A.steps.has(s.at)) : null;
    return `build (#268) ${A.b.id}: ${A.b.title}\n  ${A.stage === 'rising' ? (A.lit > 0 ? 'HOLDING (in the light)' : 'RISING') : A.stage === 'hush' ? 'PEAK: SILENCE' : A.stage === 'falling' ? 'FALLING BACK (light)' : 'RELEASE'} ${A.t.toFixed(1)} / ${secs} s · bed +${(this.tension?.boost ?? 0).toFixed(2)} · drips ×${(this.ambience?.dripGapScale ?? 1).toFixed(1)}` +
      (next ? ` · next: breath ${next.m} m behind at ${Math.round(next.at * A.b.secs)} s` : '');
  }
}
