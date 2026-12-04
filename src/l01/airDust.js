// #298 Air dust: the tunnel's own dust, hanging in the air where a light falls through it (the work-lamp pools,
// the storm-drain shafts). It is part of the place, not of your torch: it is anchored in the world, lit by the
// lamp it hangs under, and looks exactly the same whether your torch is on or off. No cluster at the lens.
// Faint on purpose: 1 render pixel, banded brightness, a slow drift and settle with a gentle twinkle.
// buildAirDust({ scene, sources, rand }) -> { points, update(dt), scale (0..2, the gym's "Air dust" slider) }.
// A source is { x, z, top, r, color, light? }: a column of air from the floor up to `top` (m), radius r (m),
// tinted `color`; when `light` is given its motes show only while that light is on (intensity > 0, visible).
import * as THREE from 'three';

export const AIR_DUST = {
  density: 9,      // motes per m³ of lit air at scale 1
  maxPer: 60,      // motes per source at scale 1
  size: 1,         // render px
  bright: 0.28,    // peak brightness (x the source's colour), before the bands
  drift: 0.035,    // m/s wander
  settle: 0.012,   // m/s falling
  near: 30,        // m: pools further than this from you are left still and dark (the fog has them anyway)
};

/** The lights the tunnel's air dust hangs under: every lamp and shaft in the scene (not the torch on the camera). */
export function sceneDustLights(scene) {
  const out = []; scene.updateMatrixWorld(true);
  scene.traverse((o) => { if ((o.isPointLight || o.isSpotLight) && o.intensity > 0 && !o.parent?.isCamera && !/torch|flashlight/i.test(o.name)) out.push(o); });
  return out;
}

/** Sources from lights: point lights get a pool of r under them, spot lights the radius of their cone at the floor. */
export function dustSourcesFromLights(lights, { pointR = 1.4, maxR = 2.2 } = {}) {
  const out = [], p = new THREE.Vector3(), t = new THREE.Vector3();
  for (const l of lights) {
    if (!l || !(l.isPointLight || l.isSpotLight)) continue;
    l.getWorldPosition(p);
    let x = p.x, z = p.z, r = pointR;
    if (l.isSpotLight) {
      l.target.getWorldPosition(t);
      const h = Math.max(0.5, p.y - t.y);
      r = Math.min(maxR, Math.max(0.4, Math.tan(l.angle) * h * 0.8));
      x = (p.x + t.x) / 2; z = (p.z + t.z) / 2;   // the middle of the shaft
    }
    out.push({ x, z, top: p.y, r, color: l.color.clone(), light: l });
  }
  return out;
}

const worldOn = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };

export function buildAirDust({ scene, sources = [], rand = Math.random } = {}) {
  const A = AIR_DUST;
  const per = sources.map((s) => Math.max(4, Math.min(A.maxPer, Math.round(Math.PI * s.r * s.r * s.top * A.density))));
  const n = per.reduce((a, b) => a + b * 2, 0);   // room for scale 2
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), vel = new Float32Array(n * 3);
  const src = new Int16Array(n), rank = new Float32Array(n), tw = new Float32Array(n);
  let i0 = 0;
  sources.forEach((s, k) => { for (let j = 0; j < per[k] * 2; j++, i0++) { src[i0] = k; rank[i0] = (j + rand()) / (per[k] * 2); tw[i0] = rand() * 6.28; } });
  const place = (i, anyHeight = true) => {
    const s = sources[src[i]], a = rand() * Math.PI * 2, rr = Math.sqrt(rand()) * s.r;
    pos[i * 3] = s.x + Math.cos(a) * rr; pos[i * 3 + 2] = s.z + Math.sin(a) * rr;
    pos[i * 3 + 1] = anyHeight ? 0.1 + rand() * (s.top - 0.2) : s.top - 0.1 - rand() * 0.3;
    vel[i * 3] = (rand() - 0.5) * A.drift; vel[i * 3 + 1] = -A.settle * (0.5 + rand()); vel[i * 3 + 2] = (rand() - 0.5) * A.drift;
  };
  for (let i = 0; i < n; i++) place(i);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size: A.size, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
  const points = new THREE.Points(geo, mat); points.name = 'air:dust'; points.frustumCulled = false;
  scene?.add(points);
  let t = 0, scale = 1;
  const api = {
    points, sources,
    get scale() { return scale; }, set scale(v) { scale = Math.max(0, Math.min(2, Number(v) || 0)); },
    /** Motes showing now (lit, within the scale). */
    get shown() { let c = 0; for (let i = 0; i < n; i++) if (col[i * 3] + col[i * 3 + 1] + col[i * 3 + 2] > 0) c++; return c; },
    /** eye: your position (optional): pools beyond AIR_DUST.near stay still and dark. Nothing here reads the torch. */
    update(dt, eye = null) {
      t += dt;
      const on = sources.map((s) => (!s.light || (s.light.intensity > 0 && worldOn(s.light))) && (!eye || Math.hypot(s.x - eye.x, s.z - eye.z) < A.near + s.r));
      for (let i = 0; i < n; i++) {
        const s = sources[src[i]];
        if (!on[src[i]]) { col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; continue; }
        pos[i * 3] += (vel[i * 3] + Math.sin(t * 0.5 + tw[i]) * 0.008) * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += (vel[i * 3 + 2] + Math.cos(t * 0.45 + tw[i]) * 0.008) * dt;
        const dx = pos[i * 3] - s.x, dz = pos[i * 3 + 2] - s.z, rr = Math.hypot(dx, dz) / s.r;
        if (pos[i * 3 + 1] < 0.05 || rr > 1) place(i, false);
        if (rank[i] >= scale / 2) { col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; continue; }
        // Brightest on the column's axis and up towards the light, banded like the lamp pools themselves.
        const k = (1 - Math.min(1, Math.hypot(dx, dz) / s.r)) * (0.45 + 0.55 * pos[i * 3 + 1] / s.top) * (0.6 + 0.4 * Math.sin(t * 1.3 + tw[i] * 3));
        const b = A.bright * (k > 0.55 ? 1 : k > 0.3 ? 0.55 : k > 0.1 ? 0.25 : 0);
        col[i * 3] = s.color.r * b; col[i * 3 + 1] = s.color.g * b; col[i * 3 + 2] = s.color.b * b;
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    },
  };
  return api;
}
