import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, pixelMaterial } from './pixelTex.js';
import { prep, boxUV, jitterVerts } from './forestKit.js';
import { limb } from './oroTreeKit.js';
import {
  meadowGrassCard, goldenrodCard, asterCard, susanCard, milkweedCard, laceCard, sedgeCard, brackenCard, pondweedCard, eelgrassCard, milfoilCard, tallPondweedCard,
  shrubLeafTexture, shrubStemTexture, sumacFruitTexture, lilyPadTexture, waterStemTexture, ostrichFernCard,
} from './oroFloraTex.js';

// #364 Oro-Medonte meadow fields and ground cover: tall grass with wildflower drifts (goldenrod, New England aster,
// black-eyed Susan, common milkweed, Queen Anne's lace), bracken fern beds, red-osier dogwood and staghorn sumac
// shrubs, and sedge at the wet margins (the reeds come from the Saguenay kit).
//
//   grass:0..2   tall meadow grass 0.7-1 m (green, going to seed, dry)   goldenrod:0  1.1 m   aster:0  0.8 m
//   susan:0      black-eyed Susan 0.6 m    milkweed:0  1 m    lace:0  Queen Anne's lace 0.8 m
//   sedge:0      sedge tussock 0.5 m       bracken:0..1  fern beds 0.7-0.9 m   bracken:2  a light spray (#425 gap floors)
//   dogwood:0    red-osier dogwood 1.6 m   sumac:0      staghorn sumac 1.9 m
//   raspberry:0  raspberry canes 1.1 m     juniper:0    common juniper, a low ring 0.5 m   ostrich:0  ostrich fern 1.1 m (#425)
//
// Instanced, one draw per prototype part. Plants are cutout cards (alphaTest, no blending) or flat-shaded leaf
// clumps. Distance fade: each plant shrinks into its own base between FADE[key][0] and [1] metres from the camera (in
// the vertex shader, no transparency), so the field thins out with distance instead of popping. No shadows (cost,
// and cards cast noisy shadows). Wind sways the cards from the top.
//
// Findability (#364): trample(x, z) flattens the tall cover round a point to a 12 cm stubble, the way an animal
// pushes grass down; the map calls it for every print, hair tuft or grazed patch the Gouger leaves, so its signs are
// never hidden in the meadow. TALL lists the plants that get flattened (all but the shrubs).

const TAU = Math.PI * 2;
export const FADE = { grass: [38, 58], goldenrod: [40, 60], aster: [32, 48], susan: [30, 45], milkweed: [40, 60], lace: [32, 48], sedge: [30, 45], bracken: [40, 60], pondweed: [18, 26], eelgrass: [18, 26], milfoil: [20, 30], tallweed: [20, 30], lily: [45, 65], lakeReed: [40, 60], dogwood: [70, 95], sumac: [80, 110], raspberry: [60, 85], juniper: [60, 85], ostrich: [40, 60] };   // #425
export const TALL = new Set(['grass', 'goldenrod', 'aster', 'susan', 'milkweed', 'lace', 'sedge', 'bracken', 'ostrich']);
export const TRAMPLE = { r: 0.9, height: 0.12 };   // flattened to 12 cm: below a print's view line (prints are on the ground)

/** n crossed cards w x h (base at y 0) round the Y axis, each turned a little and leaning out by `lean`. */
function cards(n, w, h, r, { lean = 0.12, spread = 0.15 } = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = new THREE.PlaneGeometry(w, h, 1, 2);
    c.translate(0, h / 2, 0);
    c.rotateX((r() - 0.5) * lean * 2);
    c.rotateY((i / n) * Math.PI + (r() - 0.5) * 0.5);
    c.translate((r() - 0.5) * spread, 0, (r() - 0.5) * spread);
    out.push(c);
  }
  return out;
}

export class OroFlora {
  constructor(seed = 364) {
    this.seed = seed;
    this.time = { value: 0 };
    this.mats = this.buildMaterials();
    this.protos = new Map();      // key -> { parts: [{ mat, geo }] }
    this.instances = new Map();   // key -> [{ x, y, z, rot, s }]
    this.meshes = new Map();      // key -> [InstancedMesh] (after build)
    this.grid = new Map();        // "cx,cz" -> [{ key, i }] (tall cover only, 2 m cells)
    this.trampled = 0;
    this.buildPrototypes();
  }

  buildMaterials() {
    const card = (tex, sway, key) => this.fade(new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide }), key, sway);
    const solid = (tex, key) => this.fade(new THREE.MeshLambertMaterial({ map: tex, flatShading: true }), key, 0.02);
    return {
      grass0: card(meadowGrassCard(0), 0.12, 'grass'), grass1: card(meadowGrassCard(1), 0.12, 'grass'), grass2: card(meadowGrassCard(2), 0.12, 'grass'),
      goldenrod: card(goldenrodCard(), 0.08, 'goldenrod'), aster: card(asterCard(), 0.08, 'aster'), susan: card(susanCard(), 0.1, 'susan'),
      milkweed: card(milkweedCard(), 0.05, 'milkweed'), lace: card(laceCard(), 0.1, 'lace'), sedge: card(sedgeCard(), 0.1, 'sedge'),
      bracken: card(brackenCard(), 0.05, 'bracken'),
      ostrich: card(ostrichFernCard(), 0.05, 'ostrich'),   // #425
      raspberryLeaf: solid(shrubLeafTexture('raspberry'), 'raspberry'), juniperLeaf: solid(shrubLeafTexture('juniper'), 'juniper'),
      raspberryStem: this.fade(pixelMaterial(shrubStemTexture('raspberry'), { flatShading: true }), 'raspberry', 0),
      pondweed: card(pondweedCard(), 0.14, 'pondweed'), eelgrass: card(eelgrassCard(), 0.18, 'eelgrass'),   // #386 under the lake: slow sway
      milfoil: card(milfoilCard(), 0.07, 'milfoil'), tallweed: card(tallPondweedCard(), 0.08, 'tallweed'),   // #427 the tall stands past the weed line
      dogwoodLeaf: solid(shrubLeafTexture('dogwood'), 'dogwood'), sumacLeaf: solid(shrubLeafTexture('sumac'), 'sumac'),
      dogwoodStem: this.fade(pixelMaterial(shrubStemTexture('dogwood'), { flatShading: true }), 'dogwood', 0),
      sumacStem: this.fade(pixelMaterial(shrubStemTexture('sumac'), { flatShading: true }), 'sumac', 0),
      sumacFruit: this.fade(pixelMaterial(sumacFruitTexture(), { flatShading: true }), 'sumac', 0),
      // #389 lily pads (seen from above and from under the water, so both sides), their stems and the shallow-edge reeds
      lilyPad: this.fade(new THREE.MeshLambertMaterial({ map: lilyPadTexture(), flatShading: true, side: THREE.DoubleSide }), 'lily', 0),
      lilyStem: this.fade(pixelMaterial(waterStemTexture('lily'), { flatShading: true }), 'lily', 0.06),
      lilyFlower: this.fade(new THREE.MeshLambertMaterial({ color: 0xe0dcd0, flatShading: true }), 'lily', 0),
      lakeReed: this.fade(pixelMaterial(waterStemTexture('reed'), { flatShading: true }), 'lakeReed', 0.05),
    };
  }

  /** Distance fade (shrink into the base between FADE[key]) and top-weighted wind sway, in the vertex shader. */
  fade(mat, key, sway) {
    const [f0, f1] = FADE[key];
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uFloraTime = this.time;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uFloraTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 fBase = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
            float fK = 1.0 - smoothstep(${f0.toFixed(1)}, ${f1.toFixed(1)}, distance(fBase.xz, cameraPosition.xz));
            transformed *= fK;
            float fPh = uFloraTime * 1.6 + fBase.x * 0.37 + fBase.z * 0.23;
            float fAmt = ${sway.toFixed(3)} * max(transformed.y, 0.0);
            transformed.x += sin(fPh) * fAmt;
            transformed.z += sin(fPh * 0.8 + 1.1) * fAmt * 0.6;
          #endif`);
    };
    mat.customProgramCacheKey = () => `oroFlora${key}${sway}`;
    return mat;
  }

  define(key, partsByMat) {
    const parts = [];
    for (const [mat, geos] of Object.entries(partsByMat)) if (geos.length) parts.push({ mat: this.mats[mat], geo: mergeGeometries(geos.map(prep)) });
    this.protos.set(key, { parts });
    this.instances.set(key, []);
  }

  buildPrototypes() {
    const r = rng(this.seed);
    for (let v = 0; v < 3; v++) this.define(`grass:${v}`, { [`grass${v}`]: cards(3, 0.9, 0.75 + v * 0.12, r) });
    this.define('goldenrod:0', { goldenrod: cards(3, 0.9, 1.1, r, { lean: 0.2 }) });
    this.define('aster:0', { aster: cards(3, 0.8, 0.8, r) });
    this.define('susan:0', { susan: cards(2, 0.7, 0.6, r) });
    this.define('milkweed:0', { milkweed: cards(2, 0.8, 1.0, r, { lean: 0.05 }) });
    this.define('lace:0', { lace: cards(3, 0.8, 0.85, r) });
    this.define('sedge:0', { sedge: cards(3, 0.7, 0.55, r, { lean: 0.25 }) });
    for (let v = 0; v < 2; v++) this.define(`bracken:${v}`, { bracken: this.bracken(v, r) });
    this.define('dogwood:0', this.dogwood(r));
    this.define('sumac:0', this.sumac(r));
    this.define('raspberry:0', this.raspberry(r));   // #425
    this.define('juniper:0', this.juniper(r));
    this.define('ostrich:0', { ostrich: cards(6, 0.45, 1.1, r, { lean: 0.5, spread: 0.12 }) });   // a vase of fronds
    this.define('bracken:2', { bracken: cards(4, 0.75, 0.7, r, { lean: 0.5, spread: 0.25 }) });   // #425 a light spray (48 verts) for the gap floors
    this.define('pondweed:0', { pondweed: cards(3, 0.5, 0.9, r, { lean: 0.2, spread: 0.3 }) });   // #386
    this.define('eelgrass:0', { eelgrass: cards(4, 0.45, 1.3, r, { lean: 0.35, spread: 0.35 }) });
    this.define('milfoil:0', { milfoil: [...cards(3, 0.55, 2.4, r, { lean: 0.12, spread: 0.4 }), ...cards(2, 0.5, 1.7, r, { lean: 0.15, spread: 0.6 })] });   // #427
    this.define('tallweed:0', { tallweed: cards(3, 0.6, 2.6, r, { lean: 0.1, spread: 0.45 }) });
    this.define('lily:0', this.lily(r));        // #389 placed at the lake's surface; the stems hang down into the bed
    this.define('lakeReed:0', this.lakeReed(r));
  }

  /** #389 A raft of lily pads on the surface (origin = the water's surface), each a notched disc on a stem that
   *  wavers 3 m down to the bed (the bed hides what's past it), and a white flower on one pad in three. */
  lily(r) {
    const pads = [], stems = [], flowers = [];
    const n = 6 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const az = r() * TAU, d = Math.sqrt(r()) * 0.85, x = Math.cos(az) * d, z = Math.sin(az) * d, rad = 0.13 + r() * 0.1;
      const notch = r() * TAU, pad = new THREE.CircleGeometry(rad, 9, notch + 0.3, TAU - 0.6);
      pad.rotateX(-Math.PI / 2);
      const under = pad.clone(); under.translate(x, -0.05, z);   // the pad's underside, just below the surface: what you see from under the water
      pad.translate(x, 0.015 + i * 0.002, z); pads.push(pad, under);
      const mid = new THREE.Vector3(x * 0.6 + (r() - 0.5) * 0.3, -0.9 - r() * 0.4, z * 0.6 + (r() - 0.5) * 0.3);
      stems.push(limb(new THREE.Vector3(x, 0.01, z), mid, 0.014, 0.016, 4), limb(mid, new THREE.Vector3(x * 0.2, -3.2, z * 0.2), 0.016, 0.02, 4));
      if (i % 3 === 0 && r() < 0.7) {
        const f = new THREE.IcosahedronGeometry(0.055, 0); f.scale(1, 0.6, 1); f.translate(x + rad * 0.3, 0.05, z); flowers.push(f);
      }
    }
    return { lilyPad: pads, lilyStem: stems, lilyFlower: flowers };
  }

  /** #389 Reeds standing in the shallows: 14-20 thin stalks from a clump on the bed, 1.6-2.4 m tall, leaning out. */
  lakeReed(r) {
    const out = [];
    const n = 14 + Math.floor(r() * 7);
    for (let i = 0; i < n; i++) {
      const az = r() * TAU, d = Math.sqrt(r()) * 0.35, h = 1.6 + r() * 0.8, lean = 0.1 + r() * 0.25;
      const a = new THREE.Vector3(Math.cos(az) * d, -0.1, Math.sin(az) * d);
      const b = new THREE.Vector3(a.x + Math.cos(az) * lean, h, a.z + Math.sin(az) * lean);
      out.push(limb(a, b, 0.022, 0.006, 4));
    }
    return { lakeReed: out };
  }

  /** A bracken bed: 7-10 fronds rising and arching out from a patch about 1.2 m across. */
  bracken(v, r) {
    const out = [], n = v ? 10 : 7, L0 = v ? 0.95 : 0.75;
    for (let i = 0; i < n; i++) {
      const L = L0 * (0.75 + r() * 0.4), g = new THREE.PlaneGeometry(0.42 * L, L, 1, 4), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const s = (p.getY(k) + L / 2) / L; p.setXYZ(k, p.getX(k), L * (1.1 * s - 0.55 * s * s), L * 0.7 * s); }
      g.computeVertexNormals();
      g.rotateY((i / n) * TAU + r());
      g.translate((r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8);
      out.push(g);
    }
    return out;
  }

  /** Red-osier dogwood: a thicket of red stems up and out, leaf clumps on the upper half (1.6 m, 2 m across). */
  dogwood(r) {
    const stems = [], leaves = [];
    for (let i = 0; i < 9; i++) {
      const az = r() * TAU, out = 0.4 + r() * 0.6, h = 1.1 + r() * 0.5;
      const a = new THREE.Vector3(Math.cos(az) * 0.15, -0.05, Math.sin(az) * 0.15), b = new THREE.Vector3(Math.cos(az) * out, h, Math.sin(az) * out);
      stems.push(limb(a, b, 0.025, 0.012, 4));
      // #389 small leaf clusters strung along the upper stem and capping its tip (was one big slab the stems poked out of)
      for (let k = 0, nk = 2 + (i % 2); k < nk; k++) {
        const t = 0.55 + (k / nk) * 0.45 + r() * 0.05, p = a.clone().lerp(b, Math.min(1, t)), sz = 0.16 + r() * 0.08;
        const c = new THREE.IcosahedronGeometry(1, 0); jitterVerts(c, 0.22, r);
        c.scale(sz * 1.3, sz * 0.75, sz * 1.3); c.translate(p.x, p.y + (k === nk - 1 ? 0.04 : 0), p.z); boxUV(c, 1);
        leaves.push(c);
      }
    }
    return { dogwoodStem: stems, dogwoodLeaf: leaves };
  }

  /** Staghorn sumac: forked velvet stems like antlers; at each fork tip a spray of long drooping leaflet fronds (the
   *  compound leaf), and from each fork a short upright leader carrying the dark red fruit cone on its tip (#389: the
   *  cones used to float 0.6 m over the fork with nothing under them). */
  sumac(r) {
    const stems = [], leaves = [], fruit = [];
    for (let i = 0; i < 4; i++) {
      const az = (i / 4) * TAU + r() * 0.6, lean = 0.15 + r() * 0.2;
      const a = new THREE.Vector3(Math.cos(az) * 0.2, -0.05, Math.sin(az) * 0.2), m = new THREE.Vector3(Math.cos(az) * (0.3 + lean), 1.0 + r() * 0.3, Math.sin(az) * (0.4 + lean));
      stems.push(limb(a, m, 0.05, 0.035, 5));
      for (const sgn of [-1, 1]) {   // a fork at the top: two arms, a spray of leaflet fronds on each
        const t = new THREE.Vector3(m.x + Math.cos(az + sgn * 0.8) * 0.6, m.y + 0.3 + r() * 0.2, m.z + Math.sin(az + sgn * 0.8) * 0.6);
        stems.push(limb(m, t, 0.035, 0.02, 4));
        for (let k = 0, nf = 6; k < nf; k++) {   // fronds splay out and droop from the tip, like a palm
          const fa = az + sgn * 0.8 + ((k / (nf - 1)) - 0.5) * 2.6 + (r() - 0.5) * 0.3, L = 0.42 + r() * 0.16;
          const f = new THREE.IcosahedronGeometry(1, 0); jitterVerts(f, 0.08, r);
          f.scale(L / 2, 0.035, 0.085); f.rotateZ(-0.35 - r() * 0.25); f.translate(L / 2 * 0.95, -L * 0.12, 0); f.rotateY(-fa);
          f.translate(t.x, t.y, t.z); boxUV(f, 1); leaves.push(f);
        }
      }
      // the fruit: a short leader straight up out of the fork, the cone sitting on its tip
      const top = new THREE.Vector3(m.x + (r() - 0.5) * 0.08, m.y + 0.42 + r() * 0.12, m.z + (r() - 0.5) * 0.08);
      stems.push(limb(m, top, 0.028, 0.022, 4));
      const cone = new THREE.ConeGeometry(0.085, 0.3, 6, 2); jitterVerts(cone, 0.012, r);
      cone.translate(top.x, top.y + 0.14, top.z); boxUV(cone, 4);
      fruit.push(cone);
    }
    return { sumacStem: stems, sumacLeaf: leaves, sumacFruit: fruit };
  }

  /** #425 Raspberry: six canes arching out and over (two segments, the second bending down), leaf clusters along
   *  the arch and a few red berries in them. */
  raspberry(r) {
    const stems = [], leaves = [];
    for (let i = 0; i < 6; i++) {
      const az = r() * TAU, out = 0.35 + r() * 0.35, h = 0.8 + r() * 0.4;
      const a = new THREE.Vector3(Math.cos(az) * 0.12, -0.05, Math.sin(az) * 0.12), m = new THREE.Vector3(Math.cos(az) * out, h, Math.sin(az) * out);
      const b = new THREE.Vector3(Math.cos(az) * (out + 0.35 + r() * 0.2), h - 0.3 - r() * 0.2, Math.sin(az) * (out + 0.35 + r() * 0.2));
      stems.push(limb(a, m, 0.018, 0.012, 4), limb(m, b, 0.012, 0.008, 3));
      for (let k = 0; k < 2; k++) {
        const p = k < 1 ? a.clone().lerp(m, 0.85) : m.clone().lerp(b, 0.7), sz = 0.13 + r() * 0.06;
        const c = new THREE.IcosahedronGeometry(1, 0); jitterVerts(c, 0.25, r);
        c.scale(sz * 1.4, sz * 0.6, sz * 1.4); c.translate(p.x, p.y, p.z); boxUV(c, 1); leaves.push(c);
      }
    }
    return { raspberryStem: stems, raspberryLeaf: leaves };
  }

  /** #425 Common juniper: a low spreading ring of flattened needle mounds, higher at the rim than the middle. */
  juniper(r) {
    const mounds = [];
    for (let i = 0; i < 7; i++) {
      const az = (i / 7) * TAU + r() * 0.4, d = 0.35 + r() * 0.35, sz = 0.34 + r() * 0.14;
      const c = new THREE.IcosahedronGeometry(1, 0); jitterVerts(c, 0.12, r);
      c.scale(sz * 1.3, sz * (0.75 + r() * 0.3), sz * 1.3); c.translate(Math.cos(az) * d, sz * 0.55, Math.sin(az) * d); boxUV(c, 1.5); mounds.push(c);
    }
    return { juniperLeaf: mounds };
  }

  add(key, x, y, z, rot = 0, s = 1) {
    const list = this.instances.get(key);
    if (!list) throw new Error(`oro flora: no prototype ${key}`);
    list.push({ x, y, z, rot, s });
  }

  build(scene) {
    const group = new THREE.Group(); group.name = 'oro-flora';
    let draws = 0, count = 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (const [key, proto] of this.protos) {
      const list = this.instances.get(key);
      if (!list.length) continue;
      count += list.length;
      const meshes = [];
      for (const part of proto.parts) {
        const im = new THREE.InstancedMesh(part.geo, part.mat, list.length);
        list.forEach((e, i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(e.x, e.y, e.z), q.setFromAxisAngle(up, e.rot), new THREE.Vector3(e.s, e.s, e.s))));
        im.instanceMatrix.needsUpdate = true;
        im.castShadow = false; im.receiveShadow = true;
        im.computeBoundingSphere();
        im.name = `flora-${key}`;
        im.onBeforeRender = () => { this.time.value = performance.now() / 1000; };
        group.add(im); meshes.push(im); draws++;
      }
      this.meshes.set(key, meshes);
      if (TALL.has(key.split(':')[0])) list.forEach((e, i) => {
        const c = `${Math.floor(e.x / 2)},${Math.floor(e.z / 2)}`;
        if (!this.grid.has(c)) this.grid.set(c, []);
        this.grid.get(c).push({ key, i });
      });
    }
    scene.add(group);
    this.group = group;
    this.stats = { draws, count };
    return group;
  }

  /** Flatten the tall cover within r of (x, z) to a stubble (TRAMPLE.height). Returns how many plants it flattened. */
  trample(x, z, r = TRAMPLE.r) {
    let n = 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), dirty = new Set();
    for (let cx = Math.floor((x - r) / 2); cx <= Math.floor((x + r) / 2); cx++) for (let cz = Math.floor((z - r) / 2); cz <= Math.floor((z + r) / 2); cz++) {
      for (const { key, i } of this.grid.get(`${cx},${cz}`) ?? []) {
        const e = this.instances.get(key)[i];
        if (e.flat || Math.hypot(e.x - x, e.z - z) > r) continue;
        e.flat = true; n++;
        const h = this.heightOf(key);
        const sy = Math.min(e.s, TRAMPLE.height / h);
        for (const im of this.meshes.get(key)) { im.setMatrixAt(i, m.compose(new THREE.Vector3(e.x, e.y, e.z), q.setFromAxisAngle(up, e.rot), new THREE.Vector3(e.s * 1.15, sy, e.s * 1.15))); dirty.add(im); }
      }
    }
    for (const im of dirty) im.instanceMatrix.needsUpdate = true;
    this.trampled += n;
    return n;
  }

  /** #489 Hide every plant whose base `inside(x, z)` accepts (the floor of a building). Returns how many. */
  hideWhere(inside) {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    let n = 0;
    for (const [key, list] of this.instances) {
      const meshes = this.meshes.get(key); if (!meshes) continue;
      list.forEach((e, i) => { if (!e.gone && inside(e.x, e.z)) { e.gone = e.flat = true; n++; for (const im of meshes) im.setMatrixAt(i, zero); } });
      for (const im of meshes) im.instanceMatrix.needsUpdate = true;
    }
    return n;
  }

  /** The prototype's height in metres (its geometry's top). */
  heightOf(key) {
    const p = this.protos.get(key);
    if (p.h == null) { p.h = 0; for (const { geo } of p.parts) { geo.computeBoundingBox(); p.h = Math.max(p.h, geo.boundingBox.max.y); } }
    return p.h;
  }

  /** The tallest standing plant within r of (x, z) (metres above its base), for the findability check. */
  coverAt(x, z, r = 0.5) {
    let top = 0;
    for (let cx = Math.floor((x - r) / 2); cx <= Math.floor((x + r) / 2); cx++) for (let cz = Math.floor((z - r) / 2); cz <= Math.floor((z + r) / 2); cz++) {
      for (const { key, i } of this.grid.get(`${cx},${cz}`) ?? []) {
        const e = this.instances.get(key)[i];
        if (Math.hypot(e.x - x, e.z - z) > r) continue;
        top = Math.max(top, e.flat ? TRAMPLE.height : this.heightOf(key) * e.s);
      }
    }
    return top;
  }
}

/**
 * Which plant grows at (x, z) in the meadow, with u in 0..1. Each wildflower has a few drift centres ({ key, x, z, r, w });
 * inside a drift most plants are that flower, thinning toward its edge; between drifts the field is tall grass, mostly
 * green, some going to seed, a little dry, with the odd Queen Anne's lace. Returns [key, scale]: the grass is kept
 * a little shorter than the flowers so the drifts show above it.
 */
export function meadowPlant(x, z, drifts, u) {
  let best = null, bw = 0;
  for (const d of drifts) {
    const k = 1 - Math.hypot(x - d.x, z - d.z) / d.r;
    if (k > 0 && k * d.w > bw) { bw = k * d.w; best = d.key; }
  }
  const v = (u * 7919) % 1;   // a second number from the same draw
  if (best && u < 0.45 + bw * 0.5) return [best, 0.85 + v * 0.35];
  const key = u > 0.975 ? 'lace:0' : v < 0.62 ? 'grass:0' : v < 0.92 ? 'grass:1' : 'grass:2';
  return [key, key === 'lace:0' ? 0.9 + v * 0.3 : 0.6 + v * 0.3];
}
