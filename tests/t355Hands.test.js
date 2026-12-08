// #355 Two hands: 1 = camera (right), 2 = flashlight (left), both can be out; the wheel and hotkeys put gear in a
// free hand; a climb start empties both hands and nothing comes back by itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hands, TOOL_HAND } from '../src/gear/hands.js';

const GEAR = ['bait', 'trailCamera', 'audioLure'];

test('#355 the trip starts with the camera in the right hand and the flashlight in the left', () => {
  const h = new Hands();
  assert.equal(h.right, 'camera'); assert.equal(h.left, 'flashlight');
  assert.deepEqual(TOOL_HAND, { camera: 'right', flashlight: 'left' });
});

test('#355 1 and 2 each stow and re-equip their own tool, independently', () => {
  const seen = [], h = new Hands({ onChange: (w) => seen.push(w) });
  assert.equal(h.toggle('camera'), false); assert.equal(h.right, null); assert.equal(h.left, 'flashlight');
  assert.equal(h.toggle('flashlight'), false); assert.ok(h.empty);
  assert.equal(h.toggle('flashlight'), true); assert.equal(h.left, 'flashlight'); assert.equal(h.right, null);
  assert.equal(h.toggle('camera'), true); assert.ok(h.has('camera') && h.has('flashlight'), 'both out at once');
  assert.deepEqual(seen, ['stow camera', 'stow flashlight', 'equip flashlight', 'equip camera']);
});

test('#355 the wheel cycles gear into the free hand, and back to an empty hand', () => {
  const h = new Hands();
  assert.equal(h.cycle(1, GEAR), false, 'both hands busy: nothing');
  h.toggle('camera');                                 // right hand free
  assert.equal(h.cycle(1, GEAR), 'bait'); assert.equal(h.right, 'bait'); assert.equal(h.left, 'flashlight');
  assert.equal(h.cycle(1, GEAR), 'trailCamera'); assert.equal(h.right, 'trailCamera');
  assert.equal(h.cycle(-1, GEAR), 'bait');
  assert.equal(h.cycle(-1, GEAR), null); assert.equal(h.right, null, 'cycled back to an empty hand');
  assert.equal(h.cycle(-1, GEAR), 'audioLure', 'wraps around');
});

test('#355 gear goes into the left hand when only the flashlight is put away', () => {
  const h = new Hands();
  h.toggle('flashlight');
  assert.equal(h.take('trailCamera'), 'left'); assert.equal(h.left, 'trailCamera'); assert.equal(h.right, 'camera');
  assert.deepEqual(h.gear, { id: 'trailCamera', hand: 'left' });
  // taking the flashlight back out bumps the gear from that hand
  h.toggle('flashlight'); assert.equal(h.left, 'flashlight'); assert.equal(h.gear, null);
});

test('#355 a hotkey with both hands full takes nothing out', () => {
  const h = new Hands();
  assert.equal(h.take('bait'), null); assert.equal(h.gear, null);
});

test('#355 starting a climb empties both hands; nothing comes back on its own', () => {
  const h = new Hands();
  h.climbing(false); assert.ok(h.has('camera'));
  h.climbing(true); assert.ok(h.empty, 'climb start: both hands empty');
  h.climbing(true); h.climbing(false); h.climbing(false);
  assert.ok(h.empty, 'still empty after the climb: you take things out again yourself');
  h.toggle('camera'); h.climbing(true); assert.ok(h.empty, 'every new climb stows again');
  h.toggle('camera'); h.climbing(true); assert.equal(h.right, 'camera', 'mid-climb (not a new start) leaves it');
});

test('#376 keys follow the hands: 1 = left (flashlight), 2 = right (camera)', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../src/gear/loadout.js', import.meta.url), 'utf8');
  assert.match(src, /\{ Digit1: 'flashlight', Digit2: 'camera' \}/);
  assert.match(src, /1 · Left: Flashlight/); assert.match(src, /2 · Right: Camera/);
});
