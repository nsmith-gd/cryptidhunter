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
