// L01 ambience director (#210): what the tunnel itself sounds like, on the clip player.
//   room tone (cue #3, priority 3)  a hollow air bed across the whole level once you're down the stair
//   drips (cue #9, priority 9)      single drips at random times, placed around you; denser in the
//                                    flooded culvert and the pump room. Ambient and non-threatening:
//                                    never sent to the creature's senses (GDD 13.3).
import { cellToWorld, PLACES } from './tunnelLayout.js';

export const AMBIENCE = {
  roomTone: { cue: 'room-tone', file: 'dungeon', bus: 'ambience', priority: 3, volume: 0.7 },
  drips: {
    cue: 'drips', file: 'basement-drips', bus: 'ambience', priority: 9, volume: 0.9,
    gap: [2.5, 6.5],              // seconds between drips, most places
    denseGap: [0.6, 2.0],         // ...near the culvert and the pump room
    dense: [{ place: 'culvert', r: 16 }, { place: 'pumpRoom', r: 14 }],
    dist: [2.5, 9], height: [1.8, 3.2], slice: 0.7,
  },
};

/** Is this world position in a dense-drip area (culvert, pump room)? Pure. */
export function dripDense(pos, D = AMBIENCE.drips) {
  return D.dense.some(({ place, r }) => { const c = cellToWorld(PLACES[place]); return Math.hypot(pos.x - c.x, pos.z - c.z) <= r; });
}

export class TunnelAmbience {
  /** sound: a SoundPlayer; synth: { roomTone(dest), drip(dest) } fallbacks for files that fail to load. */
  constructor({ sound, rand = Math.random, synth = {}, gate = null }) {
    this.sound = sound; this.rand = rand; this.synth = synth; this.gate = gate;   // #273 gate: the calm-in (calmIn.js)
    this.nextDrip = 1; this.drips = 0; this.scheduled = 0; this.dense = false;
    this.dripGapScale = 1;   // #268 a tension build thins the drips out (gaps up to this many times longer)
    sound.whenReady(() => { sound.load(AMBIENCE.roomTone.cue, AMBIENCE.roomTone.file); sound.load(AMBIENCE.drips.cue, AMBIENCE.drips.file); });
  }
  /** pos: the player's position; down: past the stair (room tone on). */
  update(dt, { pos, down }) {
    const S = this.sound; if (!S.running) return;
    const R = AMBIENCE.roomTone;
    if (down && !S.byId('room-tone')) S.play({ ...R, id: 'room-tone', loop: true, offset: this.rand() * 20, fallback: this.synth.roomTone, synthSecs: Infinity });
    if (!down && S.byId('room-tone')) S.stop(S.byId('room-tone'));
    const D = AMBIENCE.drips, lerp = (a, t) => a[0] + (a[1] - a[0]) * t;
    this.dense = dripDense(pos);
    if ((this.nextDrip -= dt) > 0) return;
    this.nextDrip = lerp(this.dense ? D.denseGap : D.gap, this.rand()) * this.dripGapScale; this.scheduled++;
    if (this.gate && !this.gate.allow(this.rand)) { this.held = (this.held ?? 0) + 1; return; }   // #273 none in the first 20 s, then gradually
    const calmGain = this.gate ? this.gate.gain() : 1;
    const a = this.rand() * Math.PI * 2, d = lerp(D.dist, this.rand());
    const on = S.onsets.get(`${D.cue}/${D.file}`) ?? [], t = on.length ? on[Math.floor(this.rand() * on.length)] : this.rand() * 14;
    const v = S.play({ ...D, volume: D.volume * (0.6 + 0.4 * this.rand()) * calmGain, position: { x: pos.x + Math.cos(a) * d, y: lerp(D.height, this.rand()), z: pos.z + Math.sin(a) * d },
      offset: Math.max(0, t - 0.02), duration: D.slice, fallback: this.synth.drip, synthSecs: 0.4 });
    if (v) this.drips++;
  }
}
