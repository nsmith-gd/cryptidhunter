// #481 Fighting back without a weapon: a camera flash within 8 m while it winds up or charges breaks the charge off
// (it rears, then backs off for 6-10 s); bait within 15 m of it while it hunts you draws it off to feed for ~10 s.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GougerHunt, GOUGER_HUNT } from '../src/cryptids/gougerHunt.js';

function rig({ env = {}, at = { x: 0, z: -7 } } = {}) {
  const grid = { isWalkable: () => true, sample: (x, z) => ({ x, z }), lineClear: () => true };
  const agent = { x: at.x, z: at.z, heading: 0, speed: 2, currentSpeed: 0, grid, dest: null,
    get hasPath() { return !!this.dest; }, stop() { this.dest = null; }, setDestination(x, z) { this.dest = { x, z }; return true; },
    update(dt) { if (!this.dest) return; const dx = this.dest.x - this.x, dz = this.dest.z - this.z, d = Math.hypot(dx, dz); if (d < 0.3) { this.dest = null; return; } const s = Math.min(d, this.speed * dt); this.x += dx / d * s; this.z += dz / d * s; } };
  const events = [];
  const c = { agent, p: { x: 0, z: 0 }, clock: 0, rand: () => 0.5, playerDistance: 7, selfMove: false, state: 'roam',
    emit: (type, e) => events.push({ type, t: c.clock, ...e }), setState(s) { this.state = s; }, releaseLure() {}, faceToward() {}, enterFlee() { this.state = 'flee'; },
    slopeHere: () => ({ ux: 0, uz: 1, slope: 0.3 }) };
  const h = new GougerHunt(c, structuredClone(GOUGER_HUNT), env);
  const step = (secs, dt = 1 / 30, each = () => {}) => { for (let t = 0; t < secs; t += dt) { c.clock += dt; c.playerDistance = Math.hypot(c.p.x - agent.x, c.p.z - agent.z); each(); h.tick(dt); if (!c.selfMove) agent.update(dt); } };
  return { c, h, agent, events, step };
}
const toSetup = (r) => { r.h.closeIn('x'); r.h.enter('x'); r.step(2); r.agent.x = 0; r.agent.z = -7; r.h.next = 0; r.step(0.1); assert.equal(r.h.phase, 'setup'); };

test('a flash during the wind-up within 8 m: it rears, backs off for 6-10 s, then shadows again', () => {
  const r = rig(); toSetup(r);
  assert.ok(r.h.startle());
  assert.ok(r.events.some((e) => e.type === 'gouger-startled'));
  r.step(0.5); assert.equal(r.c.state, 'display', 'rears up');
  r.step(1); assert.equal(r.c.state, 'flee', 'backs off');
  assert.ok(Math.hypot(r.agent.x, r.agent.z) > 9, 'away from you');
  assert.equal(r.h.charges, 0, 'the charge never came');
  r.step(9.5); assert.equal(r.h.phase, 'shadow');
});

test('a flash mid-charge breaks it off; a flash from too far, or while it only shadows you, does nothing', () => {
  const r = rig(); toSetup(r); r.step(GOUGER_HUNT.setup + 0.05); assert.equal(r.h.phase, 'charge');
  assert.ok(r.h.startle()); assert.equal(r.c.selfMove, false);
  const far = rig({ at: { x: 0, z: -11 } }); far.h.closeIn('x'); far.h.enter('x'); far.step(2); far.agent.x = 0; far.agent.z = -11; far.h.next = 0; far.step(0.1);
  assert.equal(far.h.phase, 'setup'); assert.equal(far.h.startle(), false, '11 m: too far');
  const sh = rig(); sh.h.enter('x'); sh.step(2); assert.equal(sh.h.phase, 'shadow'); assert.equal(sh.h.startle(), false);
});

test('bait within 15 m while it hunts you: it goes for it, feeds ~10 s, eats it, then picks your trail back up', () => {
  const baits = [], eaten = [];
  const r = rig({ env: { baits: () => baits, eatBait: (b) => { b.gone = true; eaten.push(b); } } });
  r.h.enter('x'); r.step(2); r.h.next = 99;
  baits.push({ x: 0, z: -4, gone: false });   // dropped between you and it
  r.step(0.1);
  assert.equal(r.h.phase, 'bait'); assert.ok(r.events.some((e) => e.type === 'gouger-bait'));
  r.step(4, 1 / 30, () => { r.c.p.z += 1.4 / 30; });   // you walk away
  assert.equal(r.c.state, 'feed', 'head down at the bait');
  assert.equal(r.h.charges, 0);
  r.step(9, 1 / 30, () => { r.c.p.z += 1.4 / 30; });
  assert.equal(eaten.length, 1); assert.equal(r.h.phase, 'shadow');
});

test('bait further than 15 m from it is ignored', () => {
  const baits = [{ x: 0, z: 30, gone: false }];
  const r = rig({ env: { baits: () => baits } });
  r.h.enter('x'); r.step(2); r.h.next = 99; r.step(0.5);
  assert.equal(r.h.phase, 'shadow');
});
