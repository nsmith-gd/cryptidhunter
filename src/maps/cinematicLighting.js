import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RAMPS } from '../art/palette.js';
import { stream } from '../core/rng.js';

// Cinematic lighting pass for Pine Hollow (art #36), layered on the night baseline
// (maps/nightLighting.js), the atmosphere (maps/atmosphere.js) and the palette grades.
//
//   Key   — the moon: higher-resolution, softer shadow map; flashlight shadow sharpened.
//   Fill  — a dim, cool bounce light from the opposite side (no shadows) so the shadowed fronts
//           of trunks and rocks keep some form instead of going flat black.
//   Rim   — a moonlit fresnel edge on every lit surface, strongest when you look toward the
//           moon: silhouettes of pines, logs and the cryptid pick up a thin cold outline.
//   Shafts— moonbeams slanting through canopy gaps over clearings, trails and the creek, plus a
//           warm beam spilling out of the cabin window and a glow cone under the lookout lamp.
//           Pixel art: alpha is stepped and Bayer-dithered per render pixel, no smooth gradients.
//           Faint dust motes drift inside the beams.
//
// Everything is cheap: one fill light, a few shader instructions per pixel for the rim, and the
// shafts are a handful of crossed-plane cards (a few dozen triangles each).
// ?nocine turns the pass off for comparison.

export const CINE = {
  shadowMap: 2048,           // moon shadow resolution (was 1024)
  flashlightShadowMap: 1024, // was 512
  fillColor: RAMPS.night[4], fillIntensity: 0.22,
  rimColor: RAMPS.night[5], rimStrength: 0.22, rimPower: 5.0,
  shaftColor: RAMPS.night[6], shaftStrength: 0.34,
  warmShaftColor: RAMPS.warm[4], warmShaftStrength: 0.38,
};

export class CinematicLighting {
  constructor({ scene, camera, renderer, night, flashlight, map, rand = stream('cinematicLighting') }) {
    this.scene = scene;
    this.camera = camera;
    this.night = night;
    this.time = 0;
    this.moonDir = night ? night.moonDir.clone() : new THREE.Vector3(0.25, 0.42, -1).normalize();
    this.group = new THREE.Group();
    this.group.name = 'cinematic-lighting';
    scene.add(this.group);

    // --- Key: shadow quality -------------------------------------------------------------
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (night) {
      const s = night.moon.shadow;
      s.mapSize.set(CINE.shadowMap, CINE.shadowMap);
      s.map?.dispose(); s.map = null;          // re-allocate at the new size
      s.radius = 2;
      s.needsUpdate = true;
    }
    if (flashlight?.light?.shadow) {
      const fs = flashlight.light.shadow;
      fs.mapSize.set(CINE.flashlightShadowMap, CINE.flashlightShadowMap);
      fs.map?.dispose(); fs.map = null;
    }

    // --- Fill: cool bounce from the side opposite the moon ---------------------------------
    this.fill = new THREE.DirectionalLight(CINE.fillColor, CINE.fillIntensity);
    this.fill.castShadow = false;
    this.fill.name = 'cine-fill';
    const opp = new THREE.Vector3(-this.moonDir.x, 0.6, -this.moonDir.z).normalize();
    this.fill.position.copy(opp.multiplyScalar(100));
    this.fill.target.position.set(0, 0, 0);
    this.group.add(this.fill, this.fill.target);

    // --- Rim: patch every lit material in the scene --------------------------------------
    this.rimUniforms = {
      uRimColor: { value: new THREE.Color(CINE.rimColor).multiplyScalar(CINE.rimStrength) },
      uRimPower: { value: CINE.rimPower },
      uMoonView: { value: new THREE.Vector3() },
      uUpView: { value: new THREE.Vector3(0, 1, 0) },
    };
    this.patched = new WeakSet();
    this.patchScene();

    // --- Shafts ----------------------------------------------------------------------------
    this.shaftMats = [];
    if (map?.landmarks) this.buildShafts(map, rand);
  }

  patchScene() {
    this.scene.traverse((o) => {
      for (const m of [].concat(o.material ?? [])) this.patchMaterial(m);
    });
  }

  patchMaterial(m) {
    if (!m || this.patched.has(m)) return;
    if (!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) return;
    this.patched.add(m);
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey?.bind(m);
    const U = this.rimUniforms;
    m.onBeforeCompile = (shader, renderer) => {
      prev?.call(m, shader, renderer);
      Object.assign(shader.uniforms, U);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform vec3 uRimColor; uniform float uRimPower; uniform vec3 uMoonView; uniform vec3 uUpView;`)
        .replace('#include <opaque_fragment>', `{
          vec3 toCam = normalize(vViewPosition);
          float edge = pow(1.0 - clamp(abs(dot(normal, toCam)), 0.0, 1.0), uRimPower);
          float facing = clamp(dot(-toCam, uMoonView), 0.0, 1.0);   // looking toward the moon
          float notGround = 1.0 - smoothstep(0.35, 0.8, dot(normal, uUpView)); // edges, never the ground or tops
          outgoingLight += uRimColor * edge * notGround * facing * facing * facing * (0.15 + 0.85 * diffuseColor.rgb);
        }
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}|cineRim`;
    m.needsUpdate = true;
  }

  buildShafts(map, rand) {
    const L = map.landmarks;
    const shaftMat = (color, strength) => {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
        uniforms: {
          uColor: { value: new THREE.Color(color) }, uStrength: { value: strength }, uTime: { value: 0 },
          uFogDensity: { value: this.scene.fog?.density ?? 0.02 },
        },
        vertexShader: `
          varying vec2 vUv; varying vec3 vWorld; varying vec3 vNormalW;
          void main() {
            vUv = uv;
            vec4 w = modelMatrix * vec4(position, 1.0);
            vWorld = w.xyz;
            vNormalW = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: `
          uniform vec3 uColor; uniform float uStrength; uniform float uTime; uniform float uFogDensity;
          varying vec2 vUv; varying vec3 vWorld; varying vec3 vNormalW;
          float bayer(vec2 p) {
            int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0));
            int i = x + y * 4;
            int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
            return float(m[i]) / 16.0;
          }
          void main() {
            vec3 toCam = cameraPosition - vWorld; float dist = length(toCam); toCam /= dist;
            float across = 1.0 - abs(vUv.x * 2.0 - 1.0);            // soft beam edges
            float along = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.55, vUv.y); // fades at the top and where it lands
            float face = abs(dot(vNormalW, toCam));                // planes seen edge-on fade out
            float near = smoothstep(1.5, 7.0, dist);                // don't show the card when you're inside it
            float haze = exp(-uFogDensity * dist * 0.6);            // distant beams sink into the haze
            float flick = 0.9 + 0.1 * sin(uTime * 0.7 + vWorld.x * 0.3 + vWorld.z * 0.2); // slow shimmer of the air
            float a = across * across * along * face * near * haze * flick * uStrength;
            // Pixel art: three stepped levels, ordered-dithered between them per render pixel.
            float lv = a * 3.0 / max(uStrength, 1e-3);
            float q = floor(lv + bayer(gl_FragCoord.xy));
            q = clamp(q, 0.0, 3.0) / 3.0 * uStrength;
            if (q <= 0.0) discard;
            gl_FragColor = vec4(uColor * q, 1.0);
          }`,
      });
      this.shaftMats.push(mat);
      return mat;
    };
    const moonMat = shaftMat(CINE.shaftColor, CINE.shaftStrength);
    const warmMat = shaftMat(CINE.warmShaftColor, CINE.warmShaftStrength);

    // Three planes crossed about the beam axis read as a volume from any side.
    const beamGeo = (width, length) => {
      const geos = [];
      for (let k = 0; k < 3; k++) {
        const g = new THREE.PlaneGeometry(width, length, 1, 1);
        g.translate(0, length / 2, 0);          // v=0 at the base (ground), v=1 at the top
        g.rotateY((k / 3) * Math.PI);
        geos.push(g);
      }
      return geos;
    };
    // All beams of one material are baked into a single mesh (one draw call each).
    const pending = new Map();
    const addBeam = (mat, base, dir, width, length) => {
      const m4 = new THREE.Matrix4().compose(base, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), new THREE.Vector3(1, 1, 1));
      if (!pending.has(mat)) pending.set(mat, []);
      for (const g of beamGeo(width, length)) pending.get(mat).push(g.applyMatrix4(m4));
    };
    const flushBeams = () => {
      for (const [mat, geos] of pending) {
        const m = new THREE.Mesh(mergeGeometries(geos), mat);
        m.frustumCulled = false;
        m.renderOrder = 3;
        m.name = 'cine-shafts';
        this.group.add(m);
      }
    };

    // Moonbeams: ground points in open sky (clearings, trail bends, creek), each beam rising
    // toward the moon through the canopy gap above it.
    const up = this.moonDir.clone().normalize();
    const spots = [];
    const ring = (c, r, n) => { for (let i = 0; i < n; i++) { const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * r; spots.push([c.x + Math.cos(a) * d, c.z + Math.sin(a) * d]); } };
    for (const key of ['trailhead', 'cabin', 'campsite', 'boulders', 'lookout', 'hollow', 'footbridge', 'fork']) if (L[key]) ring(L[key], 9, key === 'fork' ? 2 : 4);
    for (const t of map.trails ?? []) for (let i = 1; i < t.length - 1; i += 2) spots.push([t[i].x + (rand() - 0.5) * 3, t[i].z + (rand() - 0.5) * 3]);
    for (const [x, z] of spots) {
      const canopy = 13 + rand() * 6;                         // where the beam enters through the crowns
      const length = canopy / Math.max(0.25, up.y);
      addBeam(moonMat, new THREE.Vector3(x, 0, z), up, 0.9 + rand() * 2.2, length);
    }

    // Warm beam out of the cabin window (south wall), angled slightly down onto the clearing.
    if (L.cabin) {
      const base = new THREE.Vector3(L.cabin.x, 0.05, L.cabin.z + 3 + 5.5);
      const dir = new THREE.Vector3(0, 0.27, -1).normalize();   // from the ground back up to the window
      addBeam(warmMat, base, dir, 1.6, 6.2);
    }
    // Glow cone under the lookout lamp.
    // A short warm spill just under the cab window; the legs stay a dark silhouette for navigation.
    if (L.lookout) addBeam(warmMat, new THREE.Vector3(L.lookout.x, 13.6, L.lookout.z + 4.1), new THREE.Vector3(0, 1, -0.4).normalize(), 2.8, 4.4);

    flushBeams();

    // Dust motes drifting in the beams (tiny lit pixels).
    const n = 260, pos = new Float32Array(n * 3);
    this.motes = [];
    for (let i = 0; i < n; i++) {
      const [x, z] = spots[Math.floor(rand() * spots.length)] ?? [0, 0];
      const h = 0.4 + rand() * 5;
      const p = [x + up.x / up.y * h + (rand() - 0.5) * 1.2, h, z + up.z / up.y * h + (rand() - 0.5) * 1.2];
      this.motes.push([...p, rand() * 6.28]);
      pos.set(p, i * 3);
    }
    const mg = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.moteGeo = mg;
    const motes = new THREE.Points(mg, new THREE.PointsMaterial({
      color: CINE.shaftColor, size: 1, sizeAttenuation: false, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    motes.frustumCulled = false;
    motes.name = 'cine-motes';
    this.group.add(motes);
  }

  update(dt) {
    this.time += dt;
    // Materials created after start-up (clues, cryptid parts, gear) get the rim too.
    if ((this.repatchIn = (this.repatchIn ?? 2) - dt) <= 0) { this.repatchIn = 2; this.patchScene(); }
    // Rim: moon direction in view space (the camera moves every frame).
    this.camera.updateMatrixWorld();
    this.rimUniforms.uMoonView.value.copy(this.moonDir).transformDirection(this.camera.matrixWorldInverse);
    this.rimUniforms.uUpView.value.set(0, 1, 0).transformDirection(this.camera.matrixWorldInverse);
    for (const m of this.shaftMats) { m.uniforms.uTime.value = this.time; if (this.scene.fog?.density) m.uniforms.uFogDensity.value = this.scene.fog.density; }
    if (this.moteGeo) {
      const a = this.moteGeo.attributes.position;
      for (let i = 0; i < this.motes.length; i++) {
        const [x, y, z, ph] = this.motes[i];
        a.setXYZ(i, x + Math.sin(this.time * 0.13 + ph) * 0.35, y + Math.sin(this.time * 0.09 + ph * 2) * 0.25, z + Math.cos(this.time * 0.11 + ph) * 0.35);
      }
      a.needsUpdate = true;
    }
  }
}

// #426 Dusk into night, keyed to the trip clock. The light runs on a 0-1 light phase (0 at the trip's start time, 1 at
// its end), not on clock times, so whatever start and end the gameplay track sets, the trip opens in early dusk (a low
// warm sun, long shadows) and falls steadily into real night, deepest by its last third. phaseU() maps the phase onto
// the day grade's axis (DaylightCycle keys: 0.7 golden hour, 0.88 sunset, 1 last light, 2 night, 2.5 deep night).
// #438 The sunset lingers (director: dusk looks great and should last longer). On the 5:30-9:40 PM trip: golden hour
// to about 7:15, sunset light to last light at 7:45, night by 8:15 (the last third), deepest by about 8:55.
export const DUSK_NIGHT = {
  sunset: 0.42,      // the sunset light (u 0.88) by this phase: the golden hour fills the first 42% of the trip
  lastLight: 0.54,   // the sun is gone (the ember band on the horizon) by this phase
  nightBy: 0.66,     // night (deep sky, blue-grey haze closing in, past a few metres you see by the torch)
  deepBy: 0.82,      // and deepest from here on
  dayLead: 120,      // minutes before the trip's start that the gym's afternoon look spots ease back to day
};
/** The trip's light phase: 0 at C.startMin, 1 at C.endMin (clamped). Pure. */
export function lightPhase(mins, C) {
  return Math.max(0, Math.min(1, (mins - C.startMin) / Math.max(1, C.endMin - C.startMin)));
}
/** The grade axis u for a time of day on a trip clock C: 0.7 at the start, 0.88 at sunset, 1 at last light, 2 at
 *  nightBy, 2.5 from deepBy. Before the trip (look spots held at an afternoon time) u eases back down to 0. Pure. */
export function phaseU(mins, C) {
  const D = DUSK_NIGHT;
  if (mins < C.startMin) return 0.7 * Math.max(0, 1 - (C.startMin - mins) / D.dayLead);
  const p = lightPhase(mins, C);
  if (p < D.sunset) return 0.7 + 0.18 * p / D.sunset;
  if (p < D.lastLight) return 0.88 + 0.12 * (p - D.sunset) / (D.lastLight - D.sunset);
  if (p < D.nightBy) return 1 + (p - D.lastLight) / (D.nightBy - D.lastLight);
  return 2 + 0.5 * Math.min(1, (p - D.nightBy) / (D.deepBy - D.nightBy));
}

// #438 The sun's own path, separate from the grade, on the same light phase: it sinks a little in the first half hour,
// then barely moves through the golden hour (about half a degree per real minute on the 20-minute trip, 18:00-19:30),
// then sets. The moon takes over only while the key light is dimmed almost to nothing, so the shadows never swing.
//   el / az: [phase, degrees] knots (az: compass-like, 0 = +z, -90 = -x; the sun is in the west-north-west)
// #453 Compressed (director: the light still shifts too fast): the sun starts already low (7.5 degrees) and sinks along a
// small, nearly straight arc (about 5 degrees in all) to 2.5 degrees by the time the key light starts to dim. On the paced
// clock (#441) sunOnClock runs that arc evenly in real seconds after the opening hold, so the shadows turn at about 0.7
// degrees per real minute; the evening's change is carried by colour, intensity and haze, not shadow angle.
export const SUN_PATH = {
  el: [[0, 7.5], [0.56, 2.5], [0.6, 2.1]],
  az: [[0, -115], [0.56, -117], [0.6, -117.15]],
  // #453 #438's sun height on the clock, kept only for the light it put on open ground (the key's gain follows it), so
  // the evening dims as before (and #441's pace, baked on that light, still holds) while the shadows hold their angle
  lightEl: [[0, 17.4], [0.12, 12], [0.48, 8.5], [0.56, 1], [0.6, -1]],
  handover: 0.6,          // the phase the key light swaps from the sun to the moon
  dim: [0.56, 0.64, 0.04], // the key light dips to 4% over [from, to], lowest at the handover
  // #462 ...and the moon comes up from that dip slowly, over the night's own darkening (to this phase), so the frame only ever
  // darkens: rising back to full by 0.64 brightened the woods again for a few minutes after the handover (a visible block)
  moonRise: 0.8,
};
/** Monotone cubic through [x, y] knots (no overshoot, so the sun never bobs back up). Pure. */
export function smoothKnots(K, x) {
  if (x <= K[0][0]) return K[0][1];
  if (x >= K.at(-1)[0]) return K.at(-1)[1];
  const n = K.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((K[i + 1][1] - K[i][1]) / (K[i + 1][0] - K[i][0]));
  m.push(d[0]); for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : 3 * (d[i - 1] + d[i]) / ((2 * d[i] + d[i - 1]) / d[i - 1] + (d[i] + 2 * d[i - 1]) / d[i])); m.push(d.at(-1));
  let i = 0; while (x > K[i + 1][0]) i++;
  const h = K[i + 1][0] - K[i][0], t = (x - K[i][0]) / h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * K[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * K[i + 1][1] + (t3 - t2) * h * m[i + 1];
}
/** #453 The real seconds into a paced trip (C.pace: [[real s, trip min], ...], #441) at which its clock reads `mins`;
 *  without a pace the clock runs evenly. Pure (the inverse of the hunt's clock). */
export function paceSeconds(mins, C) {
  const P = C.pace ?? [[0, 0], [C.seconds, C.endMin - C.startMin]], m = Math.max(0, Math.min(C.endMin - C.startMin, mins - C.startMin));
  let i = 0; while (i < P.length - 2 && m > P[i + 1][1]) i++;
  const [s0, m0] = P[i], [s1, m1] = P[i + 1];
  return s0 + (s1 - s0) * (m - m0) / Math.max(1e-9, m1 - m0);
}
/** #453 The sun on a paced trip clock: its arc runs evenly in real trip seconds up to the point the key light starts to
 *  dim (so however the clock's pace speeds and slows, the shadows turn at one slow, steady rate); the dim and the
 *  handover to the moon stay on the light phase with the grade. Null before the trip. Pure. */
export function sunOnClock(mins, C) {
  if (mins < C.startMin) return null;
  const p = lightPhase(mins, C), d0 = SUN_PATH.dim[0];
  if (p >= d0) return sunAt(p);
  // the pace's opening hold (#441: its first knot covers under 2 trip minutes; dusk held still, the shadows with it)
  const hold = C.pace && C.pace[1][1] < 2 ? C.pace[1][0] : 0;
  const e0 = paceSeconds(C.startMin + d0 * (C.endMin - C.startMin), C) - hold;
  return sunAt(p, d0 * Math.max(0, paceSeconds(mins, C) - hold) / e0);
}
/** The sun at a phase (arc: #453 where along its el/az path, the phase by default): { el, az } in degrees, dir (unit [x, y, z] toward the sun), dim (key light multiplier), and
 *  sun (false once the moon has the key). Before the trip's start returns null (the day grade's own sun). Pure. */
export function sunAt(p, arc = p) {
  const P = SUN_PATH, [d0, d1, dk] = P.dim;
  const d2 = Math.max(d1, P.moonRise ?? d1);   // #462
  const dim = p <= d0 || p >= d2 ? 1 : (() => { const h = P.handover, t = p < h ? (p - d0) / (h - d0) : (d2 - p) / (d2 - h), s = 1 - t; return dk + (1 - dk) * s * s; })();
  if (p >= P.handover) return { el: null, az: null, dir: null, dim, sun: false };
  const el = smoothKnots(P.el, arc), az = smoothKnots(P.az, arc), e = Math.max(0.5, el) * Math.PI / 180, a = az * Math.PI / 180;
  // #453 gain: the key's intensity times this puts #438's light on level ground from the lower, steadier sun
  const gain = Math.sin(Math.max(0.5, smoothKnots(P.lightEl, p)) * Math.PI / 180) / Math.sin(e);
  return { el, az, dir: [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], dim, gain, sun: true };
}
