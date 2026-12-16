// #464 Ground evidence stands out: lighter, warmer hair with catch-light strands; prints with a dark pressed rim and a
// light disturbed edge (drawn outside-in); bare soil in a scuff; a pale bed under droppings; a cropped-and-laid graze;
// duller deer prints; old signs sunk toward the ground; clutter cleared round a sign and no sign inside a rock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { EVIDENCE, BUILDERS, buildPrintPair, buildHair, buildScat, buildScuff, buildDeerTrack, buildGrazed, printColours, edgeColours, tintPrintPair } from '../src/clues/clueTypes.js';
import { signSpotFrom, SIGN_CLEAR } from '../src/maps/oroMedonte.js';
import { ForestKit } from '../src/art/forestKit.js';
import { ClueSystem } from '../src/clues/clueSystem.js';

const lum = (c) => { const k = new THREE.Color(c); return 0.2126 * k.r + 0.7152 * k.g + 0.0722 * k.b; };
const vcols = (mesh) => { const c = mesh.geometry.attributes.color, out = []; for (let i = 0; i < c.count; i++) out.push([c.getX(i), c.getY(i), c.getZ(i)]); return out; };

test('#464 hair: lighter and warmer than before, with catch-light strands; old hair has none', () => {
  assert.ok(lum(EVIDENCE.hair) > lum(0x5a3a22) * 1.4);
  const h = new THREE.Color(EVIDENCE.hair); assert.ok(h.r > h.g && h.g > h.b, 'warm');
  const strands = (g) => { const out = []; g.traverse((o) => { if (o.isMesh) out.push(o.material); }); return out; };
  const fresh = strands(buildHair({})), old = strands(buildHair({ old: true }));
  assert.equal(fresh.filter((m) => m.color.getHex() === EVIDENCE.glint).length, 2);
  assert.equal(old.filter((m) => m.color.getHex() === EVIDENCE.glint).length, 0);
});

test('#464 a print pair: disturbed edge lighter than the litter, pressed rim darker than the hollow, drawn outside-in', () => {
  const g = buildPrintPair({ length: 0.2, width: 0.13, uneven: 0.6, pair: true, up: 1 }), mesh = g.getObjectByName('print-pair');
  const roles = mesh.userData.roles;
  assert.ok(roles.includes(3) && roles.includes(2));
  assert.ok(roles.indexOf(3) < roles.indexOf(2) && roles.indexOf(2) < roles.indexOf(0) && roles.indexOf(0) < roles.indexOf(1), 'edge, rim, hollow, hoof');
  const { dent } = printColours(), { edge, rim } = edgeColours();
  assert.ok(lum(rim) < lum(dent) * 0.6, 'the rim is darker than the hollow');
  assert.ok(lum(edge) > lum(dent) * 1.8, 'the edge is lighter');
  const old = edgeColours(true);
  assert.ok(Math.abs(lum(old.edge) - lum(old.rim)) < Math.abs(lum(edge) - lum(rim)) * 0.6, 'old: the contrast sinks');
  // the gym slider keeps the roles
  assert.equal(tintPrintPair(g, 0.9), true);
  const c = vcols(mesh), i3 = roles.indexOf(3);
  assert.ok(Math.abs(c[i3][0] - edge.r) < 1e-6);
  // a lead sign keeps its #343 look (no edge/rim)
  assert.ok(!buildPrintPair({ length: 0.2, width: 0.13, lead: true }).getObjectByName('print-pair').userData.roles.includes(3));
});

test('#464 scuff shows bare soil; droppings lie on a pale bed; a graze is pale inside a dark ring; deer prints are duller', () => {
  const sc = buildScuff({}), cols = vcols(sc.children[0]), bare = new THREE.Color(EVIDENCE.bare);
  assert.ok(cols.some((c) => Math.abs(c[0] - bare.r) < 1e-6 && Math.abs(c[2] - bare.b) < 1e-6));
  const scat = buildScat({}), bed = scat.getObjectByName('scat-bed');
  assert.ok(bed && lum(EVIDENCE.scatBed) > 5 * lum(0x1c130b));
  const gz = vcols(buildGrazed({ radius: 0.5 }).children[0]);
  assert.ok(lum(new THREE.Color(...gz[gz.length - 1])) < lum(EVIDENCE.stubble));
  assert.ok(lum(EVIDENCE.stubble) > 2.5 * lum(EVIDENCE.uncut));
  const deer = buildDeerTrack({}).children[0].material;
  assert.ok(deer.opacity < 1 && lum(deer.color) > lum(printColours().sole), 'duller than the Gouger hoof');
  for (const f of Object.values(BUILDERS)) { f({ length: 0.2, width: 0.1, old: true }); f({ length: 0.2, width: 0.1 }); }
});

test('#464 a ground sign is moved out of a rock; open ground is left alone', () => {
  const rock = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1.2, 1)), flat = () => 0;
  assert.equal(signSpotFrom([rock], flat, 4, 4), null);
  const p = signSpotFrom([rock], flat, 0.2, 0);
  assert.ok(p && (Math.abs(p.x) > 1 + SIGN_CLEAR.pad || Math.abs(p.z) > 1 + SIGN_CLEAR.pad));
  const step = Object.assign(rock.clone(), { step: true });
  assert.equal(signSpotFrom([step], flat, 0.2, 0), null, 'a trail step is walked on, not a rock');
  // the clue system asks the map, for ground signs only
  const cs = new ClueSystem(new THREE.Scene()); cs.place = (x, z) => ({ x: x + 5, z });
  assert.equal(cs.spawn('scat', { cryptidId: 't', position: { x: 1, y: 0, z: 0 } }).x, 6);
  assert.equal(cs.spawn('hair', { cryptidId: 't', position: { x: 1, y: 1.2, z: 0 } }).x, 1);
});

test('#464 the kit clears clutter within half a metre of a sign, and only the keys asked for', () => {
  const at = (x, z) => ({ m: new THREE.Matrix4().makeTranslation(x, 0, z) });
  const mk = () => ({ setMatrixAt(i, m) { this.set[i] = m.elements[0]; }, set: {}, instanceMatrix: {} });
  const fake = { instances: new Map([['fern:0', [at(0.3, 0), at(2, 0)]], ['maple:0', [at(0.2, 0)]]]), meshes: new Map([['fern:0', [mk()]], ['maple:0', [mk()]]]) };
  const n = ForestKit.prototype.clearAround.call(fake, 0, 0, SIGN_CLEAR.r, (k) => SIGN_CLEAR.keys.test(k));
  assert.equal(n, 1);
  assert.equal(fake.meshes.get('fern:0')[0].set[0], 0);
  assert.equal(fake.meshes.get('fern:0')[0].set[1], undefined);
  assert.deepEqual(fake.meshes.get('maple:0')[0].set, {});
  assert.equal(ForestKit.prototype.clearAround.call(fake, 0, 0, SIGN_CLEAR.r, (k) => SIGN_CLEAR.keys.test(k)), 0, 'once');
});
