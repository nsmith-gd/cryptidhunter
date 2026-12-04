// #284 The creature's pathfinding, made cheap without changing a single answer: findPath gives exactly the path the
// old A* gave (the reference below is the old code, unchanged), says "no path" without flooding the grid when the goal
// is in another region, and allocates nothing per call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { NavGrid } from '../src/nav/navGrid.js';

const SQRT2 = Math.SQRT2;
function refOctile(x, z, gx, gz) {
  const dx = Math.abs(x - gx), dz = Math.abs(z - gz);
  return Math.max(dx, dz) + (SQRT2 - 1) * Math.min(dx, dz);
}
class RefHeap {
  constructor() { this.items = []; this.prio = []; }
  get size() { return this.items.length; }
  push(item, p) {
    const a = this.items, q = this.prio;
    let i = a.length;
    a.push(item); q.push(p);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (q[parent] <= p) break;
      a[i] = a[parent]; q[i] = q[parent];
      i = parent;
    }
    a[i] = item; q[i] = p;
  }
  pop() {
    const a = this.items, q = this.prio;
    const top = a[0];
    const lastI = a.pop(), lastP = q.pop();
    if (a.length) {
      let i = 0;
      const len = a.length;
      while (true) {
        let c = 2 * i + 1;
        if (c >= len) break;
        if (c + 1 < len && q[c + 1] < q[c]) c++;
        if (q[c] >= lastP) break;
        a[i] = a[c]; q[i] = q[c];
        i = c;
      }
      a[i] = lastI; q[i] = lastP;
    }
    return top;
  }
}
// The A* before #284, verbatim (a fresh grid-sized score, parent and closed array every call; no region check).
function oldFindPath(sx, sz, gx, gz) {
    const start = this.sample(sx, sz, 2), goal = this.sample(gx, gz, 3);
    if (!start || !goal) return null;
    const n = this.n;
    const s = this.toCell(start.z) * n + this.toCell(start.x);
    const g = this.toCell(goal.z) * n + this.toCell(goal.x);
    const gxC = g % n, gzC = (g / n) | 0;

    const gScore = new Float32Array(n * n).fill(Infinity);
    const came = new Int32Array(n * n).fill(-1);
    const closed = new Uint8Array(n * n);
    const heap = new RefHeap();
    gScore[s] = 0;
    heap.push(s, octile(s % n, (s / n) | 0, gxC, gzC));

    let found = false;
    while (heap.size) {
      const cur = heap.pop();
      if (cur === g) { found = true; break; }
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cx = cur % n, cz = (cur / n) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const x = cx + dx, z = cz + dz;
        if (!this.walkableCell(x, z)) continue;
        // No corner cutting.
        if (dx && dz && (!this.walkableCell(cx + dx, cz) || !this.walkableCell(cx, cz + dz))) continue;
        const nb = z * n + x;
        if (closed[nb]) continue;
        const tentative = gScore[cur] + (dx && dz ? SQRT2 : 1);
        if (tentative < gScore[nb]) {
          gScore[nb] = tentative;
          came[nb] = cur;
          heap.push(nb, tentative + octile(x, z, gxC, gzC));
        }
      }
    }
    if (!found) return null;

    const cells = [];
    for (let c = g; c !== -1; c = came[c]) cells.push({ x: this.center(c % n), z: this.center((c / n) | 0) });
    cells.reverse();
    cells[0] = { x: start.x, z: start.z };
    cells[cells.length - 1] = { x: goal.x, z: goal.z };
    return this.smooth(cells);
  }
const octile = refOctile;

/** A random walled maze of boxes; some pockets sealed off so some goals cannot be reached. */
function maze(seed, half = 20) {
  let s = seed; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const boxes = [];
  for (let i = 0; i < 60; i++) {
    const x = (r() - 0.5) * half * 2, z = (r() - 0.5) * half * 2, w = 0.3 + r() * (r() < 0.5 ? 8 : 1), d = 0.3 + r() * (r() < 0.5 ? 1 : 8);
    boxes.push(new THREE.Box3(new THREE.Vector3(x, 0, z), new THREE.Vector3(x + w, 2, z + d)));
  }
  // A sealed room (walls all round): goals inside are unreachable from outside.
  const room = (x, z, k) => [[x, z, x + k, z + 0.4], [x, z + k, x + k, z + k + 0.4], [x, z, x + 0.4, z + k], [x + k, z, x + k + 0.4, z + k + 0.4]]
    .forEach(([a, b, c, e]) => boxes.push(new THREE.Box3(new THREE.Vector3(a, 0, b), new THREE.Vector3(c, 2, e))));
  room(-half + 3, -half + 3, 6);
  return { boxes, r, half };
}

test('findPath gives exactly the old A* answer, reachable or not (400 routes on 8 random mazes)', () => {
  let reachable = 0, none = 0;
  for (let m = 1; m <= 8; m++) {
    const { boxes, r, half } = maze(m * 7919);
    const grid = new NavGrid(boxes, { halfSize: half + 2, cellSize: 0.5, agentRadius: 0.4 });
    for (let i = 0; i < 50; i++) {
      const a = { x: (r() - 0.5) * half * 2, z: (r() - 0.5) * half * 2 }, b = i % 5 === 0 ? { x: -half + 6, z: -half + 6 } : { x: (r() - 0.5) * half * 2, z: (r() - 0.5) * half * 2 };
      const want = oldFindPath.call(grid, a.x, a.z, b.x, b.z), got = grid.findPath(a.x, a.z, b.x, b.z);
      assert.deepEqual(got, want, `maze ${m} route ${i}`);
      if (want) reachable++; else none++;
    }
  }
  assert.ok(reachable > 100 && none > 20, `both kinds covered (${reachable} found, ${none} none)`);
});

test('no path to another region is known at once; nothing is allocated per call', () => {
  const { boxes, half } = maze(31);
  const grid = new NavGrid(boxes, { halfSize: half + 2, cellSize: 0.5, agentRadius: 0.4 });
  assert.ok(grid.regions >= 2, 'the sealed room is its own region');
  const inRoom = { x: -half + 6, z: -half + 6 }, out = grid.sample(half - 2, half - 2, 3);
  assert.notEqual(grid.comp[grid.toCell(inRoom.z) * grid.n + grid.toCell(inRoom.x)], grid.comp[grid.toCell(out.z) * grid.n + grid.toCell(out.x)]);
  const t = performance.now();
  for (let i = 0; i < 1000; i++) assert.equal(grid.findPath(out.x, out.z, inRoom.x, inRoom.z), null);
  assert.ok(performance.now() - t < 200, 'a thousand impossible requests take well under a frame each');
  grid.findPath(out.x, out.z, 0, 0); const work = grid.work;
  for (let i = 0; i < 20; i++) grid.findPath(out.x, out.z, (i % 5) - 2, (i % 3) - 1);
  assert.equal(grid.work, work, 'the working arrays are kept, not made again');
});
