// #272 The camera never jumps or flips when you gain or regain control.
import { test } from 'node:test';
import assert from 'node:assert/strict';

// A minimal DOM: window/document listeners we can fire, and a pointer lock we control.
const winL = {}, docL = {};
globalThis.addEventListener = (t, f) => { (winL[t] ??= []).push(f); };
globalThis.document = { pointerLockElement: null, addEventListener: (t, f) => { (docL[t] ??= []).push(f); } };
globalThis.navigator ??= {};
let clock = 1000;
globalThis.performance = { now: () => clock };
const fire = (L, t, e = {}) => (L[t] ?? []).forEach((f) => f(e));

const { Input, isMouseSpike, MOUSE_GUARD } = await import('../src/input.js');
const { GamepadControls, PAD_LOOK } = await import('../src/settings/gamepad.js');
const { PLAYER } = await import('../src/player.js');
const { FEAR } = await import('../src/hunt/fear.js');
const { TORCH_LOOK } = await import('../src/l01/torchLook.js');

const el = {};
const lock = (inp, on) => { document.pointerLockElement = on ? el : null; fire(docL, 'pointerlockchange'); };
const move = (dx, dy = 0, dt = 8) => { clock += dt; fire(winL, 'mousemove', { movementX: dx, movementY: dy, timeStamp: clock }); };

test('the first mousemove after each lock is ignored, and built-up look is cleared', () => {
  const inp = new Input(el);
  lock(inp, true); clock += 500;
  move(900, -400);                       // the travel to the click
  assert.deepEqual(inp.consumeMouse(), [0, 0]);
  move(5, 2); move(6, 1);
  assert.deepEqual(inp.consumeMouse(), [11, 3]);
  move(30, 0);
  lock(inp, false);                      // Esc: what was built up is dropped
  assert.deepEqual(inp.consumeMouse(), [0, 0]);
  for (let i = 0; i < 10; i++) {         // Esc and click back in, ten times
    lock(inp, true); move(1500, 700); clock += 200; move(4, 0);
    assert.deepEqual(inp.consumeMouse(), [4, 0], `re-lock ${i}`);
    lock(inp, false);
  }
});

test('a single huge spike is thrown away; a hard flick that ramps up still turns', () => {
  const inp = new Input(el);
  lock(inp, true); clock += 500; move(0);
  for (const d of [20, 60, 140, 260, 380, 300, 150, 40]) move(d);    // a hard flick at 125 Hz
  assert.equal(inp.consumeMouse()[0], 1350);
  move(8); move(9);
  move(-2000, 900);                                                 // Chrome's alt-tab spike
  move(10);
  assert.deepEqual(inp.consumeMouse(), [27, 0]);
  assert.ok(isMouseSpike(MOUSE_GUARD.spikeHard, 0, 1e6), 'over the hard cap is always a spike');
  assert.ok(!isMouseSpike(MOUSE_GUARD.spikeFloor, 0, 0), 'up to the floor is never a spike');
});

test('alt-tab out and back: deltas are cleared and the first big move after refocus is dropped', () => {
  const inp = new Input(el);
  lock(inp, true); clock += 500; move(0); move(12);
  fire(winL, 'blur'); fire(winL, 'focus');
  assert.deepEqual(inp.consumeMouse(), [0, 0]);
  move(600, 300);                                                   // whatever the OS sends on the way back
  clock += 300; move(7);
  assert.deepEqual(inp.consumeMouse(), [7, 0]);
});

test('without the mouse captured, mouse moves never look', () => {
  const inp = new Input(el);
  inp.locked = true;                     // the gamepad's "in the game" without pointer lock
  document.pointerLockElement = null;
  move(50);
  assert.deepEqual(inp.consumeMouse(), [0, 0]);
});

test('a resting or drifting right stick never takes the camera', () => {
  const inp = new Input(el);
  lock(inp, true); clock += 500;
  const player = { lookScale: 1 };
  let axes = [0, 0, 0.5, 0.3];           // the stick reads off-centre from the start
  const pad = new GamepadControls({ input: inp, player, getPads: () => [{ connected: true, buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })), axes }] });
  pad.update(1 / 60);
  assert.deepEqual(inp.consumeMouse(), [0, 0], 'not armed until seen at rest');
  axes = [0, 0, 0, 0]; pad.update(1 / 60);
  axes = [0, 0, 0.45, 0]; pad.update(1 / 60);
  assert.ok(inp.consumeMouse()[0] > 0, 'once armed, the stick looks');
  move(0); move(6); inp.consumeMouse();  // the mouse is in use
  axes = [0, 0, 0.4, 0]; pad.update(1 / 60);
  assert.deepEqual(inp.consumeMouse(), [0, 0], `under ${PAD_LOOK.mousePush} the mouse wins`);
  axes = [0, 0, 0.9, 0]; pad.update(1 / 60);
  assert.ok(inp.consumeMouse()[0] > 0, 'a deliberate push still looks');
});

test('pitch stops short of vertical by more than the sway and nod added on top', () => {
  const sway = FEAR.swayMaxDeg * Math.PI / 180, nod = TORCH_LOOK.bob.amp * TORCH_LOOK.bob.nod;
  assert.ok(PLAYER.maxPitch + sway + nod < Math.PI / 2 - 0.01, { maxPitch: PLAYER.maxPitch, sway, nod });
  assert.ok(PLAYER.maxPitch > 1.4, 'you can still look nearly straight up and down');
});
