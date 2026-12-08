import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, pixelMaterial } from './pixelTex.js';
import { prep, boxUV, jitterVerts } from './forestKit.js';
import { limb } from './oroTreeKit.js';
import {
  meadowGrassCard, goldenrodCard, asterCard, susanCard, milkweedCard, laceCard, sedgeCard, brackenCard, pondweedCard, eelgrassCard,
  shrubLeafTexture, shrubStemTexture, sumacFruitTexture,
} from './oroFloraTex.js';

// #364 Oro-Medonte meadow fields and ground cover: tall grass with wildflower drifts (goldenrod, New England aster,
// black-eyed Susan, common milkweed, Queen Anne's lace), bracken fern beds, red-osier dogwood and staghorn sumac
// shrubs, and sedge at the wet margins (the reeds come from the Saguenay kit).
//
//   grass:0..2   tall meadow grass 0.7-1 m (green, going to seed, dry)   goldenrod:0  1.1 m   aster:0  0.8 m
//   susan:0      black-eyed Susan 0.6 m    milkweed:0  1 m    lace:0  Queen Anne's lace 0.8 m
//   sedge:0      sedge tussock 0.5 m       bracken:0..1  fern beds 0.7-0.9 m
//   dogwood:0    red-osier dogwood 1.6 m   sumac:0      staghorn sumac 1.9 m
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
export const FADE = { grass: [38, 58], goldenrod: [40, 60], aster: [32, 48], susan: [30, 45], milkweed: [40, 60], lace: [32, 48], sedge: [30, 45], bracken: [40, 60], pondweed: [16, 24], eelgrass: [16, 24], dogwood: [70, 95], sumac: [80, 110] };
export const TALL = new Set(['grass', 'goldenrod', 'aster', 'susan', 'milkweed', 'lace', 'sedge', 'bracken']);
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
      pondweed: card(pondweedCard(), 0.14, 'pondweed'), eelgrass: card(eelgrassCard(), 0.18, 'eelgrass'),   // #386 under the lake: slow sway
      dogwoodLeaf: solid(shrubLeafTexture('dogwood'), 'dogwood'), sumacLeaf: solid(shrubLeafTexture('sumac'), 'sumac'),
      dogwoodStem: this.fade(pixelMaterial(shrubStemTexture('dogwood'), { flatShading: true }), 'dogwood', 0),
      sumacStem: this.fade(pixelMaterial(shrubStemTexture('sumac'), { flatShading: true }), 'sumac', 0),
      sumacFruit: this.fade(pixelMaterial(sumacFruitTexture(), { flatShading: true }), 'sumac', 0),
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
    this.define('pondweed:0', { pondweed: cards(3, 0.5, 0.9, r, { lean: 0.2, spread: 0.3 }) });   // #386
    this.define('eelgrass:0', { eelgrass: cards(4, 0.45, 1.3, r, { lean: 0.35, spread: 0.35 }) });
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
      if (i % 2 === 0) {
        const c = new THREE.IcosahedronGeometry(1, 0); jitterVerts(c, 0.18, r);
        c.scale(0.42 + r() * 0.15, 0.32, 0.42 + r() * 0.15); c.translate(b.x * 0.9, h * 0.82, b.z * 0.9); boxUV(c, 1);
        leaves.push(c);
      }
    }
    return { dogwoodStem: stems, dogwoodLeaf: leaves };
  }

  /** Staghorn sumac: forked velvet stems like antlers, long leaf clumps at the tips, upright dark red fruit cones. */
  sumac(r) {
    const stems = [], leaves = [], fruit = [];
    for (let i = 0; i < 4; i++) {
      const az = (i / 4) * TAU + r() * 0.6, lean = 0.15 + r() * 0.2;
      const a = new THREE.Vector3(Math.cos(az) * 0.2, -0.05, Math.sin(az) * 0.2), m = new THREE.Vector3(Math.cos(az) * (0.3 + lean), 1.0 + r() * 0.3, Math.sin(az) * (0.4 + lean));
      stems.push(limb(a, m, 0.05, 0.035, 5));
      for (const sgn of [-1, 1]) {   // a fork at the top: two arms, a leaf clump on each
        const t = new THREE.Vector3(m.x + Math.cos(az + sgn * 0.8) * 0.7, m.y + 0.35 + r() * 0.2, m.z + Math.sin(az + sgn * 0.8) * 0.7);
        stems.push(limb(m, t, 0.035, 0.02, 4));
        const c = new THREE.IcosahedronGeometry(1, 0); jitterVerts(c, 0.2, r);
        c.scale(0.75, 0.3, 0.55); c.rotateY(-(az + sgn * 0.8)); c.translate(t.x, t.y - 0.05, t.z); boxUV(c, 1);
        leaves.push(c);
      }
      const cone = new THREE.ConeGeometry(0.07, 0.25, 5, 1); cone.translate(m.x, m.y + 0.6, m.z); boxUV(cone, 4);
      fruit.push(cone);
    }
    return { sumacStem: stems, sumacLeaf: leaves, sumacFruit: fruit };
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
