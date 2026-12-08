// #351 Scramble rocks: climbable boulder faces and rock steps, marked so you can tell them from plain rock - lighter
// stone with rows of darker hand-hold notches on the face you climb, and a root or two to grab. The box is a collider
// (you stand on its top) and goes in `climbables` so the scramble can find it.
//   scrambleRock(scene, colliders, climbables, heightAt, { x, z, w, d, h, face, name }) -> Box3
//   face: the side you climb from ('+z' south, '-z' north, '+x' east, '-x' west); h: metres above the ground there.
import * as THREE from 'three';
import { ramp } from '../art/palette.js';
import { roughStoneGeometry } from './roughStone.js';

const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, flatShading: true });
let M = null;
const mats = () => (M ??= { face: mat(ramp('rock', 5)), notch: mat(ramp('rock', 1)), root: mat(ramp('wood', 2)) });

/** Dark notches (and a root) on one face of a box: centre (cx, cz), face normal (nx, nz), face width, bottom/top y. */
export function markClimbFace(group, { cx, cz, nx, nz, width, y0, y1, seed = 1 }) {
  const m = mats(), tx = -nz, tz = nx;   // along the face
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = y1 - 0.35; y > y0 + 0.25; y -= 0.55) {
    for (const off of [-0.45, 0.05, 0.5]) {
      if (Math.abs(off) * 2 > width - 0.3) continue;
      const o = off + (rnd() - 0.5) * 0.25, n = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.12), m.notch);
      n.position.set(cx + tx * o + nx * 0.03, y + (rnd() - 0.5) * 0.15, cz + tz * o + nz * 0.03);
      n.rotation.y = Math.atan2(tx, tz) + Math.PI / 2;
      group.add(n);
    }
  }
  // A root hanging over the lip to grab.
  const len = Math.min(1.6, y1 - y0 - 0.2), r = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, len, 5), m.root);
  const o = (rnd() - 0.5) * Math.max(0, width - 0.8);
  r.position.set(cx + tx * o + nx * 0.06, y1 - len / 2, cz + tz * o + nz * 0.06); r.rotation.z = (rnd() - 0.5) * 0.3;
  group.add(r);
}

export function scrambleRock(scene, colliders, climbables, heightAt, { x, z, w, d, h, face = '+z', name = 'scramble-rock' }) {
  const n = { '+z': [0, 1], '-z': [0, -1], '+x': [1, 0], '-x': [-1, 0] }[face];
  const ax = x + n[0] * (w / 2 + 0.8), az = z + n[1] * (d / 2 + 0.8);
  const top = heightAt(ax, az) + h;
  const base = Math.min(heightAt(x - w / 2, z - d / 2), heightAt(x + w / 2, z - d / 2), heightAt(x - w / 2, z + d / 2), heightAt(x + w / 2, z + d / 2), heightAt(ax, az)) - 0.6;
  const g = new THREE.Group(); g.name = name;
  const body = new THREE.Mesh(roughStoneGeometry(w, top - base, d, { seed: Math.round(Math.abs(x * 13 + z * 7)) + 3, keepFace: n, rough: 0.12, taper: 0.18 }), mats().face);   // #359 rough stone, not a box
  body.position.set(x, (top + base) / 2, z); body.castShadow = body.receiveShadow = true; g.add(body);
  markClimbFace(g, { cx: x + n[0] * w / 2, cz: z + n[1] * d / 2, nx: n[0], nz: n[1], width: n[0] ? d : w, y0: heightAt(ax, az), y1: top, seed: Math.round(Math.abs(x * 31 + z * 17)) + 7 });
  scene.add(g);
  const box = new THREE.Box3(new THREE.Vector3(x - w / 2, base, z - d / 2), new THREE.Vector3(x + w / 2, top, z + d / 2));
  box.userData = { climb: true, name };
  colliders.push(box); climbables.push(box);
  return box;
}
