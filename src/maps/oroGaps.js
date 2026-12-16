// #425 The open gaps: where the canopy opens over the woods floor, and what fills them.
//
// The canopy is the grown trees' crowns (radius by species and height). A gap is open ground (no crown over it) in a
// patch that holds a disc at least 8 m across (GAP.minR from the nearest crown edge); its cells are those inside such
// a disc (an opening, so the slivers between crowns don't count). Each gap cell is filled by ring, by how far it lies from the crown edge:
//
//   edge     0-2.5 m   shrubs: staghorn sumac, red-osier dogwood, raspberry, juniper (ferns under and between them)
//   saplings 2.5-5 m   maple, aspen, birch, young white pine; bracken on the floor (ostrich fern near the creek)
//   centre   past 5 m  sunlit: meadow grass with wildflower drifts
//
// Nothing here gets a collider (the saplings and shrubs are low, the cover is walk-through). Kept out of: the trail
// tread and a metre beside it, game paths, water, cliff faces, rocks, the camps and the levelled spots; the meadow
// and the clearings are filled already (they count as cover).
//
// bareCells() is the debug view (&gaps in the gym): gap cells still bare (no plant within GAP.bareR of the centre).

export const GAP = { cell: 2, minR: 4, rings: [2.5, 5], bareR: 1.4 };
// crown radius as a fraction of the tree's height (the tree kit's crown envelopes)
export const CROWN_FRAC = { maple: 0.24, oak: 0.3, beech: 0.3, aspen: 0.15, birch: 0.17, whitePine: 0.2, hemlock: 0.22, cedar: 0.25 };

/** Distance (m) from each cell centre to the nearest crown (0 under one), on a cell grid over [-half, half]^2.
 *  trees: [{ x, z, R }] (crown radius), or [{ x, z, sp, h }] (CROWN_FRAC). Returns { n, cell, half, d: Float32Array, at(x, z) }. */
export function canopyField(trees, half, cell = GAP.cell) {
  const n = Math.round((2 * half) / cell), d = new Float32Array(n * n).fill(1e9);
  const ix = (x) => Math.floor((x + half) / cell);
  // signed seeds: each crown stamps its cells with (distance to its edge), negative inside
  for (const t of trees) {
    const R = t.R ?? (CROWN_FRAC[t.sp] ?? 0) * t.h;
    if (!(R > 0)) continue;
    const i0 = ix(t.x), j0 = ix(t.z), k = Math.ceil((R + 2) / cell);
    for (let j = Math.max(0, j0 - k); j <= Math.min(n - 1, j0 + k); j++) for (let i = Math.max(0, i0 - k); i <= Math.min(n - 1, i0 + k); i++) {
      const cx = -half + (i + 0.5) * cell, cz = -half + (j + 0.5) * cell, e = Math.hypot(cx - t.x, cz - t.z) - R;
      if (e < d[j * n + i]) d[j * n + i] = e;
    }
  }
  for (let i = 0; i < d.length; i++) d[i] = d[i] <= 0 ? 0 : d[i] > 2 ? 1e9 : d[i];
  // chamfer distance transform (3-4 weights in cell units), two passes
  const a = cell, b = cell * Math.SQRT2;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let v = d[j * n + i];
    if (i > 0) v = Math.min(v, d[j * n + i - 1] + a);
    if (j > 0) { v = Math.min(v, d[(j - 1) * n + i] + a); if (i > 0) v = Math.min(v, d[(j - 1) * n + i - 1] + b); if (i < n - 1) v = Math.min(v, d[(j - 1) * n + i + 1] + b); }
    d[j * n + i] = v;
  }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) {
    let v = d[j * n + i];
    if (i < n - 1) v = Math.min(v, d[j * n + i + 1] + a);
    if (j < n - 1) { v = Math.min(v, d[(j + 1) * n + i] + a); if (i < n - 1) v = Math.min(v, d[(j + 1) * n + i + 1] + b); if (i > 0) v = Math.min(v, d[(j + 1) * n + i - 1] + b); }
    d[j * n + i] = v;
  }
  return { n, cell, half, d, at: (x, z) => { const i = ix(x), j = ix(z); return i < 0 || j < 0 || i >= n || j >= n ? 0 : d[j * n + i]; } };
}

/** The gap cells: allowed open cells inside a disc that fits the gap, i.e. within d(c) of a core cell c (one at least
 *  GAP.minR from any crown). This is a morphological opening: the slivers between crowns (open, but never 8 m wide)
 *  stay out, even where they touch a real gap. Returns [{ x, z, d }]. */
export function gapCells(field, allowed = () => true) {
  const { n, cell, half, d } = field, mark = new Uint8Array(n * n), out = [];
  const cx = (i) => -half + (i + 0.5) * cell;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const R = d[j * n + i];
    if (R < GAP.minR || R > 1e8) continue;
    const k = Math.floor(R / cell);
    for (let jj = Math.max(0, j - k); jj <= Math.min(n - 1, j + k); jj++) for (let ii = Math.max(0, i - k); ii <= Math.min(n - 1, i + k); ii++) {
      if (!mark[jj * n + ii] && (ii - i) ** 2 + (jj - j) ** 2 <= k * k) mark[jj * n + ii] = 1;
    }
  }
  for (let k = 0; k < n * n; k++) {
    if (!mark[k] || !(d[k] > 0)) continue;
    const x = cx(k % n), z = cx(Math.floor(k / n));
    if (allowed(x, z)) out.push({ x, z, d: d[k] });
  }
  return out;
}

/** Which ring a cell `d` metres into a gap belongs to. */
export const ringOf = (d) => (d <= GAP.rings[0] ? 'edge' : d <= GAP.rings[1] ? 'sapling' : 'centre');

/** A cover grid (1 m) from plant positions; bare(x, z) when nothing stands within r. */
export function coverGrid(points, half, r = GAP.bareR) {
  const n = Math.ceil(2 * half), g = new Uint8Array(n * n), k = Math.ceil(r);
  for (const p of points) {
    const i0 = Math.floor(p.x + half), j0 = Math.floor(p.z + half);
    for (let j = j0 - k; j <= j0 + k; j++) for (let i = i0 - k; i <= i0 + k; i++) {
      if (i < 0 || j < 0 || i >= n || j >= n) continue;
      if (Math.hypot(i + 0.5 - half - p.x, j + 0.5 - half - p.z) <= r) g[j * n + i] = 1;
    }
  }
  return { covered: (x, z) => { const i = Math.floor(x + half), j = Math.floor(z + half); return i >= 0 && j >= 0 && i < n && j < n && g[j * n + i] === 1; } };
}
