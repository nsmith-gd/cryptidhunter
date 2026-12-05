// #312 The small props that fill the spare room's bare walls between the stations: a poster, a calendar, a wall
// clock, cable runs, sticky notes, a radiator and a rug. Painted with the stations' materials (stationArt.js) and
// merged by material, so they add a handful of draw calls. Positions are in the room's frame (spareRoom.js):
// back wall (window, desk, board) at z1, front wall (door) at z0, shelf wall x0, bench wall x1.
//   buildWallProps(bounds, { window }) -> THREE.Group
import * as THREE from 'three';
import { bevelBox } from '../l01/propArt.js';
import { tiled, fitted, picture, mergeStatic } from './stationArt.js';
import { APARTMENT } from './apartmentLook.js';

const WALL = 0.06;   // half the wall thickness: the room's bounds are the walls' centre lines

export function buildWallProps(B, { window: win = { x0: 0.45, x1: 1.35, head: 2.0 } } = {}) {
  const g = new THREE.Group(); g.name = 'wall-props';
  const add = (geo, mat, x, y, z, ry = 0, rz = 0, { cast = true } = {}) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(0, ry, rz); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, ry = 0, rz = 0, b = 0.006) => add(bevelBox(w, h, d, b), mat, x, y, z, ry, rz);
  const A = APARTMENT.layout, dx = A.deskX + 0.55, bz = A.benchZ + 1.0, ddx = A.doorX - 0.75;   // #309 offsets from the 3 x 4 m layout
  const back = B.z1 - WALL, front = B.z0 + WALL, left = B.x0 + WALL, right = B.x1 - WALL;
  // Wall-hung things face into the room: back wall faces -z (ry = PI), right wall faces -x (ry = -PI/2).

  // Poster on the bench wall, over the radiator, between the window corner and the bench: SEEN? and a trail-cam shot.
  box(0.48, 0.66, 0.004, fitted('poster', 0.48, 0.66), right - 0.003, 1.58, 0.55, -Math.PI / 2, 0.02, 0.001);
  // Calendar in the gap between the case board and the window, on a nail.
  box(0.24, 0.34, 0.006, fitted('calendar', 0.24, 0.34), 0.15, 1.45, back - 0.004, Math.PI, -0.03, 0.001);
  box(0.01, 0.01, 0.03, tiled('steel'), 0.15, 1.64, back - 0.015, Math.PI);
  // Wall clock over the window: a 12-sided rim and its painted face.
  const cx = (win.x0 + win.x1) / 2, cy = Math.min(win.head + 0.2, 2.3);
  const rim = add(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 12), tiled('walnut'), cx, cy, back - 0.02); rim.rotation.x = Math.PI / 2;
  const face = add(new THREE.CircleGeometry(0.11, 12), picture('clock'), cx, cy, back - 0.041, Math.PI, 0, { cast: false });
  face.rotation.set(0, Math.PI, 0);
  // Cast-iron column radiator on the bench wall, under the poster: 9 columns, a pipe down to the floor.
  const iron = tiled('iron');
  for (let i = 0; i < 9; i++) box(0.12, 0.6, 0.05, iron, right - 0.1, 0.42, 0.25 + i * 0.075, -Math.PI / 2, 0, 0.012);
  box(0.06, 0.04, 0.68, iron, right - 0.1, 0.12, 0.55, 0, 0, 0.01); box(0.06, 0.04, 0.68, iron, right - 0.1, 0.71, 0.55, 0, 0, 0.01);   // the headers
  add(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 8), tiled('steel'), right - 0.1, 0.05, 0.18);   // supply pipe into the floor
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 8), tiled('brass'), right - 0.1, 0.72, 0.17);     // the valve
  // Cable runs: the CRT's lead down the back wall to a socket on the skirting, along to the corner; the bench lamp's
  // flex down the bench wall. Thin grey runs with a clip every 30 cm.
  const cable = tiled('cable'), beige = tiled('beige');
  const run = (pts) => { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]]; const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), L = d.length(), mid = new THREE.Vector3(...a).add(d.clone().multiplyScalar(0.5));
    const m = add(new THREE.BoxGeometry(0.012, L, 0.012), cable, mid.x, mid.y, mid.z, 0, 0, { cast: false }); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    for (let s = 0.15; s < L; s += 0.3) { const p = new THREE.Vector3(...a).add(d.clone().multiplyScalar(s)); add(new THREE.BoxGeometry(0.02, 0.02, 0.02), beige, p.x, p.y, p.z, 0, 0, { cast: false }); } } };
  run([[-0.05 + dx, 0.74, back - 0.012], [-0.05 + dx, 0.14, back - 0.012], [0.3, 0.14, back - 0.012]]);
  box(0.08, 0.12, 0.02, beige, 0.36, 0.2, back - 0.01, Math.PI);   // the wall socket
  run([[right - 0.012, 1.7, -1.55 + bz], [right - 0.012, 1.95, -1.55 + bz], [right - 0.012, 1.95, -2.2 + bz], [right - 0.012, 0.25, -2.2 + bz]]);
  box(0.02, 0.12, 0.08, beige, right - 0.01, 0.25, -2.2 + bz);           // its socket by the door corner
  // Sticky notes: round the door's light switch and on the case board's frame (reminders for the next trip).
  for (const [x, y, rz] of [[1.48 + ddx, 1.38, 0.08], [1.52 + ddx, 1.31, -0.1]]) box(0.07, 0.07, 0.003, fitted('sticky', 0.07, 0.07), x, y, front + 0.004, 0, rz, 0.001);
  for (const [x, y, rz] of [[0.1 + dx, 1.06, -0.06], [-1.18 + dx, 1.2, 0.1]]) box(0.07, 0.07, 0.003, fitted('sticky', 0.07, 0.07), x, y, back - 0.03, Math.PI, rz, 0.001);
  // A braided rug in the middle of the floor, under where you stand at the stations.
  const rug = add(new THREE.PlaneGeometry(1.5, 1.0), picture('rug'), 0.0, 0.004, -1.3, 0, 0, { cast: false }); rug.rotation.set(-Math.PI / 2, 0, 0.05);
  return mergeStatic(g);
}
