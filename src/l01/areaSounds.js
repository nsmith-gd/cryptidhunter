// #228 The tunnel bed, varied by area: positional loops from the listening page's picks
// (gyms/audio-l01.html, first candidate of each row), each pinned to its place and started when
// you come within earshot (so they don't hold voices across the level):
//   pump room      a dead pump's slow thump-hum            (pump-room/pump)
//   the grate      traffic above and wind through the bars  (grate/traffic, grate/wind)
//   culvert        moving water                             (culvert-water/flow-a)
//   warm alcove    the steam main's soft hiss                (steam/air)
//   exit ladder    air and the far street down the shaft    (exit-shaft/air-street)
// Under them #210's room tone and drips play everywhere. Near the stair (the New Career premise
// cards and the briefing too) the street above comes down it: traffic and wind, louder the nearer the
// stair, not positional. The collapse cuts it off dead.
import { cellToWorld, PLACES } from './tunnelLayout.js';

export const AREA = {
  loops: [
    { id: 'area:pump', cue: 'pump-room', file: 'pump', place: 'pumpRoom', volume: 0.9, y: 1.2, priority: 12 },
    { id: 'area:grate-traffic', cue: 'grate', file: 'traffic', place: 'grate', volume: 0.7, y: 3.4, priority: 11 },
    { id: 'area:grate-wind', cue: 'grate', file: 'wind', place: 'grate', volume: 0.6, y: 3.0, priority: 13 },
    { id: 'area:culvert', cue: 'culvert-water', file: 'flow-a', place: 'culvert', volume: 0.8, y: 0.2, priority: 13 },
    { id: 'area:steam', cue: 'steam', file: 'air', place: 'alcove', volume: 0.6, y: 2.2, priority: 14 },
    { id: 'area:exit', cue: 'exit-shaft', file: 'air-street', place: 'exit', volume: 0.8, y: 2.8, priority: 12 },
  ],
  startWithin: 30,   // m: a loop starts when you come this close...
  stopBeyond: 36,    // ...and stops past this (hysteresis)
  streetReach: 16,   // m from the stair foot the street is still heard
  street: [
    { id: 'street:traffic', cue: 'grate', file: 'traffic', volume: 0.35 },
    { id: 'street:wind', cue: 'grate', file: 'wind', volume: 0.3 },
  ],
};

/** Which area loops should be playing for you at pos (ids). playing: ids playing now. Pure. */
export function loopsFor(pos, playing = new Set(), A = AREA) {
  const want = new Set();
  for (const l of A.loops) {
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

export class AreaSounds {
  constructor({ sound, rand = Math.random }) {
    this.sound = sound; this.rand = rand;
    sound.whenReady(() => { for (const l of [...AREA.loops, ...AREA.street]) sound.load(l.cue, l.file); });
  }
  playingIds() { return new Set([...AREA.loops, ...AREA.street].map((l) => l.id).filter((id) => this.sound.byId(id))); }
  /** pos: your position; down: past the stair (the area loops); collapsed: the stair has fallen in. */
  update({ pos, down, collapsed = false }) {
    const S = this.sound; if (!S.running) return;
    const k = streetLevel(pos, collapsed);
    for (const l of AREA.street) {
      const v = S.byId(l.id);
      if (k > 0 && !v) S.play({ ...l, volume: l.volume * k, bus: 'ambience', priority: 4, loop: true, offset: this.rand() * 10 });
      else if (k > 0 && v) v.gain.gain.value = l.volume * k;
      else if (k <= 0 && v) S.stop(v);
    }
    const want = down ? loopsFor(pos, this.playingIds()) : new Set();
    for (const l of AREA.loops) {
      const v = S.byId(l.id);
      if (want.has(l.id) && !v) {
        const c = cellToWorld(PLACES[l.place]);
        S.play({ ...l, bus: 'ambience', loop: true, offset: this.rand() * 10, position: { x: c.x, y: l.y, z: c.z } });
      } else if (!want.has(l.id) && v) S.stop(v);
    }
  }
}
