// #493 Lake Simcoe's edges: headlands at both beach ends, land to the horizon, the road gate, the Point bench on rock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SIMCOE, shoreZ, heightAt, farHeightAt, headland, HEADLAND, ROAD, ROAD_GATE, OBSERVATION, POINT_BENCH, TRAILS, CAMPS, distToPolyline } from '../src/maps/simcoeLayout.js';

const H = SIMCOE.half;

test('#493 both ends of the beach run into a headland that stands out of the lake past the wade limit', () => {
  for (const s of [-1, 1]) {
    const x = s * 86, sz = shoreZ(x);
    assert.ok(heightAt(x, sz + 2) > 5, 'rock where the beach would be');
    assert.ok(heightAt(x, sz - 15) > 3, 'out into the lake, above the water');
    assert.ok(heightAt(x, sz - HEADLAND.out - 10) < 0, 'and the lake beyond its tip');
    assert.ok(heightAt(s * 60, shoreZ(s * 60) + 2) < 2, 'the beach itself is untouched');
  }
});

test('#493 no headland reaches a trail, camp or lookout', () => {
  for (const t of Object.values(TRAILS)) for (const p of t) assert.ok(headland(p.x, p.z) < 0.01, `trail point ${p.x},${p.z}`);
  for (const p of [...CAMPS, ...OBSERVATION]) assert.ok(headland(p.x, p.z) < 0.01, p.id);
});

test('#493 the land carries on past the play area: continuous at the boundary, rising to a ridge in the south', () => {
  for (let x = -H; x <= H; x += 7) assert.ok(Math.abs(farHeightAt(x, H) - heightAt(x, H)) < 1e-9);
  for (let z = -H; z <= H; z += 7) assert.ok(Math.abs(farHeightAt(H, z) - heightAt(H, z)) < 1e-9);
  assert.ok(farHeightAt(0, H + 100) > 25, 'a ridge behind the camps');
});

test('#493 the gate stands across the road past the pull-off', () => {
  assert.ok(distToPolyline(ROAD_GATE.x, ROAD_GATE.z, ROAD) < 0.5);
  assert.ok(Math.hypot(ROAD_GATE.x - ROAD[3].x, ROAD_GATE.z - ROAD[3].z) > 10, 'clear of the pull-off');
});

test('#493 the Point bench stands on the flat granite top', () => {
  const o = OBSERVATION[0], bx = o.x + POINT_BENCH.dx, bz = o.z + POINT_BENCH.dz;
  const feet = [-0.85, 0.85].flatMap((fx) => [-0.25, 0.25].map((fz) => heightAt(bx + fx, bz + fz)));
  assert.ok(Math.min(...feet) > 5, 'up on the bluff');
  assert.ok(Math.max(...feet) - Math.min(...feet) < 0.2, 'level enough that no foot hangs off');
});
