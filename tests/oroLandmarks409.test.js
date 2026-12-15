// #409 Wayfinding landmarks: the tower on the north ridge (#402: a fire tower), the ranger cabin across the lake, the hydro cut.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORO_MAP_MARKS, ORO_HYDRO_CUT, ORO, oroHeight, ORO_TRAILS } from '../src/maps/oroMedonte.js';
import { lakeSD } from '../src/maps/oroWater.js';
import { ORO_TOWER, FAR, tickTower } from '../src/maps/oroLandmarks.js';

test('the tower stands on the north ridge, clear of the trails and the water', () => {
  assert.ok(ORO_TOWER.z < -220 && ORO_TOWER.z > -280, 'on the north ridge');
  assert.ok(oroHeight(ORO_TOWER.x, ORO_TOWER.z) > 12, 'up on the ridge');
  assert.ok(ORO_TOWER.height >= 38 && ORO_TOWER.height <= 50, 'about 40 m');
  // #431 the hiking trail ends at its ladder (outside its legs); the lake fork keeps well clear
  for (const p of ORO_TRAILS[0]) assert.ok(Math.hypot(p.x - ORO_TOWER.x, p.z - ORO_TOWER.z) > ORO_TOWER.base / 2 + 3);
  for (const p of ORO_TRAILS[1]) assert.ok(Math.hypot(p.x - ORO_TOWER.x, p.z - ORO_TOWER.z) > 20);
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

test('#402 the tower is a fire tower: four legs, a cab with a railing, a radio mast and the red light on top', async () => {
  const { buildRadioTower } = await import('../src/maps/oroLandmarks.js');
  const ctx = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  globalThis.document ??= { createElement: () => ({ getContext: () => ctx }) };
  const t = buildRadioTower();
  assert.equal(t.group.name, 'fire-tower');
  assert.ok(t.deckY > 30 && t.deckY < ORO_TOWER.height - 5, 'the cab sits up on the deck, the mast above it');
  assert.ok(Math.abs(t.top - (ORO_TOWER.height + 0.3)) < 1e-9 && Math.abs(t.lamp.position.y - t.top) < 1e-9, 'the red light tops the mast');
  assert.equal(ORO_TOWER.name, 'Fire tower');
  // dusk: the cab glows and the steel catches a warm rim
  const cam = { position: { x: ORO_TOWER.x, y: 0, z: ORO_TOWER.z + 50 } };
  t.world = { x: ORO_TOWER.x, y: 20, z: ORO_TOWER.z };
  tickTower(t, cam, 0, 0); const day = t.glassMat.emissiveIntensity;
  tickTower(t, cam, 1, 0);
  assert.ok(t.glassMat.emissiveIntensity > day + 0.5 && t.steelMat.emissiveIntensity > 0.05);
  assert.ok(t.steelMat.emissive.getHex() !== 0 && t.steelMat.color.getHSL({}).l < 0.2, 'dark steel, warm catch');
});
