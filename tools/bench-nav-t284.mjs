// #284 The creature's pathfinding cost on the tunnel's nav grid (520 x 520 cells of 0.5 m): A* and the path smoothing,
// time per call and memory allocated, for the long routes it takes in a chase (to a den across the level).
// Run: node --expose-gc tools/bench-nav-t284.mjs
import * as THREE from 'three';
import { NavGrid } from '../src/nav/navGrid.js';
import { buildGrid, W, H, CELL } from '../src/l01/tunnelLayout.js';
import { TUNNEL_MONSTER } from '../src/l01/tunnelMonster.js';

const g = buildGrid(), cw = (c) => ({ x: (c.x - 31.5) * CELL, z: (c.y - 23.5) * CELL });
const boxes = [];   // every rock cell a wall box (the tunnel's walls, near enough)
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!g[y * W + x]) { const c = cw({ x, y }); boxes.push(new THREE.Box3(new THREE.Vector3(c.x - 2, 0, c.z - 2), new THREE.Vector3(c.x + 2, 3.2, c.z + 2))); }
const nav = new NavGrid(boxes, { halfSize: 130, cellSize: 0.5, agentRadius: 0.45 });
const V = TUNNEL_MONSTER.vantages.map((v) => ({ key: v.key, at: cw(v.at), den: cw(v.den) }));
const routes = [];
for (const a of V) for (const b of V) if (a !== b) routes.push([a.at, b.den, `${a.key} -> den of ${b.key}`]);
const heap = () => process.memoryUsage().heapUsed;
const time = (label, f, reps = 3) => {
  globalThis.gc?.(); const h0 = heap(), t0 = performance.now(); let n = 0, pts = 0;
  for (let r = 0; r < reps; r++) for (const [a, b] of routes) { const p = f(a, b); n++; pts += p?.length ?? 0; }
  const ms = (performance.now() - t0) / n, kb = (heap() - h0) / n / 1024;
  console.log(`${label.padEnd(26)} ${ms.toFixed(2)} ms per path, ~${Math.max(0, kb).toFixed(0)} KB left on the heap per path (${n} paths, ${(pts / n).toFixed(1)} points)`);
  return ms;
};
time('findPath (A* + smooth)', (a, b) => nav.findPath(a.x, a.z, b.x, b.z));
// The worst single route.
let worst = [0, ''];
for (const [a, b, name] of routes) { const t0 = performance.now(); nav.findPath(a.x, a.z, b.x, b.z); const ms = performance.now() - t0; if (ms > worst[0]) worst = [ms, name]; }
console.log(`worst route: ${worst[1]} ${worst[0].toFixed(2)} ms`);
export { nav, routes };
