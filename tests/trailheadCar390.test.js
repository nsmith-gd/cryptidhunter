// #390 The trailhead car: a modelled SUV within the old van's footprint, inside the look's vehicle budget, its lamps
// coming on at dusk; the hunt keeps the van's two collider boxes and the extraction ring exactly where they were.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

globalThis.document ??= {
  createElement: () => {
    const ctx = { fillStyle: '#000', fillRect() {} };
    return { width: 0, height: 0, getContext: () => ctx };
  },
};
const { buildTrailheadCar } = await import('../src/art/trailheadCar.js');

test('the car fits the old van footprint (x +-1.05, z -3.15..2.45) and stays in the vehicle budget', () => {
  const { group } = buildTrailheadCar();
  group.updateMatrixWorld(true);
  let tris = 0; const box = new THREE.Box3();
  group.traverse((o) => {
    if (!o.isMesh || o.parent?.name === 'car-night') return;
    const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    box.expandByObject(o);
  });
  assert.ok(tris >= 1500 && tris <= 4000, `triangles ${tris}`);
  assert.ok(box.min.x >= -1.25 && box.max.x <= 1.25, `width ${box.min.x}..${box.max.x}`);   // mirrors stand out a little
  assert.ok(box.min.z >= -3.15 && box.max.z <= 2.45, `length ${box.min.z}..${box.max.z}`);
  assert.ok(box.max.y < 2.15, `height ${box.max.y}`);
});

test('#452 parked, the car stays dark at night; seated, the lamps and dusk cones come on', () => {
  const { group, setNight, setInside, beacon } = buildTrailheadCar();
  const night = group.getObjectByName('car-night'), head = group.getObjectByName('car-headlamp');
  setNight(1);
  assert.equal(night.visible, false);
  assert.equal(head.material.color.getHexString(), new THREE.Color('#8a88a8').getHexString());
  setInside(true);
  assert.equal(night.visible, true);
  assert.equal(head.material.color.getHexString(), new THREE.Color('#fff2c0').getHexString());
  setNight(0);
  assert.equal(night.visible, false);
  assert.equal(beacon.children.length, 4);   // the amber lamp meshes are kept (dark)
});

// #403 The cabin: open from the floor up (no body cap under the windows), and nothing inside the near plane round the
// seated eye: the driver's head clears the roof lining, the wheel, the headrest and the door.
test('#403 the seated eye has clear space round it, and the body leaves the cabin open', async () => {
  const { group, seat } = buildTrailheadCar();
  group.updateMatrixWorld(true);
  const eye = new THREE.Vector3(seat.x, seat.eye, seat.z);
  const near = 0.12;   // a little more than the camera's near plane
  const ray = new THREE.Raycaster(); ray.far = near;
  const dirs = [];
  for (let a = 0; a < 16; a++) for (const e of [-0.6, -0.3, 0, 0.3, 0.6, 1.2]) dirs.push(new THREE.Vector3(Math.cos(a / 16 * 6.283) * Math.cos(e), Math.sin(e), Math.sin(a / 16 * 6.283) * Math.cos(e)));
  dirs.push(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0));
  const meshes = []; group.traverse((o) => { if (o.isMesh && o.parent?.name !== 'car-night') { o.material.side = THREE.DoubleSide; meshes.push(o); } });
  for (const d of dirs) { ray.set(eye, d); const hit = ray.intersectObjects(meshes, false)[0]; assert.ok(!hit, `${hit?.object.name} at ${hit?.distance.toFixed(3)} m toward ${d.toArray().map((v) => v.toFixed(2))}`); }
  // looking down from outside through the side glass at eye height, the seat cushion is the first thing hit (no cap over it)
  ray.far = 10; ray.set(new THREE.Vector3(-1.3, 1.65, seat.z - 0.1), new THREE.Vector3(0.92, -0.91, 0).normalize());
  const first = ray.intersectObjects(meshes.filter((m) => m.name !== 'car-glass'), false)[0];
  assert.ok(first && ['car-fabric', 'car-trim', 'car-cabin', 'car-plastic', 'car-cup', 'car-chrome'].includes(first.object.name), `first hit ${first?.object.name}`);
});
