// #454 A top-down tree density map of Oro-Medonte (built headless): each pixel 2 m; grown trees (and snags) as dark
// dots on the ground's zone colour (woods / edge / wet / ridge), the trail, the road, the lake and the clearings marked.
// Also prints the woods' tree counts per 20 m cell (how many woods cells are sparse).
// Run: node tools/density-t454.mjs <out.ppm> [--json stats.json]
import * as THREE from 'three';
import { writeFileSync } from 'node:fs';
// a canvas stand-in: every call returns another stand-in (gradients, image data), so the map's painters run blind
const any = new Proxy(function () {}, { get: (t, k) => (k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, set: () => true });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => any, style: {}, addEventListener() {} }) };
const { buildOroMedonteMap, ORO } = await import('../src/maps/oroMedonte.js');
const scene = new THREE.Scene();
const map = buildOroMedonteMap(scene);
const out = process.argv[2] ?? 'density.ppm';
const H = ORO.half, PX = 2, N = Math.round(2 * H / PX);
const img = new Uint8Array(N * N * 3);
const ZC = { hills: [92, 112, 60], ridge: [110, 110, 120], wet: [80, 120, 130], edge: [150, 150, 90] };
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = -H + (i + 0.5) * PX, z = -H + (j + 0.5) * PX, o = (j * N + i) * 3;
  let c = ZC[ORO.zoneAt(x, z)] ?? [0, 0, 0];
  if (map.waterAt?.(x, z)) c = [40, 70, 150];
  if (map.clearings?.some?.((q) => Math.hypot(x - q.x, z - q.z) < q.r)) c = [200, 190, 110];
  img.set(c, o);
}
const trees = ORO.liveTrees();
const dot = (x, z, col, r = 1) => { const ci = Math.floor((x + H) / PX), cj = Math.floor((z + H) / PX);
  for (let dj = -r + 1; dj < r; dj++) for (let di = -r + 1; di < r; di++) { const i = ci + di, j = cj + dj; if (i >= 0 && j >= 0 && i < N && j < N) img.set(col, (j * N + i) * 3); } };
for (const t of trees) dot(t.x, t.z, [20, 30, 12]);
for (const tr of map.trails ?? []) for (let k = 1; k < tr.length; k++) { const a = tr[k - 1], b = tr[k], L = Math.hypot(b.x - a.x, b.z - a.z);
  for (let s = 0; s <= L; s += 1) dot(a.x + (b.x - a.x) * s / L, a.z + (b.z - a.z) * s / L, [230, 120, 40]); }
writeFileSync(out, Buffer.concat([Buffer.from(`P6 ${N} ${N} 255\n`), Buffer.from(img)]));
// stats: 20 m cells whose centre is woods (hills / ridge), counting grown trees
const C = 20, cells = [];
for (let gx = -H; gx < H; gx += C) for (let gz = -H; gz < H; gz += C) {
  const zn = ORO.zoneAt(gx + C / 2, gz + C / 2);
  if (zn !== 'hills' && zn !== 'ridge') continue;
  cells.push(trees.filter((t) => t.x >= gx && t.x < gx + C && t.z >= gz && t.z < gz + C).length);
}
cells.sort((a, b) => a - b);
const q = (f) => cells[Math.floor(f * (cells.length - 1))];
console.log(JSON.stringify({ trees: trees.length, woodsCells: cells.length, p10: q(0.1), p25: q(0.25), median: q(0.5), p90: q(0.9), sparse: cells.filter((n) => n <= 4).length, colliders: map.colliders.length }));
