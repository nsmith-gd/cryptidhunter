import * as THREE from 'three';
import { hazeVolume } from '../art/bandedLights.js';

// #368 A farm yard light at the feeding meadow's south edge (Oro-Medonte is farm country): a wooden pole with a
// sodium head, the night's one warm practical. Look bible: warm practicals against cold light, light volumes
// additive. Its spot puts a sodium pool on the hillside the gouger feeds on, so a night reveal happens inside a
// focal pool (#f0b040 centre -> #c89a20 -> #8a6010 in 4 hard rings, an additive decal draped on the ground) with a
// faint banded cone (#c89a20 -> #8a6010, 0.18 at the head fading to 0) instead of in flat moonlight.
// By day the head is dark and the pool and cone are hidden (setNight drives them from the daylight cycle).

const RINGS = ['#f0b040', '#c89a20', '#8a6010', '#4a3410'];   // centre to edge, the last a faint outer ring

/** Ring decal draped over the terrain: rings of additive sodium colour, strongest at the centre. */
function poolDecal(heightAt, x, z, radius) {
  const seg = 64, pos = [], col = [], idx = [];
  for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
    const u = (i / seg) * 2 - 1, v = (j / seg) * 2 - 1, px = x + u * radius, pz = z + v * radius;
    pos.push(px, heightAt(px, pz) + 0.06, pz);
    const d = Math.hypot(u, v), ring = Math.min(RINGS.length, Math.floor(d * RINGS.length));
    const c = ring >= RINGS.length ? new THREE.Color(0) : new THREE.Color(RINGS[ring]).multiplyScalar([0.2, 0.15, 0.1, 0.05][ring]);
    col.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  // flat vertex colours: each quad takes one ring (no smooth gradient between rings)
  const flat = geo.toNonIndexed(), c = flat.attributes.color;
  for (let t = 0; t < c.count; t += 3) for (let k = 1; k < 3; k++) c.setXYZ(t + k, c.getX(t), c.getY(t), c.getZ(t));
  const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.name = 'yard-light-pool'; m.renderOrder = 2;
  return m;
}

/** Adds the yard light at (x, z), its head leaning toward `toward`. Returns { group, light, setNight(k) }. */
const CONE_EXPOSURE = 0.08;   // #374 the game's grade darkens a dusk frame well below the bare exposure 1: matched by eye in the reveal
export function addYardLight(scene, colliders, heightAt, { x, z, toward, height = 5.2, radius = 4 }) {
  const g = new THREE.Group(); g.name = 'yard-light';
  const y0 = heightAt(x, z), wood = new THREE.MeshStandardMaterial({ color: '#3a2a1a', roughness: 1 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, height, 6), wood);
  pole.position.set(x, y0 + height / 2, z); pole.castShadow = true; g.add(pole);
  const dir = new THREE.Vector2(toward.x - x, toward.z - z).normalize(), reach = 1.1;
  const hx = x + dir.x * reach, hz = z + dir.y * reach, hy = y0 + height - 0.25;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, reach), wood);
  arm.position.set((x + hx) / 2, hy + 0.1, (z + hz) / 2); arm.rotation.y = Math.atan2(dir.x, dir.y); g.add(arm);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.2, 8, 1, true), new THREE.MeshStandardMaterial({ color: '#4a4038', roughness: 0.7, side: THREE.DoubleSide }));
  shade.position.set(hx, hy, hz); g.add(shade);
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#f0b040' });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), bulbMat); bulb.position.set(hx, hy - 0.1, hz); g.add(bulb);

  // the pool's centre: where the head points, a few metres out over the slope
  const cx = hx + dir.x * 2.2, cz = hz + dir.y * 2.2, cy = heightAt(cx, cz);
  const light = new THREE.SpotLight('#f0b040', 0, 15, 0.46, 0.1, 2);
  light.position.set(hx, hy - 0.15, hz); light.target.position.set(cx, cy, cz);
  light.castShadow = true; light.shadow.mapSize.set(512, 512); light.shadow.bias = -0.0015;
  g.add(light, light.target);
  // #477 fear reads a spot lamp by its pool on the ground (where you stand in its light), not by the bulb, once it's lit
  light.userData.pool = { x: cx, z: cz, r: radius }; light.userData.night = 0;
  const pool = poolDecal(heightAt, cx, cz, radius);
  const coneLen = hy - cy - 0.3;
  // #374 (critic: in game the cone was missing) set by its look on screen at the game's exposure (1): #c89a20 at
  // 0.25 at the head, four hard bands down to nothing at the pool
  const cone = hazeVolume({ color: '#c89a20', alpha: 0.25, exposure: CONE_EXPOSURE, length: coneLen, radiusTop: 0.14, radiusBottom: radius * 0.42, sides: 10 }, 4);
  cone.position.set(hx, hy - 0.12, hz);
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(cx - hx, cy - hy, cz - hz).normalize());
  cone.name = 'yard-light-cone'; cone.renderOrder = 3;
  g.add(pool, cone);
  scene.add(g);
  colliders?.push(new THREE.Box3(new THREE.Vector3(x - 0.15, y0 - 1, z - 0.15), new THREE.Vector3(x + 0.15, y0 + height, z + 0.15)));

  const off = new THREE.Color('#3a3020'), on = new THREE.Color('#f0b040');
  /** k: 0 by day .. 1 at night. The sodium lamp strikes at dusk. */
  const setNight = (k) => {
    const lit = k > 0.05;
    light.userData.night = k;   // #477
    // #446 the light stays in the scene (visible) whether it's on or off: hiding it changed the scene's light count, and
    // three.js recompiled every lit shader at once the moment it struck at dusk (a freeze of a second or more, ~66
    // programs). Off, it is dark and its shadow map isn't redrawn.
    light.intensity = lit ? 55 * k : 0; light.shadow.autoUpdate = lit; if (lit) light.shadow.needsUpdate = true;
    pool.visible = cone.visible = lit;
    pool.material.opacity = Math.min(1, k);
    cone.material.uniforms.uOpacity.value = Math.min(1, k);
    bulbMat.color.copy(off).lerp(on, Math.min(1, k));
  };
  setNight(0);
  return { group: g, light, pool, cone, center: { x: cx, z: cz }, setNight };
}
