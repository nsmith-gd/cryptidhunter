// #467 After its first charge (or a close photo) the Gouger closes the gap: shadows at ~10 m, charges on sight within the
// trigger range, always after a snort-and-stamp tell; hiding loses it only some of the time; never into a fire's radius.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GougerHunt, GOUGER_HUNT } from '../src/cryptids/gougerHunt.js';

function rig({ trunks = [], env = {}, at = { x: 0, z: -15 }, rand = () => 0.5 } = {}) {
  const walk = (x, z) => !trunks.some((t) => Math.hypot(x - t.x, z - t.z) < t.r);
  const grid = { isWalkable: walk, sample: (x, z) => (walk(x, z) ? { x, z } : null),
    lineClear(ax, az, bx, bz) { for (let i = 0; i <= 40; i++) if (!walk(ax + (bx - ax) * i / 40, az + (bz - az) * i / 40)) return false; return true; } };
  const agent = { x: at.x, z: at.z, heading: 0, speed: 2, currentSpeed: 0, grid, dest: null,
    get hasPath() { return !!this.dest; }, stop() { this.dest = null; }, setDestination(x, z) { this.dest = { x, z }; return true; },
    update(dt) { if (!this.dest) return; const dx = this.dest.x - this.x, dz = this.dest.z - this.z, d = Math.hypot(dx, dz); if (d < 0.3) { this.dest = null; return; } const s = Math.min(d, this.speed * dt); this.x += dx / d * s; this.z += dz / d * s; } };
  const events = [];
  const c = { agent, p: { x: 0, z: 0 }, clock: 0, rand, playerDistance: 15, selfMove: false, state: 'roam',
    emit: (type, e) => events.push({ type, t: c.clock, ...e }), setState(s) { this.state = s; }, releaseLure() {}, faceToward() {}, enterFlee() { this.state = 'flee'; },
    slopeHere: () => ({ ux: 0, uz: 1, slope: 0.3 }) };
  const cfg = structuredClone(GOUGER_HUNT);
  const h = new GougerHunt(c, cfg, env);
  const step = (secs, dt = 1 / 30, each = () => {}) => { for (let t = 0; t < secs; t += dt) { c.clock += dt; c.playerDistance = Math.hypot(c.p.x - agent.x, c.p.z - agent.z); each(); h.tick(dt); if (!c.selfMove) agent.update(dt); } };
  return { c, h, agent, events, step, cfg };
}

test('hanging back before its first charge: it shadows at 25-30 m', () => {
  const r = rig({ at: { x: 0, z: -40 } });
  r.h.enter('x'); r.step(2); r.h.next = 999;
  r.step(25);
  const d = Math.hypot(r.agent.x, r.agent.z);
  assert.ok(d >= 24 && d <= 31, `trails at ${d.toFixed(1)} m`); assert.equal(r.h.close, false);
});

test('after its first charge it comes in to ~10 m and charges on sight within the trigger range, cooldown apart', () => {
  const r = rig();
  r.h.enter('x'); r.step(2); r.h.next = 0;
  r.step(0.3 + r.cfg.setup + 3);   // first charge: it hits you (standing still)
  assert.ok(r.h.close, 'closing in from its first charge');
  assert.ok(r.events.some((e) => e.type === 'gouger-closes-in'));
  // you walk away toward the car; it keeps coming and charges again within the trigger range
  r.step(40, 1 / 30, () => { if (r.h.phase !== 'charge') r.c.p.z += 1.3 / 30; });
  assert.ok(r.h.charges >= 3, `charges ${r.h.charges}`);
  const charges = r.events.filter((e) => e.type === 'gouger-charge');
  for (const su of r.events.filter((e) => e.type === 'gouger-setup').slice(1)) assert.ok(su.distance <= r.cfg.close.trigger + 0.1, `set up from ${su.distance.toFixed(1)} m`);
  for (let i = 2; i < charges.length; i++) assert.ok(charges[i].t - charges[i - 1].t >= r.cfg.close.cooldown, 'cooldown apart');
});

test('every charge has the tell first: a snort-and-stamp huff and ~1 s stopped head-down', () => {
  const r = rig();
  r.h.closeIn('photo'); r.h.enter('x'); r.step(2); r.h.next = 0;
  let headDown = 0;
  r.step(30, 1 / 30, () => { if (r.h.phase !== 'charge') r.c.p.z += 1.3 / 30; if (r.h.phase === 'setup' && r.h.t > 0.1) headDown += r.c.state === 'threat' ? 0 : 1; });
  assert.equal(headDown, 0, 'its head-down threat pose all through every tell');
  const ev = r.events;
  const charges = ev.filter((e) => e.type === 'gouger-charge');
  assert.ok(charges.length >= 2);
  for (const ch of charges) {
    const setup = ev.filter((e) => e.type === 'gouger-setup' && e.t <= ch.t).at(-1);
    assert.ok(setup && ch.t - setup.t >= r.cfg.setup - 0.05, 'stopped head-down for the tell');
    assert.ok(ev.some((e) => e.type === 'huff' && e.stamp && e.t >= setup.t - 0.01 && e.t <= ch.t), 'a snort and a stamp from its direction');
  }
});

test('a trunk between you still stops it on sight: no line, no charge', () => {
  const r = rig({ trunks: [{ x: 0, z: -2, r: 0.6 }] });
  r.h.closeIn('x'); r.h.enter('x'); r.step(2); r.agent.x = 0; r.agent.z = -10; r.h.next = 0;
  r.step(0.2);
  assert.equal(r.h.canCharge(10), false, 'the trunk hides you');
});

test('hiding loses it only some of the time', () => {
  let roll = 0.9;   // over loseChance: not fooled
  const r = rig({ env: { hidden: () => true }, rand: () => roll });
  r.h.closeIn('x'); r.h.enter('x'); r.step(2); r.h.next = 99;
  r.step(r.cfg.hideTime + 0.2);
  assert.equal(r.h.phase, 'shadow'); assert.equal(r.h.notFooled, 1);
  roll = 0.1; r.step(r.cfg.hideTime + 0.2);
  assert.equal(r.h.phase, 'lost');
});

test('it never charges into, or shadows inside, a lit fire\'s radius', () => {
  const fire = { x: 0, z: 0 };
  const r = rig({ env: { fireAt: (x, z, rad) => (Math.hypot(x - fire.x, z - fire.z) < rad ? fire : null) } });
  r.h.closeIn('x'); r.h.enter('x'); r.step(2); r.h.next = 0;
  r.step(30);
  assert.equal(r.h.charges, 0, 'you are at the fire: no charge');
  assert.ok(Math.hypot(r.agent.x, r.agent.z) >= r.cfg.fireRadius - 0.5, 'held off at the fire\'s edge');
});
