import * as THREE from 'three';
import { timeOfDayConfig } from './atmosphere.js';

// Daylight trip (#129, Oro-Medonte): the outdoor lighting rig (maps/nightLighting.js) starts on an
// afternoon grade and eases through the palette's dusk grade to night as the trip clock runs out.
// After the deadline it keeps darkening for a few minutes into full night: the way back gets hard
// to read, which is the point (GDD L02: "darkness, terrain, thirst").
//   progress 0 -> 0.7   afternoon, the sun slowly lowering and warming
//   0.7 -> 1.0          dusk (warm low sun, violet shadow)
//   1.0 -> 1.0 + after  night falls
/** #342 how far (radians) the sun moves before its shadow is re-aimed. */
export const DAYLIGHT_SHADOW_STEP = 0.008;

export class DaylightCycle {
  /** grades: optional { dusk, night } configs for this map (#368 Oro-Medonte's own bible grades); the forest's otherwise. */
  constructor({ night, hemi, scene, day, after = 180, grades = null }) {
    this.night = night; this.hemi = hemi; this.scene = scene; this.after = after;
    const dusk = grades?.dusk ?? timeOfDayConfig('forest', 'dusk'), late = grades?.night ?? timeOfDayConfig('forest', 'night');
    this.stops = [
      [0, day], [0.7, { ...day, ...dusk, fogDensity: grades?.dusk ? dusk.fogDensity : 0.016 }], [1, dusk],
      [1 + after / 1e9, late],   // placeholder: replaced per-update by `afterFrac`
    ];
    this.night3 = late;
    this.c = { a: new THREE.Color(), b: new THREE.Color() };
    this.progress = 0;
  }

  /** elapsed / limit (0..1 and beyond), and seconds since the limit when past it. */
  update(progress, pastSeconds = 0) {
    this.progress = progress;
    let a, b, k;
    if (progress < 0.7) { a = this.stops[0][1]; b = this.stops[1][1]; k = progress / 0.7; }
    else if (progress < 1) { a = this.stops[1][1]; b = this.stops[2][1]; k = (progress - 0.7) / 0.3; }
    else { a = this.stops[2][1]; b = this.night3; k = Math.min(1, pastSeconds / this.after); }
    this.apply(a, b, k);
  }

  apply(A, B, k) {
    const col = (x, y) => this.c.a.set(x).lerp(this.c.b.set(y), k);
    const num = (x, y) => x + (y - x) * k;
    const n = this.night, moon = n.moon;
    this.hemi.color.copy(col(A.ambientSky, B.ambientSky));
    this.hemi.groundColor.copy(col(A.ambientGround, B.ambientGround));
    this.hemi.intensity = num(A.ambientIntensity, B.ambientIntensity);
    moon.color.copy(col(A.moonColor, B.moonColor));
    moon.intensity = num(A.moonIntensity, B.moonIntensity);
    const da = new THREE.Vector3(...A.moonDir).normalize(), db = new THREE.Vector3(...B.moonDir).normalize();
    n.moonDir.copy(da.lerp(db, k).normalize());
    if (this.scene.fog) { this.scene.fog.color.copy(col(A.fogColor, B.fogColor)); this.scene.fog.density = num(A.fogDensity, B.fogDensity); }
    this.scene.background?.copy?.(this.scene.fog.color);
    const u = n.sky.children[0]?.material?.uniforms;
    if (u) { u.horizon.value.copy(col(A.skyHorizon, B.skyHorizon)); u.zenith.value.copy(col(A.skyZenith, B.skyZenith)); u.glow.value.copy(col(A.moonGlow, B.moonGlow)); }
    const stars = n.sky.children[1];
    if (stars) stars.material.opacity = (n.cfg?.starOpacity ?? 0.7) * Math.min(1, Math.max(0, (this.progress - 0.95) * 4));
    // #342 Re-aim the sun's shadow only once the sun has really moved (about half a degree): forcing it every frame
    // re-rendered the whole forest's shadow map every frame, a full extra scene pass on the daylight map.
    if (!this.aimedDir || this.aimedDir.angleTo(n.moonDir) > DAYLIGHT_SHADOW_STEP) { (this.aimedDir ??= new THREE.Vector3()).copy(n.moonDir); n.shadowAge = 99; }
  }
}

// #421 A trip clock with a sunset (Oro-Medonte: 5:30 PM -> 9:40 PM, sun down at 8:50): the light follows the clock in
// minutes rather than the share of the trip, so the evening reads right. Afternoon until 75 min before sunset, then the
// warm dusk grade down to the sunset, then night falls over what's left of the trip (fully dark at the deadline).
export const NIGHTFALL = { golden: 75, failsBefore: 20, darkAfter: 40 };   // min before sunset / min round it
/** The DaylightCycle inputs for a time of day: { progress, past } (past: seconds into its night fade). Pure. */
export function lightAt(mins, C, after = 180) {
  const sun = C.sunsetMin, gold = sun - NIGHTFALL.golden;
  if (mins < gold) return { progress: 0.7 * Math.max(0, (mins - C.startMin) / (gold - C.startMin)), past: 0 };
  if (mins < sun) return { progress: 0.7 + 0.3 * (mins - gold) / NIGHTFALL.golden, past: 0 };
  return { progress: 1, past: Math.min(after, (mins - sun) / Math.max(1, C.endMin - sun) * after) };
}
/** 0 while there's daylight, rising as the light fails (20 min before sunset) to 1 by 40 min after it. Pure. */
export function nightAt(mins, C) {
  if (C?.sunsetMin == null) return null;
  const a = C.sunsetMin - NIGHTFALL.failsBefore, b = C.sunsetMin + NIGHTFALL.darkAfter;
  return Math.max(0, Math.min(1, (mins - a) / (b - a)));
}
