// #442 One hit, then it backs off: once its attack connects the Gouger flees and for postHitCooldownSec (90 s) the
// danger ladder tops out at the display, so however hard you push it can't hit you twice in a row; after that it can.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CryptidManager } from '../src/cryptids/cryptidManager.js';
import { makeProfile, GOUGER, PROFILES } from '../src/cryptids/profiles.js';
import { DangerLadder } from '../src/cryptids/dangerLadder.js';

const push = { distance: 5, hear: 0.6, sees: true, observed: true, closing: 1.5, crouching: false, onEscape: true };

test('#442 the Gouger profile carries a tunable post-hit cooldown (about 90 s); others have none', () => {
  assert.ok(GOUGER.postHitCooldownSec >= 60 && GOUGER.postHitCooldownSec <= 120, `${GOUGER.postHitCooldownSec}`);
  assert.equal(PROFILES.default.postHitCooldownSec, 0);
});

test('#442 ladder: during the cooldown the meter can only push it to the display; after it, to the attack', () => {
  const L = new DangerLadder();
  L.startCooldown(90);
  let top = 0;
  for (let t = 0; t < 89; t += 0.1) { L.cool(0.1); L.update(0.1, push); top = Math.max(top, L.stage); }
  assert.equal(top, 2, 'capped at the display');
  for (let t = 0; t < 3 && L.stage < 3; t += 0.1) { L.cool(0.1); L.update(0.1, push); }
  assert.equal(L.cooldown, 0);
  assert.equal(L.stage, 3, 'attacks again once the cooldown is over');
});

function world() {
  const player = { position: new THREE.Vector3(0, 0, 0), velocity: new THREE.Vector3(), noise: 0, noiseRadius: 0, crouching: false, sprinting: false, height: 1.8 };
  const m = new CryptidManager({ scene: new THREE.Scene(), colliders: [], halfSize: 40, getPlayerPosition: () => player.position,
    senses: { player, flashlight: null, camera: null, lightLevel: 1 } });
  const run = (seconds, each = () => {}) => { for (let t = 0; t < seconds; t += 1 / 30) { if (each(t) === false) break; m.update(1 / 30); } };
  return { player, m, run };
}

test('#442 in play: it hits you; walking straight back at it gets a warning display, not a second charge, until the cooldown ends', () => {
  const COOL = 40;   // the same rule on a shorter clock, so the test runs quickly
  const prof = makeProfile({ ...GOUGER, id: 'gouger442', stalk: null, hunt: null, postHitCooldownSec: COOL, actions: GOUGER.actions.filter((a) => a !== 'stalk') });
  const { player, m, run } = world();
  const g = m.spawn(prof, 0, -12);
  const events = [];
  let clock = 0;
  g.onEvent = (t) => events.push({ t, at: clock });
  // pester it: once it has stopped running, walk at it making noise (from 8 m if it got far off), keeping 3 m off.
  // While it runs off you stand still and quiet.
  const pester = () => {
    clock += 1 / 30;
    const dx = g.agent.x - player.position.x, dz = g.agent.z - player.position.z, d = Math.hypot(dx, dz) || 1;
    if (g.state === 'flee') { player.noise = 0; player.noiseRadius = 0; player.velocity.set(0, 0, 0); return; }
    if (d > 12) player.position.set(g.agent.x - dx / d * 8, 0, g.agent.z - dz / d * 8);
    player.noise = 0.5; player.noiseRadius = 12;
    if (d > 3) { player.velocity.set(dx / d * 1.4, 0, dz / d * 1.4); player.position.addScaledVector(player.velocity, 1 / 30); } else player.velocity.set(0, 0, 0);
  };
  run(40, () => { pester(); return !events.some((e) => e.t === 'gouger-hit'); });
  const hit = events.find((e) => e.t === 'gouger-hit');
  assert.ok(hit, `first hit (${[...new Set(events.map((e) => e.t))].join()})`);
  assert.ok(g.ladder.cooldown > COOL - 1, 'the cooldown starts on the hit');
  run(COOL - 1, pester);
  const after = events.filter((e) => e.at > hit.at);
  assert.equal(after.filter((e) => e.t === 'gouger-charge' || e.t === 'gouger-hit').length, 0, 'no second charge during the cooldown');
  assert.ok(after.some((e) => e.t === 'huff'), `you pushed it again and it warned you off (${[...new Set(after.map((e) => e.t))].join()})`);
  run(60, () => { pester(); return !events.some((e) => e.at > hit.at && e.t === 'gouger-charge'); });
  const again = events.find((e) => e.at > hit.at && e.t === 'gouger-charge');
  assert.ok(again && again.at >= hit.at + COOL - 0.1, `charges again after the cooldown (${again?.at.toFixed(1)} vs hit ${hit.at.toFixed(1)})`);
});
