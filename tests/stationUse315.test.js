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
  assert.deepEqual(targets.map((t) => t.key).sort(), ['bench', 'board', 'computer', 'door', 'pack']);
  assert.equal(USE_LABELS.computer, 'E · Use computer');
  assert.equal(USE_LABELS.board, 'E · Read board');
  assert.equal(USE_LABELS.door, 'E · Leave for the hunt');
});

test('looking at a station from inside 1.5 m picks it; from further, or looking away, picks nothing', () => {
  for (const key of ['computer', 'board', 'door']) {
    const c = centre(key), into = key === 'door' ? 1 : -1;   // the door is on the front wall (-z), the others on the back wall
    const near = [c.x, 1.6, c.z + into * 1.2], far = [c.x, 1.6, c.z + into * 2.2];
    assert.equal(look(near, c.toArray()), key, `${key} near`);
    assert.equal(look(far, c.toArray()), null, `${key} far`);
    assert.equal(look(near, [c.x, 1.6, c.z + into * 3]), null, `${key} looking away`);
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
