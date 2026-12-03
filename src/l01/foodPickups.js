import * as THREE from 'three';
import { cellToWorld } from './tunnelLayout.js';
import { buildLocker, buildPouch, buildCrate, buildBar, buildLedge, buildFlask } from './propArt.js';

// L01 food along the route (#166, GDD survival first, L0 greybox). Besides the packed lunch dropped
// by the collapsed stair, two finds on the main route to the exit:
//   a trail snack   in an old worker's locker at the heron-mural junction (north wall, west of the stair passage)
//   a chocolate bar on a crate in the pump room (north-east corner, across from the pump)
// E picks each up (the shared interact prompt); Z eats (nutrition picks the best food for the moment).
// #229: modelled and pixel-textured (propArt.js): each wrapper has its own colour and icon so it reads in torchlight.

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
  const out = {};
  // #229: real props (propArt.js) in place of the greybox boxes. Each pickup is a Group named
  // `food:<id>`, so the interact prompt, its highlight and hiding it on pickup work on the whole model.
  const food = (id, model) => { const g = new THREE.Group(); g.name = `food:${id}`; g.add(model); return g; };

  // The locker against the junction's north wall, its door swung open, the trail snack on the shelf.
  {
    const c = cellToWorld({ x: 31, y: 10 }), x = c.x, z = c.z - 1.62;          // north wall of the gallery, 0.38 m off it
    const locker = buildLocker();
    const snack = food('trailSnack', buildPouch()); snack.rotation.set(-0.35, 0.25, 0); snack.position.set(-0.06, 1.16, 0.02);
    locker.add(snack);
    locker.position.set(x, 0, z);
    root.add(locker);
    out.trailSnack = { obj: snack, pos: new THREE.Vector3(x, 1.1, z) };
  }

  // The crate in the pump room's north-east corner, a chocolate bar on top.
  {
    const c = cellToWorld({ x: 15, y: 23 }), x = c.x + 0.9, z = c.z - 1.1;
    const crate = buildCrate(0.8, 0.6, 0.6, 'pump-room:crate'); crate.position.set(x, 0, z);
    const bar = food('chocolateBar', buildBar('chocolateBar', { l: 0.2, w: 0.09 }));
    bar.position.set(x, 0.6, z); bar.rotation.y = 0.4;
    root.add(crate, bar);
    out.chocolateBar = { obj: bar, pos: new THREE.Vector3(x, 0.62, z), collider: new THREE.Box3().setFromObject(crate) };
  }
  // #186 ---------------------------------------------------------------------------------------
  // The granola bar: on a brick ledge on the east wall at the foot of the stair, in the street light.
  {
    const c = cellToWorld({ x: 32, y: 3 }), x = c.x + 1.75, z = c.z - 0.6;
    const ledge = buildLedge(0.3, 0.7, 'stair:ledge'); ledge.position.set(x, 0.94, z);
    const bar = food('granolaBar', buildBar('granolaBar', { l: 0.18, w: 0.06, h: 0.03 })); bar.rotation.y = Math.PI / 2; bar.position.set(x - 0.02, 0.94, z);
    root.add(ledge, bar);
    out.granolaBar = { obj: bar, pos: bar.position.clone() };
  }
  // The flask of soup: standing on the lower steam main in the warm alcove (its glow lights it).
  {
    const c = cellToWorld({ x: 27, y: 24 }), x = c.x + 0.8, z = c.z - 1.62;
    const flask = food('soupFlask', buildFlask()); flask.position.set(x, 0.98, z); flask.rotation.y = 2.4;
    root.add(flask);
    out.soupFlask = { obj: flask, pos: flask.position.clone() };
  }
  // The energy bar: on a brick ledge on the grate chamber's south wall, in the streetlight's pool.
  // (A ledge, not a crate on the floor: nothing solid in the chamber, so the creature's grate vantage and
  // the photo sightlines stay exactly as they were.)
  {
    const c = cellToWorld({ x: 57, y: 21 }), x = c.x + 0.6, z = c.z + 1.75;
    const ledge = buildLedge(0.7, 0.3, 'grate:ledge'); ledge.position.set(x, 0.94, z);
    const bar = food('energyBar', buildBar('energyBar', { l: 0.19, w: 0.07 })); bar.position.set(x, 0.94, z - 0.02); bar.rotation.y = -0.3;
    root.add(ledge, bar);
    out.energyBar = { obj: bar, pos: bar.position.clone() };
  }
  return out;
}
