// #418 Where a sign's hint marker (the direction wedge) may sit: above the highest of the terrain, any low solid there
// (a rock, an erratic, a fallen log or root plate: a collider whose top is within maxRise of the ground) and any extra
// surface the map lays over the terrain (the bare-rock outcrops), so it never sinks into geometry. Tall colliders (the
// lookout, the cabin) are walls you can't stand the marker on, so they don't lift it.

export const MARKER = {
  clear: 0.1,      // m above the floor (rock top or outcrop): the marker's clearance
  lift: 0.08,      // m above plain terrain (as the wedge always was)
  maxRise: 4.5,    // m: a collider whose top is higher than this above the ground is a wall, not a floor
  cell: 8,         // m: grid cell for the collider lookup
};

/**
 * floorAt(x, z) -> the highest surface there: terrain, a low collider's top, or extra(x, z) (null/undefined: none).
 * colliders: THREE.Box3-like { min:{x,y,z}, max:{x,y,z} } (read lazily: call floorAt.rebuild() after they change).
 */
export function makeFloorAt({ heightAt, colliders = [], extra = null, cfg = MARKER }) {
  let grid = null;
  const key = (i, j) => `${i},${j}`;
  function build() {
    grid = new Map();
    for (const b of colliders) {
      const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
      if (b.max.y - heightAt(cx, cz) > cfg.maxRise) continue;
      const i0 = Math.floor(b.min.x / cfg.cell), i1 = Math.floor(b.max.x / cfg.cell), j0 = Math.floor(b.min.z / cfg.cell), j1 = Math.floor(b.max.z / cfg.cell);
      if ((i1 - i0 + 1) * (j1 - j0 + 1) > 64) continue;   // a huge box (a level bound) is not a rock
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = key(i, j); (grid.get(k) ?? grid.set(k, []).get(k)).push(b); }
    }
  }
  const floorAt = (x, z) => {
    if (!grid) build();
    let y = heightAt(x, z);
    const e = extra?.(x, z); if (e != null && e > y) y = e;
    const list = grid.get(key(Math.floor(x / cfg.cell), Math.floor(z / cfg.cell)));
    if (list) for (const b of list) if (x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z && b.max.y > y) y = b.max.y;
    return y;
  };
  floorAt.rebuild = () => { grid = null; };
  return floorAt;
}

/** The height a marker point is drawn at: lift over plain terrain, clear over a rock/outcrop (whichever is higher). */
export function markerY(x, z, heightAt, floorAt, cfg = MARKER) {
  return Math.max(heightAt(x, z) + cfg.lift, (floorAt ?? heightAt)(x, z) + cfg.clear);
}
