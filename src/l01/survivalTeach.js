// #126 Level 1 survival teaching: the five systems the tutorial teaches (food, warmth, the pack, the torch
// and finding your way), each with a HUD readout, a threshold that fires one short contextual hint the
// first time you cross it, and a way back (food, the warm alcove / dry clothes, eating to free space,
// a spare battery / the wall lamps, the compass bearings in your notes). Pure: no DOM, no three.js.
// Pressure stays mild (GDD 1.8): no new way to die, nothing here drains health.

export const TEACH126 = {
  torch: { life: 420, spares: 1 },   // seconds of light per battery in Level 1; one spare in the kit (R)
  pack: {
    capacity: 12,                     // litres
    // Litres each thing takes in the pack. Food and water are what come and go; the gear is fixed.
    gear: { camera: 1.5, torch: 0.5, sketchbook: 0.5, pouch: 0.5, dryClothes: 2, battery: 0.2 },
    bottle: 1.0,                      // a sealed 1 L bottle (full or empty, it takes its space)
    food: { packedLunch: 1.0, trailSnack: 0.3, chocolateBar: 0.3, granolaBar: 0.3, soupFlask: 1.2, energyBar: 0.3 },
    nearlyFull: 0.85,                 // hint when the pack is this full
  },
  hints: {
    hunger: 60,                       // energy at or below: first hunger hint
    cold: 36.3,                       // core °C at or below: first cold hint
    wet: 30,                          // wetness % at or above: first wet hint
    torchFirst: 20,                   // #330 seconds the flashlight has been on: the first battery warning
    torchHalf: 0.5,                   // battery at or below: the trade-off hint (repeats the warning)
    torchQuarter: 0.25,               // #330 battery at or below: the warning again
    torchLow: 0.15,                   // battery at or below: swap hint
    lostAfter: 75,                    // seconds since you last reached a new place or saw a landmark
    lostFrom: 14,                     // ...and at least this far (m) from the nearest place you've found
  },
};

const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** Compass bearing in degrees (0 = north = -z, 90 = east = +x) of the direction (dx, dz). */
export function bearingDeg(dx, dz) {
  const d = Math.atan2(dx, -dz) * 180 / Math.PI;
  return (d + 360) % 360;
}
/** The 8-point compass word for a bearing in degrees. */
export function compassWord(deg) { return DIRS[Math.round(((deg % 360) + 360) % 360 / 45) % 8]; }

/** A short compass strip centred on the heading: "W · NW · [N] · NE · E". */
export function compassStrip(deg) {
  const i = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return [-2, -1, 0, 1, 2].map((k) => { const w = DIRS[(i + k + 8) % 8]; return k === 0 ? `[${w}]` : w; }).join(' · ');
}

/** Litres used in the pack. s: { food: {kind: n}, bottles: n, dryChanges: n, spares: n }. */
export function packLitres(s, P = TEACH126.pack) {
  const g = P.gear;
  let l = g.camera + g.torch + g.sketchbook + g.pouch;
  l += (s.dryChanges ?? 0) * g.dryClothes + (s.spares ?? 0) * g.battery + (s.bottles ?? 0) * P.bottle;
  for (const [k, n] of Object.entries(s.food ?? {})) l += (P.food[k] ?? 0.3) * Math.max(0, n);
  return Math.round(l * 100) / 100;
}
/** Whether something taking `litres` still fits. */
export function fits(s, litres, P = TEACH126.pack) { return packLitres(s, P) + litres <= P.capacity + 1e-9; }

/** Nearest place you have found to (x, z): { name, dist, word } or null. places: [{name, x, z}]. */
export function nearestPlace(places, x, z) {
  let best = null;
  for (const p of places) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (!best || d < best.dist) best = { name: p.name, dist: d, word: compassWord(bearingDeg(p.x - x, p.z - z)) };
  }
  return best;
}

/**
 * Once-only contextual hints: step(dt, s) returns the hint to show this frame (or null) and remembers
 * it. s: { energy, food (count), core, wetness, nearHeat, battery, spares, torchOn, torchOnFor (s the flashlight has been on), packRatio,
 * newPlace (true the frame you reach one), nearestFound ({dist, word, name} or null), atExit }.
 */
/** #330 The battery warning, shown three times (about 20 s of light, then at 50% and 25%). */
export const BATTERY_WARNING = 'Watch your flashlight battery: switch it off (F) in lit areas.';

export class SurvivalTeacher {
  constructor(cfg = TEACH126.hints) { this.cfg = cfg; this.shown = {}; this.sincePlace = 0; }
  once(id, text) { if (this.shown[id]) return null; this.shown[id] = true; return { id, text }; }
  step(dt, s) {
    const c = this.cfg;
    this.sincePlace = s.newPlace ? 0 : this.sincePlace + dt;
    if (s.energy <= c.hunger && !this.shown.hunger) return this.once('hunger', s.food > 0 ? 'Your stomach growls. Eat something from your pack (Z): HUNGER refills over a few seconds.' : 'Your stomach growls and your pack has no food. Look for food on the way: the junction locker, the pump room.');
    if (s.wetness >= c.wet && !this.shown.wet) return this.once('wet', 'Soaked through. Wet clothes steal your warmth: get out of the water and change into dry clothes (X).');
    if (s.core <= c.cold && !this.shown.cold) return this.once('cold', 'You\'re getting cold. Warm up by the steam main in the warm alcove, and stay out of the water.');
    if (s.torchOn && (s.torchOnFor ?? 0) >= c.torchFirst && !this.shown.torchFirst) return this.once('torchFirst', `${BATTERY_WARNING} It only drains while on.`);
    if (s.battery <= c.torchHalf && s.battery > c.torchQuarter && !this.shown.torchHalf) return this.once('torchHalf', `Flashlight battery at 50%. ${BATTERY_WARNING}`);
    if (s.battery <= c.torchQuarter && s.battery > c.torchLow && !this.shown.torchQuarter) return this.once('torchQuarter', `Flashlight battery at 25%. ${BATTERY_WARNING}`);
    if (s.battery <= c.torchLow && !this.shown.torchLow) return this.once('torchLow', s.spares > 0 ? 'Your flashlight is dimming. Swap in your spare battery (R).' : 'Your flashlight is dimming and you have no spare. Save it: walk the lamp-lit stretches with it off (F).');
    if (s.packRatio >= TEACH126.pack.nearlyFull && !this.shown.pack) return this.once('pack', 'Your pack is nearly full. Eating and drinking free up space; there is no room for much more.');
    const n = s.nearestFound;
    if (!s.atExit && n && this.sincePlace >= c.lostAfter && n.dist >= c.lostFrom && !this.shown.lost) {
      return this.once('lost', `Lost? Your compass says ${n.name} is ${Math.round(n.dist)} m ${n.word}. Your notes (Tab) keep a bearing to every place you've found; yellow arrows on the floor lead to the exit.`);
    }
    return null;
  }
}
