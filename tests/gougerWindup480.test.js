// #480 Every Gouger charge is announced (a wind-up of at least 1.5 s: a snort and a stamp from its direction, low and head
// down, its line fixed as it begins) and hits cannot land back to back (a grace of at least 8 s after one while it circles).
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

import { hitAllowed } from '../src/cryptids/gougerHunt.js';

const gaps = (r) => { const out = []; let su = null; for (const e of r.events) { if (e.type === 'gouger-setup') su = e.t; if (e.type === 'gouger-charge' && su != null) { out.push(e.t - su); su = null; } } return out; };

test('#480 the wind-up lasts at least 1.5 s before every charge, the first and the close-in (territorial) ones', () => {
  assert.ok(GOUGER_HUNT.setup >= 1.5 && GOUGER_HUNT.grace >= 8);
  const r = rig();
  r.h.enter('x'); r.step(2); r.h.next = 0;
  r.step(60, 1 / 30, () => { if (r.h.phase !== 'charge') r.c.p.z += 1.3 / 30; });
  const g = gaps(r);
  assert.ok(g.length >= 3, `charges ${g.length}`);
  for (const s of g) assert.ok(s >= 1.5 - 1e-6, `wind-up ${s.toFixed(2)} s`);
  assert.ok(r.h.lastWindup >= 1.5 - 1 / 30, 'the gym reads it back');
});

test('#480 the wind-up is loud and from its direction: a snort and a stamp as it begins, low and head down throughout', () => {
  const r = rig();
  r.h.enter('x'); r.step(2); r.h.next = 0; r.step(0.3);
  const i = r.events.findIndex((e) => e.type === 'gouger-setup');
  assert.ok(i > 0 && r.events[i - 1].type === 'huff' && r.events[i - 1].stamp && r.events[i - 1].windup, 'a snort and a stamp');
  assert.ok(Number.isFinite(r.events[i].x) && r.events[i].windup >= 1.5, 'where it is, and for how long');
  let off = 0; r.step(1.4, 1 / 30, () => { if (r.h.phase === 'setup' && r.c.state !== 'threat') off++; });
  assert.equal(off, 0, "'threat': the model drops low with its head down");
});

test('#480 get off its line during the wind-up and it misses', () => {
  const r = rig();
  r.h.enter('x'); r.step(2); r.h.next = 0; r.step(0.3);
  assert.equal(r.h.phase, 'setup');
  r.step(1.2, 1 / 30, () => { r.c.p.x += 2.5 / 1.2 / 30; });   // 2.5 m sideways at a walk
  r.step(4);
  assert.equal(r.h.hits, 0, r.events.map((e) => e.type).join(','));
  assert.ok(r.events.some((e) => e.type === 'gouger-miss'), 'it thunders past');
});

test('#480 stand still through the wind-up and it hits; then 8+ s with no second charge and no hit while it circles', () => {
  const r = rig();
  r.h.closeIn('photo'); r.h.enter('x'); r.step(2); r.h.next = 0;
  for (let i = 0; i < 300 && !r.h.hits; i++) r.step(1 / 30);
  const hit = r.events.find((e) => e.type === 'gouger-hit');
  assert.ok(hit, 'hit');
  const circ = r.events.find((e) => e.type === 'gouger-circling');
  assert.ok(circ && circ.grace >= 8, 'the status line is told: it is circling');
  r.c.hunt = r.h; assert.equal(hitAllowed(r.c, {}), false, 'no hit in the grace');
  r.step(GOUGER_HUNT.grace - 0.3);
  assert.ok(!r.events.some((e) => (e.type === 'gouger-setup' || e.type === 'gouger-charge') && e.t > hit.t), 'no wind-up or charge in the grace');
  assert.equal(r.c.state, 'stalk'); assert.ok(r.h.grace > 0);
  r.step(12);
  const next = r.events.find((e) => e.type === 'gouger-setup' && e.t > hit.t);
  assert.ok(next && next.t - hit.t >= GOUGER_HUNT.grace, `next wind-up ${next ? (next.t - hit.t).toFixed(1) : '-'} s after the hit`);
  assert.equal(r.h.hits, 2, 'then it can hit again');
});
