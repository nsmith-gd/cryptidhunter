// #466 Campfire safe haven: the Gouger never comes inside a lit fire's radius (12 m) and paces its edge, snorting, while
// you're there; no hit lands inside it, nor on a seated player without the tell; your torch makes it hesitate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GougerHunt, GOUGER_HUNT, hitAllowed } from '../src/cryptids/gougerHunt.js';
import { CAMPSITE } from '../src/survival/campsite.js';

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

const FIRE = { x: 0, z: 0 };
const fireEnv = (r = GOUGER_HUNT.fireRadius) => ({ fireAt: (x, z, rr = r) => (Math.hypot(x - FIRE.x, z - FIRE.z) < rr ? FIRE : null) });

test('at the fire it paces the edge of the light and snorts, never stepping inside, and never hits you', () => {
  assert.equal(GOUGER_HUNT.fireRadius, 12);
  const r = rig({ at: { x: 0, z: -30 }, env: fireEnv() });
  r.c.p = { x: 1, z: 1.5 };   // sat at the fire
  r.h.closeIn('photo'); r.h.enter('x'); r.step(2); r.h.next = 0;
  let nearest = Infinity; const angles = [];
  r.step(90, 1 / 30, () => { const d = Math.hypot(r.agent.x, r.agent.z); nearest = Math.min(nearest, d); angles.push(Math.atan2(r.agent.z, r.agent.x)); });
  assert.ok(nearest >= r.cfg.fireRadius - 0.3, `kept out: nearest ${nearest.toFixed(1)} m`);
  assert.equal(r.h.hits, 0); assert.ok(!r.events.some((e) => e.type === 'gouger-hit'));
  assert.ok(r.events.some((e) => e.type === 'gouger-waits'), 'it waits at the edge');
  assert.ok(r.events.filter((e) => e.type === 'huff').length >= 10, 'snorting as it paces');
  const span = Math.max(...angles.slice(200)) - Math.min(...angles.slice(200));
  assert.ok(span > 0.6, `it moves round the ring (${span.toFixed(2)} rad)`);
});

test('leave the fire and it hunts you again', () => {
  const r = rig({ at: { x: 0, z: -20 }, env: fireEnv() });
  r.c.p = { x: 0, z: 0 };
  r.h.closeIn('photo'); r.h.enter('x'); r.step(2); r.h.next = 0; r.step(10);
  assert.ok(r.h.pacing);
  r.c.p = { x: 0, z: 30 }; r.step(25, 1 / 30, () => { if (r.h.phase !== 'charge') r.c.p.z += 1.3 / 30; });
  assert.ok(r.h.charges >= 1, 'it charges once you are out of the light');
});

test('no hit inside the fire radius, and none on a seated player unless the tell just played', () => {
  let seated = true;
  const env = { ...fireEnv(), seated: () => seated };
  const c = { p: { x: 20, z: 0 }, clock: 100, huntEnv: env };
  assert.equal(hitAllowed(c), false, 'seated, no tell: no hit');
  c.tellAt = 98; assert.equal(hitAllowed(c), true, 'seated, the tell just played: it can');
  c.tellAt = 80; assert.equal(hitAllowed(c), false, 'an old tell does not count');
  seated = false; assert.equal(hitAllowed(c), true, 'standing: the ordinary rules');
  c.p = { x: 5, z: 0 }; c.tellAt = 99.5; assert.equal(hitAllowed(c), false, 'inside the fire radius: never');
});

test('a charge that reaches a player inside the radius pulls up (no hit)', () => {
  const r = rig({ at: { x: 0, z: -18 }, env: fireEnv(2) });   // a tiny radius, so it can get into range
  r.c.p = { x: 0, z: 0 };
  r.h.env.fireAt = (x, z, rr) => (rr === r.cfg.fireRadius && Math.hypot(x, z) < 2 ? FIRE : Math.hypot(x, z) < 0.5 ? FIRE : null);
  r.h.closeIn('photo'); r.h.enter('x'); r.step(2); r.h.next = 0; r.step(8);
  assert.equal(r.h.hits, 0);
});

test('your torch beam on it makes it hesitate: the tell takes longer, but it still charges', () => {
  const time = (beam) => {
    const r = rig({ at: { x: 0, z: -10 }, env: { beamOn: () => beam } });
    r.h.closeIn('photo'); r.h.enter('x'); r.step(2); r.h.next = 0;
    r.step(12, 1 / 30, () => { if (r.h.phase !== 'charge') r.c.p.z += 0; });
    const su = r.events.find((e) => e.type === 'gouger-setup'), ch = r.events.find((e) => e.type === 'gouger-charge');
    return { tell: ch.t - su.t, hes: r.events.some((e) => e.type === 'gouger-hesitates') };
  };
  const dark = time(false), lit = time(true);
  assert.ok(lit.tell > dark.tell * 1.8, `tell ${dark.tell.toFixed(2)} s dark, ${lit.tell.toFixed(2)} s in the beam`);
  assert.ok(lit.hes && !dark.hes);
});

test('the fire burns all trip and the hint reads "Fire keeps it back"', () => {
  assert.equal(CAMPSITE.burnMinutes, Infinity);
  assert.equal(CAMPSITE.hint, 'Fire keeps it back');
  assert.ok(CAMPSITE.fireFearFall > 0 && CAMPSITE.safe === GOUGER_HUNT.fireRadius);
});
