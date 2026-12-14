// #402 The lookout's bearing on the paper map is the bearing on the compass: from anywhere on Oro-Medonte, the angle
// from a point to the lookout's ringed dot on the map (north up) equals the compass heading you read when you turn
// to face the lookout in the world, within 1 degree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FieldMap } from '../src/nav/fieldMap.js';
import { ORO_TOWER } from '../src/maps/oroLandmarks.js';
import { ORO_MAP_MARKS, ORO } from '../src/maps/oroMedonte.js';

const BOUNDS = ORO.half;   // the map's bounds, as the paper map is drawn
const project = (x, z) => FieldMap.prototype.project.call({ map: { bounds: BOUNDS } }, x, z);
const deg = (r) => ((r * 180 / Math.PI) % 360 + 360) % 360;
const diff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
// the compass: heading h = -yaw (0 = north, 90 = east); facing direction (-sin yaw, -cos yaw)
const compassFacing = (fx, fz) => { const yaw = Math.atan2(-fx, -fz); return deg(-yaw); };

test('#402 the map bearing from a point to the lookout equals the compass bearing within 1°', () => {
  const mark = ORO_MAP_MARKS.find((m) => m.kind === 'tower');
  assert.deepEqual([mark.x, mark.z], [ORO_TOWER.x, ORO_TOWER.z], 'the map symbol stands where the lookout stands');
  const [tx, ty] = project(mark.x, mark.z);
  let worst = 0, n = 0;
  for (let x = -300; x <= 300; x += 37) for (let z = -300; z <= 300; z += 41) {
    if (Math.hypot(x - ORO_TOWER.x, z - ORO_TOWER.z) < 30) continue;
    const [px, py] = project(x, z);
    const onMap = deg(Math.atan2(tx - px, -(ty - py)));          // up the page is north
    const onCompass = compassFacing(ORO_TOWER.x - x, ORO_TOWER.z - z);
    worst = Math.max(worst, diff(onMap, onCompass)); n++;
  }
  assert.ok(n > 200 && worst < 1, `worst ${worst.toFixed(3)}° over ${n} points`);
});

test('#402 from the car (south end) the lookout is a little east of due north on both', () => {
  const car = { x: -25, z: 300 };   // the car park (map.exit)
  const b = compassFacing(ORO_TOWER.x - car.x, ORO_TOWER.z - car.z);
  const [px, py] = project(car.x, car.z), [tx, ty] = project(ORO_TOWER.x, ORO_TOWER.z);
  assert.ok(b > 0 && b < 10, `about N: ${b.toFixed(1)}°`);
  assert.ok(diff(b, deg(Math.atan2(tx - px, -(ty - py)))) < 1);
  const src = readFileSync(new URL('../src/nav/fieldMap.js', import.meta.url), 'utf8');
  assert.match(src, /an inked fire lookout/);
  assert.match(src, /heading, 0 = north/);
});
