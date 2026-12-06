// #312 The small props that fill the spare room's bare walls between the stations: a poster, a calendar, a wall
// clock, cable runs, sticky notes, a radiator and a rug. Painted with the stations' materials (stationArt.js) and
// merged by material, so they add a handful of draw calls. Positions are in the room's frame (spareRoom.js):
// back wall (window, desk, board) at z1, front wall (door) at z0, shelf wall x0, bench wall x1.
//   buildWallProps(bounds, { window }) -> THREE.Group
import * as THREE from 'three';
import { bevelBox } from '../l01/propArt.js';
import { tiled, fitted, picture, mergeStatic } from './stationArt.js';
import { APARTMENT } from './apartmentLook.js';
import { buildRadiator, posterMaterial, POSTER_SIZES } from './propArt314.js';

const WALL = 0.06;   // half the wall thickness: the room's bounds are the walls' centre lines

export function buildWallProps(B, { window: win = { x0: 0.45, x1: 1.35, head: 2.0 } } = {}) {
  const g = new THREE.Group(); g.name = 'wall-props';
  const add = (geo, mat, x, y, z, ry = 0, rz = 0, { cast = true } = {}) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(0, ry, rz); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, ry = 0, rz = 0, b = 0.006) => add(bevelBox(w, h, d, b), mat, x, y, z, ry, rz);
  const A = APARTMENT.layout, dx = A.deskX + 0.55, bz = A.benchZ + 1.0, ddx = A.doorX - 0.75;   // #309 offsets from the 3 x 4 m layout
  const back = B.z1 - WALL, front = B.z0 + WALL, left = B.x0 + WALL, right = B.x1 - WALL;
  // Wall-hung things face into the room: back wall faces -z (ry = PI), right wall faces -x (ry = -PI/2).

  // #314 Three posters: BELIEVE YOUR EYES over the radiator, a vintage Ontario map by the door, and a made-up creature
  // feature (NIGHT OF THE KNUCKLER) between the map and the coat hooks.
  const poster = (key, x, y, z, ry, rz) => { const [w, h] = POSTER_SIZES[key]; box(w, h, 0.004, posterMaterial(key, w, h), x, y, z, ry, rz, 0.001); };
  poster('believe', right - 0.003, 1.58, 0.55, -Math.PI / 2, 0.015);
  poster('ontario', -1.15, 1.55, front + 0.003, 0, -0.01);
  poster('knuckler', -0.55, 1.55, front + 0.003, 0, 0.02);
  // Calendar in the gap between the case board and the window, on a nail.
  box(0.24, 0.34, 0.006, fitted('calendar', 0.24, 0.34), 0.15, 1.45, back - 0.004, Math.PI, -0.03, 0.001);
  box(0.01, 0.01, 0.03, tiled('steel'), 0.15, 1.64, back - 0.015, Math.PI);
  // Wall clock over the window: a 12-sided rim and its painted face.
  const cx = (win.x0 + win.x1) / 2, cy = Math.min(win.head + 0.2, 2.3);
  const rim = add(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 12), tiled('walnut'), cx, cy, back - 0.02); rim.rotation.x = Math.PI / 2;
  const face = add(new THREE.CircleGeometry(0.11, 12), picture('clock'), cx, cy, back - 0.041, Math.PI, 0, { cast: false });
  face.rotation.set(0, Math.PI, 0);
  // #314 Cast-iron column radiator on the bench wall, under the poster: 10 even columns, a valve, a pipe into the floor.
  const rad = buildRadiator(); rad.position.set(right, 0, 0.55); g.add(rad);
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
  // A braided rug under where you stand at the stations. #325 enlarged (1.5 x 1.0 -> 2.7 x 1.8 m, the picture's 3:2
  // so its texels stay square) to fill the desk/bed zone: its west end tucks under the bed, its north edge under the chair.
  const rug = add(new THREE.PlaneGeometry(2.7, 1.8), picture('rug'), -0.4, 0.004, -0.75, 0, 0, { cast: false }); rug.rotation.set(-Math.PI / 2, 0, 0.04);
  return mergeStatic(g);
}
