import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Aquatic, AQUA } from '../src/water/aquatic.js';
import { Boat, BOAT } from '../src/water/boat.js';
import { TIMI, surfaceAt, boatWater, shoreTrail, trailRouteHome, nearestTrail, inWater } from '../src/maps/timiskamingLayout.js';

const vec = (x = 0, y = 0, z = 0) => ({ x, y, z, set(a, b, c) { this.x = a; this.y = b; this.z = c; return this; } });
// space: Space held (#mmxf9ax2k you hold it to stay at the surface)
const mkPlayer = (x, z) => { const p = { position: vec(x, 0, z), velocity: vec(), stamina: 1, crouching: false, space: true }; p.input = { down: (k) => k === 'Space' && p.space }; return p; };
const mkHealth = () => ({ value: 100, causes: [], exposure(cause, rate, dt, active) { if (active) { this.value -= rate * dt; this.causes.push(cause); } } });
const step = (fn, secs, dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) fn(dt); };

test('lake layout: deep middle, shallow rim, dry dock and shore', () => {
  assert.equal(surfaceAt(0, -30), 'deep');
  assert.equal(surfaceAt(6, 2), 'shallow');          // just inside the south waterline (z=4)
  assert.equal(surfaceAt(0, 20), 'dry');
  assert.equal(surfaceAt(0, 0), 'dry');               // on the dock
  assert.equal(surfaceAt(0, -30, 0.35), 'dry');       // sitting in a boat
  assert.equal(surfaceAt(-32, -72), 'deep');          // north bay
  assert.ok(boatWater(TIMI.mooring.x, TIMI.mooring.z), 'the boat is moored on floatable water');
});

test('the shore trail is dry all the way round and leads home from any bay', () => {
  const trail = shoreTrail();
  for (const p of trail) assert.equal(surfaceAt(p.x, p.z), 'dry', `trail point ${p.x},${p.z} is dry`);
  for (let i = 0; i < trail.length; i++) {           // no leg of the loop cuts across water
    const a = trail[i], b = trail[(i + 1) % trail.length];
    for (let k = 0; k <= 10; k++) assert.ok(!inWater(a.x + (b.x - a.x) * k / 10, a.z + (b.z - a.z) * k / 10), `leg ${i} stays dry`);
  }
  const north = nearestTrail(trail, -32, -92);
  const route = trailRouteHome(trail, north.i);
  const end = route.at(-1);
  assert.ok(Math.hypot(end.x - TIMI.start.x, end.z - TIMI.start.z) < 20, 'the route ends at the hub');
});

test('breath exists only under water: swimming at the surface does not drain it', () => {
  const p = mkPlayer(0, -30), h = mkHealth();
  const a = new Aquatic({ player: p, surfaceAt, health: h });
  step((dt) => a.update(dt), 5);
  assert.equal(a.mode, 'swimming');
  assert.equal(a.breath, AQUA.breathMax);
  assert.equal(a.showBreath, false);
  p.crouching = true; p.space = false;                // dive (#429 Space would beat it)
  step((dt) => a.update(dt), 5);
  assert.equal(a.mode, 'under');
  assert.ok(a.showBreath);
  assert.ok(a.breath < AQUA.breathMax - 15);
  p.crouching = false; p.space = true;
  step((dt) => a.update(dt), 3);
  assert.equal(a.mode, 'swimming');
  assert.equal(a.breath, AQUA.breathMax, 'surfacing refills it');
  assert.equal(h.value, 100);
});

test('out of breath under water: drowning goes through health, and stops when you surface', () => {
  const p = mkPlayer(0, -30), h = mkHealth();
  const a = new Aquatic({ player: p, surfaceAt, health: h });
  p.crouching = true; p.space = false;
  step((dt) => a.update(dt), 30);
  assert.ok(a.drowning);
  assert.ok(h.value < 100 && h.causes.every((c) => c === 'Drowning'));
  const hv = h.value; p.crouching = false; p.space = true;
  step((dt) => a.update(dt), 2);
  assert.ok(!a.drowning);
  // #380 you float back up (not a teleport): drowning lasts only until your eyes clear the surface
  assert.ok(hv - h.value <= AQUA.drownDamage * (AQUA.maxDepth / AQUA.floatRate + 0.1));
});

test('#380 exhausted with no flotation vest you sink until you reach the shallows; with one you stay up', () => {
  for (const pfd of [false, true]) {
    const p = mkPlayer(0, -30), h = mkHealth();
    const a = new Aquatic({ player: p, surfaceAt, health: h, hasPfd: () => pfd });
    p.velocity.x = 1;                                  // stroking, holding Space at the surface until spent...
    let wentUnder = false;
    step((dt) => { a.update(dt); }, 40);
    p.space = false;                                   // ...then no more kicking (#429 Space lifts you even spent)
    step((dt) => { a.update(dt); if (a.mode === 'under') wentUnder = true; }, 5);
    assert.equal(wentUnder, !pfd, pfd ? 'the vest keeps your head up' : 'you sink');
    assert.ok(a.spent);
    if (!pfd) {
      a.sink = 0.5; const s0 = a.sink; p.velocity.x = 0;
      step((dt) => a.update(dt), 2);
      assert.ok(a.sink > s0 && a.sink - s0 <= AQUA.sinkRate * 2 + 0.02, 'slowly');
      assert.ok(a.spent && a.mode === 'under', 'resting does not bring you back up');
      p.space = true; const s1 = a.sink;                // #429 ...but holding Space does, slower than fresh
      step((dt) => a.update(dt), 0.5);
      assert.ok(a.sink < s1 && s1 - a.sink <= AQUA.spentKickRate * 0.5 + 0.05, 'spent, Space still kicks you up');
      p.space = false;
      p.position.x = 6; p.position.z = 2;             // swum back to where you can stand
      step((dt) => a.update(dt), 0.5);
      assert.equal(a.mode, 'wading'); assert.ok(!a.spent);
    }
  }
});

test('#380 swimming: eyes at the waterline, breath only while they are under, and the view switches the same tick', () => {
  const p = mkPlayer(0, -30), h = mkHealth();
  p.eyeHeight = 1.6; p.camera = { position: { y: 1.6 } };
  const a = new Aquatic({ player: p, surfaceAt, health: h });
  a.update(1 / 60);
  assert.equal(a.mode, 'swimming');
  assert.equal(p.eyeHeight, AQUA.eye.swimming, 'set at once, not eased');
  assert.ok(p.camera.position.y - p.position.y - AQUA.eye.swimming < 1e-9);
  p.crouching = true; p.space = false;
  let first = null;
  step((dt) => { a.update(dt); if (first == null && p.eyeHeight < 0) first = a.mode; }, 0.5);
  assert.equal(first, 'under', 'under on the tick the eyes cross the surface');
  p.crouching = false; p.space = true; a.breath = 50;
  step((dt) => { a.update(dt); if (p.eyeHeight < 0) assert.ok(a.showBreath); else assert.ok(!a.showBreath); }, 1);
  assert.equal(a.mode, 'swimming');
});

test('#mmxf9ax2k hold Space to stay at the surface; let go and your head slowly goes under; no deeper than the bed', () => {
  const p = mkPlayer(0, -30), a = new Aquatic({ player: p, surfaceAt, health: mkHealth(), depthAt: () => 1.2 });
  step((dt) => a.update(dt), 5);
  assert.equal(a.mode, 'swimming', 'Space held: up');
  assert.equal(a.sink, 0);
  p.space = false;
  step((dt) => a.update(dt), 1);
  assert.equal(a.mode, 'swimming', 'not at once');
  assert.ok(a.sink > 0.15 && a.sink <= AQUA.driftRate + 0.02, 'slowly');
  step((dt) => a.update(dt), 2);
  assert.equal(a.mode, 'under', 'then under');
  p.crouching = true; step((dt) => a.update(dt), 3);
  assert.equal(a.sink, 1.2, 'stops at the bed');
  p.crouching = false; p.space = true;
  let t = 0; while (a.mode === 'under') { a.update(1 / 60); t += 1 / 60; }
  assert.ok(t < 1.2 / AQUA.kickRate + 0.1, 'Space brings you up');
  // a flotation vest floats you without Space
  const q = mkPlayer(0, -30); q.space = false;
  const v = new Aquatic({ player: q, surfaceAt, health: mkHealth(), hasPfd: () => true });
  step((dt) => v.update(dt), 5);
  assert.equal(v.mode, 'swimming');
});

test('boat: board in reach, burn fuel under power, leave onto the dock or over the side', () => {
  const p = mkPlayer(TIMI.mooring.x - 1, TIMI.mooring.z + 3);
  const tank = { fuel: 1 };
  const b = new Boat({ x: TIMI.mooring.x, z: TIMI.mooring.z, isWater: boatWater, footingAt: surfaceAt, tank });
  assert.equal(b.leave(p), null);
  assert.ok(b.board(p));
  assert.equal(b.leave(p), 'stepped ashore');        // the dock is right there
  assert.equal(surfaceAt(p.position.x, p.position.z), 'dry');
  p.position.set(b.x, 0, b.z + 2); assert.ok(b.board(p));
  b.setEngine(true);
  const keys = new Set(['KeyW']);
  step((dt) => b.update(dt, { keys, player: p }), 6);
  assert.ok(tank.fuel < 1 && tank.fuel > 0.9);
  assert.ok(b.z < TIMI.mooring.z - 10, 'it went out onto the lake');
  assert.equal(p.position.y, BOAT.seat);
  assert.equal(b.leave(p), 'over the side');
  assert.equal(surfaceAt(p.position.x, p.position.z, p.position.y), 'deep');
});

test('boat: a hard turn at full speed heels it but holds in calm water; a bump on top capsizes it', () => {
  const p = mkPlayer(0, -28);
  const b = new Boat({ x: 0, z: -30, isWater: (x, z) => inWater(x, z, 1.5), footingAt: surfaceAt });
  b.board(p); b.setEngine(true);
  const keys = new Set(['KeyW', 'KeyA']);
  let maxHeel = 0;
  step((dt) => { b.update(dt, { keys, player: p }); maxHeel = Math.max(maxHeel, b.heel); }, 10);
  assert.equal(b.state, 'aboard');
  assert.ok(maxHeel > 0.7 && maxHeel < BOAT.capsizeAt, `heels hard (${maxHeel.toFixed(2)}) without going over`);
  b.bump(1);
  b.update(1 / 60, { keys, player: p });
  assert.equal(b.state, 'capsized');
  assert.equal(surfaceAt(p.position.x, p.position.z, p.position.y), 'deep', 'you are in the water');
  assert.equal(b.board(p), false, 'you cannot climb into an upturned hull');
  step((dt) => b.update(dt, { player: p, holdUse: true }), BOAT.rightTime + 0.2);
  assert.equal(b.state, 'adrift', 'held E beside it: righted');
  assert.ok(b.board(p));
});

test('boat: storm waves capsize a boat turning hard at speed', () => {
  const p = mkPlayer(0, -28);
  const b = new Boat({ x: 0, z: -30, isWater: (x, z) => inWater(x, z, 1.5), footingAt: surfaceAt, storm: () => 1 });
  b.board(p); b.setEngine(true);
  const keys = new Set(['KeyW', 'KeyA']);
  step((dt) => b.update(dt, { keys, player: p }), 30);
  assert.equal(b.state, 'capsized');
});

test('boat: out of fuel the engine dies and you can only paddle', () => {
  const p = mkPlayer(0, -28);
  const tank = { fuel: 0.001 };
  const b = new Boat({ x: 0, z: -30, isWater: (x, z) => inWater(x, z, 1.5), footingAt: surfaceAt, tank });
  b.board(p); b.setEngine(true);
  step((dt) => b.update(dt, { keys: new Set(['KeyW']), player: p }), 4);
  assert.equal(b.engine, false);
  assert.equal(b.vibration, 0);
  assert.ok(Math.abs(b.speed - BOAT.paddle) < 0.01);
  assert.equal(b.setEngine(true), false);
});
