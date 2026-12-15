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

test('it stands on #423\'s footings and its stand-in still fades in (no pop); the sign points to the ladder', () => {
  const t = buildRadioTower();
  assert.equal(t.footings.length, 4);
  for (let i = 0; i < 4; i++) { const f = t.legAt(i, 0); assert.ok(t.footings.some((p) => Math.hypot(p.x - f.x, p.z - f.z) < 0.01), 'a footing under each leg'); }
  t.world = { x: 0, y: 0, z: 0 };
  let last = 0;
  for (let d = FAR.fade[0] - 5; d <= FAR.fade[1] + 5; d += 1) {
    tickTower(t, { position: { x: 0, y: 0, z: d } }, 0, 0);
    assert.ok(t.fade.value - last < 0.03, `smooth at ${d} m`); last = t.fade.value;
  }
});

test('the deck is wide enough to walk round the cab, and the ladder runs up the east face from the bench to the deck', () => {
  const t = buildRadioTower({ ladderFoot: 0.3 });
  assert.ok(t.deckHalf - t.cabHalf > 1.0, 'a walkway round the cab');
  assert.ok(Math.abs(t.ladder.bottom.y - 0.3) < 1e-6 && Math.abs(t.ladder.top.y - t.deckTop) < 1e-6);
  assert.ok(t.ladder.bottom.x > ORO_TOWER.base / 2 && t.ladder.out.x === 1, 'outside the east legs');
  assert.ok(Math.abs(t.ladder.bottom.z - t.gate.z) > 3, 'clear of the closed stair\'s gate');
  assert.ok(t.ladder.exit.x < t.railHalf - 0.35 && t.ladder.exit.x > t.cabHalf + 0.35, 'you step on between the rail and the cab');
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
  const ladderFoot = { x: ORO_TOWER.x + ORO_TOWER.base / 2 + 0.35, z: ORO_TOWER.z };
  assert.ok(Math.hypot(end.x - ladderFoot.x, end.z - ladderFoot.z) < 8, `ends by the ladder (${Math.hypot(end.x - ladderFoot.x, end.z - ladderFoot.z).toFixed(1)} m)`);
  const camp = { x: 80, z: -210 };
  assert.ok(tr.some((p) => Math.hypot(p.x - camp.x, p.z - camp.z) < 1), 'still through the upper campsite');
  // a continuous line: no step longer than a few metres
  for (let i = 1; i < tr.length; i++) assert.ok(Math.hypot(tr[i].x - tr[i - 1].x, tr[i].z - tr[i - 1].z) < 6);
  // the last leg climbs, but not as a wall
  const L = polylineLength(tr), a = pointAtArc(tr, L - 40);
  assert.ok(Math.abs(oroHeight(end.x, end.z) - oroHeight(a.x, a.z)) < 10);
});
