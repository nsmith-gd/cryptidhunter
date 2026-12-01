import * as THREE from 'three';
import { cellToWorld } from './tunnelLayout.js';

// L01 food along the route (#166, GDD survival first, L0 greybox). Besides the packed lunch dropped
// by the collapsed stair, two finds on the main route to the exit:
//   a trail snack   in an old worker's locker at the heron-mural junction (north wall, west of the stair passage)
//   a chocolate bar on a crate in the pump room (north-east corner, across from the pump)
// E picks each up (the shared interact prompt); Z eats (nutrition picks the best food for the moment).
// Greybox: plain boxes, a coloured wrapper so each reads in torchlight.

export const L01_FOODS = [
  { id: 'trailSnack', kind: 'trailSnack', name: 'trail snack', where: 'the junction locker',
    prompt: 'E · take the trail snack from the old locker', toast: 'An old worker\'s locker, door hanging open. A sealed trail snack on the shelf. Into the pack. (Z to eat)' },
  { id: 'chocolateBar', kind: 'chocolateBar', name: 'chocolate bar', where: 'the pump room',
    prompt: 'E · take the chocolate bar', toast: 'A chocolate bar on a crate, still in its wrapper. Someone was down here not long ago. (Z to eat)' },
];

export function buildFoodPickups(scene) {
  const root = new THREE.Group(); root.name = 'l01:food-pickups';
  scene.add(root);
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
  const out = {};

  // The locker: a tall grey steel box against the junction's north wall, its door swung open.
  {
    const c = cellToWorld({ x: 31, y: 10 }), x = c.x, z = c.z - 1.62;          // north wall of the gallery, 0.38 m off it
    const locker = new THREE.Group(); locker.name = 'junction:locker';
    const steel = mat(0x5a6168, { metalness: 0.4 });
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.9, 0.05), steel); back.position.set(0, 0.95, -0.25);
    for (const sx of [-0.33, 0.33]) { const side = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.9, 0.5), steel); side.position.set(sx, 0.95, 0); locker.add(side); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 0.5), steel); top.position.set(0, 1.9, 0);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.03, 0.45), steel); shelf.position.set(0, 1.05, 0);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.66, 1.86, 0.03), steel);
    door.geometry.translate(-0.33, 0, 0); door.position.set(0.33, 0.95, 0.25); door.rotation.y = 2.0;      // hinged on the right, hanging open outward
    const snack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.12), mat(0xd8a020, { emissive: 0x2a1a00 }));
    snack.position.set(0, 1.1, 0.02); snack.name = 'food:trailSnack';
    locker.add(back, top, shelf, door, snack);
    locker.position.set(x, 0, z);
    root.add(locker);
    out.trailSnack = { obj: snack, pos: new THREE.Vector3(x, 1.1, z) };
  }

  // The crate in the pump room's north-east corner, a chocolate bar on top.
  {
    const c = cellToWorld({ x: 15, y: 23 }), x = c.x + 0.9, z = c.z - 1.1;
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.6, 0.6), mat(0x6a4a2a)); crate.position.set(x, 0.3, z); crate.name = 'pump-room:crate';
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.025, 0.09), mat(0x7a2a20, { emissive: 0x200800 }));
    bar.position.set(x, 0.62, z); bar.rotation.y = 0.4; bar.name = 'food:chocolateBar';
    root.add(crate, bar);
    out.chocolateBar = { obj: bar, pos: new THREE.Vector3(x, 0.62, z), collider: new THREE.Box3().setFromObject(crate) };
  }
  return out;
}
