// #227 Knocking into junk. The loose litter on the tunnel floor (paint tins, crates, heaps of rubble,
// sewerArt.js) clatters if you walk into it upright; crouch-walking, you step round it quietly. Each
// clatter is a sound you hear and the tunnel creature hears (it raises its spook level).
// The pure part (bumpsAt) is unit-tested; collectDebris reads the instanced props out of the scene.

export const DEBRIS = {
  names: { 'sewer:tin': 0.35, 'sewer:pool-tin': 0.4, 'sewer:pool-rubble': 0.35, 'sewer:pool-crate': 0.5 },   // name -> reach (m)
  minSpeed: 1.0,     // m/s: slower than this you never knock anything
  again: 4,          // s before the same piece can clatter again
};

/** [{ x, z, r }] from every instanced mesh with a debris name under root. */
export function collectDebris(root, THREE) {
  const out = [], m = new THREE.Matrix4(), v = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const r = DEBRIS.names[o.name];
    if (!r || !o.isInstancedMesh) return;
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); v.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld); out.push({ x: v.x, z: v.z, r }); }
  });
  return out;
}

/**
 * Pieces you knock this tick. items: from collectDebris (each gets a .last time). p: your position.
 * mv: { speed, crouching }. t: clock (s). Returns the knocked items (their .last set to t).
 */
export function bumpsAt(items, p, mv, t, cfg = DEBRIS) {
  if (mv.crouching || mv.speed < cfg.minSpeed) return [];
  const hit = [];
  for (const it of items) {
    if (Math.abs(it.x - p.x) > 1 || Math.abs(it.z - p.z) > 1) continue;
    if (Math.hypot(it.x - p.x, it.z - p.z) > it.r + 0.25) continue;   // 0.25: half your body width
    if (it.last != null && t - it.last < cfg.again) continue;
    it.last = t; hit.push(it);
  }
  return hit;
}
