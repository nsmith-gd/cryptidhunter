import * as THREE from 'three';
import { cellToWorld } from './tunnelLayout.js';

// L01 water (#167, GDD L0 list: cold water). Thirst comes from the shared S07 hydration system; these
// are the places to drink, greybox:
//   a sealed bottle   (1 L) at the foot of the entrance stair: E picks it up, Q takes a 0.25 L swallow
//   a standpipe       in the pump room's north-west corner: clean cold water dripping from an old tap;
//                     E while looking at it drinks a long gulp, as often as you like
//   the culvert       (not here: main.js) is flooded and foul: E there only gets you a "too foul" toast
// The standpipe drips (a drop falls and splashes in its puddle every second or so) so it reads as running water.

export const L01_WATER = {
  bottleL: 1,                                    // the sealed bottle
  standpipeGulp: 0.5,                            // litres per E at the standpipe
  bottle2L: 1,                                   // a second sealed bottle, under the junction mural's bulb (#186)
  tapGulp: 0.5,                                  // litres per E at the grate-chamber tap (#186)
};

export function buildWaterSources(scene) {
  const root = new THREE.Group(); root.name = 'l01:water-sources';
  scene.add(root);
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });

  // The sealed bottle, on the floor beside the bottom step of the entrance stair.
  const s = cellToWorld({ x: 32, y: 2 });
  const bottle = new THREE.Group(); bottle.name = 'water:bottle';
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 8), mat(0x8ac6e8, { transparent: true, opacity: 0.85, emissive: 0x0a2030 }));
  body.position.y = 0.13;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 6), mat(0x2a5ab0)); cap.position.y = 0.28;
  bottle.add(body, cap);
  bottle.position.set(s.x - 1.3, 0, s.z + 1.2);
  root.add(bottle);

  // The standpipe: a pipe up the wall, a tap, a puddle and a drip.
  const c = cellToWorld({ x: 13, y: 23 }), x = c.x - 0.6, z = c.z - 1.75;   // against the north wall, west end
  const stand = new THREE.Group(); stand.name = 'water:standpipe';
  const iron = mat(0x4a5258, { metalness: 0.5, roughness: 0.5 });
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 8), iron); pipe.position.y = 0.8;
  const tapArm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 6), iron); tapArm.rotation.x = Math.PI / 2; tapArm.position.set(0, 1.1, 0.15);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 6), iron); spout.position.set(0, 1.03, 0.3);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 4, 8), mat(0xa03a2a)); wheel.position.set(0, 1.22, 0.15); wheel.rotation.x = Math.PI / 2;
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.35, 12), mat(0x6a9ab8, { transparent: true, opacity: 0.7, roughness: 0.1, metalness: 0.3 }));
  puddle.rotation.x = -Math.PI / 2; puddle.position.set(0, 0.012, 0.32);
  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.02, 5, 4), new THREE.MeshBasicMaterial({ color: 0xcfe8ff }));
  drop.position.set(0, 0.97, 0.3);
  stand.add(pipe, tapArm, spout, wheel, puddle, drop);
  stand.position.set(x, 0, z);
  root.add(stand);
  // #186: a second sealed bottle on the floor under the heron mural (its caged bulb lights it).
  const m = cellToWorld({ x: 33, y: 10 });
  const bottle2 = bottle.clone(); bottle2.name = 'water:bottle2';
  bottle2.position.set(m.x + 1.2, 0, m.z + 1.5); bottle2.rotation.z = 0;
  root.add(bottle2);
  // #186: a dripping tap on the grate chamber's north wall, in the streetlight's pool.
  const g = cellToWorld({ x: 57, y: 19 });   // the chamber's north wall west of the gallery mouth
  const tap = new THREE.Group(); tap.name = 'water:tap';
  const tPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 6), iron); tPipe.rotation.x = Math.PI / 2; tPipe.position.set(0, 1.0, 0.1);
  const tSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 6), iron); tSpout.position.set(0, 0.95, 0.33);
  const tWheel = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 4, 8), mat(0x2a6ab0)); tWheel.position.set(0, 1.09, 0.2); tWheel.rotation.x = Math.PI / 2;
  const tPuddle = new THREE.Mesh(new THREE.CircleGeometry(0.3, 12), mat(0x6a9ab8, { transparent: true, opacity: 0.7, roughness: 0.1, metalness: 0.3 }));
  tPuddle.rotation.x = -Math.PI / 2; tPuddle.position.set(0, 0.012, 0.36);
  const tDrop = drop.clone(); tDrop.position.set(0, 0.89, 0.33);
  tap.add(tPipe, tSpout, tWheel, tPuddle, tDrop);
  tap.position.set(g.x, 0, g.z - 1.9);
  root.add(tap);
  let t = 0;

  return {
    bottle,
    standpipe: stand,
    /** The point to look at to drink (the spout). */
    spout: () => spout.getWorldPosition(new THREE.Vector3()),
    bottle2,
    tap,
    /** The grate tap's spout (#186). */
    tapSpout: () => tSpout.getWorldPosition(new THREE.Vector3()),
    /** Animate the drip: a drop falls from the spout into the puddle about once a second. */
    update(dt) {
      t = (t + dt) % 1.1;
      const fall = Math.max(0, t - 0.6) / 0.5;           // hangs, then falls
      drop.position.y = 0.97 - 0.95 * fall * fall;
      drop.scale.setScalar(t < 0.6 ? 0.6 + t / 1.5 : 1);
      const t2 = (t + 0.5) % 1.1, f2 = Math.max(0, t2 - 0.6) / 0.5;
      tDrop.position.y = 0.89 - 0.87 * f2 * f2;
    },
  };
}
