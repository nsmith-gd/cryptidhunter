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
  let t = 0;

  return {
    bottle,
    standpipe: stand,
    /** The point to look at to drink (the spout). */
    spout: () => spout.getWorldPosition(new THREE.Vector3()),
    /** Animate the drip: a drop falls from the spout into the puddle about once a second. */
    update(dt) {
      t = (t + dt) % 1.1;
      const fall = Math.max(0, t - 0.6) / 0.5;           // hangs, then falls
      drop.position.y = 0.97 - 0.95 * fall * fall;
      drop.scale.setScalar(t < 0.6 ? 0.6 + t / 1.5 : 1);
    },
  };
}
