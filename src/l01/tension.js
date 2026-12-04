// L01 tension (#212), on #210's clip player:
//   the dread drone (cue #2, priority 2)  dread-layer/drone-deep, with dread-layer/grain-dark joining on
//       top. Silent in a light pool; out of the light it rises with your fear and with how long you've
//       been out of the light, and the grain joins once it's past halfway. Back in the light it fades.
//   the cave-in (cue #6, priority 6)      collapse/cave-in at the stair when the entrance collapses
//       (the old noise rumble is only the fallback now).
//   deliberate silences (cue #10)         every bed (room tone, drips, the drone) ducked almost to
//       nothing for a few seconds: after the collapse, on your first steps into the culvert water, and
//       just before the pump-room reveal.

export const TENSION = {
  drone: { cue: 'dread-layer', file: 'drone-deep', bus: 'ambience', priority: 2, max: 0.85 },
  grain: { cue: 'dread-layer', file: 'grain-dark', bus: 'ambience', priority: 2, max: 0.55 },
  fearFrom: 10, fearFull: 80,       // the fear range that takes the drone from silent to full
  darkFrom: 2, darkFull: 25,        // seconds out of the light: the drone builds over about 20 s even with your torch on
  grainFrom: 0.45,                  // the grain joins past this share of the drone
  rise: 0.25, fall: 0.6,            // per second: slow to build, quicker to fade in the light
  caveIn: { cue: 'collapse', file: 'cave-in', bus: 'effects', priority: 6, volume: 1 },
  duck: { floor: 0.06, down: 0.25, up: 1.8 },   // to 6%, in 0.25 s, back over 1.8 s
  silences: { collapse: 4.5, culvert: 3.5, reveal: 5, 'reveal-hold': 6.5 },   // #290 reveal-hold: the beds stay down through the 6 s at the wheel
  revealNear: 12,                   // m from the pump room where the hush before the reveal starts
};

/** The dread level 0..1 from fear (0..100), seconds out of the light, and whether you stand in a light pool. Pure. */
export function dreadLevel({ fear = 0, darkTime = 0, inLight = false } = {}, T = TENSION) {
  if (inLight) return 0;
  const c = (v) => Math.max(0, Math.min(1, v));
  return Math.max(c((fear - T.fearFrom) / (T.fearFull - T.fearFrom)), c((darkTime - T.darkFrom) / (T.darkFull - T.darkFrom)));
}

/** Drone and grain volumes for a dread level. Pure. */
export function dreadMix(level, T = TENSION) {
  return { drone: level * T.drone.max, grain: Math.max(0, Math.min(1, (level - T.grainFrom) / (1 - T.grainFrom))) * T.grain.max };
}

export class Tension {
  /** sound: #210's SoundPlayer; rumble: the old synth rumble (the cave-in's fallback). */
  constructor({ sound, rumble = () => {} } = {}) {
    this.sound = sound; this.rumble = rumble;
    this.level = 0; this.mix = { drone: 0, grain: 0 };
    this.duckMul = 1; this.duckLeft = 0; this.duckWhy = null;
    this.done = new Set();   // silences already played (each once)
    this.boost = 0;          // #268 a tension build lifts the dread bed (0..1) on top of fear and dark time
    sound.whenReady(() => { for (const d of [TENSION.drone, TENSION.grain, TENSION.caveIn]) sound.load(d.cue, d.file); });
  }

  /** A deliberate silence: duck every bed for `secs` (each named silence plays once). */
  silence(why, secs = TENSION.silences[why] ?? 3) {
    if (this.done.has(why)) return false;
    this.done.add(why); this.duckLeft = Math.max(this.duckLeft, secs); this.duckWhy = why;
    return true;
  }

  /** The stair caves in: the cave-in at the stair, then a hush. */
  caveIn(at) {
    const v = this.sound.play({ ...TENSION.caveIn, id: 'cave-in', position: at ? { x: at.x, y: 1.6, z: at.z } : null, fallback: () => this.rumble(), synthSecs: 2.5 });
    if (!v) this.rumble();   // not loaded yet (or no sound): the old rumble
    this.silence('collapse');
    return !!v;
  }

  /** s: { fear, darkTime, inLight, down (past the stair) }. */
  update(dt, s) {
    const S = this.sound, T = TENSION;
    const target = s.down === false ? 0 : Math.max(dreadLevel(s), this.boost);   // (a build falls back on its own when you reach real light)
    this.level += Math.max(-T.fall * dt, Math.min(T.rise * dt, target - this.level));
    this.mix = dreadMix(this.level);
    // The ducks: down fast, hold, back up slowly.
    if (this.duckLeft > 0) { this.duckLeft -= dt; this.duckMul = Math.max(T.duck.floor, this.duckMul - dt / T.duck.down); }
    else { this.duckMul = Math.min(1, this.duckMul + dt / T.duck.up); if (this.duckMul >= 1) this.duckWhy = null; }
    if (!S.running) return;
    const bus = S.buses?.ambience;
    if (bus) bus.gain.value = (S.volumes.ambience ?? 1) * this.duckMul;   // every bed sits on the ambience bus
    for (const [k, d] of [['drone', T.drone], ['grain', T.grain]]) {
      let v = S.byId(`dread-${k}`);
      const want = this.mix[k];
      if (!v && want > 0.005) v = S.play({ ...d, id: `dread-${k}`, volume: 0, loop: true, offset: Math.random() * 4 });
      if (v) {
        v.gain.gain.value = want;
        if (want <= 0.001 && this.level <= 0.001) S.stop(v);
      }
    }
  }

  /** For ?audio=debug. */
  line(fear) {
    return `fear ${Math.round(fear)} · dread ${this.level.toFixed(2)} · drone ${this.mix.drone.toFixed(2)} · grain ${this.mix.grain.toFixed(2)} · beds ×${this.duckMul.toFixed(2)}${this.duckWhy ? ` (silence: ${this.duckWhy})` : ''}`;
  }
}
