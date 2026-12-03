import test from 'node:test';
import assert from 'node:assert/strict';
import { KICK, kickPiece, stepPiece } from '../src/l01/kickables.js';

const piece = (o = {}) => ({ x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, yaw: 0, roll: 0, spin: 0, lying: false, tipping: null, flutter: 0, phase: 0, moving: false, shape: 'can', r: 0.05, h: 0.055, mass: 0.8, ...o });
const open = { wall: () => null, floor: () => 0, wet: () => false };
const run = (pc, env = open, secs = 6) => { let wall = 0; for (let t = 0; t < secs && (pc.moving || t === 0); t += 1 / 60) wall = Math.max(wall, stepPiece(pc, 1 / 60, env).wallHit); return wall; };
const r0 = () => 0.5;

test('running into an upright can tips it over and it rolls off along your path', () => {
  const pc = piece();
  const k = kickPiece(pc, { x: 1, z: 0 }, 5, false, r0);
  assert.ok(k.tipped && pc.lying, 'it tipped');
  run(pc);
  assert.ok(pc.x > 2, `rolled ${pc.x.toFixed(2)} m`);
  assert.equal(pc.moving, false, 'and settled');
});

test('a crouched nudge only shifts it a little, and does not tip it', () => {
  const pc = piece();
  const k = kickPiece(pc, { x: 1, z: 0 }, 1.2, true, r0);
  assert.ok(k.soft && !k.tipped);
  run(pc);
  assert.ok(pc.x > 0 && pc.x < 0.2, `nudged ${pc.x.toFixed(3)} m`);
});

test('a faster kick sends it further', () => {
  const walk = piece(), sprint = piece();
  kickPiece(walk, { x: 1, z: 0 }, 2.5, false, r0); kickPiece(sprint, { x: 1, z: 0 }, 6, false, r0);
  run(walk); run(sprint);
  assert.ok(sprint.x > walk.x * 1.5, `${walk.x.toFixed(2)} vs ${sprint.x.toFixed(2)}`);
});

test('a can stops against a wall and stays on its side of it', () => {
  const pc = piece();
  const wallEnv = { ...open, wall: (x, z, r) => (x + r > 1 ? { nx: -1, nz: 0, depth: x + r - 1 } : null) };
  kickPiece(pc, { x: 1, z: 0 }, 6, false, r0);
  const hit = run(pc, wallEnv, 10);
  assert.ok(hit > 0.25, 'it struck the wall');
  assert.ok(pc.x + pc.r <= 1.0001, `it rests at ${pc.x.toFixed(3)}`);
  assert.equal(pc.moving, false);
});

test('a heavy paint tin goes less far than an empty can', () => {
  const can = piece(), paint = piece({ mass: KICK.names['sewer:pool-tin'].mass, r: 0.1, h: 0.09 });
  kickPiece(can, { x: 1, z: 0 }, 4, false, r0); kickPiece(paint, { x: 1, z: 0 }, 4, false, r0);
  run(can); run(paint);
  assert.ok(paint.x < can.x, `${paint.x.toFixed(2)} vs ${can.x.toFixed(2)}`);
});

test('kicked paper flutters, then lies flat and still', () => {
  const pc = piece({ shape: 'sheet', r: 0.2, h: 0.008, mass: 0.4 });
  kickPiece(pc, { x: 0, z: 1 }, 4, false, r0);
  assert.ok(pc.flutter > 0.5);
  run(pc);
  assert.equal(pc.flutter, 0); assert.equal(pc.moving, false); assert.ok(pc.z > 0.3);
});

test('water drags a rolling can to a stop sooner', () => {
  const dry = piece(), wet = piece();
  kickPiece(dry, { x: 1, z: 0 }, 5, false, r0); kickPiece(wet, { x: 1, z: 0 }, 5, false, r0);
  run(dry); run(wet, { ...open, wet: () => true });
  assert.ok(wet.x < dry.x * 0.5);
});
