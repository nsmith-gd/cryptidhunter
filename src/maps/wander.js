// #379 Natural routes: turn a route's waypoints into a worn, wandering line. Between each pair of waypoints the line
// bends side to side by a sum of seeded curves at a few scales (a long sweep, a medium bend, a small jink), never
// returning to a straight run or an even rhythm; on a steep leg it adds switchbacks (zig-zags across the slope, so the
// line climbs along the contour). The waypoints themselves are kept exactly (the stops, the fork, the cliff gaps).
//   wander(pts, { seed, amp, step, heightAt, ok }) -> dense polyline (a point every ~step m)
//     amp: the biggest sideways bend (m); heightAt(x, z) for the switchbacks; ok(a, b): is a short leg allowed
//     (clear of cliff faces and water)? A leg whose bends would break it is laid again with smaller bends.

const rng = (seed) => { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export function wander(pts, { seed = 1, amp = 9, step = 2.5, heightAt = null, ok = () => true, switchback = 0.1 } = {}) {
  const r = rng(seed), out = [{ x: pts[0].x, z: pts[0].z }];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], L = Math.hypot(b.x - a.x, b.z - a.z);
    const ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, nx = -uz, nz = ux, n = Math.max(2, Math.round(L / step));
    // this leg's curves: wavelengths and phases differ per leg, so no two stretches bend alike
    const waves = [
      { k: 1 + Math.floor(r() * 2), a: 1, p: r() * 6.28 },   // a long sweep (1-2 half-waves over the leg)
      { k: 2 + r() * 3, a: 0.45, p: r() * 6.28 },            // a bend
      { k: L / (9 + r() * 8), a: 0.16, p: r() * 6.28 },      // a small jink every 9-17 m
    ];
    const grade = heightAt ? Math.abs(heightAt(b.x, b.z) - heightAt(a.x, a.z)) / L : 0;
    const sb = heightAt ? Math.min(1, Math.max(0, (grade - switchback) / 0.08)) : 0;   // how much switchback this leg needs
    const sbK = Math.max(1, Math.round(L / (22 + r() * 14))), sbA = Math.min(7, L * 0.09) * sb;
    let leg = null;
    for (let tryAmp = Math.min(amp, L * 0.16); ; tryAmp *= 0.6) {
      const pts2 = [];
      for (let j = 1; j <= n; j++) {
        const t = j / n, env = Math.sin(Math.PI * t);   // 0 at both waypoints
        let o = 0;
        for (const w of waves) o += w.a * Math.sin(Math.PI * w.k * t + w.p) - w.a * Math.sin(w.p) * (1 - t) - w.a * Math.sin(Math.PI * w.k + w.p) * t;
        o = o * tryAmp * 0.6 * (0.35 + 0.65 * env);
        // switchbacks: a zig-zag across the slope (triangle wave, softened at the turns)
        const tri = 2 * Math.abs(((t * sbK * 2 + 0.5) % 2) - 1) - 1;
        o += sbA * env * Math.sign(tri) * Math.pow(Math.abs(tri), 0.7);
        if (j === n) o = 0;
        pts2.push({ x: a.x + ux * L * t + nx * o, z: a.z + uz * L * t + nz * o });
      }
      let good = true, prev = out.at(-1);
      for (const p of pts2) { if (!ok(prev, p)) { good = false; break; } prev = p; }
      if (good || tryAmp < 0.3) { leg = pts2; if (!good) { leg = []; for (let j = 1; j <= n; j++) leg.push({ x: a.x + (b.x - a.x) * j / n, z: a.z + (b.z - a.z) * j / n }); } break; }
    }
    leg[leg.length - 1] = { x: b.x, z: b.z };   // the waypoint, exactly
    out.push(...leg);
  }
  return out;
}

/** Arc lengths along a polyline. */
export function arcs(pts) { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z)); return c; }

/** Nearest point on a polyline: distance d and arc s. A coarse grid of the segments makes it quick for many queries. */
export class PolyIndex {
  constructor(pts, cell = 16) {
    this.pts = pts; this.cum = arcs(pts); this.cell = cell; this.grid = new Map();
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      for (let gx = Math.floor(Math.min(a.x, b.x) / cell); gx <= Math.floor(Math.max(a.x, b.x) / cell); gx++)
        for (let gz = Math.floor(Math.min(a.z, b.z) / cell); gz <= Math.floor(Math.max(a.z, b.z) / cell); gz++) {
          const k = gx * 100003 + gz; if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(i);
        }
    }
  }
  /** { d, s } of the nearest point, searching r cells round (Infinity d when nothing within reach). */
  nearest(x, z, r = 1) {
    let best = { d: Infinity, s: 0 };
    const gx = Math.floor(x / this.cell), gz = Math.floor(z / this.cell), seen = new Set();
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const k of this.grid.get((gx + i) * 100003 + gz + j) ?? []) {
      if (seen.has(k)) continue; seen.add(k);
      const a = this.pts[k - 1], b = this.pts[k], ux = b.x - a.x, uz = b.z - a.z, L2 = ux * ux + uz * uz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * ux + (z - a.z) * uz) / L2)), d = Math.hypot(x - a.x - ux * t, z - a.z - uz * t);
      if (d < best.d) best = { d, s: this.cum[k - 1] + t * Math.sqrt(L2) };
    }
    return best;
  }
}
