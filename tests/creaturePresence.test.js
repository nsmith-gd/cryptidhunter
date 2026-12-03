// #267: the creature's presence sounds, from where it is, by tunnel, paced by what it is doing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CreaturePresence, PRESENCE, modeFor, shape, whereWords, clearLine, pick } from '../src/l01/creaturePresence.js';
import { W, H, cellToWorld } from '../src/l01/tunnelLayout.js';

// A test grid: a passage along row 10 (x 10..50) and a branch north at x = 40 (rows 3..10).
const grid = new Uint8Array(W * H);
for (let x = 10; x <= 50; x++) grid[10 * W + x] = 1;
for (let y = 3; y <= 10; y++) grid[y * W + 40] = 1;

const fakeSound = () => {
  const played = [];
  let t = 0;
  return { played, ctx: null, now: () => t, tick: (d) => { t += d; }, whenReady() {}, load() {},
    play: (o) => { const v = { ...o, gain: { gain: { value: o.volume } }, panner: null, endsAt: t + 3 }; played.push(v); return v; } };
};
const run = (P, secs, args) => { for (let i = 0; i < secs * 20; i++) { P.sound.tick(0.05); P.update(0.05, typeof args === 'function' ? args(i / 20) : args); } };

test('creature states map to the four presence modes; attacks and flinches are not presence', () => {
  assert.equal(modeFor('den'), 'hidden');
  assert.equal(modeFor('creep'), 'creep');
  assert.equal(modeFor('stalk'), 'creep');
  assert.equal(modeFor('linger'), 'linger');
  assert.equal(modeFor('withdraw'), 'retreat');
  for (const s of ['flinch', 'lunge', 'charge', 'swipe', 'roam']) assert.equal(modeFor(s), null);
});

test('nearer by tunnel is louder and clearer; in its den it is faint and muffled; past reach it is silent', () => {
  const near = shape('creep', 8), far = shape('creep', 60);
  assert.ok(near.gain > far.gain && near.cut > far.cut);
  assert.ok(shape('hidden', 8).gain < near.gain && shape('hidden', 8).cut < 1100);
  assert.ok(shape('hidden', 220).gain > 0.05, 'the den carries far, faintly');
  assert.equal(shape('linger', 60).gain, 0);
  assert.ok(shape('linger', 4).cut > 5000, 'at the edge of the light it is close and clear');
});

test('the caption says how it reaches you and which side', () => {
  assert.equal(whereWords(20, false, -1.2).words, 'around the corner: left');
  assert.equal(whereWords(4, true, 0.1).words, 'close: ahead');
  assert.equal(whereWords(30, true, 3).words, 'down the passage: behind you');
  assert.equal(pick({ a: 1, b: 1 }, 0.2), 'a');
  assert.equal(pick({ a: 1, b: 1 }, 0.7), 'b');
});

test('line of sight follows the passages', () => {
  const a = cellToWorld({ x: 20, y: 10 }), b = cellToWorld({ x: 45, y: 10 }), c = cellToWorld({ x: 40, y: 4 });
  assert.ok(clearLine(grid, a, b));
  assert.ok(!clearLine(grid, a, c));
});

test('heard from the branch it is in, around the corner, with a trace event and a caption', () => {
  const S = fakeSound(), logs = [], caps = [];
  const P = new CreaturePresence({ sound: S, grid, log: (t, d) => logs.push({ t, ...d }), captions: { say: (text, at) => caps.push({ text, at }) }, rand: () => 0.5 });
  const pos = cellToWorld({ x: 36, y: 10 }), at = cellToWorld({ x: 40, y: 4 });
  // Facing east (yaw -pi/2): the branch is ahead and around the corner.
  const h = P.emit('creep', 'breath-slow', { at, pos, yaw: -Math.PI / 2 });
  assert.equal(h.m, (4 + 6) * 4);
  assert.equal(h.how, 'around the corner');
  assert.equal(h.side, 'ahead');
  assert.equal(caps[0].text, 'slow breathing, around the corner: ahead');
  assert.equal(logs[0].t, 'creature-presence');
  assert.equal(logs[0].source, 'creature');
  // Its panner sits down the passage toward the branch (east of you), not through the rock (north-east).
  assert.ok(S.played[0].position.x > pos.x && Math.abs(S.played[0].position.z - pos.z) < 0.01);
  assert.equal(S.played[0].bus, 'creature');
});

test('rare in its den, frequent as it creeps out', () => {
  const count = (state) => {
    const S = fakeSound(), P = new CreaturePresence({ sound: S, grid, rand: () => 0.5 });
    run(P, 120, { at: cellToWorld({ x: 40, y: 4 }), state, pos: cellToWorld({ x: 20, y: 10 }), yaw: 0, speed: 1.2 });
    return S.played.length;
  };
  const hidden = count('den'), creep = count('creep');
  assert.ok(hidden >= 4 && hidden <= 10, `hidden ${hidden}`);
  assert.ok(creep >= 18, `creep ${creep}`);
});

test('lingering, it breathes while you move and stops when you stop', () => {
  const S = fakeSound(), P = new CreaturePresence({ sound: S, grid, rand: () => 0.5 });
  const base = { at: cellToWorld({ x: 34, y: 10 }), state: 'linger', pos: cellToWorld({ x: 30, y: 10 }), yaw: 0 };
  run(P, 20, { ...base, speed: 1.0 });
  const moving = S.played.length;
  assert.ok(moving >= 4, `moving ${moving}`);
  run(P, 20, { ...base, speed: 0 });
  assert.equal(S.played.length, moving, 'no breaths while you stand still');
});

test('retreating, its breath fades away and stops', () => {
  const S = fakeSound(), P = new CreaturePresence({ sound: S, grid, rand: () => 0.5 });
  let x = 34;
  run(P, 15, (t) => { x = Math.min(50, 34 + t * 2); return { at: cellToWorld({ x: Math.floor(x), y: 10 }), state: 'withdraw', pos: cellToWorld({ x: 30, y: 10 }), yaw: 0, speed: 0 }; });
  const g = S.played.map((v) => v.volume);
  assert.ok(g.length >= 3);
  for (let i = 1; i < g.length; i++) assert.ok(g[i] < g[i - 1], 'each breath quieter');
  assert.ok(S.played.length <= Math.ceil(PRESENCE.modes.retreat.fade / PRESENCE.modes.retreat.every[0]) + 1);
});
