// #398 Tracker reads: a picked-up trail is short, and each sign reads (and looks) its real age.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORO_GAME, ORO_TRAILS } from '../src/maps/oroMedonte.js';
import { planPathLeadRoute, LEADS } from '../src/clues/leadSigns.js';
import { ageRead, freshLook, gaitRead, storyAge, TRACKER } from '../src/clues/trailHint.js';

const zones = [{ name: 'den', x: -90, z: -275, r: 6 }, { name: 'meadow', x: -20, z: -170, r: 12 }];
const plan = (seed) => { const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); return planPathLeadRoute(ORO_TRAILS[0], ORO_GAME, zones, rand, undefined, { ...LEADS, tail: [120, 150] }); };
const routeMetres = (via, from) => { let m = 0; for (let i = from + 1; i < via.length; i++) m += Math.hypot(via[i].x - via[i - 1].x, via[i].z - via[i - 1].z); return m; };

test('the first lead a hiker meets from the car is the last it crossed, and it beds 120-150 m on round its path', () => {
  for (const seed of [1, 7, 11, 42, 398, 9001]) {
    const p = plan(seed);
    const near = p.leads.reduce((a, b) => (b.s < a.s ? b : a));
    assert.ok(near.last, 'the car-side lead is marked last');
    const leadOrder = p.via.filter((v) => v.lead != null).map((v) => v.lead);
    assert.equal(leadOrder.at(-1), p.leads.indexOf(near), 'crossed last');
    const i = p.via.findIndex((v) => v.lead === p.leads.indexOf(near));
    const tail = routeMetres(p.via, i) + Math.hypot(p.zone.x - p.via.at(-1).x, p.zone.z - p.via.at(-1).z);
    assert.ok(tail >= 110 && tail <= 160, `seed ${seed}: ${tail.toFixed(0)} m from the lead to its bed`);
    assert.ok(Math.hypot(p.zone.x - near.x, p.zone.z - near.z) <= 150, 'its bed is within 150 m of the lead');
    assert.ok(p.via.slice(i).some((v) => v.graze), 'it stops to graze on the way');
  }
});

test('without a tail the route still ends at a bed zone (other maps, #352)', () => {
  let seed = 11; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const p = planPathLeadRoute(ORO_TRAILS[0], ORO_GAME, zones, rand);
  assert.ok(zones.includes(p.zone));
  assert.ok(!p.leads.some((l) => l.last));
});

test('age reads go by when it really left the sign, oldest to freshest', () => {
  assert.equal(ageRead(60), 'Still damp, very close');
  assert.equal(ageRead(15 * 60), 'Fresh, minutes');
  assert.equal(ageRead(70 * 60), 'This afternoon');
  assert.equal(ageRead(5 * 3600), 'Old, hours');
  // a sign the fast-forward laid 30 s before the walk ended is TRACKER.scale x older in the story
  const c = { age: 30, head: 30 * (TRACKER.scale - 1) };
  assert.equal(storyAge(c), 30 * TRACKER.scale);
  assert.equal(storyAge({ age: 12 }), 12, 'a sign left in play is its real age');
});

test('fresh signs look crisper than old ones', () => {
  assert.equal(freshLook(0), 1);
  assert.equal(freshLook(TRACKER.faded + 60), 0);
  assert.ok(freshLook(20 * 60) > freshLook(60 * 60));
});

test('gait reads walking, grazing and fleeing', () => {
  assert.match(gaitRead('walking'), /walking/);
  assert.match(gaitRead('grazing'), /grazing/);
  assert.match(gaitRead('fleeing'), /running/);
});
