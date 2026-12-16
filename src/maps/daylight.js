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
/** #457 ...but a slowly moving sun is followed in tiny steps instead (any movement, re-aimed at most every `every` updates:
 *  15 sim steps = 0.25 s, one extra shadow pass in 15 frames at most), so the shadows creep with it rather than jumping half a degree every few seconds. */
export const DAYLIGHT_SHADOW_CREEP = { every: 2, min: 2e-6 };   // #462 every other update (30 a second): the shadows move with the sun, never in steps
/** #453 on a keyed evening (Oro-Medonte's sun path) a big move of the sun (a scrub, the sun-to-moon handover) is walked
 *  over in steps this size (0.1 degree), one a frame, so the shadows never pop. */
export const SUN_SHADOW_STEP = 0.0017;
/** #453 the light's low-pass: every key, sky, fog and ambient value follows the clock through this time constant (real
 *  seconds), so a kink in the grade's keys or a clock step never shows as a jump. A jump bigger than SNAP_U on the grade
 *  axis (a teleport, a look spot, a scrub) is taken at once. */
export const LIGHT_EASE = { tau: 4, snapU: 0.25 };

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
    if (this.keys) { this.updateU(progress < 1 ? progress : 1 + Math.min(1, pastSeconds / this.after)); return; }
    this.applyStops(progress, pastSeconds);
  }

  /** #415 Keyed grades on their own axis u (the map maps its clock to u; progress follows u up to 1).
   *  #438 sun: the map's eased sun ({ dir, dim, sun }) overrides the keys' direction and dims the key light. */
  updateU(u, sun = null, dt = null) {
    // #453 the low-pass: u (all the grade's colours, intensities and fog come from it) and the sun's direction and dim
    // ease toward the clock's values; with no dt (tests, look spots) they are taken as they are
    // #469 snap only when the clock itself jumped (a scrub, a teleport, a look spot), never because the eased light fell
    // behind a fast-running clock (the gym's clock speed): that catch-up was a visible jump
    const fresh = !this.ease, ez = this.ease ??= { u, dir: null, dim: sun?.dim ?? 1, gain: sun?.gain ?? 1 };
    const jumped = this.lastU != null && Math.abs(u - this.lastU) > LIGHT_EASE.snapU;
    this.lastU = u;
    const a = fresh || dt == null || jumped ? 1 : 1 - Math.exp(-dt / LIGHT_EASE.tau);
    this.snapped = a === 1;
    ez.u += (u - ez.u) * a;
    ez.dim += ((sun?.dim ?? 1) - ez.dim) * a;
    ez.gain += ((sun?.gain ?? 1) - ez.gain) * a;
    // #469 the key light's direction always eases toward its target: the sun's own path, or once the moon has the key
    // (the sun-to-moon handover) the grade's moon direction, so the handover swings the light round instead of a jump
    const want = sun?.dir ? new THREE.Vector3(...sun.dir).normalize() : (sun ? this.keyDir(ez.u) : null);
    if (!want) ez.dir = null;
    else if (!ez.dir || a === 1) ez.dir = want;
    else ez.dir.lerp(want, a).normalize();
    if (sun) sun = { ...sun, dim: ez.dim, gain: ez.gain, dir: ez.dir ? ez.dir.toArray() : null };
    u = ez.u;
    this.progress = Math.min(1, u); this.sun = sun;
    {
      const K = this.keys;
      let k, i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++;
      const [u0, g0] = K[i], [u1, g1] = K[i + 1];
      k = Math.min(1, Math.max(0, (u - u0) / (u1 - u0)));
      this.u = u;
      // #462 straight through each key segment (was a smoothstep per segment: the light sat still at every key, then rushed
      // through the middle, which read as blocks of change). The low-pass (LIGHT_EASE) rounds the corners at the keys.
      this.apply(g0, g1, k);
    }
  }

  /** #453 take the clock's light at once on the next update (a teleport, a look spot): no easing in from the old one. */
  snap() { this.ease = null; this.lastU = null; }

  /** #469 The keys' own key-light direction at u (the moon's, after the sun has handed over). */
  keyDir(u) {
    const K = this.keys; let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++;
    const [u0, g0] = K[i], [u1, g1] = K[i + 1], k = Math.min(1, Math.max(0, (u - u0) / (u1 - u0))), e = k * k * (3 - 2 * k);
    return new THREE.Vector3(...g0.moonDir).normalize().lerp(new THREE.Vector3(...g1.moonDir).normalize(), e).normalize();
  }

  applyStops(progress, pastSeconds) {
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
    const sun = this.keys ? this.sun : null;   // #438 the sun's own eased path, and the dip at the sun-to-moon handover
    if (sun?.dir) n.moonDir.set(...sun.dir).normalize();
    if (sun) moon.intensity *= sun.dim * (sun.gain ?? 1);   // #453 gain: the light on the ground carried by intensity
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
    // #438 ...and the light itself is aimed at that stepped direction (night.aimDir), so the 2 s shadow-box refresh
    // can't drag the shadows along with the live sun: they hold still, then step, instead of crawling.
    // #457 a creep: any small move is followed at most every CREEP.every updates. #453 a big move on a keyed evening (a
    // scrub, the sun-to-moon handover) is walked over in SUN_SHADOW_STEP-sized steps, one a frame, so the shadows never
    // pop; a snapped light (a teleport or look spot) is aimed at once.
    this.sinceAim = (this.sinceAim ?? 0) + 1;
    const off = this.aimedDir ? this.aimedDir.angleTo(n.moonDir) : Infinity, big = off > DAYLIGHT_SHADOW_STEP;
    if (big && this.keys && this.aimedDir && !this.snapped) this.blending = true;
    if (this.blending && (off <= 2 * SUN_SHADOW_STEP || this.snapped)) this.blending = false;
    if (this.blending || big || (off > DAYLIGHT_SHADOW_CREEP.min && this.sinceAim >= DAYLIGHT_SHADOW_CREEP.every)) {
      this.sinceAim = 0; this.lastAimStep = off;
      if (this.blending) this.aimedDir.lerp(n.moonDir, Math.min(1, 2 * SUN_SHADOW_STEP / off)).normalize();
      else (this.aimedDir ??= new THREE.Vector3()).copy(n.moonDir);
      (n.aimDir ??= new THREE.Vector3()).copy(this.aimedDir); n.shadowAge = 99;
      this.reaims = (this.reaims ?? 0) + 1;
    }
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
/** 0 while there's daylight, rising as the light fails (20 min before sunset, or C.failsMin) to 1 by 40 min after it (or C.darkMin). Pure. */
export function nightAt(mins, C) {
  if (C?.sunsetMin == null) return null;
  // #432 a trip can set the minutes its light starts to fail and is gone (failsMin, darkMin) to match its grade
  const a = C.failsMin ?? C.sunsetMin - NIGHTFALL.failsBefore, b = C.darkMin ?? C.sunsetMin + NIGHTFALL.darkAfter;
  return Math.max(0, Math.min(1, (mins - a) / (b - a)));
}
