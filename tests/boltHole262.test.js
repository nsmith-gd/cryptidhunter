// #262 The creature leaves its den through a bolt hole in the wall, on the ground: never down through the floor.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { layoutFor, W, H, CELL } from '../src/l01/tunnelLayout.js';
import { NavGrid } from '../src/nav/navGrid.js';
import { boltHoleAt, TUNNEL_MONSTER } from '../src/l01/tunnelMonster.js';
import { cellToWorld } from '../src/l01/tunnelLayout.js';
import { makeRng } from '../src/core/rng.js';

// Rock cells as solid boxes (what the tunnel map's wall colliders amount to), without building its textures.
const layout = layoutFor(makeRng(101)), colliders = [];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!layout.grid[y * W + x]) {
  const c = cellToWorld({ x, y });
  colliders.push(new THREE.Box3(new THREE.Vector3(c.x - CELL / 2, -2, c.z - CELL / 2), new THREE.Vector3(c.x + CELL / 2, 6, c.z + CELL / 2)));
}
const grid = new NavGrid(colliders, { halfSize: 130, cellSize: 0.5, agentRadius: 0.45 });

test('every den has a bolt hole: on its wall, a walkable mouth with a straight run from the den', () => {
  for (const c of TUNNEL_MONSTER.dens) {
    const d = cellToWorld(c), h = boltHoleAt(grid, d);
    assert.ok(h, `den ${c.x},${c.y} has a hole`);
    assert.ok(grid.isWalkable(h.mouth.x, h.mouth.z), `den ${c.x},${c.y}: mouth on the floor`);
    assert.ok(!grid.isWalkable(h.inside.x, h.inside.z), `den ${c.x},${c.y}: inside is in the wall`);
    // From where it stands at the nest (0.3 m off centre) it can run straight to the mouth.
    const from = grid.sample(d.x + 0.3, d.z + 0.2, 1);
    assert.ok(grid.lineClear(from.x, from.z, h.mouth.x, h.mouth.z), `den ${c.x},${c.y}: straight run ${JSON.stringify(from)} -> ${JSON.stringify(h.mouth)}`);
  }
});
