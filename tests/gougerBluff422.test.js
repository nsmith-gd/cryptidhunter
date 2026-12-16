// #422 Gouger danger and stealth: rushed, it rears and bluff-charges to ~2 m and peels off (never touching you);
// walking or crouching calmly it keeps the old freeze / huff / flee; crouched in cover it sees and hears you far less.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CryptidManager } from '../src/cryptids/cryptidManager.js';
import { makeProfile, GOUGER } from '../src/cryptids/profiles.js';
import { rushedBy } from '../src/cryptids/brains/utilityBrain.js';
import { Perception } from '../src/cryptids/perception.js';
import { noiseState } from '../src/hunt/noisePip.js';

function world() {
  const player = { position: new THREE.Vector3(0, 0, 0), velocity: new THREE.Vector3(), noise: 0, noiseRadius: 0, crouching: false, sprinting: false, height: 1.8 };
  const m = new CryptidManager({ scene: new THREE.Scene(), colliders: [], halfSize: 40, getPlayerPosition: () => player.position,
    senses: { player, flashlight: null, camera: null, lightLevel: 1 } });
  const run = (seconds, each = () => {}) => { for (let t = 0; t < seconds; t += 1 / 30) { each(t); m.update(1 / 30); } };
  return { player, m, run };
}
const noStalk = () => makeProfile({ ...GOUGER, id: 'gouger422', stalk: null, hunt: null, actions: GOUGER.actions.filter((a) => a !== 'stalk') });
// #434 the Gouger itself now runs on the danger ladder (which replaced the bluff); the bluff stays for a ladderless profile
const BLUFFER = makeProfile({ ...GOUGER, id: 'bluffer422', ladder: null, hunt: null, actions: ['roam', 'feed', 'investigate', 'observe', 'display', 'bluff', 'flee', 'return'] });
const bluffer = () => makeProfile({ ...BLUFFER, stalk: null });

test('a ladderless Gouger has a bluff: inside ~8 m, sprinting at it', () => {
  assert.ok(GOUGER.bluff.within >= 7 && GOUGER.bluff.within <= 9 && GOUGER.bluff.stopAt >= 1.5 && GOUGER.bluff.stopAt <= 2.5);
  assert.ok(BLUFFER.actions.includes('bluff'));
  const c = { profile: BLUFFER, clock: 100, agent: { x: 0, z: -6 }, playerDistance: 6,
    perception: { player: { sprinting: true, position: { x: 0, z: 0 }, velocity: { x: 0, z: -6 } } } };
  assert.ok(rushedBy(c), 'sprinting straight at it from 6 m');
  assert.ok(!rushedBy({ ...c, perception: { player: { ...c.perception.player, sprinting: false, velocity: { x: 0, z: -1.4 } } } }), 'walking: no');
  assert.ok(!rushedBy({ ...c, perception: { player: { ...c.perception.player, velocity: { x: 0, z: 6 } } } }), 'sprinting away: no');
  assert.ok(!rushedBy({ ...c, playerDistance: 12 }), 'from 12 m: no');
  assert.ok(!rushedBy({ ...c, lastBluff: 95 }), 'just bluffed: no');
});

test('rushed: it rears up, charges to about 2 m, peels off; never touches you, never attacks', () => {
  const { player, m, run } = world();
  const events = [], states = [];
  const g = m.spawn(bluffer(), 0, -7);
  g.onEvent = (t, e) => events.push([t, +(e.distance ?? 0).toFixed(2)]);
  let closest = Infinity, rose = 0;
  run(4, () => {
    const d = Math.hypot(g.agent.x - player.position.x, g.agent.z - player.position.z);
    if (!events.some(([t]) => t === 'bluff-peel')) {   // sprint at it until it peels off
      player.sprinting = true; player.noise = 1; player.noiseRadius = 30;
      const ux = (g.agent.x - player.position.x) / (d || 1), uz = (g.agent.z - player.position.z) / (d || 1);
      player.velocity.set(ux * 6, 0, uz * 6);
      if (g.state !== 'bluff') { player.position.x += ux * 6 / 30; player.position.z += uz * 6 / 30; }
      else player.velocity.set(ux * 0.5, 0, uz * 0.5);
    } else { player.sprinting = false; player.velocity.set(0, 0, 0); }
    closest = Math.min(closest, d); rose = Math.max(rose, g.rear ?? 0); states.push(g.state);
  });
  const kinds = events.map(([t]) => t);
  assert.deepEqual(kinds.filter((k) => k.startsWith('bluff')), ['bluff-rear', 'bluff-charge', 'bluff-peel'], `${kinds}`);
  assert.ok(rose > 0.9, 'it reared up');
  assert.ok(closest > 1.5 && closest < 3, `stopped ${closest.toFixed(2)} m short`);
  const after = states.slice(states.lastIndexOf('bluff') + 1);
  assert.ok(after.includes('flee'), 'then it runs');
  assert.ok(!states.includes('aggress'), 'never attacks');
});

test('walking up calmly keeps the old huff-then-flee (no bluff)', () => {
  const { player, m, run } = world();
  const events = [];
  const g = m.spawn(noStalk(), 0, -10);
  g.onEvent = (t) => events.push(t);
  player.position.set(0, 0, -6);
  run(4, () => { player.velocity.set(0, 0, -1.4); player.noise = 0.45; player.noiseRadius = 9; player.position.z = Math.max(g.agent.z + 4, player.position.z - 1.4 / 30); });
  assert.ok(!events.some((e) => e.startsWith('bluff')), `${events}`);
  assert.ok(events.includes('huff') || g.state === 'flee', `${events} / ${g.state}`);
});

test('crouched in cover it sees you about a third as far and hears you half as far', () => {
  const player = { position: new THREE.Vector3(), crouching: true, inCover: false, noise: 0.15, noiseRadius: 3 };
  const pc = new Perception(GOUGER, { player, lightLevel: 1 });
  const open = pc.playerVisibility();
  player.inCover = true;
  const hid = pc.playerVisibility();
  assert.ok(Math.abs(hid / open - 0.35) < 1e-9, `${hid} vs ${open}`);
  pc.update(0.1, 0, -6, 0); const heardCover = pc.hearLevel;
  player.inCover = false; pc.update(0.1, 0, -6, 0); const heardOpen = pc.hearLevel;
  assert.ok(heardCover < heardOpen, `${heardCover} < ${heardOpen}`);
});

test('the bluff reads STARTLED on the noise pip', () => {
  assert.equal(noiseState({ playerDistance: 5, state: 'bluff', perception: {} }), 'startled');
});

test('hidden in cover its personal-space startle only goes off at half the range', async () => {
  const { inPersonalSpace } = await import('../src/cryptids/brains/utilityBrain.js');
  const pl = { inCover: false }, c = { profile: GOUGER, playerDistance: 4, perception: { player: pl, cfg: { coverSpace: 0.5 } } };
  assert.ok(inPersonalSpace(c), 'open: 4 m is too close');
  pl.inCover = true;
  assert.ok(!inPersonalSpace(c), 'in cover: 4 m is fine');
  assert.ok(inPersonalSpace({ ...c, playerDistance: 2 }), 'in cover: 2 m is too close');
});
