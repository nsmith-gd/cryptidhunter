import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildStations, stationTris, STATION_SIZES, EYE } from '../src/apartment/stations.js';

const S = buildStations();
const top = (g, name) => { let y = -Infinity; g.traverse((o) => { if (o.isMesh && (!name || o.name === name)) { const b = new THREE.Box3().setFromObject(o); y = Math.max(y, b.max.y); } }); return y; };

test('#305 five stations, each a labelled group standing on the floor against its wall', () => {
  assert.deepEqual(Object.keys(S), ['board', 'computer', 'shelf', 'bench', 'door']);
  for (const [k, g] of Object.entries(S)) {
    const b = new THREE.Box3().setFromObject(g);
    assert.ok(b.min.y > -0.01, `${k} sits on the floor`);
    assert.ok(b.min.z > -0.03, `${k} stays in front of its wall`);
    assert.ok(g.userData.label && g.userData.eye?.length === 3, `${k} names itself and where to stand`);
  }
});

test('#305 sizes against the 1.6 m eye: board at eye level, desk 0.75, bench 0.9, door 2.03, shelf 1.8', () => {
  const b = new THREE.Box3().setFromObject(S.board);
  assert.ok(Math.abs((b.min.y + b.max.y) / 2 - STATION_SIZES.board.centreY) < 0.08 && b.min.y < EYE && b.max.y > EYE, 'the board spans your eye line');
  assert.equal(STATION_SIZES.desk.top, 0.75); assert.equal(STATION_SIZES.bench.top, 0.9); assert.equal(STATION_SIZES.door.h, 2.03);
  assert.ok(Math.abs(new THREE.Box3().setFromObject(S.shelf).max.y - STATION_SIZES.shelf.h) < 0.02, 'shelf unit is 1.8 m');
  assert.ok(top(S.door) < 2.2 && top(S.door) > 2.03, 'door and its frame');
});

test('#305 lived-in props: a glowing CRT and warm lamps, and the budgets hold', () => {
  assert.ok(S.computer.getObjectByName('desk:crt-screen'), 'the CRT screen');
  assert.ok(S.computer.getObjectByName('desk:lamp')?.isSpotLight && S.bench.getObjectByName('bench:lamp')?.isSpotLight, 'warm practicals');
  for (const [k, g] of Object.entries(S)) { const t = stationTris(g); assert.ok(t > 100 && t <= 4000, `${k}: ${t} triangles`); }
  const noLights = buildStations({ lights: false });
  let n = 0; for (const g of Object.values(noLights)) g.traverse((o) => { if (o.isLight) n++; });
  assert.equal(n, 0, 'lights: false leaves the lighting to the room');
});
