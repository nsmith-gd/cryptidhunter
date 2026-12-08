// #365 Bass Lake's shaped shore and Bass Creek's carved channel: the water you see is where wading starts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { oroHeight } from '../src/maps/oroMedonte.js';
import { WATER, LAKE, lakeSD, lakeBed, shoreR, creekInfo, creekAt, creekWaterHalf } from '../src/maps/oroWater.js';

test('the shoreline is irregular, not a circle', () => {
  const rs = Array.from({ length: 72 }, (_, i) => shoreR((i / 72) * Math.PI * 2));
  assert.ok(Math.max(...rs) - Math.min(...rs) > 10, `shore radius range ${Math.min(...rs).toFixed(1)}..${Math.max(...rs).toFixed(1)}`);
});

test('the lake bed shelves from the beach to deep water past wading depth', () => {
  assert.ok(lakeBed(-0.5) > WATER.lakeLevel - 0.1, 'beach is barely under water');
  assert.ok(WATER.lakeLevel - lakeBed(-40) > WATER.wadeDepth, 'the middle is too deep to wade');
  let prev = Infinity;
  for (let o = 0; o < 60; o += 2) { const b = lakeBed(-o); assert.ok(b <= prev + 1e-9); prev = b; }
});

test('inside the shoreline the ground sits under the water line, outside it sits above', () => {
  let wetIn = 0, dryOut = 0, n = 0;
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2, r = shoreR(a);
    const inX = LAKE.x + Math.cos(a) * (r - 3), inZ = LAKE.z + Math.sin(a) * (r - 3);
    const outX = LAKE.x + Math.cos(a) * (r + 3), outZ = LAKE.z + Math.sin(a) * (r + 3);
    if (oroHeight(inX, inZ) < WATER.lakeLevel) wetIn++;
    if (oroHeight(outX, outZ) > WATER.lakeLevel) dryOut++;
    n++;
    assert.ok(lakeSD(inX, inZ) < 0 && lakeSD(outX, outZ) > 0);
  }
  assert.ok(wetIn / n > 0.95 && dryOut / n > 0.95, `wet in ${wetIn}/${n}, dry out ${dryOut}/${n}`);
});

test('Bass Creek runs downhill in a carved bed and its water sits in the channel', () => {
  const C = creekInfo();
  assert.ok(C && C.pts.length > 50);
  // #385 the water line runs downhill; the bed under it rises and falls (pools and riffles), always under the water
  for (let i = 1; i < C.surf.length; i++) assert.ok(C.surf[i] <= C.surf[i - 1] + 1e-6, `water line rises at ${i}`);
  for (let i = 0; i < C.bed.length; i++) assert.ok(C.bed[i] < C.surf[i] - 0.05, `bed out of the water at ${i}`);
  let under = 0, n = 0;
  for (let i = 5; i < C.pts.length - 5; i += 3) {
    const p = C.pts[i], ck = creekAt(p.x, p.z);
    if (!ck) continue;
    n++;
    if (oroHeight(p.x, p.z) < ck.surface - 0.05) under++;
    assert.ok(creekWaterHalf(ck.s) > ck.halfBed);
  }
  assert.ok(n > 20 && under / n > 0.9, `channel centre under the water surface ${under}/${n}`);
});

test('no dry hollows below the water line: beside the creek and round the lake, ground under the water is drawn as water', async () => {
  const { oroWaterAt } = await import('../src/maps/oroMedonte.js');
  const C = creekInfo(), holes = [];
  for (let i = 2; i < C.pts.length - 2; i += 2) {
    const p = C.pts[i], a = C.pts[i - 2], b = C.pts[i + 2], L = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L;
    for (const o of [-12, -9, -6, -4.5, -3, 3, 4.5, 6, 9, 12]) {
      const x = p.x + nx * o, z = p.z + nz * o, ck = creekAt(x, z);
      if (!ck || lakeSD(x, z) < 4 || oroWaterAt(x, z)) continue;
      if (oroHeight(x, z) < ck.surface - 0.02) holes.push([+x.toFixed(0), +z.toFixed(0)]);
    }
  }
  for (let i = 0; i < 180; i++) {
    const a = (i / 180) * Math.PI * 2;
    for (let o = 4; o <= 40; o += 4) {
      const x = LAKE.x + Math.cos(a) * (shoreR(a) + o), z = LAKE.z + Math.sin(a) * (shoreR(a) + o);
      if (!oroWaterAt(x, z) && !creekAt(x, z) && oroHeight(x, z) < WATER.lakeLevel) holes.push([+x.toFixed(0), +z.toFixed(0)]);
    }
  }
  assert.equal(holes.length, 0, `dry ground under the water line at ${JSON.stringify(holes.slice(0, 6))}`);
});
