// #442 Stillness hides you from the Gouger: crouched, not moving and quiet for 2 s and it loses its lock, its danger
// meter drains fast and it doesn't charge; moving or a noise breaks the stillness. Other species don't do this.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CryptidManager } from '../src/cryptids/cryptidManager.js';
import { makeProfile, GOUGER, BIGFOOT } from '../src/cryptids/profiles.js';
import { Perception } from '../src/cryptids/perception.js';
import { DangerLadder } from '../src/cryptids/dangerLadder.js';

const mkPlayer = () => ({ position: new THREE.Vector3(0, 0, 0), velocity: new THREE.Vector3(), noise: 0, noiseRadius: 0, crouching: false, sprinting: false, height: 1.8 });

test('#442 the stillness rule is on for the Gouger only', () => {
  assert.ok(GOUGER.stillness?.enabled && GOUGER.stillness.holdSec === 2 && GOUGER.stillness.threatDrain > 0);
  assert.ok(!BIGFOOT.stillness?.enabled);
});

test('#442 perception: crouched and still for 2 s is "still"; moving or a noise resets the clock', () => {
  const player = mkPlayer(), P = new Perception(GOUGER, { player, lightLevel: 1 });
  const run = (sec, each = () => {}) => { for (let t = 0; t < sec; t += 0.1) { each(); P.update(0.1, 0, -8, 0); } };
  player.crouching = true;
  run(1.5); assert.ok(!P.still, 'not yet at 1.5 s');
  run(0.7); assert.ok(P.still, 'still after 2 s');
  player.position.x += 0.4; run(0.1); assert.ok(!P.still && P.stillTime < 0.2, 'a step breaks it');
  run(2.1); assert.ok(P.still, 'still again');
  player.noise = 0.3; player.noiseRadius = 6; run(0.1); assert.ok(!P.still, 'a noise breaks it');
  player.noise = 0; player.noiseRadius = 0; run(2.1); assert.ok(P.still);
  player.crouching = false; run(0.1); assert.ok(!P.still, 'standing up breaks it');
  run(3); assert.ok(!P.still, 'standing still is not hiding');
});

test('#442 perception: still, it loses its lock on you even while looking straight at you', () => {
  const player = mkPlayer(), P = new Perception(GOUGER, { player, lightLevel: 1 });
  for (let t = 0; t < 2; t += 0.1) P.update(0.1, 0, -6, 0);   // it faces -z... and you stand 6 m away in plain view
  P.update(0.1, 0, -6, Math.PI);   // turn it to face you (+z)
  for (let t = 0; t < 1; t += 0.1) P.update(0.1, 0, -6, Math.PI);
  assert.ok(P.detected, 'it has you while you stand there');
  player.crouching = true;
  for (let t = 0; t < 3; t += 0.1) P.update(0.1, 0, -6, Math.PI);
  assert.ok(P.still && !P.detected && P.sightLevel === 0, `lost you (awareness ${P.awareness.toFixed(2)})`);
});

test('#442 a species without the rule is unaffected: crouched and still, it still sees you', () => {
  const player = mkPlayer(), prof = makeProfile({ ...GOUGER, id: 'noStill', stillness: null }), P = new Perception(prof, { player, lightLevel: 1 });
  player.crouching = true;
  for (let t = 0; t < 4; t += 0.1) P.update(0.1, 0, -4, Math.PI);
  assert.ok(!P.still && P.sightLevel > 0);
  const B = new Perception(BIGFOOT, { player, lightLevel: 1 });
  for (let t = 0; t < 4; t += 0.1) B.update(0.1, 0, -4, Math.PI);
  assert.ok(!B.still);
});

test('#442 ladder: still drains the meter fast and stops the close-range pushes; noise still counts', () => {
  const push = { distance: 4, hear: 0, sees: true, observed: true, closing: 0, crouching: true, onEscape: true };
  const a = new DangerLadder(); a.threat = 0.9; a.stage = 2;
  for (let t = 0; t < 3; t += 0.1) a.update(0.1, { ...push, still: true, stillDrain: 0.6 });
  assert.ok(a.threat < 0.2 && a.stage <= 1, `drained to ${a.threat.toFixed(2)} (${a.name})`);
  const b = new DangerLadder(); b.threat = 0.9; b.stage = 2;
  for (let t = 0; t < 3; t += 0.1) b.update(0.1, push);
  assert.ok(b.threat > 0.9, 'not still: crouched at 4 m it keeps climbing');
});

function world(profile, z) {
  const player = mkPlayer();
  const m = new CryptidManager({ scene: new THREE.Scene(), colliders: [], halfSize: 40, getPlayerPosition: () => player.position,
    senses: { player, flashlight: null, camera: null, lightLevel: 1 } });
  const g = m.spawn(profile, 0, z);
  const events = [];
  g.onEvent = (t) => events.push(t);
  const run = (seconds, each = () => {}) => { for (let t = 0; t < seconds; t += 1 / 30) { if (each(t) === false) break; m.update(1 / 30); } };
  return { player, g, events, run };
}
const prof = (o = {}) => makeProfile({ ...GOUGER, id: 'gouger442s', stalk: null, hunt: null, actions: GOUGER.actions.filter((a) => a !== 'stalk'), ...o });

// push it up to its warning display by walking at it making noise, then freeze (crouched or not) 2.8 m from it, inside its personal space
function provokeThenFreeze({ crouch, profile = prof() }) {
  const w = world(profile, -10), { player, g, run } = w;
  run(30, () => {
    const dx = g.agent.x - player.position.x, dz = g.agent.z - player.position.z, d = Math.hypot(dx, dz) || 1;
    player.noise = 0.5; player.noiseRadius = 12;
    if (d > 4.5) { player.velocity.set(dx / d * 1.4, 0, dz / d * 1.4); player.position.addScaledVector(player.velocity, 1 / 30); } else player.velocity.set(0, 0, 0);
    return g.ladder.stage < 2;
  });
  assert.equal(g.ladder.stage, 2, `provoked to the display (${g.state})`);
  { const dx = player.position.x - g.agent.x, dz = player.position.z - g.agent.z, d = Math.hypot(dx, dz) || 1;   // step in to 2.8 m
    player.position.set(g.agent.x + dx / d * 2.8, 0, g.agent.z + dz / d * 2.8); }
  player.velocity.set(0, 0, 0); player.noise = 0; player.noiseRadius = 0; player.crouching = crouch;
  run(10);
  return w;
}

test('#442 in play: provoked, then crouched and still: it loses you, never charges, and goes back to its business', () => {
  const { g, events } = provokeThenFreeze({ crouch: true });
  assert.ok(!events.includes('gouger-charge'), events.join());
  assert.equal(g.ladder.stage, 0);
  assert.ok(!g.perception.detected, 'lost its lock');
  assert.ok(!['alert', 'display', 'charge'].includes(g.state), `went on (${g.state})`);
});

test('#442 in play: frozen but standing (not crouched) that close, it charges', () => {
  const { events } = provokeThenFreeze({ crouch: false });
  assert.ok(events.includes('gouger-charge'), events.join());
});
