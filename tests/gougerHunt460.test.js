// #460 The territorial Gouger: threat display, then it hunts you to the car with straight-line charges you can dodge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GougerHunt, GOUGER_HUNT } from '../src/cryptids/gougerHunt.js';

// A stand-in Gouger on an open grid with optional blocked discs (trunks): it walks straight at its destination.
function rig({ trunks = [], env = {}, at = { x: 0, z: -15 } } = {}) {
  const walk = (x, z) => !trunks.some((t) => Math.hypot(x - t.x, z - t.z) < t.r);
  const grid = {
    isWalkable: walk, sample: (x, z) => (walk(x, z) ? { x, z } : null),
    lineClear(ax, az, bx, bz) { for (let i = 0; i <= 40; i++) if (!walk(ax + (bx - ax) * i / 40, az + (bz - az) * i / 40)) return false; return true; },
  };
  const agent = { x: at.x, z: at.z, heading: 0, speed: 2, currentSpeed: 0, grid, dest: null,
    get hasPath() { return !!this.dest; }, stop() { this.dest = null; }, setDestination(x, z) { this.dest = { x, z }; return true; },
    update(dt) { if (!this.dest) return; const dx = this.dest.x - this.x, dz = this.dest.z - this.z, d = Math.hypot(dx, dz); if (d < 0.3) { this.dest = null; return; } const s = Math.min(d, this.speed * dt); this.x += dx / d * s; this.z += dz / d * s; } };
  const events = [];
  const c = { agent, p: { x: 0, z: 0 }, clock: 0, rand: () => 0.5, playerDistance: 15, selfMove: false, state: 'roam',
    emit: (type, e) => events.push({ type, ...e }), setState(s) { this.state = s; }, releaseLure() {}, faceToward() {}, enterFlee(p, why) { this.state = 'flee'; this.fled = why; },
    slopeHere: () => ({ ux: 0, uz: 1, slope: 0.3 }) };
  const h = new GougerHunt(c, { ...GOUGER_HUNT }, env);
  const step = (secs, dt = 1 / 30, each = () => {}) => { for (let t = 0; t < secs; t += dt) { c.clock += dt; c.playerDistance = Math.hypot(c.p.x - agent.x, c.p.z - agent.z); each(); h.tick(dt); if (!c.selfMove) agent.update(dt); } };
  return { c, h, agent, events, step, types: () => events.map((e) => e.type) };
}

test('inside its territory: a threat display of about 1.8 s (side-on, head down, snorting), then hostile and shadowing you', () => {
  const r = rig();
  assert.ok(r.h.enter('you came into its territory'));
  assert.equal(r.h.phase, 'display'); assert.equal(r.c.state, 'threat');
  assert.ok(r.types().includes('gouger-hostile'));
  r.step(1.5); assert.equal(r.h.phase, 'display');
  assert.ok(r.events.filter((e) => e.type === 'huff' && e.stamp).length >= 2, 'snorts and paws');
  r.step(0.5); assert.equal(r.h.phase, 'shadow'); assert.equal(r.c.state, 'stalk');
  assert.ok(r.h.toCharge >= GOUGER_HUNT.firstCharge[0] - 1 && r.h.toCharge <= GOUGER_HUNT.firstCharge[1]);
  assert.equal(r.h.enter('again'), false, 'only once');
});

const toCharge = (r) => { r.h.enter('x'); r.step(2); r.h.next = 0; r.step(0.1); assert.ok(['approach', 'setup'].includes(r.h.phase), r.h.phase); };

test('every charge is set up first (stopped, head down, scraping), then a straight line', () => {
  const r = rig();
  toCharge(r);
  r.step(0.2); assert.equal(r.h.phase, 'setup', 'clear line within 15 m: it sets up at once');
  assert.ok(r.types().includes('gouger-setup'));
  r.step(GOUGER_HUNT.setup); assert.equal(r.h.phase, 'charge'); assert.ok(r.c.selfMove);
});

test('stand still: it hits you (knocked downslope by the level), then backs off to shadow again', () => {
  const r = rig();
  toCharge(r); r.step(0.2 + GOUGER_HUNT.setup + 3);
  const hit = r.events.find((e) => e.type === 'gouger-hit');
  assert.ok(hit && hit.downZ === -1, 'hit, with the downslope direction');
  assert.equal(r.h.hits, 1);
  r.step(Math.max(GOUGER_HUNT.recover, GOUGER_HUNT.grace) + 0.5); assert.equal(r.h.phase, 'shadow');   // #480 after circling round you for its grace
  assert.ok(r.h.close, '#467 after its first charge it hunts in close');
  assert.ok(r.h.toCharge <= GOUGER_HUNT.close.cooldown, '#467 then a short cooldown, not 40-90 s');
});

test('sidestep as it comes: it holds its line and thunders past', () => {
  const r = rig();
  toCharge(r); r.step(0.2 + GOUGER_HUNT.setup);
  r.step(3, 1 / 30, () => { if (r.h.phase === 'charge' && r.c.p.x < 2.5) r.c.p.x += 2.5 / 30; });   // a quick side step
  assert.ok(r.types().includes('gouger-miss')); assert.equal(r.h.hits, 0);
});

test('a trunk between you: it runs into it and stands dazed for a few seconds, then backs off', () => {
  const r = rig({ trunks: [{ x: 0, z: -2, r: 0.7 }], at: { x: 0, z: -14 } });
  toCharge(r);
  r.step(10, 1 / 30, () => {}); // it may need to close in; then set up and charge into the trunk
  assert.ok(r.types().includes('gouger-dazed'), r.types().join(','));
  assert.equal(r.h.hits, 0);
  const t0 = r.events.findIndex((e) => e.type === 'gouger-dazed');
  assert.ok(t0 >= 0 && r.h.dazes === 1);
});

test('hugging the far side of the trunk (inside its reach) still counts: the trunk stops it, no hit through the wood', () => {
  const r = rig({ trunks: [{ x: 0, z: -1.2, r: 0.6 }], at: { x: 0, z: -14 } });
  toCharge(r); r.step(10);
  assert.equal(r.h.hits, 0); assert.ok(r.h.dazes === 1, r.types().join(','));
});

test('crouched, still and hidden for a few seconds it loses you, then picks your trail back up', () => {
  let hidden = false;
  const r = rig({ env: { hidden: () => hidden } });
  r.h.enter('x'); r.step(2);
  hidden = true; r.step(GOUGER_HUNT.hideTime + 0.2);
  assert.equal(r.h.phase, 'lost'); assert.ok(r.types().includes('gouger-lost'));
  hidden = false; r.step(GOUGER_HUNT.lostTime + 0.2);
  assert.equal(r.h.phase, 'shadow'); assert.ok(r.types().includes('gouger-found'));
});

test('reaching the car ends it: it gives up and goes', () => {
  let car = false;
  const r = rig({ env: { atCar: () => car } });
  r.h.enter('x'); r.step(5);
  car = true; r.step(0.1);
  assert.equal(r.h.phase, 'gone'); assert.equal(r.h.active, false); assert.equal(r.c.state, 'flee');
  assert.ok(r.types().includes('gouger-gives-up'));
});

test('a tree that just happens to be on its line (not by you): it works round to a clear line instead of charging into it', () => {
  const r = rig({ trunks: [{ x: 0, z: -9, r: 0.8 }], at: { x: 0, z: -14 } });
  toCharge(r);
  r.step(12, 1 / 30, () => {});
  assert.equal(r.h.dazes, 0, r.types().join(','));
  assert.ok(r.h.charges >= 1, 'it still charged, from a clear line');
});
