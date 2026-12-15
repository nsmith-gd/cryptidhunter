// #431 The fire tower: named so, seated in its footings, no stand-in pop, a ladder you climb (hands free) to a deck you
// walk round; the hiking trail runs on from the upper campsite to its ladder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ORO_TOWER, FAR, buildRadioTower, tickTower } from '../src/maps/oroLandmarks.js';
import { ORO_TRAILS, ORO_MAP_MARKS, oroHeight } from '../src/maps/oroMedonte.js';
import { Ladders, LADDER } from '../src/ladder.js';
import { pointAtArc, polylineLength } from '../src/clues/leadSigns.js';

const ctx = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
globalThis.document ??= { createElement: () => ({ getContext: () => ctx }) };

test('it is a fire tower on the map and in the scene', () => {
  assert.equal(ORO_TOWER.name, 'Fire tower');
  assert.equal(ORO_MAP_MARKS.find((m) => m.kind === 'tower').name, 'Fire tower');
  assert.equal(buildRadioTower().group.name, 'fire-tower');
});

test('each leg runs down into a footing at the ground under it (none floats)', () => {
  const feet = [-0.6, -1.4, 0.2, -0.3];
  const t = buildRadioTower({ feet });
  const box = new THREE.Box3().setFromObject(t.group.children[0]);   // the steel
  assert.ok(box.min.y <= Math.min(...feet) - 0.4, `steel reaches ${box.min.y.toFixed(2)}`);
  for (let i = 0; i < 4; i++) {   // the leg's line at its footing's height is inside the footing
    const f = t.legAt(i, feet[i]), up = t.legAt(i, feet[i] + 0.3);
    assert.ok(Math.hypot(f.x - up.x, f.z - up.z) < 0.2);
  }
});

test('the far stand-in thickens smoothly with distance (no switch-over pop) and hides inside the tower near by', () => {
  const t = buildRadioTower();
  t.world = { x: 0, y: 0, z: 0 };
  const at = (d) => { tickTower(t, { position: { x: 0, y: 0, z: d } }, 0, 0); return { on: t.core.visible, k: t.coreMats[0].userData.thick.value }; };
  assert.equal(at(FAR.coreFrom - 1).on, false);
  assert.ok(at(FAR.coreFrom + 0.5).k < 0.001, 'switched on at its thinnest (inside the real legs and cab)');
  let last = 0;
  for (let d = FAR.coreFrom; d <= FAR.coreFull + 20; d += 1) {
    const { k } = at(d);
    assert.ok(k >= last - 1e-9 && k - last < 0.03, `smooth at ${d} m`);
    last = k;
  }
  assert.ok(last > 0.999);
  // near widths: inside the real pieces (legs 0.42, girts 0.24, cab, mast 0.16)
  const aW = t.core.children[0].geometry.attributes.aW;
  let maxNear = 0; for (let i = 0; i < aW.count; i++) maxNear = Math.max(maxNear, aW.getX(i));
  assert.ok(maxNear <= 0.4 + 1e-6, 'steel stand-in pieces no thicker than the real legs up close');
});

test('the deck is wide enough to walk round the cab, and the ladder runs from the ground to the gate', () => {
  const t = buildRadioTower({ ladderFoot: -0.8 });
  assert.ok(t.deckHalf - t.cabHalf > 1.0, 'a walkway round the cab');
  assert.ok(Math.abs(t.ladder.bottom.y + 0.8) < 1e-6 && Math.abs(t.ladder.top.y - t.deckTop) < 1e-6);
  assert.ok(t.ladder.bottom.z > ORO_TOWER.base / 2, 'outside the legs');
  assert.ok(t.ladder.exit.z < t.railHalf - 0.35 && t.ladder.exit.z > t.cabHalf + 0.35, 'you step on between the rail and the cab');
});

function rig({ hands = true } = {}) {
  const keys = new Set();
  const input = { down: (...k) => k.some((c) => keys.has(c)), locked: true };
  const player = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), yaw: 0, stamina: 1, handsFree: () => hands };
  const l = { name: 'Fire tower', bottom: new THREE.Vector3(0, 0, 4), top: new THREE.Vector3(0, 37.3, 3.6), out: { x: 0, z: 1 },
    exit: new THREE.Vector3(0, 37.301, 2.55), deck: { x: 0, z: 0, y: 37.3, half: 3.3 } };
  const notes = [];
  const lad = new Ladders({ player, input, ladders: [l], notify: (m) => notes.push(m), prompt: false, keys: false });
  return { keys, player, l, lad, notes };
}

test('E at the foot facing it gets you on; W climbs to the deck; on the deck the map knows where you are; back down', () => {
  const { keys, player, l, lad } = rig();
  player.position.set(0, 0, 4 + LADDER.stand + 0.3); player.yaw = 0;   // facing -z: toward the tower
  lad.update();
  assert.equal(lad.offer?.at, 'foot');
  assert.ok(lad.mount());
  keys.add('KeyW');
  let t = 0;
  while (lad.active && t < 60) { lad.override(0.1); t += 0.1; }
  assert.ok(!lad.active && Math.abs(player.position.y - l.exit.y) < 1e-6 && Math.abs(player.position.z - l.exit.z) < 1e-6, 'on the deck');
  assert.ok(t > 20 && t < 35, `${t.toFixed(1)} s up ${l.top.y} m`);
  assert.ok(lad.onDeck(), 'on the deck');
  keys.delete('KeyW');
  player.yaw = Math.PI;   // facing +z: out over the gate
  lad.update();
  assert.equal(lad.offer?.at, 'top');
  assert.ok(lad.mount());
  keys.add('KeyS');
  t = 0;
  while (lad.active && t < 60) { lad.override(0.1); t += 0.1; }
  assert.ok(!lad.active && player.position.y < 0.01, 'back at the foot');
  assert.equal(lad.onDeck(), null);
});

test('not facing it, or hands full: no climb', () => {
  const { player, lad, notes } = rig({ hands: false });
  player.position.set(0, 0, 4.6); player.yaw = Math.PI;   // back to the ladder
  lad.update(); assert.equal(lad.offer, null);
  player.yaw = 0; lad.update();
  assert.equal(lad.mount(), false);
  assert.match(notes[0], /hands/i);
});

test('the hiking trail runs on from the upper campsite up to the fire tower\'s ladder', () => {
  const tr = ORO_TRAILS[0], end = tr.at(-1);
  const ladderFoot = { x: ORO_TOWER.x, z: ORO_TOWER.z + ORO_TOWER.base / 2 + 0.35 };
  assert.ok(Math.hypot(end.x - ladderFoot.x, end.z - ladderFoot.z) < 8, 'ends at the ladder');
  const camp = { x: 80, z: -210 };
  assert.ok(tr.some((p) => Math.hypot(p.x - camp.x, p.z - camp.z) < 1), 'still through the upper campsite');
  // a continuous line: no step longer than a few metres
  for (let i = 1; i < tr.length; i++) assert.ok(Math.hypot(tr[i].x - tr[i - 1].x, tr[i].z - tr[i - 1].z) < 6);
  // the last leg climbs, but not as a wall
  const L = polylineLength(tr), a = pointAtArc(tr, L - 40);
  assert.ok(Math.abs(oroHeight(end.x, end.z) - oroHeight(a.x, a.z)) < 10);
});
