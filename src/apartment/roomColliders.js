// #313 Solid furniture in the spare room: a footprint box on the floor (x/z rectangle) for each station and large
// prop, built with the room (spareRoom.js) so the gym and the home-screen room share them, and a circle-vs-box
// resolver that slides the player's body along them instead of stopping dead.
//   footprintOf(object, pad)          -> { name, x0, x1, z0, z1 } from the object's world bounds
//   resolveCircle(pos, r, boxes, B)   -> moves pos (x/z) out of every box and inside the room's walls
//   colliderLines(boxes, h)           -> THREE.LineSegments: the boxes as wireframes, for the gym's C toggle
import * as THREE from 'three';

const _box = new THREE.Box3();

/** The floor footprint of an object, from its world-space bounds (optionally grown by `pad` metres). */
export function footprintOf(object, name, pad = 0) {
  object.updateMatrixWorld(true);
  _box.setFromObject(object);
  return { name, x0: _box.min.x - pad, x1: _box.max.x + pad, z0: _box.min.z - pad, z1: _box.max.z + pad, h: _box.max.y };
}

/** A footprint from explicit numbers (things that are part of a merged mesh: the radiator, the taped boxes). */
export const footprint = (name, x0, x1, z0, z1, h = 1) => ({ name, x0, x1, z0, z1, h });

/**
 * Push a circle of radius r at pos (x, z) out of every box, then keep it inside the walls (bounds B, wall half
 * thickness `wall`). The push goes along the shortest way out of each box, so walking into a face slides along it;
 * a few passes settle corners where two boxes (or a box and a wall) meet, so you can't wedge yourself in.
 */
export function resolveCircle(pos, r, boxes, B, wall = 0.06) {
  for (let pass = 0; pass < 12; pass++) {
    let moved = false;
    for (const b of boxes) {
      const cx = Math.max(b.x0, Math.min(pos.x, b.x1)), cz = Math.max(b.z0, Math.min(pos.z, b.z1));
      let dx = pos.x - cx, dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-10) {   // centre outside the box: push straight away from the nearest point
        const d = Math.sqrt(d2), k = (r - d) / d;
        pos.x += dx * k; pos.z += dz * k;
      } else {            // centre inside the box (a teleport or a big step): leave by the nearest face
        const out = [[b.x0 - r - pos.x, 0], [b.x1 + r - pos.x, 0], [0, b.z0 - r - pos.z], [0, b.z1 + r - pos.z]];
        out.sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]));
        [dx, dz] = out[0]; pos.x += dx; pos.z += dz;
      }
      moved = true;
    }
    if (B) {
      const x = Math.max(B.x0 + wall + r, Math.min(pos.x, B.x1 - wall - r)), z = Math.max(B.z0 + wall + r, Math.min(pos.z, B.z1 - wall - r));
      if (x !== pos.x || z !== pos.z) { pos.x = x; pos.z = z; moved = true; }
    }
    if (!moved) break;
  }
  return pos;
}

/** The footprints as wireframe boxes (floor to each box's height), in a colour that reads on the dark room. */
export function colliderLines(boxes, color = 0xf0b040) {
  const pts = [];
  for (const b of boxes) {
    const h = Math.max(0.05, b.h ?? 1);
    const c = [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4];
      for (const y of [0.02, h]) pts.push(ax, y, az, bx, y, bz);
      pts.push(ax, 0.02, az, ax, h, az);
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const mat = new THREE.LineBasicMaterial({ color, fog: false, toneMapped: false, depthTest: false, transparent: true });
  const lines = new THREE.LineSegments(geo, mat); lines.name = 'colliders'; lines.renderOrder = 11; lines.visible = false;
  return lines;
}
