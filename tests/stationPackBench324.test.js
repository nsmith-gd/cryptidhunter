// #324 The packing table and the gear bench are usable: look at them from within 1.5 m and press E.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ctx), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {}, toDataURL: () => '' }) };
const { buildSpareRoom } = await import('../src/apartment/spareRoom.js');
const { useTargets, pickTarget, USE_LABELS } = await import('../src/apartment/stationUse.js');
const { stations, local } = buildSpareRoom();
const targets = useTargets(stations, local);
const groupOf = (key) => stations.find((s) => s.key === key).group;

// Stand `d` metres out from the front face of a station's box (along the group's +z, into the room), eye 1.6 m, look at its middle.
function lookFrom(key, group, [x, y, zFront], d) {
  const at = local(group, x, y, zFront), eye = local(group, x, 0, zFront + d); eye.y = 1.6;
  return pickTarget(targets, eye, at.clone().sub(eye).normalize(), eye)?.key ?? null;
}

test('the pack and bench prompts', () => {
  assert.equal(USE_LABELS.pack, 'E · Pack for the trip');
  assert.equal(USE_LABELS.bench, 'E · Check gear');
});

test('pickTarget finds the packing table and the bench from 1.5 m, not from further away', () => {
  const cases = [['pack', 'shelf', [0.55, 0.9, 0.6]], ['bench', 'bench', [0, 1.1, 0.6]]];
  for (const [key, st, face] of cases) {
    for (const d of [0.6, 1.0, 1.45]) assert.equal(lookFrom(key, groupOf(st), face, d), key, `${key} from ${d} m`);
    for (const d of [1.6, 2.2]) assert.equal(lookFrom(key, groupOf(st), face, d), null, `${key} from ${d} m`);
  }
});

const { demoCareer, packModel, recordPack, commitPacked } = await import('../src/apartment/stationUse.js');
const { Expedition } = await import('../src/hunt/expedition.js');
const door = (k) => new Expedition({ camp: k, loadout: null, mapName: 'Pine Hollow Forest', target: 'Bigfoot', tripCents: k.state.packedTrip.tripCents });

test('the Pack screen numbers: stock, trip cost, cash after paying', () => {
  const k = demoCareer(), m = packModel(k);
  assert.equal(m.stock.lunch, 1);
  assert.equal(m.cash, 25000);
  assert.equal(m.after, 25000 - m.tripCents);
  assert.ok(m.canPack);
  assert.equal(m.why, '');
});

test('pack then door charges exactly once, however often you press or walk back', () => {
  const k = demoCareer();
  assert.ok(recordPack(k).ok);
  assert.ok(recordPack(k).duplicate);               // a second press records nothing new
  assert.equal(k.ledger.cash, 25000);               // packing itself charges nothing
  assert.equal(k.state.camp.stock.lunch, 0);        // the lunch went into the pack
  const ex = door(k), cost = k.state.packedTrip.tripCents;
  const r = commitPacked(k, ex);
  assert.ok(r.ok && !r.duplicate);
  assert.equal(k.ledger.cash, 25000 - cost);
  assert.ok(commitPacked(k, ex).duplicate);
  assert.ok(commitPacked(k, door(k)).duplicate);    // even a fresh door panel won't charge the packed trip again
  assert.equal(ex.commit().duplicate, true);        // nor the door's own COMMIT button afterwards
  assert.equal(k.ledger.cash, 25000 - cost);
  assert.equal(packModel(k).committed, true);
});

test('packing with too little cash is disabled and says why', () => {
  const k = demoCareer();
  k.ledger.cash = 500;
  const m = packModel(k);
  assert.equal(m.canPack, false);
  assert.match(m.why, /Not enough cash: the trip costs \$\d+.*you have \$5/);
  const r = recordPack(k);
  assert.equal(r.ok, false);
  assert.equal(k.state.packedTrip, undefined);
  assert.equal(commitPacked(k, null), null);         // nothing packed: the door has nothing to commit
});

const { benchModel, conditionWord } = await import('../src/apartment/stationUse.js');
test('the bench lists owned gear with its condition, and copes with none', () => {
  const k = demoCareer();
  const rows = benchModel(k);
  assert.ok(rows.find((r) => r.key === 'camera' && r.word === 'Good'));
  assert.equal(rows.find((r) => r.key === 'bait').count, 3);
  k.state.gearCondition = { flashlight: 0.4 };
  assert.equal(benchModel(k).find((r) => r.key === 'flashlight').word, 'Damaged');
  k.state.camp.owned = ['boots'];
  assert.equal(benchModel(k).find((r) => r.key === 'boots').name, 'Hiking boots');
  k.state.gear = {}; k.state.camp.owned = [];
  assert.deepEqual(benchModel(k), []);
  assert.equal(conditionWord(0.6), 'Worn');
});
