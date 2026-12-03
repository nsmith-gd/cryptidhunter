import * as THREE from 'three';
import { tunnelMaterials } from '../l01/tunnelMaterials.js';
import { buildKerb, buildArchRibs, buildWaterline } from '../l01/tunnelTrim.js';

// Look-development subject for the tunnel material set (#206): a 4 m tunnel section, 3 m deep, built
// from the set exactly as the level uses it (walls in two bands, floor, half the vault, kerb, an arch
// rib on the front, a painted sign, rubble, a rusted pipe, and a flooded strip with stone and the
// waterline band). lookdev.html?subject=tunnel-materials

const CEILING = 3.2, LOW = 1.25;
/** A plane w x h (m) whose UVs tile every tw x th metres (so texel density matches the level). */
function plane(w, h, tw, th, mat) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tw, uv.getY(i) * h / th);
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}

export function buildTunnelSection() {
  const M = tunnelMaterials(), g = new THREE.Group(); g.name = 'tunnel-section';
  // Local z runs from Z0 to Z1; the look-dev turntable turns subjects half round, so the open end
  // (local Z0) comes toward the cameras and the mid camera (z 4.6) stands just inside it.
  const Z0 = -4.8, Z1 = 1.5, D = Z1 - Z0, zc = (Z0 + Z1) / 2;
  const floor = plane(4, D, 2, 2, M.floor); floor.rotation.x = -Math.PI / 2; floor.position.z = zc; g.add(floor);
  // Walls: left dry brick (low + high bands), right wet stone below 1.25 m (a flooded gutter runs there).
  for (const [side, low] of [[-1, M.wallLow], [1, M.wetStone]]) {
    const lo = plane(D, LOW, 2, LOW, low); lo.position.set(side * 2, LOW / 2, zc); lo.rotation.y = -side * Math.PI / 2; g.add(lo);
    const hi = plane(D, CEILING - LOW, 2, 2, M.wallHigh); hi.position.set(side * 2, LOW + (CEILING - LOW) / 2, zc); hi.rotation.y = -side * Math.PI / 2; g.add(hi);
  }
  // The vault over the far half only, so the rig's key still falls into the near half.
  const vault = plane(4, Z1 + 1.5, 2, 2, M.vault); vault.rotation.x = Math.PI / 2; vault.position.set(0, CEILING, (Z1 - 1.5) / 2); g.add(vault);
  // Trim: kerb on the dry wall, waterline on the wet one, an arch rib at the turntable centre.
  const segL = { a: [-2, Z1], b: [-2, Z0], n: [1, 0, 0], floor: 0 }, segR = { a: [2, Z0], b: [2, Z1], n: [-1, 0, 0], floor: -0.3 };
  g.add(buildKerb([segL], M.kerb), buildWaterline([segR], M.waterline, 0.02));
  g.add(buildArchRibs([{ x: 0, z: -0.2, axis: 'z', floor: 0 }], { face: M.archFace, soffit: M.archSoffit, pier: M.wallHigh, impost: M.kerb }, CEILING));
  // A painted sign on the dry wall, nearer the camera.
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.52), M.sign('PUMP RM'));
  sign.position.set(-1.98, 2.0, -2.3); sign.rotation.y = Math.PI / 2; g.add(sign);
  // Rubble heap against the dry wall just past the arch; a rusted pipe along the wet wall.
  for (let i = 0; i < 9; i++) {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16 + ((i * 37) % 10) / 40, 0), M.rubble);
    r.position.set(-1.6 + ((i * 53) % 9) / 10, 0.12 + ((i * 29) % 5) / 14, -1.6 + ((i * 17) % 7) / 10); r.rotation.set(i, i * 2, i * 3); r.castShadow = true; g.add(r);
  }
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, D, 10), M.rust);
  pipe.rotation.x = Math.PI / 2; pipe.position.set(1.75, 1.9, zc); pipe.castShadow = true; g.add(pipe);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1.2, D), new THREE.MeshStandardMaterial({ color: 0x141a40, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.85 }));
  water.rotation.x = -Math.PI / 2; water.position.set(1.4, 0.02, zc); g.add(water);
  g.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
  return g;
}
