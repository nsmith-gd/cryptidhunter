// #409 Wayfinding landmarks: the radio tower on the north ridge, the ranger cabin across the lake, the hydro cut.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORO_MAP_MARKS, ORO_HYDRO_CUT, ORO, oroHeight, ORO_TRAILS } from '../src/maps/oroMedonte.js';
import { lakeSD } from '../src/maps/oroWater.js';
import { ORO_TOWER, FAR, tickTower } from '../src/maps/oroLandmarks.js';

test('the tower stands on the north ridge, clear of the trails and the water', () => {
  assert.ok(ORO_TOWER.z < -220 && ORO_TOWER.z > -280, 'on the north ridge');
  assert.ok(oroHeight(ORO_TOWER.x, ORO_TOWER.z) > 12, 'up on the ridge');
  assert.ok(ORO_TOWER.height >= 38 && ORO_TOWER.height <= 50, 'about 40 m');
  for (const t of ORO_TRAILS) for (const p of t) assert.ok(Math.hypot(p.x - ORO_TOWER.x, p.z - ORO_TOWER.z) > 20);
  assert.ok(lakeSD(ORO_TOWER.x, ORO_TOWER.z) > 50);
});

test('the cabin is on the lake\'s far shore, and both are on the paper map', () => {
  const cabin = ORO_MAP_MARKS.find((m) => m.kind === 'cabin'), tower = ORO_MAP_MARKS.find((m) => m.kind === 'tower');
  assert.ok(tower && cabin && tower.name && cabin.name);
  assert.ok(cabin.x > ORO.lake.x, 'east of the lake, across from the shore');
  const sd = lakeSD(cabin.x, cabin.z); assert.ok(sd > 4 && sd < 15, `just up from the water (${sd.toFixed(1)} m)`);
});

test('the hydro cut runs from the lake shore to the tower', () => {
  assert.deepEqual(ORO_HYDRO_CUT.to, { x: ORO_TOWER.x, z: ORO_TOWER.z });
  assert.ok(lakeSD(ORO_HYDRO_CUT.from.x, ORO_HYDRO_CUT.from.z) < 6, 'it ends at the shore');
});

test('far off, the tower is drawn nearer and smaller in the same line of sight (inside the camera\'s far plane)', () => {
  const mk = () => ({ position: { set(x, y, z) { Object.assign(this, { x, y, z }); } }, scale: { v: 1, setScalar(v) { this.v = v; } } });
  const group = mk(), core = { visible: false, scale: { set() {} } }, lampMat = { color: { setRGB() {} } }, glow = { scale: { setScalar() {} } };
  const tower = { group, core, lampMat, glowMat: {}, glow, world: { x: 300, y: 20, z: 0 } };
  tickTower(tower, { position: { x: 0, y: 0, z: 0 } }, 0, 0);
  const d = Math.hypot(300, 20), k = FAR.keepWithin / d;
  assert.ok(Math.abs(group.scale.v - k) < 1e-9);
  assert.ok(Math.abs(Math.hypot(group.position.x, group.position.y, group.position.z) - FAR.keepWithin) < 1e-6);
  assert.ok(Math.abs(group.position.y / group.position.x - 20 / 300) < 1e-9, 'same direction');
  assert.ok(FAR.keepWithin < 200 && core.visible);
});
