// #351 Scrambling: fall outcomes, the climb itself on a stub player, slips when tired, refusals.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { fallOutcome, FALL } from '../src/falls.js';
import { Scramble, SCRAMBLE } from '../src/scramble.js';

test('fall outcomes by drop height', () => {
  assert.equal(fallOutcome(1.0), 'none');
  assert.equal(fallOutcome(FALL.stumbleFrom + 0.1), 'stumble');
  assert.equal(fallOutcome(FALL.sprainFrom + 0.1), 'sprain');
});

const box = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
function rig({ h = 2, stamina = 1, rand = () => 0.99, load = 1, refuseH = null } = {}) {
  const player = { position: new THREE.Vector3(0, 0, 0), yaw: 0, grounded: true, stamina, loadFactor: load, exhausted: false, sinceSprint: 9, eyeOverride: null };
  const rock = box(-2, -0.5, -4, 2, h, -1);   // face at z = -1, you face north (-z)
  const climbables = refuseH ? [] : [rock], refuse = refuseH ? [box(-2, -0.5, -4, 2, refuseH, -1)] : [];
  const notes = [];
  const sc = new Scramble({ player, input: { down: () => true, locked: true }, climbables, refuse, colliders: [...climbables, ...refuse], notify: (m) => notes.push(m), rand, prompt: false });
  player.position.z = -1 + 0.3 + 0.2;   // up against the face
  const run = (secs) => { for (let t = 0; t < secs; t += 1 / 60) { if (!player.motionOverride(1 / 60) && sc.falling) { player.position.y = 0; player.grounded = true; } sc.update(); } };
  return { player, sc, notes, run, rock };
}

test('climbs a 2 m rock onto its top in about a second, at a stamina cost', () => {
  const { player, sc, run } = rig({ h: 2 });
  sc.update();
  assert.equal(sc.probe.climb, true);
  assert.ok(Math.abs(sc.probe.height - 2) < 1e-6);
  assert.ok(sc.tryClimb());
  assert.ok(sc.active.T > 0.9 && sc.active.T < 1.5);
  assert.ok(player.stamina < 1 - SCRAMBLE.staminaCost * 0.6);
  run(2);
  assert.equal(sc.active, null);
  assert.ok(Math.abs(player.position.y - 2.02) < 1e-3);
  assert.ok(player.position.z < -1.2, 'stood up past the edge');
});

test('a heavy pack costs more stamina', () => {
  const a = rig({ h: 3 }), b = rig({ h: 3, load: 1.6 });
  a.sc.tryClimb(); b.sc.tryClimb();
  assert.ok(1 - b.player.stamina > (1 - a.player.stamina) * 1.5);
});

test('too high or a cliff refuses', () => {
  const t = rig({ h: 4 }); t.sc.update();
  assert.equal(t.sc.probe.climb, false); assert.equal(t.sc.tryClimb(), false); assert.match(t.notes[0], /Too high/);
  const c = rig({ refuseH: 6 }); c.sc.update();
  assert.equal(c.sc.probe.climb, false); assert.equal(c.sc.tryClimb(), false);
});

test('no slip with stamina; tired climbs slip and drop you from where you got to', () => {
  const fresh = rig({ h: 3, rand: () => 0 }); fresh.sc.tryClimb(); assert.equal(fresh.sc.active.slipAt, null);
  const tired = rig({ h: 3, stamina: 0.05, rand: () => 0.1 });
  tired.sc.tryClimb();
  assert.ok(tired.sc.active.slipAt != null);
  for (let i = 0; i < 200 && tired.sc.active; i++) tired.player.motionOverride(1 / 60);
  assert.equal(tired.sc.slips, 1);
  assert.ok(tired.sc.falling.reached > 0.5);
  tired.player.position.y = 0; tired.player.grounded = true; tired.sc.update();
  assert.ok(['none', 'stumble', 'sprain'].includes(tired.sc.lastFall.out));
});

test('slip chance rises as stamina falls', () => {
  let slips = 0, s = 1;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 400; k++) { const r = rig({ h: 3, stamina: 0.02, rand }); r.sc.tryClimb(); if (r.sc.active.slipAt != null) slips++; }
  assert.ok(slips > 120 && slips < 280, `${slips}`);
});

test('Oro-Medonte: 4 rock steps in the cliff bands (2.5-3 m from the low side), the rest of the bands stay 6 m+', async () => {
  const { cliffBlocks, oroHeight, ORO_CLIFFS, LEDGE } = await import('../src/maps/oroMedonte.js');
  const bl = cliffBlocks(oroHeight);
  const steps = bl.filter((b) => b.step), rest = bl.filter((b) => !b.step);
  const bands = new Set(ORO_CLIFFS.flatMap((c, i) => (c.steps ?? []).map((s) => `${i}:${s}`)));
  assert.equal(bands.size, 4);
  assert.ok(steps.length >= 4);
  for (const s of steps) {
    const top = s.foot + s.h, rise = top - s.sides.lo;
    assert.ok(rise >= 1.2 && rise <= 3.0, `step at ${s.x.toFixed(0)},${s.z.toFixed(0)} rises ${rise.toFixed(2)} m`);
  }
  // #359 the faces are terrain ledges: away from the gaps, band ends and the dips to the steps, 4.5 m+ from the low side
  const u = (c) => (c.cliff.axis === 'x' ? c.x : c.z);
  const plain = rest.filter((c) => ![[-Infinity, c.cliff.u[0]], [c.cliff.u[1], Infinity], ...c.cliff.gaps].some(([a, b]) => u(c) > a - LEDGE.blend - 2 && u(c) < b + LEDGE.blend + 2)
    && !(c.cliff.steps ?? []).some(([a, b]) => u(c) > a - LEDGE.stepBlend && u(c) < b + LEDGE.stepBlend));
  assert.ok(plain.length > 60);
  for (const b of plain) {
    const top = b.foot + b.h;
    assert.ok(top - b.sides.lo >= 4.5, `band at ${b.x.toFixed(0)},${b.z.toFixed(0)} only ${(top - b.sides.lo).toFixed(1)} m`);
  }
});
