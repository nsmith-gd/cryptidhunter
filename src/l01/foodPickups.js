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
  // #186: more on the route, each in a light so it reads (the stair's street light, the warm alcove, the grate).
  { id: 'granolaBar', kind: 'granolaBar', name: 'granola bar', where: 'the bottom of the stair',
    prompt: 'E · take the granola bar', toast: 'A granola bar on the ledge at the foot of the stair, left by whoever came down last. Into the pack. (Z to eat)' },
  { id: 'soupFlask', kind: 'soupFlask', name: 'flask of soup', where: 'the warm alcove',
    prompt: 'E · take the flask of soup', toast: 'A dented flask on the warm steam main, still hot inside. Soup. Into the pack. (Z to eat)' },
  { id: 'energyBar', kind: 'energyBar', name: 'energy bar', where: 'the grate',
    prompt: 'E · take the energy bar', toast: 'An energy bar on a ledge in the streetlight under the grate, dropped through from the street. Into the pack. (Z to eat)' },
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
  // #186 ---------------------------------------------------------------------------------------
  const wrapper = (color) => mat(color, { emissive: new THREE.Color(color).multiplyScalar(0.15) });
  // The granola bar: on a brick ledge on the east wall at the foot of the stair, in the street light.
  {
    const c = cellToWorld({ x: 32, y: 3 }), x = c.x + 1.75, z = c.z - 0.6;
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.7), mat(0x6a4a3a)); ledge.position.set(x, 0.9, z); ledge.name = 'stair:ledge';
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.18), wrapper(0x3a8a3a)); bar.position.set(x - 0.02, 0.955, z); bar.name = 'food:granolaBar';
    root.add(ledge, bar);
    out.granolaBar = { obj: bar, pos: bar.position.clone() };
  }
  // The flask of soup: standing on the lower steam main in the warm alcove (its glow lights it).
  {
    const c = cellToWorld({ x: 27, y: 24 }), x = c.x + 0.8, z = c.z - 1.62;
    const flask = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 8), wrapper(0x8a2a2a)); flask.position.set(x, 0.98, z); flask.name = 'food:soupFlask';
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 8), mat(0x2a2a2a)); cap.position.set(0, 0.15, 0); flask.add(cap);
    root.add(flask);
    out.soupFlask = { obj: flask, pos: flask.position.clone() };
  }
  // The energy bar: on a brick ledge on the grate chamber's south wall, in the streetlight's pool.
  // (A ledge, not a crate on the floor: nothing solid in the chamber, so the creature's grate vantage and
  // the photo sightlines stay exactly as they were.)
  {
    const c = cellToWorld({ x: 57, y: 21 }), x = c.x + 0.6, z = c.z + 1.75;
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.3), mat(0x6a4a3a)); ledge.position.set(x, 0.9, z); ledge.name = 'grate:ledge';
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.025, 0.07), wrapper(0x2a5ab0)); bar.position.set(x, 0.955, z - 0.02); bar.rotation.y = -0.3; bar.name = 'food:energyBar';
    root.add(ledge, bar);
    out.energyBar = { obj: bar, pos: bar.position.clone() };
  }
  return out;
}
