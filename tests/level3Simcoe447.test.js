import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MENU_ITEMS, developerHtml } from '../src/menu.js';
import { SETTLEMENT } from '../src/evidence/evidence.js';
import { PARKING, EXIT } from '../src/maps/simcoeLayout.js';

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('#447 the Developer page lists Level 3 · Lake Simcoe, opening ?map=simcoe&dev', () => {
  const g = MENU_ITEMS.gyms.find((x) => x.id === 'gym-level3');
  assert.ok(g);
  assert.equal(g.href, 'index.html?map=simcoe&dev');
  assert.equal(g.label, 'Level 3 · Lake Simcoe (greybox)');
  assert.ok(!g.pending);
  assert.ok(developerHtml().includes('id="gym-level3" href="index.html?map=simcoe&dev"'));
});

test('#447 Lake Simcoe pays out to $1,200 and the trip costs $150', () => {
  assert.equal(SETTLEMENT.ceilingByMap.simcoe, 1200);
  const s = src('src/maps/simcoe.js');
  assert.match(s, /tripCents: 15000/);
  assert.match(s, /vehicle: 'car'/);
  assert.match(src('src/main.js'), /tripCents: map\.tripCents \?\?/);
  assert.match(src('src/main.js'), /vehicle: map\.vehicle \?\?/);
});

test('#447 you start at the pull-off beside the car, and the road exit is the car', () => {
  assert.deepEqual({ x: EXIT.x, z: EXIT.z }, PARKING);
  const s = src('src/maps/simcoe.js');
  assert.match(s, /playerStart: \{ x: PARKING\.x - 3, z: PARKING\.z - 4/);
  assert.match(s, /exit: \{ x: EXIT\.x \+ 2, z: EXIT\.z \+ 6/);
  // the tent and fire kit take slots 1-2 on a level-3 trip
  assert.match(src('src/main.js'), /loadout\.setSlots\(\['tent', 'fireKit'/);
});
