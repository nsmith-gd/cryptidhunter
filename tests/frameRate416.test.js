// #416 Frame-rate pass: the instanced kits stop at the fog's reach, only cast shadows inside the shadow box, and far
// ground cover thins; the fire lookout is a handful of draws.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { InstanceCull, CULL } from '../src/render/instanceCull.js';

function rig(pts, { castShadow = true } = {}) {
  const scene = new THREE.Scene(), g = new THREE.Group(); scene.add(g);
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), pts.length);
  const m = new THREE.Matrix4();
  pts.forEach(([x, z], i) => im.setMatrixAt(i, m.makeTranslation(x, 0, z)));
  im.castShadow = castShadow; g.add(im);
  const cam = new THREE.PerspectiveCamera(); cam.position.set(0, 1.6, 0); cam.lookAt(0, 1.6, -1); scene.add(cam); scene.updateMatrixWorld(true);
  return { scene, im, cam };
}
const zs = (tw) => { const m = new THREE.Matrix4(), out = []; for (let i = 0; i < tw.count; i++) { tw.getMatrixAt(i, m); out.push(Math.round(m.elements[14])); } return out; };

test('shadow-casting instances split: inside the shadow box they cast, past it a shadowless twin draws them', () => {
  const { scene, im, cam } = rig([[0, -10], [0, -45], [0, -80], [0, -200]]);
  const cull = new InstanceCull(cam, scene), near = cull.add(im, 260);
  cull.update(true);
  const far = scene.getObjectByName(`${im.name}~far`);
  assert.deepEqual(zs(near), [-10, -45]); assert.deepEqual(zs(far), [-80, -200]);
  assert.equal(near.castShadow, true); assert.equal(far.castShadow, false);
  assert.ok(CULL.shadowR >= 50, 'covers the 70 m moon box and the 30 m torch');
});

test('nothing is drawn past where the fog has swallowed it, and the range follows the fog', () => {
  const { scene, im, cam } = rig([[0, -10], [0, -100], [0, -150], [0, -240]]);
  const cull = new InstanceCull(cam, scene); cull.add(im, 260);
  const far = () => zs(scene.getObjectByName(`${im.name}~far`));
  scene.fog = new THREE.FogExp2(0x000000, 0.009); cull.update(true);
  assert.deepEqual(far(), [-100, -150, -240], 'day haze: the full range');
  scene.fog.density = 0.019; cull.update();
  assert.deepEqual(far(), [-100], 'last light: past ~120 m it is all fog');
  const f = 1 - Math.exp(-((0.019 * cull.reach) ** 2)); assert.ok(f > 0.99, 'the cut sits where the fog is over 99 %');
});

test('far ground cover thins, the same plants every time; near cover is complete', () => {
  const pts = []; for (let i = 0; i < 400; i++) pts.push([((i * 37) % 21) - 10, -(i % 80) - 1]);
  const { scene, im, cam } = rig(pts, { castShadow: false });
  const cull = new InstanceCull(cam, scene), tw = cull.add(im, 80, { cover: true });
  cull.update(true);
  const kept = zs(tw), nearIn = pts.filter(([, z]) => -z <= CULL.thin[0]).length;
  assert.equal(kept.filter((z) => -z <= CULL.thin[0]).length, nearIn);
  const farIn = pts.filter(([, z]) => -z > 60).length, farKept = kept.filter((z) => -z > 60).length;
  assert.ok(farKept < farIn * 0.8 && farKept > farIn * 0.2, `${farKept}/${farIn}`);
  const again = [...kept]; cull.update(true); assert.deepEqual(zs(tw), again);
});

test('the fire lookout is a few merged draws, not one per strut', async () => {
  const ctx = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  globalThis.document ??= { createElement: () => ({ getContext: () => ctx }) };
  const { buildRadioTower } = await import('../src/maps/oroLandmarks.js');
  const t = buildRadioTower(); let meshes = 0;
  t.group.traverse((o) => { if (o.isMesh) meshes++; });
  assert.ok(meshes <= 12, `${meshes} meshes`);
});
