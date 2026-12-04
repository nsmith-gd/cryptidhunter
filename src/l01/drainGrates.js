// #297 Real floor drain grates on the Level 1 map: the only places the Tunnel Monster may leave by dropping
// out of sight in front of you. Each is an iron frame over a black hole with a hinged lid. When it uses one,
// it steps onto the grate, the lid swings open (0.4 s, a metal clank), it squeezes down into the hole (its
// body squashing at the rim, never below it while you can see it), and the lid slams shut.
// Anywhere else it never sinks into the floor: it runs away from you until it is out of sight.
import * as THREE from 'three';
import { tunnelMaterials } from './tunnelMaterials.js';
import { bevelBox } from './propArt.js';

export const DRAIN_GRATES = [
  // cell, and an offset (m) from the cell's centre onto clear floor beside the den.
  { id: 'nest', cell: { x: 20, y: 28 }, off: [1.1, -0.6] },      // beside its nest at the end of the pump-room spur
  { id: 'east-den', cell: { x: 44, y: 15 }, off: [0.8, 0.4] },
  { id: 'grate-den', cell: { x: 62, y: 20 }, off: [-0.6, 0.8] },
  { id: 'south-den', cell: { x: 34, y: 32 }, off: [0.8, -0.4] },
];

export const GRATE = {
  reach: 1.5,       // m: it may leave by a grate only from within this of it
  step: 0.35,       // s onto the grate
  open: 0.4,        // s the lid swings open
  squeeze: 0.75,    // s squeezing down through the hole
  slam: 0.15,       // s the lid slams back
  openAngle: 1.9,   // rad the lid swings up on its hinge
  W: 0.9, D: 0.65,  // m: the lid (and the hole under it)
};
export const grateTimes = () => {
  const a = GRATE.step, b = a + GRATE.open, c = b + GRATE.squeeze, d = c + GRATE.slam;
  return { onto: a, opened: b, gone: c, shut: d };
};

/** A floor drain: frame flush with the floor, a black hole, a hinged lid of bars. Origin at the floor, centre. */
export function buildFloorGrate(rust = tunnelMaterials().rust) {
  const { W, D } = GRATE, t = 0.05;
  const g = new THREE.Group(); g.name = 'drain-grate';
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.04, D - 0.04), new THREE.MeshBasicMaterial({ color: 0x0c0b1e }));
  hole.rotation.x = -Math.PI / 2; hole.position.y = 0.004; g.add(hole);
  const frame = [[0, -D / 2, W + 0.12, 0.08], [0, D / 2, W + 0.12, 0.08], [-W / 2, 0, 0.08, D], [W / 2, 0, 0.08, D]];
  for (const [x, z, w, d] of frame) { const f = new THREE.Mesh(bevelBox(w, t, d, 0.012), rust); f.position.set(x, t / 2 - 0.01, z); f.castShadow = false; g.add(f); }
  // The lid hinges along its -z edge.
  const hinge = new THREE.Group(); hinge.name = 'drain-grate:hinge'; hinge.position.set(0, t, -D / 2 + 0.03); g.add(hinge);
  const lid = new THREE.Group(); lid.position.z = (D - 0.06) / 2; hinge.add(lid);
  const rim = [[0, -(D - 0.1) / 2, W - 0.06, 0.05], [0, (D - 0.1) / 2, W - 0.06, 0.05], [-(W - 0.1) / 2, 0, 0.05, D - 0.1], [(W - 0.1) / 2, 0, 0.05, D - 0.1]];
  for (const [x, z, w, d] of rim) { const r = new THREE.Mesh(bevelBox(w, 0.035, d, 0.008), rust); r.position.set(x, 0, z); lid.add(r); }
  for (let k = 0; k < 7; k++) { const b = new THREE.Mesh(bevelBox(0.03, 0.03, D - 0.12, 0.006), rust); b.position.set(-(W - 0.2) / 2 + k * (W - 0.2) / 6, 0, 0); lid.add(b); }
  const cross = new THREE.Mesh(bevelBox(W - 0.1, 0.03, 0.03, 0.006), rust); lid.add(cross);
  g.userData.hinge = hinge;
  return g;
}

/** The map's drain grates. grid: the nav grid (to put each one on walkable floor). */
export class DrainGrates {
  constructor({ scene, grid, cellToWorld, rust } = {}) {
    this.list = [];
    for (const d of DRAIN_GRATES) {
      const c = cellToWorld(d.cell);
      const want = { x: c.x + d.off[0], z: c.z + d.off[1] };
      const at = grid?.sample?.(want.x, want.z, 1.5) ?? want;
      const mesh = buildFloorGrate(rust);
      mesh.position.set(at.x, 0, at.z); mesh.name = `drain-grate:${d.id}`;
      scene?.add(mesh);
      this.list.push({ id: d.id, x: at.x, z: at.z, y: 0, mesh, lid: 0 });
    }
  }

  /** The nearest grate within `reach` m of (x, z), or null. */
  nearest(x, z, reach = GRATE.reach) {
    let best = null, bd = reach;
    for (const g of this.list) { const d = Math.hypot(g.x - x, g.z - z); if (d <= bd) { best = g; bd = d; } }
    return best;
  }

  byId(id) { return this.list.find((g) => g.id === id) ?? null; }

  /** Lid angles from each grate's `lid` (0 shut .. 1 open). */
  apply() { for (const g of this.list) g.mesh.userData.hinge.rotation.x = -GRATE.openAngle * Math.max(0, Math.min(1, g.lid)); }
}
