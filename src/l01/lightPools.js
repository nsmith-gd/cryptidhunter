import * as THREE from 'three';

// Light pools on the floor (#185): every light placed in the level (beat lights, the creature's
// vantage work lamps, the pump-room backlight, the alcove's steam glow...) makes a pool of light on
// the floor where you count as "in light". Built from the lights themselves, so a light added later
// is covered automatically; the torch (anything riding the camera) and lights that are off are not.
//
// Pool size follows what you see on the floor: the radius out to which the floor is still clearly lit,
// i.e. brighter than whichever is lower, a fixed brightness (LIT) or half the light's own peak (so a dim
// lamp still makes a small pool). Brightness uses the renderer's own model: intensity / d^decay, faded
// out toward the light's `distance`, and a spotlight only within its cone (the inner part of its
// penumbra). Lights too dim to make a visible pool (peak under MIN_PEAK) make none. Checked against a
// top-down render of the torch-off tunnels (#185 captures).

export const POOLS = Object.freeze({ lit: 1.5, fraction: 0.5, minPeak: 0.25, minRadius: 1.2, maxRadius: 12 });

const windowed = (d, distance) => (distance > 0 ? Math.pow(Math.max(0, 1 - Math.pow(d / distance, 4)), 2) : 1);

/** Floor pool radius (m) for a light of `intensity`, `decay`, `distance` (0 = infinite) at height h. */
export function poolRadius({ intensity, decay = 2, distance = 0, height, cone = null }) {
  const h = Math.max(0.3, height);
  const floorAt = (r) => { const d = Math.hypot(r, h); return intensity / Math.pow(d, decay) * windowed(d, distance); };
  const peak = floorAt(0);
  if (!(peak >= POOLS.minPeak)) return 0;
  const need = Math.min(POOLS.lit, peak * POOLS.fraction);
  let r = 0;
  while (r < POOLS.maxRadius && floorAt(r + 0.05) >= need) r += 0.05;
  r = Math.min(r, POOLS.maxRadius);
  if (cone) r = Math.min(r, h * Math.tan(cone.angle * (1 - (cone.penumbra ?? 0) / 2)));
  return r >= POOLS.minRadius ? r : 0;
}

const _p = new THREE.Vector3(), _t = new THREE.Vector3();

/**
 * The pools for every light in the scene right now: [{ name, x, z, r, light }].
 * camera: lights under it (the torch) are skipped. floorAt(x, z): floor height (default 0).
 */
export function lightPools(scene, { camera = null, floorAt = () => 0 } = {}) {
  const out = [];
  scene.traverse((o) => {
    if (!(o.isPointLight || o.isSpotLight) || !o.visible || !(o.intensity > 0)) return;
    for (let a = o.parent; a; a = a.parent) { if (a === camera || !a.visible) return; }
    o.getWorldPosition(_p);
    let x = _p.x, z = _p.z, height = _p.y - floorAt(_p.x, _p.z), cone = null;
    if (o.isSpotLight) {
      o.target.getWorldPosition(_t);
      const d = _t.clone().sub(_p);
      if (d.y >= -1e-3) return;                     // a spot that doesn't point down lights no floor
      const k = -height / d.y;                      // where its axis meets the floor
      x = _p.x + d.x * k; z = _p.z + d.z * k;
      height = Math.hypot(d.x * k, height, d.z * k);
      cone = { angle: o.angle, penumbra: o.penumbra };
    }
    const r = poolRadius({ intensity: o.intensity, decay: o.decay, distance: o.distance, height, cone });
    if (r > 0) out.push({ name: o.name || (o.isSpotLight ? 'spot' : 'lamp'), x, z, r: +r.toFixed(2), light: o });
  });
  return out;
}

/** The pool you're standing in (the most central one), or null. */
export function poolAt(pools, x, z) {
  let best = null, bestK = Infinity;
  for (const p of pools) {
    const k = Math.hypot(p.x - x, p.z - z) / p.r;
    if (k < 1 && k < bestK) { best = p; bestK = k; }
  }
  return best ? { pool: best, depth: 1 - bestK } : null;
}
