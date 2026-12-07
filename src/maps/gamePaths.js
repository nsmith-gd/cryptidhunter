// #352 Game paths: the narrow worn lines a grazer keeps to. A few named paths (polylines) joined end to end into one
// loop; the Gouger grazes round the loop one way and flees along it (cryptidAI), and its sign trail follows them.
//   new GamePaths([{ name, pts }]) - the paths in loop order (each starts where the last one ended)
//     .loop / .length, .at(s) -> { x, z, dx, dz } (s wraps), .nearest(x, z) -> { s, d, x, z }, .pathAt(s) -> name,
//     .crossings(trail) -> [{ x, z, trailS, s }] where the loop crosses a polyline (sorted along the trail)
//   pathRibbon(paths, meshHeight, opts) -> a flat brown strip over the ground along every path (the worn line)
import * as THREE from 'three';

const seg = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);

export class GamePaths {
  constructor(paths) {
    this.paths = paths;
    this.loop = [];
    this.ranges = [];   // [{ name, s0, s1 }]
    let s = 0;
    for (const p of paths) {
      const s0 = s;
      p.pts.forEach((q, i) => {
        if (this.loop.length && i === 0 && seg(this.loop.at(-1), q) < 0.5) return;   // shared joint
        if (this.loop.length) s += seg(this.loop.at(-1), q);
        this.loop.push({ x: q.x, z: q.z });
      });
      this.ranges.push({ name: p.name, s0, s1: s });
    }
    s += seg(this.loop.at(-1), this.loop[0]);   // closed
    this.length = s;
    this.cum = [0];
    for (let i = 1; i <= this.loop.length; i++) this.cum.push(this.cum[i - 1] + seg(this.loop[i - 1], this.loop[i % this.loop.length]));
  }

  wrap(s) { return ((s % this.length) + this.length) % this.length; }

  /** The point s metres round the loop, with its unit direction (the +s way). */
  at(s) {
    s = this.wrap(s);
    let i = 1; while (i < this.cum.length - 1 && this.cum[i] < s) i++;
    const a = this.loop[i - 1], b = this.loop[i % this.loop.length], L = this.cum[i] - this.cum[i - 1] || 1, t = (s - this.cum[i - 1]) / L;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / L, dz: (b.z - a.z) / L };
  }

  /** Nearest point on the loop: its arc s, distance d and position. */
  nearest(x, z) {
    let best = { d: Infinity };
    for (let i = 1; i <= this.loop.length; i++) {
      const a = this.loop[i - 1], b = this.loop[i % this.loop.length], ux = b.x - a.x, uz = b.z - a.z, L2 = ux * ux + uz * uz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * ux + (z - a.z) * uz) / L2)), px = a.x + ux * t, pz = a.z + uz * t, d = Math.hypot(x - px, z - pz);
      if (d < best.d) best = { d, s: this.cum[i - 1] + t * Math.sqrt(L2), x: px, z: pz };
    }
    return best;
  }

  /** Signed distance from a to b the short way round (+: the +s way). */
  delta(a, b) { let d = this.wrap(b - a); if (d > this.length / 2) d -= this.length; return d; }

  pathAt(s) { s = this.wrap(s); return (this.ranges.find((r) => s >= r.s0 && s < r.s1) ?? this.ranges.at(-1)).name; }

  /** Where the loop crosses a polyline (e.g. the hiking trail): sorted by distance along that polyline. */
  crossings(trail) {
    const out = [];
    let ts = 0;
    for (let j = 1; j < trail.length; j++) {
      const c = trail[j - 1], d = trail[j], tl = seg(c, d);
      for (let i = 1; i <= this.loop.length; i++) {
        const a = this.loop[i - 1], b = this.loop[i % this.loop.length];
        const den = (b.x - a.x) * (d.z - c.z) - (b.z - a.z) * (d.x - c.x);
        if (Math.abs(den) < 1e-9) continue;
        const t = ((c.x - a.x) * (d.z - c.z) - (c.z - a.z) * (d.x - c.x)) / den, u = ((c.x - a.x) * (b.z - a.z) - (c.z - a.z) * (b.x - a.x)) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, trailS: ts + u * tl, s: this.cum[i - 1] + t * (this.cum[i] - this.cum[i - 1]) });
      }
      ts += tl;
    }
    return out.sort((p, q) => p.trailS - q.trailS);
  }

  /** Is (x, z) within w metres of a path? */
  near(x, z, w) { return this.nearest(x, z).d < w; }
}

/**
 * The worn line: a strip `width` wide laid over the ground mesh along the loop (closed), a few cm up, drawn before
 * the ground's depth so it never flickers into it. meshHeight(x, z): the ground mesh's own height there.
 */
export function pathRibbon(gp, meshHeight, { width = 1.2, step = 1.0, lift = 0.05, color = 0x5a4230 } = {}) {
  const n = Math.ceil(gp.length / step), pos = new Float32Array((n + 1) * 2 * 3), idx = [];
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * gp.length, p = gp.at(s), w = width / 2 * (0.85 + 0.3 * Math.abs(Math.sin(s * 0.37) * Math.sin(s * 0.11)));   // a ragged edge
    for (let k = 0; k < 2; k++) {
      const sd = k ? 1 : -1, x = p.x - p.dz * w * sd, z = p.z + p.dx * w * sd;
      pos.set([x, meshHeight(x, z) + lift, z], (i * 2 + k) * 3);
    }
    if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  const m = new THREE.Mesh(geo, mat);
  m.name = 'game-paths'; m.receiveShadow = true;
  return m;
}

/** Height of a THREE.PlaneGeometry ground sheet (rotated flat, `seg` cells over [-half, half]) where its triangles are. */
export function planeMeshHeight(heightAt, half, segs) {
  const cell = (half * 2) / segs, h = (ix, iz) => heightAt(-half + ix * cell, -half + iz * cell);
  return (x, z) => {
    const fx = (x + half) / cell, fz = (z + half) / cell, ix = Math.max(0, Math.min(segs - 1, Math.floor(fx))), iz = Math.max(0, Math.min(segs - 1, Math.floor(fz)));
    const u = fx - ix, v = fz - iz;
    const ha = h(ix, iz), hb = h(ix, iz + 1), hc = h(ix + 1, iz + 1), hd = h(ix + 1, iz);
    return u + v <= 1 ? ha + u * (hd - ha) + v * (hb - ha) : hc + (1 - u) * (hb - hc) + (1 - v) * (hd - hc);
  };
}
