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
    if (this.keys) { this.updateU(progress < 1 ? progress : 1 + Math.min(1, pastSeconds / this.after)); return; }
    this.applyStops(progress, pastSeconds);
  }

  /** #415 Keyed grades on their own axis u (the map maps its clock to u; progress follows u up to 1). */
  updateU(u) {
    this.progress = Math.min(1, u);
    {
      const K = this.keys;
      let k, i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++;
      const [u0, g0] = K[i], [u1, g1] = K[i + 1];
      k = Math.min(1, Math.max(0, (u - u0) / (u1 - u0)));
      this.u = u;
      this.apply(g0, g1, k * k * (3 - 2 * k));
    }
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
    // #441 and the light and its shadows follow only those re-aims (NightLighting aims by aimDir): before, the shadow box
    // re-read the live sun every 2 s, so ground shadows crept every couple of seconds however slowly the sun moved.
    if (!this.aimedDir || this.aimedDir.angleTo(n.moonDir) > DAYLIGHT_SHADOW_STEP) {
      (this.aimedDir ??= new THREE.Vector3()).copy(n.moonDir); n.aimDir?.copy(n.moonDir); n.shadowAge = 99; this.reaims = (this.reaims ?? 0) + 1;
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

// #441 A steady evening. Each key-to-key blend is eased (smoothstep), so a grade run straight on the clock stalls at every
// key and lurches between them. steadyEvening() instead walks the grade axis so the light (sun on the ground plus sky
// fill) falls at a constant rate, in log terms (as the eye reads it), between anchor times: it still passes through each
// anchor's grade exactly at its time, but between them there are no holds and no sudden steps.
/** Sun on open ground plus sky fill for a keyed grade at u (DaylightCycle's blend, keys merged over keys[0]). Pure. */
export function gradeBrightness(keys, u) {
  let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
  const [u0, a0] = keys[i], [u1, b0] = keys[i + 1], base = keys[0][1];
  const A = { ...base, ...a0 }, B = { ...base, ...b0 };
  let k = Math.min(1, Math.max(0, (u - u0) / (u1 - u0))); k = k * k * (3 - 2 * k);
  const n = (x) => A[x] + (B[x] - A[x]) * k;
  const d = A.moonDir.map((v, j) => v + (B.moonDir[j] - v) * k), el = Math.asin(d[1] / Math.hypot(...d));
  return n('moonIntensity') * Math.max(0, Math.sin(el)) + n('ambientIntensity');
}
/** anchors [[minutes, u], ...] ascending (u ascending, the light falling) -> (minutes) => u, the log brightness linear in minutes
 *  between anchors; held at the first / last anchor's u outside them. Pure. */
export function steadyEvening(keys, anchors, step = 0.0005) {
  const segs = [];
  for (let i = 0; i + 1 < anchors.length; i++) {
    const [m0, u0] = anchors[i], [m1, u1] = anchors[i + 1], us = [], lb = [];
    let low = Infinity;
    const N = Math.max(1, Math.ceil((u1 - u0) / step));
    for (let j = 0; j <= N; j++) { const u = j === N ? u1 : u0 + (u1 - u0) * j / N; low = Math.min(low, Math.log(gradeBrightness(keys, u))); us.push(u); lb.push(low); }
    segs.push({ m0, m1, u1, us, lb, l0: lb[0], l1: lb[lb.length - 1] });
  }
  return (mins) => {
    if (mins <= anchors[0][0]) return anchors[0][1];
    const g = segs.find((x) => mins <= x.m1);
    if (!g) return anchors[anchors.length - 1][1];
    if (mins === g.m1) return g.u1;   // exactly on an anchor's grade at its time
    const target = g.l0 + (g.l1 - g.l0) * (mins - g.m0) / (g.m1 - g.m0);
    let lo = 0, hi = g.lb.length - 1;   // the first u whose (running-low) brightness is down to the target
    while (lo < hi) { const mid = (lo + hi) >> 1; if (g.lb[mid] > target) lo = mid + 1; else hi = mid; }
    if (lo > 0 && g.lb[lo - 1] !== g.lb[lo]) { const t = (g.lb[lo - 1] - target) / (g.lb[lo - 1] - g.lb[lo]); return g.us[lo - 1] + (g.us[lo] - g.us[lo - 1]) * t; }
    return g.us[lo];
  };
}
