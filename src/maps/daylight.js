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
    // #415 Keyed grades: [[u, grade], ...] on one axis, u = progress up to the deadline (1), then 1 + seconds past it /
    // after (2 = full night). A map with keys grades golden hour, sunset, last light and night separately.
    this.keys = grades?.keys ? grades.keys.map(([u, g]) => [u, { ...day, ...g }]) : null;
  }

  /** elapsed / limit (0..1 and beyond), and seconds since the limit when past it. */
  update(progress, pastSeconds = 0) {
    this.progress = progress;
    let a, b, k;
    if (this.keys) {
      const u = progress < 1 ? progress : 1 + Math.min(1, pastSeconds / this.after), K = this.keys;
      let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++;
      const [u0, g0] = K[i], [u1, g1] = K[i + 1];
      k = Math.min(1, Math.max(0, (u - u0) / (u1 - u0)));
      this.u = u;
      this.apply(g0, g1, k * k * (3 - 2 * k));
      return;
    }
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
    if (u) { u.horizon.value.copy(col(A.skyHorizon, B.skyHorizon)); u.zenith.value.copy(col(A.skyZenith, B.skyZenith)); u.glow.value.copy(col(A.moonGlow, B.moonGlow));
      u.band?.value.copy(col(A.skyBand ?? 0, B.skyBand ?? 0)); }
    this.skyReflect = num(A.skyReflect ?? 0, B.skyReflect ?? 0);   // #415 how much of the sky the lake shows
    const stars = n.sky.children[1];
    if (stars) stars.material.opacity = (n.cfg?.starOpacity ?? 0.7) * (this.keys ? Math.min(1, Math.max(0, ((this.u ?? 0) - 0.97) * 2)) : Math.min(1, Math.max(0, (this.progress - 0.95) * 4)));
    // #342 Re-aim the sun's shadow only once the sun has really moved (about half a degree): forcing it every frame
    // re-rendered the whole forest's shadow map every frame, a full extra scene pass on the daylight map.
    if (!this.aimedDir || this.aimedDir.angleTo(n.moonDir) > DAYLIGHT_SHADOW_STEP) { (this.aimedDir ??= new THREE.Vector3()).copy(n.moonDir); n.shadowAge = 99; }
  }
}
