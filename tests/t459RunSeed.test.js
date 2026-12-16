// #459 Each run's own Gouger route and lead signs (from the run seed), and a read that leans toward where it is now.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORO_GAME, ORO_LEAD_TRAIL } from '../src/maps/oroMedonte.js';
import { planRunRoute, LEADS } from '../src/clues/leadSigns.js';
import { makeRng } from '../src/core/rng.js';
import { wedgeFor, leanWedge, headingOf, angleDiff, WEDGE } from '../src/clues/signWedge.js';

const zones = [{ name: 'the rock den', x: -90, z: -275, r: 6 }, { name: 'the feeding meadow', x: -20, z: -170, r: 12 }];
const cfg = { ...LEADS, tail: [120, 150], run: { contour: 40, shift: [8, 24], minLeads: 2, maxRoute: 1300 } };
const plan = (seed) => planRunRoute(ORO_LEAD_TRAIL, ORO_GAME, zones, makeRng(seed), undefined, cfg);

test('#459 the same seed replays the same route; different seeds differ', () => {
  assert.deepEqual(plan(42), plan(42));
  const firsts = new Set(), starts = new Set(), beds = new Set();
  for (let s = 1; s <= 20; s++) { const p = plan(s * 7919); firsts.add(Math.round(p.leads[0].s)); starts.add(`${p.start.zone}/${p.start.path}/${p.start.dir}`); beds.add(`${Math.round(p.zone.x / 20)},${Math.round(p.zone.z / 20)}`); }
  assert.ok(firsts.size >= 10, `first sign spots ${firsts.size}`);
  assert.ok(starts.size >= 3, `starts ${[...starts]}`);
  assert.ok(beds.size >= 4, `beds ${[...beds]}`);
});

test('#459 every route: 2+ leads on the trail, the last one crossed is the fresh one, bedded a tail past it', () => {
  for (let s = 1; s <= 40; s++) {
    const p = plan(s);
    assert.ok(p.leads.length >= 2);
    assert.equal(p.leads.filter((l) => l.last).length, 1);
    assert.ok(p.leads[p.via.filter((v) => v.lead != null).at(-1).lead].last, 'the last sign on its walk is the fresh one');
    assert.ok(p.zone.tail >= 120 && p.zone.tail <= 150, `tail ${p.zone.tail}`);
    assert.ok(p.metres <= 1300);
    for (const l of p.leads) assert.ok(Math.abs(l.shift) >= 7 && Math.abs(l.shift) <= 25, `shift ${l.shift}`);
    assert.ok(zones.some((z) => z.name === p.start.zone));
  }
});

test('#459 a read leans toward the animal: never more than WEDGE.lean off the line to it', () => {
  const at = { x: 0, z: 0 }, beast = { x: 50, z: 0 };
  const w = wedgeFor({ id: 3, at, ahead: { x: 0, z: 20 } });   // its route went +z; it's now off to +x
  leanWedge(w, beast);
  assert.ok(angleDiff(w.heading, headingOf(50, 0)) <= WEDGE.lean * Math.PI / 180 + 1e-9);
  const v = wedgeFor({ id: 3, at, ahead: { x: 20, z: 3 } }), h0 = v.heading;
  leanWedge(v, beast);
  assert.ok(Math.abs(v.heading - h0) < 1e-9, 'already pointing at it: unchanged');
});
