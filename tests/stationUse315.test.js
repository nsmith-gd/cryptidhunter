// #315 Using the stations: what you look at within 1.5 m gets the prompt; the shop spends base-camp cash.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buy, shopModel } from '../src/l01/basecamp.js';
import { Expedition } from '../src/hunt/expedition.js';

// The room paints its textures on canvases: a no-op 2D context is enough to build it here.
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ctx), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {}, toDataURL: () => '' }) };
const { buildSpareRoom } = await import('../src/apartment/spareRoom.js');
const { useTargets, pickTarget, demoCareer, resultLine, USE_LABELS, REACH } = await import('../src/apartment/stationUse.js');
const { stations, local } = buildSpareRoom();
const targets = useTargets(stations, local);
const look = (from, at) => { const eye = new THREE.Vector3(...from), dir = new THREE.Vector3(...at).sub(eye).normalize(); return pickTarget(targets, eye, dir, eye)?.key ?? null; };
const centre = (key) => targets.find((t) => t.key === key).box.getCenter(new THREE.Vector3());

test('five usable stations with their prompts', () => {
  assert.deepEqual(targets.map((t) => t.key).sort(), ['bench', 'board', 'computer', 'door', 'shelf']);
  assert.equal(USE_LABELS.shelf, 'E · Pack for the trip');
  assert.equal(USE_LABELS.bench, 'E · Check your gear');
  assert.equal(USE_LABELS.computer, 'E · Use computer');
  assert.equal(USE_LABELS.board, 'E · Read board');
  assert.equal(USE_LABELS.door, 'E · Leave for the hunt');
});

test('looking at a station from inside 1.5 m picks it; from further, or looking away, picks nothing', () => {
  for (const key of ['computer', 'board', 'door', 'shelf', 'bench']) {
    const g = stations.find((st) => st.key === key).group, c = centre(key);
    const out = local(g, 0, 0, 1).sub(local(g, 0, 0, 0)).setY(0).normalize();   // the way the station faces, into the room
    const front = targets.find((t) => t.key === key).box, half = Math.abs(out.x) > 0.5 ? (front.max.x - front.min.x) / 2 : (front.max.z - front.min.z) / 2;
    const at = (d) => [c.x + out.x * (half + d), 1.6, c.z + out.z * (half + d)];
    assert.equal(look(at(1.0), c.toArray()), key, `${key} near`);
    assert.equal(look(at(1.9), c.toArray()), null, `${key} far`);
    const up = at(1.0); up[1] = 6; assert.equal(look(at(1.0), up), null, `${key} looking at the ceiling`);   // (turning round in the hall faces the next station)
  }
  assert.equal(REACH, 1.5);
});

test('the demo career: cash, credibility and a last-trip line; buying drops the cash', () => {
  const k = demoCareer();
  assert.equal(k.ledger.cash, 25000);
  assert.equal(k.state.research.credibility, 3);
  assert.match(resultLine(k), /Made it out: \+\$84/);
  const row = shopModel(k.state, k.ledger.cash).find((r) => r.canBuy);
  const r = buy(k.ledger, k.state, row.id);
  assert.ok(r.ok);
  assert.equal(k.ledger.cash, 25000 - row.cents);
});

test('the door plans and commits a trip on the demo career', () => {
  const k = demoCareer();
  const ex = new Expedition({ camp: k, loadout: null, mapName: 'Pine Hollow Forest', target: 'Bigfoot' });
  assert.equal(ex.plan().cash, 25000);
  const r = ex.commit();
  assert.ok(r.ok);
  assert.equal(k.ledger.cash, 25000 - r.charged);
});

test('the packing table lists the kit and the trip; the bench lists gear with its condition', async () => {
  const { ownedGear, packList, conditionWord } = await import('../src/apartment/stationUse.js');
  const k = demoCareer();
  const pack = packList(k.state);
  assert.ok(pack.some((i) => i.name === 'Packed lunch' && i.home));
  assert.ok(pack.some((i) => /bait/.test(i.name)));
  const gear = ownedGear(k.state);
  const fl = gear.find((g) => g.key === 'flashlight');
  assert.equal(fl.condition, 0.6);
  assert.equal(conditionWord(fl.condition), 'TIRED');
  assert.equal(conditionWord(1), 'GOOD');
});
