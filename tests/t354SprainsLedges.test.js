// #354 Sprains you can see and climbing down a ledge: a jump down a high drop sprains (walking off it only stumbles),
// a sprain limps (slower, no sprint) until first aid straps it, injuries are announced (the flash / jolt hook), and at
// an edge the high-drop warning and Hold C to climb down show; holding Ctrl lowers you to the foot with no fall.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Player, JUMP } from '../src/player.js';
import { TerrainInjury, FALLS } from '../src/survival/terrainInjury.js';
import { Health, HEALTH } from '../src/survival/health.js';
import { LedgeDown, LEDGE } from '../src/ledgeDown.js';

const DT = 1 / 60;
const box = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
function rig(colliders = [], at = [0, 0, 0]) {
  const keys = new Set(), input = { keys, down: (...c) => c.some((k) => keys.has(k)), consumeMouse: () => [0, 0] };
  const p = new Player(new THREE.PerspectiveCamera(), input, colliders);
  p.position.set(...at); p.update(0);
  return { p, keys, input };
}
// A 3 m block west of x = 0 (top y = 3); you stand on it near the east edge, facing east (+x).
function onBlock(h = 3) {
  const colliders = [box(-6, 0, -3, 0, h, 3)];
  const r = rig(colliders, [-0.4, h + 0.05, 0]);
  r.p.yaw = -Math.PI / 2;
  const ledge = new LedgeDown({ player: r.p, input: r.input, colliders, groundAt: () => 0, prompt: false });
  r.p.motionOverride = (dt) => ledge.override(dt);
  const landings = []; r.p.onLand = (l) => landings.push(l);
  const run = (s) => { for (let i = 0; i < s / DT; i++) { r.p.update(DT); ledge.update(DT); } };
  run(0.3);
  return { ...r, ledge, landings, run };
}

test('#354 jumping down a 3 m drop sprains; walking off it only stumbles', () => {
  const mk = () => { const h = new Health(); const p = { stumble() {}, limpFor: 0 }; return { h, t: new TerrainInjury({ player: p, health: h, slopeAt: () => 0, notify: () => {} }) }; };
  const a = mk(); assert.equal(a.t.land({ fall: 3 + JUMP.height, jumped: true, x: 0, z: 0 }), 'sprain'); assert.equal(a.h.sprains.length, 1);
  const b = mk(); assert.equal(b.t.land({ fall: 3, jumped: false, x: 0, z: 0 }), 'stumble'); assert.equal(b.h.sprains.length, 0);
  const c = mk(); assert.equal(c.t.land({ fall: FALLS.stumble - 0.2 + 0.1, jumped: true, x: 0, z: 0 }), 'none', 'a small hop down is fine');
});

test('#354 every injury is announced to listeners (the red flash and the jolt hang off this)', () => {
  const h = new Health(), seen = [];
  h.onInjure((ev) => seen.push(ev.wound));
  h.injure({ cause: 'Rough ground', damage: 6, wound: 'sprain' });
  assert.deepEqual(seen, ['sprain']);
});

test('#354 first aid straps a sprain: one kit, then no sprain left', () => {
  const h = new Health();
  assert.equal(h.bandage(), false, 'nothing to treat');
  h.injure({ cause: 'Rough ground', damage: 6, wound: 'sprain' });
  assert.ok(h.warnings().some((w) => w.id === 'sprain' && /Strap it with first aid \(X\)/.test(w.text)));
  assert.equal(h.bandage(), true); assert.equal(h.firstAid, HEALTH.firstAidUses - 1); assert.equal(h.bandaging.sprain, true);
  h.update(HEALTH.bandageTime + 0.1);
  assert.equal(h.sprains.length, 0); assert.ok(h.conditions.some((c) => c.kind === 'strapped'));
});

test('#354 a bleeding wound is bandaged before a sprain is strapped', () => {
  const h = new Health();
  h.injure({ cause: 'Rough ground', damage: 6, wound: 'sprain' });
  h.injure({ cause: 'Claws', damage: 5, wound: 'bleeding' });
  h.bandage(); h.update(HEALTH.bandageTime + 0.1);
  assert.equal(h.bleeding.length, 0); assert.equal(h.sprains.length, 1);
});

test('#354 sprained: a limp (slower, no sprint, the view sways) and a jolt when hurt', () => {
  const walk = (sprained) => {
    const { p, keys } = rig(); p.sprained = sprained;
    keys.add('KeyW'); keys.add('ShiftLeft');
    let sprint = false, rollMin = 0, rollMax = 0;
    for (let i = 0; i < 120; i++) { p.update(DT); sprint ||= p.sprinting; rollMin = Math.min(rollMin, p.camera.rotation.z); rollMax = Math.max(rollMax, p.camera.rotation.z); }
    return { sprint, speed: Math.hypot(p.velocity.x, p.velocity.z), sway: rollMax - rollMin };
  };
  const ok = walk(false), hurt = walk(true);
  assert.ok(ok.sprint && !hurt.sprint, 'no sprint while sprained');
  assert.ok(hurt.speed < ok.speed * 0.5, `limp ${hurt.speed.toFixed(2)} vs ${ok.speed.toFixed(2)}`);
  assert.ok(hurt.sway > 0.05 && ok.sway < 1e-6, `sway ${hurt.sway.toFixed(3)}`);
  const { p } = rig(); p.jolt(); p.update(DT);
  assert.ok(p.joltT > 0 && p.camera.rotation.x !== p.pitch);
});

test('#354 at the edge of a 3 m drop: the high-drop warning and Hold C to climb down', () => {
  const { ledge } = onBlock(3);
  const L = ledge.probeResult;
  assert.ok(L && Math.abs(L.drop - 3) < 0.05 && L.climb && L.warn, JSON.stringify(L));
  // back from the edge, nothing
  const far = onBlock(3); far.p.position.x = -2; far.run(0.05);
  assert.equal(far.ledge.probeResult, null);
  // a low step (0.6 m) is just stepped down, no prompt
  assert.equal(onBlock(0.6).ledge.probeResult, null);
  // too tall to climb down: warns only
  const tall = onBlock(6).ledge.probeResult;
  assert.ok(tall && !tall.climb && tall.warn);
});

test('#354 holding Ctrl lowers you down the face to the foot: no fall, no landing to judge', () => {
  const { p, keys, ledge, landings, run } = onBlock(3);
  keys.add('ControlLeft'); run(LEDGE.hold + 0.1);
  assert.ok(ledge.active, 'started after the hold');
  let maxY = 0; for (let i = 0; i < 3 / DT && ledge.active; i++) { p.update(DT); ledge.update(DT); maxY = Math.max(maxY, p.position.y); }
  keys.delete('ControlLeft'); run(0.5);
  assert.ok(!ledge.active && p.position.y < 0.05 && p.position.x > 0.3, `at ${p.position.x.toFixed(2)}, ${p.position.y.toFixed(2)}`);
  assert.ok(maxY <= 3.01, 'never rises');
  assert.equal(landings.length, 0, 'no fall reported');
  assert.equal(ledge.count, 1);
});

test('#354 a tap of C (crouch) at the edge does not start a climb-down', () => {
  const { keys, ledge, run } = onBlock(3);
  keys.add('ControlLeft'); run(LEDGE.hold * 0.5); keys.delete('ControlLeft'); run(0.5);
  assert.equal(ledge.count, 0);
});

test('#375 a sprained ankle cannot jump (Space says so) and the limp settles after ~4 s', () => {
  const { p, keys } = rig(); p.sprained = true; const said = []; p.onJumpBlocked = (m) => said.push(m);
  keys.add('Space'); p.update(DT); keys.delete('Space'); p.update(DT);
  assert.equal(p.jumped, false); assert.ok(p.jumpSprained > 0); assert.deepEqual(said, ["Ankle sprained: can't jump"]);
  keys.add('KeyW');
  const sway = (s) => { let lo = 0, hi = 0; for (let i = 0; i < s / DT; i++) { p.update(DT); lo = Math.min(lo, p.camera.rotation.z); hi = Math.max(hi, p.camera.rotation.z); } return hi - lo; };
  const early = sway(3), _ = sway(3), late = sway(3);
  assert.ok(late < early * 0.5 && late > 0.01, `sway early ${early.toFixed(3)} late ${late.toFixed(3)}`);
});
