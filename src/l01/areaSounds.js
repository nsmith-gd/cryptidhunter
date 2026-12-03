// #228 The tunnel bed, varied by area: positional loops from the listening page's picks
// (gyms/audio-l01.html, first candidate of each row), each pinned to its place and started when
// you come within earshot (so they don't hold voices across the level):
//   pump room      a dead pump's slow thump-hum            (pump-room/pump)
//   the grate      traffic above and wind through the bars  (grate/traffic, grate/wind)
//   culvert        moving water                             (culvert-water/flow-a)
//   warm alcove    the steam main's soft hiss                (steam/air) and its bursts (steam/hiss-a, #214)
//   exit ladder    air and the far street down the shaft    (exit-shaft/air-street)
//                  and the draught down the ladder that leads you out (exit-shaft/draught, #214)
// Under them #210's room tone and drips play everywhere. Near the stair (the New Career premise
// cards and the briefing too) the street above comes down it: traffic and wind, louder the nearer the
// stair, not positional. The collapse cuts it off dead.
//
// #214 Given the tunnel grid, the landmark sounds travel down the tunnels, not through rock: each one's
// loudness falls off with the WALKING distance to its place (its own `reach`, in metres along the
// passages), and it is heard from the passage it comes down (its panner sits on the way there, at that
// distance), so you can follow it. The steam hisses louder and more often while you are warming at it.
// The exit draught carries furthest (64 m) and leads you, turn by turn, to the ladder.
import { cellToWorld, worldToCell, distances, PLACES, W, H, CELL } from './tunnelLayout.js';

export const AREA = {
  loops: [
    { id: 'area:pump', cue: 'pump-room', file: 'pump', place: 'pumpRoom', volume: 0.9, y: 1.2, priority: 12, reach: 24 },
    { id: 'area:grate-traffic', cue: 'grate', file: 'traffic', place: 'grate', volume: 0.7, y: 3.4, priority: 11, reach: 36 },
    { id: 'area:grate-wind', cue: 'grate', file: 'wind', place: 'grate', volume: 0.6, y: 3.0, priority: 13, reach: 36 },
    { id: 'area:culvert', cue: 'culvert-water', file: 'flow-a', place: 'culvert', volume: 0.8, y: 0.2, priority: 13, reach: 28 },
    { id: 'area:steam', cue: 'steam', file: 'air', place: 'alcove', volume: 0.6, y: 2.2, priority: 14, reach: 20, warm: true },
    { id: 'area:exit', cue: 'exit-shaft', file: 'air-street', place: 'exit', volume: 0.8, y: 2.8, priority: 12, reach: 20 },
    { id: 'area:exit-draught', cue: 'exit-shaft', file: 'draught', place: 'exit', volume: 0.8, y: 2.0, priority: 11, reach: 64 },
  ],
  // #214 the steam main's hiss, in bursts: every few seconds, and about every second while you are warming.
  steamHiss: { id: 'area:steam-hiss', cue: 'steam', file: 'hiss-a', place: 'alcove', volume: 0.7, y: 1.4, priority: 14, reach: 20, every: [2, 4.5], warmEvery: [0.8, 2] },
  warmScale: 0.55,   // the steam away from the heat; 1 while you are warming at it
  startWithin: 30,   // m: a loop starts when you come this close... (straight line, when there is no grid)
  stopBeyond: 36,    // ...and stops past this (hysteresis)
  hysteresis: 8,     // m by tunnel past its reach before a loop stops (with a grid)
  streetReach: 16,   // m from the stair foot the street is still heard
  street: [
    { id: 'street:traffic', cue: 'grate', file: 'traffic', volume: 0.35 },
    { id: 'street:wind', cue: 'grate', file: 'wind', volume: 0.3 },
  ],
};

/** Loudness 0..1 at m metres by tunnel: full at the place, gone past its reach. Pure. (#214) */
export const falloff = (m, reach) => (m < 0 || m > reach ? 0 : Math.pow(1 - m / (reach + CELL), 1.2));

/**
 * Which area loops should be playing for you at pos (ids). playing: ids playing now. Pure.
 * walk(l): metres by tunnel from pos to the loop's place (#214); without it, the straight-line rule.
 */
export function loopsFor(pos, playing = new Set(), A = AREA, walk = null) {
  const want = new Set();
  for (const l of A.loops) {
    if (walk) {
      const m = walk(l);
      if (m >= 0 && (m <= l.reach || (playing.has(l.id) && m <= l.reach + A.hysteresis))) want.add(l.id);
      continue;
    }
    const c = cellToWorld(PLACES[l.place]), d = Math.hypot(pos.x - c.x, pos.z - c.z);
    if (d <= A.startWithin || (playing.has(l.id) && d <= A.stopBeyond)) want.add(l.id);
  }
  return want;
}

/** How loud the street is down the stair: 1 at the stair foot .. 0 at streetReach; 0 once it has collapsed. Pure. */
export function streetLevel(pos, collapsed, A = AREA) {
  if (collapsed) return 0;
  const e = cellToWorld(PLACES.start), d = Math.hypot(pos.x - e.x, pos.z - e.z);
  return Math.max(0, 1 - d / A.streetReach);
}

/**
 * #214 Where a place's sound is coming from for you at pos, over the grid: metres by tunnel, and a
 * point to put its panner (down the passage toward it: the next cell on the way, pushed out to that
 * distance, or the place itself once you're there). field: distances() from the place. Pure.
 */
export function soundFrom(field, place, pos) {
  const at = worldToCell(pos.x, pos.z);
  const inGrid = at.x >= 0 && at.y >= 0 && at.x < W && at.y < H;
  const cells = inGrid ? field[at.y * W + at.x] : -1;
  if (cells < 0) return { m: -1, x: pos.x, z: pos.z };
  if (cells <= 1) { const c = cellToWorld(place); return { m: cells * CELL, x: c.x, z: c.z }; }
  let best = null;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = at.x + dx, ny = at.y + dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
    const v = field[ny * W + nx];
    if (v >= 0 && v < cells && (!best || v < best.v)) best = { x: nx, y: ny, v };
  }
  const n = cellToWorld(best ?? place), dx = n.x - pos.x, dz = n.z - pos.z, len = Math.hypot(dx, dz) || 1, m = cells * CELL;
  return { m, x: pos.x + dx / len * m, z: pos.z + dz / len * m };
}

export class AreaSounds {
  /** grid: the tunnel grid (#214: sound by walking distance); without it, #228's straight-line rule. */
  constructor({ sound, rand = Math.random, grid = null, gate = null }) {
    this.sound = sound; this.rand = rand; this.grid = grid; this.gate = gate;   // #273 gate: the calm-in for the hiss bursts
    this.fields = {}; this.state = {}; this.nextHiss = 0;
    if (grid) for (const k of new Set([...AREA.loops, AREA.steamHiss].map((l) => l.place))) this.fields[k] = distances(grid, PLACES[k]);
    sound.whenReady(() => { for (const l of [...AREA.loops, ...AREA.street, AREA.steamHiss]) sound.load(l.cue, l.file); });
  }
  playingIds() { return new Set([...AREA.loops, ...AREA.street].map((l) => l.id).filter((id) => this.sound.byId(id))); }
  /** pos: your position; down: past the stair (the area loops); collapsed: the stair has fallen in; warming: at a heat source; dt: s since the last call. */
  update({ pos, down, collapsed = false, warming = false, dt = 0.25 }) {
    const S = this.sound; if (!S.running) return;
    const k = streetLevel(pos, collapsed);
    for (const l of AREA.street) {
      const v = S.byId(l.id);
      if (k > 0 && !v) S.play({ ...l, volume: l.volume * k, bus: 'ambience', priority: 4, loop: true, offset: this.rand() * 10 });
      else if (k > 0 && v) v.gain.gain.value = l.volume * k;
      else if (k <= 0 && v) S.stop(v);
    }
    const from = this.grid ? Object.fromEntries(Object.entries(this.fields).map(([p, f]) => [p, soundFrom(f, PLACES[p], pos)])) : null;
    const want = down ? loopsFor(pos, this.playingIds(), AREA, from && ((l) => from[l.place].m)) : new Set();
    for (const l of AREA.loops) {
      let v = S.byId(l.id);
      const c = cellToWorld(PLACES[l.place]);
      if (want.has(l.id) && !v) v = S.play({ ...l, bus: 'ambience', loop: true, offset: this.rand() * 10, position: { x: c.x, y: l.y, z: c.z } });
      else if (!want.has(l.id) && v) { S.stop(v); v = null; }
      if (!from) continue;
      // #214 by tunnel: our own falloff (the panner only places it), heard from the way there.
      const f = from[l.place], g = falloff(f.m, l.reach) * (l.warm && !warming ? AREA.warmScale : 1);
      this.state[l.id] = { m: f.m, gain: +g.toFixed(2) };
      if (v) this.place(v, f, l.y, l.volume * g);
    }
    // #214 the steam main's hiss, in bursts.
    const h = AREA.steamHiss, f = from?.[h.place];
    if (down && f && f.m >= 0 && f.m <= h.reach && (this.nextHiss -= dt) <= 0) {
      const g = falloff(f.m, h.reach) * (warming ? 1 : AREA.warmScale) * (this.gate ? this.gate.gain() : 1);
      const v = this.gate && !this.gate.allow(this.rand) ? null : S.play({ cue: h.cue, file: h.file, bus: 'ambience', priority: h.priority, volume: h.volume * g, position: { x: f.x, y: h.y, z: f.z } });
      if (v?.panner) v.panner.rolloffFactor = 0;
      const [a, b] = warming ? h.warmEvery : h.every; this.nextHiss = a + this.rand() * (b - a);
      this.state[h.id] = { m: f.m, gain: +g.toFixed(2), at: performance.now?.() ?? 0 };
    }
  }
  place(v, f, y, volume) {
    if (v.panner) {
      v.panner.rolloffFactor = 0;   // loudness is ours (by tunnel); the panner gives the direction
      const p = v.panner;
      if (p.positionX) { p.positionX.value = f.x; p.positionY.value = y; p.positionZ.value = f.z; } else p.setPosition(f.x, y, f.z);
    }
    v.gain.gain.value = volume;
  }
  /** #214 ?audio=debug: each landmark, how far by tunnel and how loud. */
  lines() {
    return Object.entries(this.state).map(([id, s]) =>
      `${id.replace('area:', '').padEnd(14)} ${s.m < 0 ? '  -' : String(s.m).padStart(3)} m  ${'#'.repeat(Math.round(s.gain * 10)).padEnd(10, '.')}`).join('\n');
  }
}
