// #345 Gouger stealth: crouch hearing, the shared personal-space display, never an attack.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CryptidManager } from '../src/cryptids/cryptidManager.js';
import { getSpecies } from '../src/cryptids/species.js';
import { makeProfile, DEFAULT_PROFILE, GOUGER } from '../src/cryptids/profiles.js';
import { noiseState } from '../src/hunt/noisePip.js';

function world() {
  const player = { position: new THREE.Vector3(0, 0, 0), noise: 0, noiseRadius: 0, crouching: false, height: 1.8 };
  const m = new CryptidManager({ scene: new THREE.Scene(), colliders: [], halfSize: 30, getPlayerPosition: () => player.position,
    senses: { player, flashlight: null, camera: null, lightLevel: 0 } });
  const run = (seconds, each = () => {}) => { for (let t = 0; t < seconds; t += 1 / 30) { each(t); m.update(1 / 30); } };
  return { player, m, run };
}
const noStalk = () => makeProfile({ ...GOUGER, id: 'gouger345', stalk: null, actions: GOUGER.actions.filter((a) => a !== 'stalk') });

test('personal space is a shared profile value: off by default, 5 m on the Gouger', () => {
  assert.equal(DEFAULT_PROFILE.personalSpace, 0);
  assert.equal(GOUGER.personalSpace, 5);
  assert.ok(GOUGER.actions.includes('display'));
});

test('crouching shrinks how far the Gouger hears you to about a quarter of the walking range', () => {
  const { player, m, run } = world();
  const g = m.spawn(noStalk(), 0, -12);
  player.position.set(0, 0, 0);
  player.noise = 0.45; player.noiseRadius = 0.45 * 20;   // walking gait
  run(0.1); const walk = g.perception.hearLevel;
  player.crouching = true; player.noise = 0.15; player.noiseRadius = 0.15 * 20;
  run(0.1); const crouch = g.perception.hearLevel;
  assert.ok(walk > 0.1, `walking heard at 12 m (${walk})`);
  assert.equal(crouch, 0, 'crouch-walking is not heard at 12 m');
  const walkR = 0.45 * 20 * GOUGER.senses.hearing, crouchR = 0.15 * 20 * GOUGER.senses.hearing * GOUGER.senses.crouchHearing;
  assert.ok(Math.abs(crouchR / walkR - 0.25) < 0.01, `crouch range ${crouchR.toFixed(1)} m is 25% of ${walkR.toFixed(1)} m`);
});

// #442 crouched and *still* for 2 s now hides you (t442GougerStillness); here you shuffle, so it's not stillness
test('inside 5 m, even crouched (but shuffling, not still), the Gouger goes alert, then turns side-on in its warning display (#434)', () => {
  const { player, m, run } = world();
  const events = [];
  m.onEvent = (t) => events.push(t);
  const g = m.spawn(noStalk(), 0, -10);
  g.onEvent = (t) => events.push(t);
  player.crouching = true;
  player.position.set(0, 0, -10 + 4);
  const states = [];
  run(8, (t) => { if (g.state !== 'flee') player.position.set(g.agent.x + 0.25 * Math.sin(t * 3), 0, g.agent.z + 4); states.push(g.state); });   // it grazes on: you keep 4 m off it, shifting about
  const seq = states.filter((s, i) => states[i - 1] !== s);
  assert.ok(seq.indexOf('alert') >= 0 && seq.indexOf('alert') < seq.indexOf('display'), `alert, then display: ${seq}`);
  assert.ok(events.includes('huff') && events.includes('ear-flick'), `${events}`);
  assert.ok(!states.includes('aggress'), 'never the predator pursuit');
});

test('the noise pip reads quiet / heard / startled', () => {
  assert.equal(noiseState({ playerDistance: 10, state: 'roam', perception: { detected: false, heard: false, seen: false, awareness: 0 } }), 'quiet');
  assert.equal(noiseState({ playerDistance: 10, state: 'roam', perception: { detected: false, heard: true, seen: false, awareness: 0.1 } }), 'heard');
  assert.equal(noiseState({ playerDistance: 10, state: 'display', perception: { detected: false, heard: false, seen: false, awareness: 0 } }), 'startled');
  assert.equal(noiseState({ playerDistance: 200, state: 'flee', perception: {} }), null, 'out of range: hidden');
});
