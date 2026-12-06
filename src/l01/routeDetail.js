import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lookMaterial } from '../art/look.js';
import { pixelTexture } from '../art/pixelTex.js';
import { preExposure } from '../art/bandedLights.js';
import { CELL, PLACES, cellToWorld, path, open } from './tunnelLayout.js';
import { makeRng } from '../core/rng.js';

// #259 Detail pass along the route, with a ceiling source above every drip and puddle.
//
// 1. Drip sources. Every puddle gets the thing that feeds it, on the vault straight above its drip point,
//    taking turns between three kinds:
//      pipe       a service pipe along the vault with a weeping flanged joint, a rust run down the collar
//      crack      a cracked vault: a dark split in the brick with a rust or calcite streak bleeding from it
//      stalactite a cluster of hanging mineral straws over a calcite crust
//    A drop swells on the source, lets go, falls (real gravity, 1-2 render px wide, a cold glint) and lands
//    on the puddle's drip point, where it rings the water (the puddle's ripple). The puddle's own random
//    drips stop, so every ripple now has a drop that made it.
// 2. Route detail, start to the ladder: mortar loss and efflorescence (white salt blooms) on the brick, a
//    grime band darkening each wall down to the floor line in hard steps, old fixtures (dead bulkhead lamps on
//    brackets, junction boxes with conduit stubs), and four litter clusters that each tell a small story.
// Look only: no lights, no colliders, nothing the creature hears. Merged per material so the draw count grows
// by a handful (the frame-time readout, ?perf, stays within budget).

export const ROUTE_DETAIL = Object.freeze({
  dripGap: [1.6, 4.2],   // s between drops from one source
  swell: 0.5,            // s a drop hangs and swells before it lets go
  g: 9.8,
  kinds: ['pipe', 'crack', 'stalactite'],
});

const seededGap = (r) => ROUTE_DETAIL.dripGap[0] + r() * (ROUTE_DETAIL.dripGap[1] - ROUTE_DETAIL.dripGap[0]);
const OFF = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] };
const NRM = { N: [0, 0, 1], S: [0, 0, -1], W: [1, 0, 0], E: [-1, 0, 0] };
const ROT = { N: 0, S: Math.PI, W: Math.PI / 2, E: -Math.PI / 2 };
const flat = (g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; };
const placed = (geo, p, r = [0, 0, 0], s = [1, 1, 1]) => { const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ')), new THREE.Vector3(...s)); return flat(geo.clone()).applyMatrix4(m); };
const merged = (geos, mat, name) => { const m = new THREE.Mesh(mergeGeometries(geos), mat); m.name = name; m.receiveShadow = true; return m; };

// ---- textures (bible ramps, nearest, 1-texel outlines on material breaks) -----------------------------
const B4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const dith = (x, y, t) => (B4[y & 3][x & 3] + 0.5) / 16 < t;
function crackTexture(streak) {   // 32 x 48, alpha: a split in the vault with a streak bleeding down/out of it
  return pixelTexture(`t259-crack2-${streak}`, 32, 48, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const S = streak === 'rust' ? ['#6a2a1a', '#8a3a20', '#a07a48'] : ['#8a8a78', '#c8c0b0', '#e0dcd0'];
    // streak: a widening, dithered fan from the crack's middle
    for (let y = 18; y < h; y++) {
      const half = 3 + (y - 18) * 0.2, t = (y - 18) / (h - 18);
      for (let x = Math.round(16 - half); x <= Math.round(16 + half); x++) {
        const e = Math.abs(x - 16) / half;
        if (e > 1 || !dith(x, y, 1.25 - t * 0.8)) continue;
        px(x, y, e < 0.3 && t < 0.5 ? S[2] : e < 0.65 ? S[1] : S[0]);
      }
    }
    // the crack: a jagged 2-texel dark split with branches, a salt-white lip above it and salt below (#259: reads from 5 m)
    let x = 1, y = 18;
    while (x < w - 1) { px(x, y, '#0c0b1e'); px(x, y + 1, '#0c0b1e'); px(x, y - 1, (x + y) % 3 ? '#c8c0b0' : '#8a8a78'); if (x % 2) px(x, y + 2, '#8a8a78'); if (r() < 0.35) y += r() < 0.5 ? -1 : 1; y = Math.max(8, Math.min(26, y)); if (r() < 0.12) { let bx = x, by = y; for (let k = 0; k < 5; k++) { by += 1; bx += r() < 0.5 ? 1 : 0; px(bx, by, '#0c0b1e'); } } x++; }
  }, { seed: streak === 'rust' ? 2591 : 2592, alpha: true });
}
function calciteTexture() {   // 8 x 16: the straws, banded calcite with a wet tip
  return pixelTexture('t259-calcite', 8, 16, (g, px, r, w, h) => {
    const R = ['#8a8a78', '#b0a898', '#c8c0b0', '#e0dcd0'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const band = (x === 1 ? 3 : x < 4 ? 2 : x < 6 ? 1 : 0) - (y > 12 && x > 2 ? 1 : 0) - (y % 5 === 0 && x < 6 ? 1 : 0);   // lit edge, growth rings
      px(x, y, R[Math.max(0, band)]);
    }
  }, { seed: 2593 });
}
// #280 (critic r11: the start ceiling stain read as a #c0b8d0/#3a3a5a checkerboard): a solid blotch built from
// 2-6 texel blocks, #8a88a8 at the heart -> #6a6880 -> #4a4a6a, dithered only in its outer 1-2 texels.
function crustTexture() {   // 32 x 32 alpha: the calcite crust on the vault round the straws
  return pixelTexture('t280-crust', 32, 32, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], by = (x, y) => (B[(x & 3) + (y & 3) * 4] + 0.5) / 16;
    const lump = Array.from({ length: 64 }, () => r());          // a 3-texel-block wobble on the outline
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - 16, y - 16) / 15 + (lump[((x / 4) | 0) + ((y / 4) | 0) * 8] - 0.5) * 0.22;
      if (d >= 1) continue;
      if (d > 0.88 && by(x, y) > (1 - d) / 0.12) continue;        // the Bayer edge, 1-2 texels wide
      px(x, y, d < 0.4 ? '#8a88a8' : d < 0.7 ? '#6a6880' : '#4a4a6a');
    }
  }, { seed: 2594, alpha: true });
}
function pipeTexture() {   // 16 x 16: painted iron pipe, banded round, rust patches
  return pixelTexture('t259-pipe', 16, 16, (g, px, r, w, h) => {
    const R = ['#1e1a2e', '#2a2a40', '#3a3a58', '#4a4a68'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, R[x < 3 ? 0 : x < 7 ? 1 : x < 11 ? 2 : x === 12 ? 3 : 1]);
    for (let k = 0; k < 3; k++) { const x0 = Math.floor(r() * 12), y0 = Math.floor(r() * 12); for (let j = 0; j < 4; j++) px(x0 + (j & 1), y0 + (j >> 1), '#6a2a1a'); }
  }, { seed: 2595 });
}
function collarTexture() {   // 16 x 16: the weeping joint: bolts, a rust run and a wet dark band
  return pixelTexture('t259-collar', 16, 16, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, x < 4 ? '#3a2a1a' : x < 10 ? '#6a2a1a' : '#8a3a20');
    for (const x of [2, 7, 12]) { px(x, 3, '#c8a888'); px(x, 11, '#c8a888'); }
    for (let y = 0; y < h; y++) px(8, y, y % 3 ? '#0c0b1e' : '#3a2a1a');
  }, { seed: 2596 });
}
function effloTexture() {   // 32 x 32 alpha: a salt bloom under a mortar joint, feathering down in dithered steps
  return pixelTexture('t259-efflo', 32, 32, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const tops = Array.from({ length: w }, () => 3 + Math.floor(r() * 4));
    for (let x = 0; x < w; x++) {
      const len = 8 + Math.floor((1 - Math.abs(x - 16) / 16) * 18 * (0.6 + r() * 0.5));
      for (let y = tops[x]; y < tops[x] + len && y < h; y++) {
        const t = (y - tops[x]) / len;
        if (!dith(x, y, 1 - t * 0.9)) continue;
        px(x, y, t < 0.25 ? '#e0dcd0' : t < 0.6 ? '#c8c0b0' : '#8a8a78');
      }
    }
    for (let x = 2; x < w - 2; x++) if (r() < 0.8) px(x, 2, '#0c0b1e');   // the mortar joint it leaches from
  }, { seed: 2597, alpha: true });
}
function mortarTexture() {   // 32 x 16 alpha: mortar loss: eaten-out joints, a missing brick corner, crumbs
  return pixelTexture('t259-mortar', 32, 16, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    for (const y of [3, 11]) for (let x = 0; x < w; x++) if (r() < 0.75) { px(x, y, '#0c0b1e'); if (r() < 0.4) px(x, y + 1, '#1a1426'); }
    for (const x of [9, 25]) for (let y = 4; y < 11; y++) if (r() < 0.8) px(x, y, '#0c0b1e');
    for (let y = 4; y < 9; y++) for (let x = 14; x < 14 + (9 - y); x++) px(x, y, y === 4 ? '#3a2a1a' : '#141a40');   // a lost corner
    for (let k = 0; k < 6; k++) px(Math.floor(r() * w), 13 + Math.floor(r() * 3), '#4a3a3a');
  }, { seed: 2598, alpha: true });
}
function grimeTexture() {   // 4 x 32 alpha: the floor-line grime band, darkest at the floor in 4 hard dithered steps
  return pixelTexture('t259-grime', 4, 32, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = 1 - y / h;   // 0 at the top .. 1 at the floor (canvas y grows down; the plane's v=0 is the floor)
      const a = t < 0.25 ? 0 : t < 0.5 ? (dith(x, y, 0.35) ? 1 : 0) : t < 0.75 ? (dith(x, y, 0.7) ? 1 : 0) : 1;
      if (a) px(x, y, t > 0.85 ? '#0c0b1e' : '#1a1426');
    }
  }, { seed: 2599, alpha: true });
}

// ---- 1. drip sources --------------------------------------------------------------------------------
/**
 * puddles: buildLevelPuddles' handle (spots, splash). ceilingAt(x, z): the vault's height there (a raycast).
 * shade(mat): lets the lamp rings warm a material. Returns { group, sources, drops, update(dt) }.
 */
export function buildDripSources(scene, puddles, { ceilingAt, grid = null, shade = () => {}, exposure = 2.8, rand = makeRng(259) } = {}) {
  const group = new THREE.Group(); group.name = 'l01:drip-sources';
  scene.add(group);
  const own = (m) => { shade(m); return m; };
  // A wet source catches whatever light there is: a faint floor of its own colour (map x sheen) so the
  // crack, the straws and the weeping joint read on the dark vault before the torch finds them.
  const wet = (m, sheen) => { if (m.map) m.emissiveMap = m.map; m.emissive?.set(sheen); return m; };
  const mPipe = own(lookMaterial({ kind: 'metal', map: pipeTexture() }));
  const mCollar = wet(own(lookMaterial({ kind: 'metal', map: collarTexture() })), '#4a3428');
  const mCalcite = wet(own(lookMaterial({ kind: 'wet', map: calciteTexture() })), '#5a5248');
  const decal = (tex) => own(Object.assign(lookMaterial({ map: tex }), { transparent: false, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide }));
  const mCrack = { rust: wet(decal(crackTexture('rust')), '#5a3a28'), calcite: wet(decal(crackTexture('calcite')), '#5a5248') }, mCrust = wet(decal(crustTexture()), '#5a5248');
  const geos = { pipe: [], collar: [], calcite: [], crust: [], crackRust: [], crackCalcite: [] };
  const sources = [];
  puddles.spots.forEach((s, i) => {
    const kind = ROUTE_DETAIL.kinds[i % 3];
    // The drip point: a little off the puddle's centre, inside the water.
    const a = rand() * Math.PI * 2, rr = 0.25 * rand();
    const x = s.x + Math.cos(a) * s.rx * rr, z = s.z + Math.sin(a) * s.rz * rr;
    const top = ceilingAt(x, z);
    if (!(top > 1.5)) return;
    // Which way the tunnel runs here (a pipe follows it).
    let alongX = true;
    if (grid) { const cx = Math.floor(x / CELL + 32), cy = Math.floor(z / CELL + 24); alongX = open(grid, cx - 1, cy) || open(grid, cx + 1, cy); if (open(grid, cx, cy - 1) && open(grid, cx, cy + 1)) alongX = false; }
    const yaw = alongX ? 0 : Math.PI / 2;
    let from = top - 0.02;
    if (kind === 'pipe') {
      const py = top - 0.2;
      const pg = new THREE.CylinderGeometry(0.055, 0.055, 2.6, 8); pg.rotateZ(Math.PI / 2);
      geos.pipe.push(placed(pg, [x, py, z], [0, yaw, 0]));
      const cg = new THREE.CylinderGeometry(0.085, 0.085, 0.1, 8); cg.rotateZ(Math.PI / 2);
      geos.collar.push(placed(cg, [x, py, z], [0, yaw, 0]));
      for (const sgn of [-1, 1]) {   // two hangers up to the vault
        const hg = new THREE.BoxGeometry(0.02, 0.2, 0.02);
        geos.collar.push(placed(hg, [x + (alongX ? sgn * 1.0 : 0), py + 0.1, z + (alongX ? 0 : sgn * 1.0)]));
      }
      from = py - 0.09;
    } else if (kind === 'crack') {
      const pg = new THREE.PlaneGeometry(1.3, 1.95); pg.rotateX(Math.PI / 2);
      (i % 2 ? geos.crackRust : geos.crackCalcite).push(placed(pg, [x, top - 0.012, z], [0, yaw, 0]));
      // a small mineral nub where it drips from
      geos.calcite.push(placed(new THREE.ConeGeometry(0.03, 0.1, 5), [x, top - 0.06, z], [Math.PI, 0, 0]));
      from = top - 0.11;
    } else {
      const cg = new THREE.PlaneGeometry(1.1, 1.1); cg.rotateX(Math.PI / 2);
      geos.crust.push(placed(cg, [x, top - 0.012, z]));
      const straws = [[0, 0, 0.46, 0.034], [0.11, 0.06, 0.28, 0.024], [-0.09, 0.07, 0.2, 0.02], [0.05, -0.1, 0.14, 0.018], [-0.12, -0.05, 0.1, 0.014]];
      for (const [dx, dz, L, r] of straws) geos.calcite.push(placed(new THREE.ConeGeometry(r, L, 5), [x + dx, top - L / 2 - 0.01, z + dz], [Math.PI, 0, 0]));
      from = top - 0.47;
    }
    s.dripIn = Infinity;   // the puddle's own random drips stop: every ring now has a drop that made it
    sources.push({ kind, x, z, from, to: s.y ?? 0, next: 0.3 + rand() * 2.5, phase: 'wait', y: from, v: 0 });
  });
  if (geos.pipe.length) group.add(merged(geos.pipe, mPipe, 'drip:pipes'));
  if (geos.collar.length) group.add(merged(geos.collar, mCollar, 'drip:pipe-joints'));
  if (geos.calcite.length) group.add(merged(geos.calcite, mCalcite, 'drip:mineral'));
  if (geos.crust.length) group.add(merged(geos.crust, mCrust, 'drip:crust'));
  if (geos.crackRust.length) group.add(merged(geos.crackRust, mCrack.rust, 'drip:crack-rust'));
  if (geos.crackCalcite.length) group.add(merged(geos.crackCalcite, mCrack.calcite, 'drip:crack-calcite'));
  // The drops: one instanced mesh, a cold glint, unfogged so a drop catches the eye in the dark.
  const dropMat = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }); dropMat.color.copy(preExposure('#b0a8e0', exposure));
  const drops = new THREE.InstancedMesh(new THREE.BoxGeometry(0.026, 0.06, 0.026), dropMat, Math.max(1, sources.length));
  drops.name = 'drip:drops'; drops.frustumCulled = false; drops.count = sources.length; group.add(drops);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
  let landed = 0;
  const update = (dt) => {
    sources.forEach((s, i) => {
      let k = 0;
      if (s.phase === 'wait') { if ((s.next -= dt) <= 0) { s.phase = 'swell'; s.t = 0; } }
      else if (s.phase === 'swell') { s.t += dt; k = Math.min(1, s.t / ROUTE_DETAIL.swell); if (k >= 1) { s.phase = 'fall'; s.y = s.from; s.v = 0; } }
      else { s.v += ROUTE_DETAIL.g * dt; s.y -= s.v * dt; k = 1; if (s.y <= s.to + 0.01) { s.phase = 'wait'; s.next = seededGap(rand); puddles.splash(s.x, s.z, 0.7); landed++; } }
      const show = s.phase !== 'wait';
      P.set(s.x, s.phase === 'fall' ? s.y : s.from - 0.02 * k, s.z);
      S.set(show ? 0.6 + 0.4 * k : 0, show ? (s.phase === 'fall' ? 1.4 : 0.6 + 0.4 * k) : 0, show ? 0.6 + 0.4 * k : 0);
      drops.setMatrixAt(i, m4.compose(P, q, S));
    });
    drops.instanceMatrix.needsUpdate = true;
  };
  return { group, sources, drops, update, get landed() { return landed; } };
}

// ---- 2. route detail -------------------------------------------------------------------------------
/** layout: the tunnel layout. avoid: [{x,z}] spots to keep clear. Returns { group, parts }. */
export function buildRouteDetail(scene, { layout, shade = () => {}, avoid = [], rand = makeRng(2590) } = {}) {
  const g = layout.grid;
  const group = new THREE.Group(); group.name = 'l01:route-detail';
  scene.add(group);
  const own = (m) => { shade(m); return m; };
  const decal = (tex) => own(Object.assign(lookMaterial({ map: tex }), { alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  const route = path(g, PLACES.start, PLACES.exit) ?? [];
  const busy = avoid.map((a) => ({ x: a.x, z: a.z }));
  const clear = (x, z, r = 1.2) => busy.every((b) => Math.hypot(b.x - x, b.z - z) > r);
  const walls = [];   // every wall face along the route: { c, f, x, z, n }
  for (const c of route) for (const f of ['N', 'S', 'W', 'E']) {
    if (open(g, c.x + OFF[f][0], c.y + OFF[f][1])) continue;
    const w = cellToWorld(c), h = CELL / 2;
    walls.push({ c, f, x: w.x + OFF[f][0] * h, z: w.z + OFF[f][1] * h, n: NRM[f] });
  }
  const on = (wl, along, y, out = 0.012) => { const a = wl.f === 'N' || wl.f === 'S' ? [1, 0] : [0, 1]; return [wl.x + a[0] * along + wl.n[0] * out, y, wl.z + a[1] * along + wl.n[2] * out]; };
  const G = { grime: [], efflo: [], mortar: [], fixMetal: [], fixGlass: [], box: [], conduit: [] };
  // Grime band at the floor line on every route wall face (0.55 m, darkest at the floor).
  for (const wl of walls) G.grime.push(placed(new THREE.PlaneGeometry(CELL, 0.55), on(wl, 0, 0.275, 0.006), [0, ROT[wl.f], 0]));
  // Efflorescence and mortar loss: every few faces, high and low, never two the same in a row.
  walls.forEach((wl, i) => {
    const hsh = (wl.c.x * 7 + wl.c.y * 13 + i) % 7;
    if (hsh === 0 || hsh === 3) G.efflo.push(placed(new THREE.PlaneGeometry(0.9, 0.9), on(wl, (rand() - 0.5) * 2, 1.2 + rand() * 0.9), [0, ROT[wl.f], 0]));
    if (hsh === 1 || hsh === 5) G.mortar.push(placed(new THREE.PlaneGeometry(1.2, 0.6), on(wl, (rand() - 0.5) * 2, 0.7 + rand() * 1.3), [0, ROT[wl.f], 0]));
  });
  // Old fixtures: a dead bulkhead lamp on a bracket, or a junction box with a conduit stub, every ~5 faces.
  let fixtures = 0;
  walls.forEach((wl, i) => {
    if (i % 5 !== 2) return;
    const p = on(wl, 0.6, 0, 0), r = ROT[wl.f];
    if (!clear(p[0], p[2], 1.6)) return;
    const o = (d, y, s = 0) => [p[0] + wl.n[0] * d + (wl.f === 'N' || wl.f === 'S' ? s : 0), y, p[2] + wl.n[2] * d + (wl.f === 'W' || wl.f === 'E' ? s : 0)];
    if (fixtures % 2 === 0) {
      G.fixMetal.push(placed(new THREE.BoxGeometry(0.06, 0.06, 0.22), o(0.11, 2.15), [0, r, 0]));           // the bracket arm
      G.fixMetal.push(placed(new THREE.BoxGeometry(0.2, 0.2, 0.03), o(0.015, 2.15), [0, r, 0]));            // its wall plate
      G.fixMetal.push(placed(new THREE.CylinderGeometry(0.1, 0.11, 0.06, 10), o(0.22, 2.1)));               // the lamp rim
      G.fixGlass.push(placed(new THREE.SphereGeometry(0.09, 10, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), o(0.22, 2.08)));   // dead dome, hanging under
      for (let k = -1; k <= 1; k++) G.fixMetal.push(placed(new THREE.BoxGeometry(0.008, 0.1, 0.008), o(0.22 + k * 0.05, 2.03)));   // the cage
    } else {
      // #330 a small conduit box high up where a cable comes down the wall and turns, not a hand-height panel
      // (those read as breakers you could throw; only the real breakers are boxes at hand height)
      G.box.push(placed(new THREE.BoxGeometry(0.14, 0.14, 0.08), o(0.05, 2.3), [0, r, 0]));
      G.conduit.push(placed(new THREE.CylinderGeometry(0.022, 0.022, 0.55, 6), o(0.06, 2.62)));
      G.conduit.push(placed(new THREE.CylinderGeometry(0.022, 0.022, 0.5, 6).rotateZ(Math.PI / 2), o(0.06, 2.3, 0.3), [0, r, 0]));
    }
    fixtures++;
  });
  const mMetal = own(lookMaterial({ kind: 'metal', color: '#3a3a48' }));
  const mGlass = own(lookMaterial({ kind: 'glass', color: '#4a4a58' }));
  const mBox = own(lookMaterial({ kind: 'metal', color: '#5a5a40' }));
  const mConduit = own(lookMaterial({ kind: 'metal', color: '#6a2a1a' }));
  // Litter clusters, each a small story, against a wall at four spots along the route.
  const stories = [];
  const LIT = { paper: [], cup: [], dark: [], red: [], pale: [] };
  const spots = walls.filter((wl, i) => i % Math.max(1, Math.floor(walls.length / 5)) === 3 && clear(wl.x, wl.z, 2)).slice(0, 4);
  const floorAt = (wl, along, d) => { const p = on(wl, along, 0, 0); return [p[0] + wl.n[0] * d, p[1], p[2] + wl.n[2] * d]; };
  const tellers = [
    ['a lunch break: a folded newspaper, a coffee cup on its side, a sandwich wrapper', (wl) => {
      LIT.paper.push(placed(new THREE.BoxGeometry(0.42, 0.012, 0.3), floorAt(wl, 0, 0.35), [0, 0.3, 0]));
      LIT.paper.push(placed(new THREE.BoxGeometry(0.2, 0.008, 0.14), floorAt(wl, 0.35, 0.5), [0, -0.5, 0.15]));
      LIT.cup.push(placed(new THREE.CylinderGeometry(0.04, 0.03, 0.11, 8), [...floorAt(wl, -0.3, 0.45)].map((v, k) => (k === 1 ? 0.04 : v)), [0, 0.8, Math.PI / 2]));
    }],
    ['a dropped work glove and a dead flashlight, its batteries rolled out', (wl) => {
      LIT.dark.push(placed(new THREE.BoxGeometry(0.16, 0.035, 0.1), floorAt(wl, 0, 0.3), [0, 0.6, 0]));
      for (let k = 0; k < 4; k++) LIT.dark.push(placed(new THREE.BoxGeometry(0.06, 0.02, 0.018), floorAt(wl, 0.08 + k * 0.02, 0.3 + (k - 1.5) * 0.022), [0, 0.6 + (k - 1.5) * 0.25, 0]));
      LIT.red.push(placed(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 8), [...floorAt(wl, -0.4, 0.5)].map((v, k) => (k === 1 ? 0.028 : v)), [0, 1.1, Math.PI / 2]));
      for (let k = 0; k < 2; k++) LIT.pale.push(placed(new THREE.CylinderGeometry(0.014, 0.014, 0.05, 6), [...floorAt(wl, -0.1 - k * 0.18, 0.75 + k * 0.1)].map((v, j) => (j === 1 ? 0.014 : v)), [0, k, Math.PI / 2]));
    }],
    ['something has been nesting: shredded paper and a chewed bag spilling crumbs', (wl) => {
      for (let k = 0; k < 9; k++) LIT.paper.push(placed(new THREE.BoxGeometry(0.06 + rand() * 0.05, 0.01 + rand() * 0.02, 0.02), floorAt(wl, (rand() - 0.5) * 0.5, 0.15 + rand() * 0.25), [0, rand() * 3, 0]));
      LIT.cup.push(placed(new THREE.BoxGeometry(0.22, 0.05, 0.14), floorAt(wl, 0.45, 0.35), [0, 0.4, 0.1]));
      for (let k = 0; k < 7; k++) LIT.pale.push(placed(new THREE.BoxGeometry(0.015, 0.012, 0.015), floorAt(wl, 0.6 + rand() * 0.3, 0.3 + rand() * 0.35)));
    }],
    ['an old survey: a snapped tape measure, chalk stubs and a nail in the mortar', (wl) => {
      LIT.red.push(placed(new THREE.BoxGeometry(0.09, 0.09, 0.04), floorAt(wl, 0, 0.3), [0, 0.2, 0]));
      LIT.pale.push(placed(new THREE.BoxGeometry(0.6, 0.003, 0.016), floorAt(wl, 0.38, 0.38), [0, 0.15, 0]));
      for (let k = 0; k < 3; k++) LIT.pale.push(placed(new THREE.BoxGeometry(0.03, 0.012, 0.012), floorAt(wl, -0.3 - k * 0.07, 0.4 + k * 0.05), [0, k, 0]));
      G.fixMetal.push(placed(new THREE.BoxGeometry(0.008, 0.008, 0.06), on(wl, 0.1, 1.2, 0.03)));
    }],
  ];
  spots.forEach((wl, i) => { tellers[i][1](wl); stories.push({ cell: wl.c, face: wl.f, story: tellers[i][0] }); });
  const glow = (m, c) => { if (m.map) m.emissiveMap = m.map; m.emissive.set(c); return m; };
  const mPaper = glow(own(lookMaterial({ color: '#c8a888' })), '#2a2018'), mCup = own(lookMaterial({ color: '#b0a8e0' })), mDark = own(lookMaterial({ color: '#3a2a1a' }));
  const mRed = own(lookMaterial({ color: '#7a2018' })), mPale = glow(own(lookMaterial({ color: '#e0dcd0' })), '#2a2826');
  const add = (list, mat, name) => { if (list.length) group.add(merged(list, mat, name)); };
  add(G.grime, decal(grimeTexture()), 'detail:grime-band'); add(G.efflo, glow(decal(effloTexture()), '#4a4840'), 'detail:efflorescence');   // salt catches stray light: a faint floor so the blooms read on unlit brick add(G.mortar, decal(mortarTexture()), 'detail:mortar-loss');
  add(G.fixMetal, mMetal, 'detail:fixtures'); add(G.fixGlass, mGlass, 'detail:fixture-domes'); add(G.box, mBox, 'detail:junction-boxes'); add(G.conduit, mConduit, 'detail:conduit');
  add(LIT.paper, mPaper, 'detail:litter-paper'); add(LIT.cup, mCup, 'detail:litter-cups'); add(LIT.dark, mDark, 'detail:litter-dark'); add(LIT.red, mRed, 'detail:litter-red'); add(LIT.pale, mPale, 'detail:litter-pale');
  return { group, parts: { walls: walls.length, efflorescence: G.efflo.length, mortar: G.mortar.length, fixtures, stories } };
}

/** The vault's height above (x, z): a raycast up through the given meshes (the tunnel map). */
export function ceilingFinder(root, fallback = 3) {
  const rc = new THREE.Raycaster(), up = new THREE.Vector3(0, 1, 0), o = new THREE.Vector3();
  root.updateMatrixWorld(true);
  const targets = []; root.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && m.visible && !m.material?.transparent) targets.push(m); });
  return (x, z) => {
    rc.set(o.set(x, 1.0, z), up); rc.far = 8;
    const hit = rc.intersectObjects(targets, false).find((h) => h.distance > 0.6);
    return hit ? hit.point.y : fallback;
  };
}
