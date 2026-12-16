// #434 The Gouger's danger ladder: unaware -> alert -> display -> attack, pushed up by noise, staring, closing in and
// standing on its escape line; calmed by backing off, crouching and looking away. The attack hits you; then it flees.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CryptidManager } from '../src/cryptids/cryptidManager.js';
import { makeProfile, GOUGER } from '../src/cryptids/profiles.js';
import { DangerLadder, LADDER, onEscapeLine, gougerPhotoGrade } from '../src/cryptids/dangerLadder.js';

const calm = { distance: 10, hear: 0, sees: true, observed: false, closing: 0, crouching: false, onEscape: false };

test('the ladder climbs one stage at a time, alert before display before attack', () => {
  const L = new DangerLadder();
  const seen = [];
  for (let t = 0; t < 30 && L.stage < 3; t += 0.1) { L.update(0.1, { ...calm, distance: 6, observed: true, closing: 1.4, hear: 0.3 }); if (seen.at(-1) !== L.stage) seen.push(L.stage); }
  assert.deepEqual(seen, [0, 1, 2, 3]);
  assert.ok(L.log[1].to === 2 && L.log[2].to === 3);
});

test('backing off, crouching and looking away calm it back down', () => {
  const L = new DangerLadder();
  for (let t = 0; t < 2.5; t += 0.1) L.update(0.1, { ...calm, distance: 8, observed: true, closing: 1.2, hear: 0.2 });
  assert.ok(L.stage >= 1, `pushed to ${L.name}`);
  const top = L.stage;
  for (let t = 0; t < 20; t += 0.1) L.update(0.1, { ...calm, distance: 12, observed: false, closing: -1, crouching: true });
  assert.equal(L.stage, 0, 'calmed to unaware');
  assert.ok(L.log.some((e) => e.from === top && e.to === top - 1 && e.why.includes('calmed')));
});

test('each push matters on its own: stare, noise, closing, standing on its escape line', () => {
  const rate = (s) => { const L = new DangerLadder(); L.update(1, { ...calm, distance: 16, ...s }); return L.threat; };
  const base = rate({ observed: true, sees: false });   // you look but it can't see you: nothing but the decay
  assert.equal(base, 0);
  for (const s of [{ observed: true }, { hear: 0.5 }, { closing: 1.5 }, { onEscape: true }]) assert.ok(rate({ ...s, observed: s.observed ?? true }) > 0, JSON.stringify(s));
  assert.ok(rate({ observed: true, crouching: true }) < rate({ observed: true }));
});

test('the escape line is downhill of it', () => {
  const up = { ux: 0, uz: -1, slope: 0.4 };   // uphill is -z, so its escape line runs +z
  assert.ok(onEscapeLine({ x: 0, z: 0 }, { x: 1, z: 8 }, up));
  assert.ok(!onEscapeLine({ x: 0, z: 0 }, { x: 0, z: -8 }, up), 'uphill of it');
  assert.ok(!onEscapeLine({ x: 0, z: 0 }, { x: 8, z: 0 }, up), 'beside it');
  assert.ok(!onEscapeLine({ x: 0, z: 0 }, { x: 0, z: 8 }, { ...up, slope: 0 }), 'flat ground: no escape line');
});

function world() {
  const player = { position: new THREE.Vector3(0, 0, 0), velocity: new THREE.Vector3(), noise: 0, noiseRadius: 0, crouching: false, sprinting: false, height: 1.8 };
  const m = new CryptidManager({ scene: new THREE.Scene(), colliders: [], halfSize: 40, getPlayerPosition: () => player.position,
    senses: { player, flashlight: null, camera: null, lightLevel: 1 } });
  const run = (seconds, each = () => {}) => { for (let t = 0; t < seconds; t += 1 / 30) { if (each(t) === false) break; m.update(1 / 30); } };
  return { player, m, run };
}
const noStalk = () => makeProfile({ ...GOUGER, id: 'gouger434', stalk: null, hunt: null, actions: GOUGER.actions.filter((a) => a !== 'stalk') });

test('the Gouger runs on the ladder (the #422 bluff is gone)', () => {
  assert.ok(GOUGER.ladder && !GOUGER.actions.includes('bluff'));
  for (const a of ['alert', 'display', 'attack']) assert.ok(GOUGER.actions.includes(a));
});

test('walk at it and keep walking: alert, display, then it charges and hits you, then flees', () => {
  const { player, m, run } = world();
  const g = m.spawn(noStalk(), 0, -16);
  const events = [], states = [];
  g.onEvent = (t, e) => events.push(t);
  let hitAt = null, sideOn = null, rear = 0;
  run(40, () => {
    const dx = g.agent.x - player.position.x, dz = g.agent.z - player.position.z, d = Math.hypot(dx, dz) || 1;
    if (!events.includes('gouger-hit') && d > 2.5) {   // walk at it, never quite reaching it
      player.noise = 0.5; player.noiseRadius = 12;
      player.velocity.set(dx / d * 1.4, 0, dz / d * 1.4); player.position.addScaledVector(player.velocity, 1 / 30);
    } else player.velocity.set(0, 0, 0);
    if (states.at(-1) !== g.state) states.push(g.state);
    if (events.includes('gouger-hit') && hitAt == null) hitAt = states.length;
    if (g.state === 'display' && g.stateTime > 0.8 && sideOn == null) {   // side-on to you: its heading square to the line to you
      const to = Math.atan2(-(player.position.x - g.agent.x), -(player.position.z - g.agent.z));
      sideOn = Math.abs(Math.sin(g.agent.heading - to)); rear = g.rear;
    }
  });
  assert.ok(sideOn > 0.85, `side-on in the display (|sin| ${sideOn?.toFixed(2)})`);
  assert.ok(rear >= 0.5, 'reared up');
  assert.ok(events.includes('ear-flick') && events.includes('huff') && events.includes('gouger-charge') && events.includes('gouger-hit'), events.join());
  const i = (s) => states.indexOf(s);
  assert.ok(i('alert') >= 0 && i('alert') < i('display') && i('display') < i('charge'), states.join(' > '));
  assert.ok(states.slice(i('charge')).includes('flee'), 'then it flees');
  assert.ok(g.ladder.log.length >= 3);
});

test('back off and crouch during the alert: it calms and grazes on, no display', () => {
  const { player, m, run } = world();
  const g = m.spawn(noStalk(), 0, -9);
  const states = new Set();
  let phase = 'push';
  run(30, (t) => {
    const dx = g.agent.x - player.position.x, dz = g.agent.z - player.position.z, d = Math.hypot(dx, dz) || 1;
    if (phase === 'push') { player.noise = 0.4; player.noiseRadius = 12; player.velocity.set(dx / d * 0.8, 0, dz / d * 0.8); player.position.addScaledVector(player.velocity, 1 / 30); if (g.ladder.stage === 1) phase = 'back'; }
    else { player.crouching = true; player.noise = 0; player.noiseRadius = 0; player.velocity.set(-dx / d * 0.8, 0, -dz / d * 0.8); if (d < 16) player.position.addScaledVector(player.velocity, 1 / 30); else player.velocity.set(0, 0, 0); }
    states.add(g.state);
  });
  assert.ok(states.has('alert'), [...states].join());
  assert.equal(g.ladder.stage, 0);
  assert.ok(!states.has('charge'), [...states].join());
  assert.ok(g.state !== 'flee', `it settled (${g.state})`);
});

test('photo grade: closer scores higher, shaking hands lower, the display is the top pose', () => {
  const near = gougerPhotoGrade({ distance: 5 }), far = gougerPhotoGrade({ distance: 22 });
  assert.ok(near.mul > far.mul);
  assert.ok(gougerPhotoGrade({ distance: 5, sprinting: true }).mul < near.mul);
  assert.ok(gougerPhotoGrade({ distance: 5, exhausted: true }).notes.some((n) => /exhausted/.test(n)));
  const pose = gougerPhotoGrade({ distance: 5, stage: 2 });
  assert.ok(pose.bonus > 0 && pose.notes.some((n) => /display/.test(n)));
  assert.equal(gougerPhotoGrade({ distance: 5, stage: 1 }).bonus, 0);
  assert.ok(LADDER.displayTime >= 2.5 && LADDER.displayTime <= 3.5);
});

test('meshes hidden because twins draw them (kit cull, tiles) still block photo sight lines', async () => {
  const { tileMesh } = await import('../src/render/tileMesh.js');
  const { InstanceCull } = await import('../src/render/instanceCull.js');
  const scene = new THREE.Scene();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400, 8, 8), new THREE.MeshBasicMaterial()); scene.add(ground);
  tileMesh(ground, 100);
  assert.ok(!ground.visible && ground.userData.drawnByTwins);
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 2); scene.add(im);
  new InstanceCull(new THREE.PerspectiveCamera(), scene).add(im, 50);
  assert.ok(!im.visible && im.userData.drawnByTwins);
});
