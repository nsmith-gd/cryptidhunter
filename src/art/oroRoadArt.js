import * as THREE from 'three';
import { pixelTexture, pixelMaterial } from './pixelTex.js';
import { GLYPHS, SIGN_INK } from '../maps/trailSigns.js';
import { ORO_ROAD, ROAD_LEN, roadPoint, roadGate } from '../maps/oroRoad.js';

// #436 What the road behind the car looks like (its layout and ground cut: maps/oroRoad.js):
//   gravel     one 128 x 128 pixel texture across half the road (centre -> edge, mirrored for the other half) and 4 m
//              along: a grassy crown, two compacted wheel ruts, loose gravel with pebbles, a shoulder going to grass,
//              and a ragged alpha-cut edge into the verge. About 35 texels a metre.
//   pull-off   the same gravel on a widened oval pad under the car, its edge breaking into grass.
//   gate       a galvanized five-bar farm gate on square cedar posts, closed across the road, a page-wire fence off
//              both sides into the woods, and a red PLEASE CLOSE GATE board (the line you crossed coming in).
//   poles      three hydro poles along the west verge, a crossarm and three insulators, wires sagging between them,
//              the last one guyed down by the pull-off where the line ends.
//   trailhead  a squared cedar post where the hiking trail leaves the pull-off: a routed TRAILHEAD board and the
//              trail's yellow blaze.

const ROAD_TEX_M = 3.6;   // m from the centre line the texture's width covers (past the gravel: the grass edge)

/** The road's gravel, centre (u 0) to the verge (u 1), 4 m along (v). */
export function roadGravelTexture() {
  return pixelTexture('oro-road-gravel', 128, 128, (g, px, r, w, h) => {
    const N = new Float32Array(32 * 32).map(() => r());   // a coarse noise field, 4 x 4 texels a cell
    const noise = (x, y) => {
      const fx = x / 4, fy = y / 4, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const at = (i, j) => N[((j % 32 + 32) % 32) * 32 + ((i % 32 + 32) % 32)];
      return at(ix, iy) * (1 - tx) * (1 - ty) + at(ix + 1, iy) * tx * (1 - ty) + at(ix, iy + 1) * (1 - tx) * ty + at(ix + 1, iy + 1) * tx * ty;
    };
    const pick = (pal) => { let q = r(); for (const [c, p] of pal) { if ((q -= p) < 0) return c; } return pal[0][0]; };
    const GRASS = [['#8a8a40', 0.5], ['#3a2814', 0.22], ['#c8a868', 0.16], ['#6a4a28', 0.12]];
    const GRAVEL = [['#8a8a78', 0.5], ['#c8a888', 0.24], ['#6a4a28', 0.14], ['#3a2a1a', 0.07], ['#e0dcd0', 0.05]];
    const RUT = [['#6a4a28', 0.62], ['#3a2a1a', 0.2], ['#8a8a78', 0.18]];
    g.clearRect(0, 0, w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = (x / (w - 1)) * ROAD_TEX_M, e = d + (noise(x, y) - 0.5) * 0.5 + (noise(x + 57, y * 0.3) - 0.5) * 0.25;
      let col;
      if (e < 0.26) col = pick(GRASS);                                                  // the crown
      else if (e < 0.5) col = r() < 0.35 ? pick(GRASS) : pick(GRAVEL);                  // its edge, gravel through the grass
      else if (e < 1.2) col = pick(RUT);                                                // a wheel rut: packed and darker
      else if (e < 2.55) col = pick(GRAVEL);                                            // loose gravel
      else if (e < 3.0) col = r() < 0.5 ? pick(GRAVEL) : pick(GRASS);                   // the shoulder going to grass
      else if (e < 3.35) col = pick(GRASS);                                             // the verge's edge
      else continue;                                                                    // past it: the ground shows
      px(x, y, col);
    }
    // the ruts: the tyres' line down the middle of each, darker, broken
    for (let y = 0; y < h; y++) for (const x of [Math.round(0.86 / ROAD_TEX_M * (w - 1))]) {
      if (noise(x, y * 2) < 0.75) { px(x, y, '#3a2a1a'); if (r() < 0.6) px(x + 1, y, '#3a2a1a'); }
    }
    // pebbles: 2 x 1 and 2 x 2 clumps with a lit top texel, on the loose gravel
    for (let k = 0; k < 260; k++) {
      const x = Math.round((1.25 + r() * 1.7) / ROAD_TEX_M * (w - 1)), y = Math.floor(r() * h), big = r() < 0.35;
      px(x, y, '#c8a888'); px(x + 1, y, '#8a8a78'); if (big) { px(x, y + 1, '#6a4a28'); px(x + 1, y + 1, '#3a2a1a'); }
      if (r() < 0.3) px(x, y, '#e0dcd0');
    }
    // a few puddle stains in the ruts (2-6 texel blocks of a dark wash)
    for (let k = 0; k < 5; k++) {
      const x0 = Math.round((0.65 + r() * 0.35) / ROAD_TEX_M * (w - 1)), y0 = Math.floor(r() * h), ww = 2 + Math.floor(r() * 4), hh = 3 + Math.floor(r() * 4);
      for (let y = 0; y < hh; y++) for (let x = 0; x < ww; x++) if (r() < 0.8) px(x0 + x, y0 + y, '#3a2a1a');
    }
  }, { seed: 4360, alpha: true });
}

let MATS = null;
function mats() {
  if (MATS) return MATS;
  const gravel = pixelMaterial(roadGravelTexture(), { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide });
  MATS = {
    gravel,
    cedar: new THREE.MeshStandardMaterial({ color: '#8a8a78', roughness: 0.95, flatShading: true }),
    cedarDark: new THREE.MeshStandardMaterial({ color: '#6a4a28', roughness: 0.95, flatShading: true }),
    pole: new THREE.MeshStandardMaterial({ color: '#5a3a2a', roughness: 0.95, flatShading: true }),
    steel: new THREE.MeshStandardMaterial({ color: '#b0a8c0', roughness: 0.5, metalness: 0, flatShading: true }),
    wire: new THREE.MeshStandardMaterial({ color: '#3a2a1a', roughness: 0.8, flatShading: true }),
    insulator: new THREE.MeshStandardMaterial({ color: '#c8a888', roughness: 0.5, flatShading: true }),
  };
  return MATS;
}

/** A board of pixel lettering (the trail signs' 3x5 glyphs at 2x), rows of text, on a colour; 64 texels a metre. */
function letterBoard(rows, { bg = SIGN_INK.wood, ink = SIGN_INK.letter, shadow = SIGN_INK.shadow, edge = SIGN_INK.edge, blaze = null } = {}) {
  const S = 2, ADV = 4 * S, M = 6, ROW = 5 * S, GAP = 4;
  const W = Math.max(...rows.map((t) => t.length * ADV - S)) + M * 2, Hh = rows.length * ROW + (rows.length - 1) * GAP + M * 2 + (blaze ? 12 : 0);
  const c = document.createElement('canvas'); c.width = W; c.height = Hh;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, W, Hh);
  g.fillStyle = edge; g.fillRect(0, 0, W, 1); g.fillRect(0, Hh - 1, W, 1); g.fillRect(0, 0, 1, Hh); g.fillRect(W - 1, 0, 1, Hh);
  rows.forEach((t, i) => {
    let x = Math.round((W - (t.length * ADV - S)) / 2); const y0 = M + i * (ROW + GAP);
    for (const ch of t.toUpperCase()) {
      const gl = GLYPHS[ch] ?? GLYPHS[' '];
      for (let yy = 0; yy < 5; yy++) for (let xx = 0; xx < 3; xx++) if (gl[yy][xx] === '1') { g.fillStyle = shadow; g.fillRect(x + xx * S + 1, y0 + yy * S + 1, S, S); }
      for (let yy = 0; yy < 5; yy++) for (let xx = 0; xx < 3; xx++) if (gl[yy][xx] === '1') { g.fillStyle = ink; g.fillRect(x + xx * S, y0 + yy * S, S, S); }
      x += ADV;
    }
  });
  if (blaze) { g.fillStyle = blaze; g.fillRect(Math.round(W / 2) - 4, Hh - M - 10, 8, 10); }   // the trail's paint blaze
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, w: W / 64, h: Hh / 64 };
}

/** A strip draped on the ground mesh (meshHeight) along the road, `D` offsets across, every metre along. */
function roadRibbon(meshHeight) {
  const D = [-3.6, -3.2, -2.6, -1.9, -1.25, -0.7, -0.3, 0, 0.3, 0.7, 1.25, 1.9, 2.6, 3.2, 3.6];
  const n = Math.ceil(ROAD_LEN), pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const s = Math.min(ROAD_LEN, i), p = roadPoint(s), nx = -p.dz, nz = p.dx;
    const fade = Math.max(0, Math.min(1, (ROAD_LEN - s) / 12));   // the far end thins into the verge as it goes out of sight
    for (const d of D) {
      const x = p.x + nx * d, z = p.z + nz * d;
      pos.push(x, meshHeight(x, z) + 0.035, z);
      uv.push(Math.min(0.999, Math.abs(d) / ROAD_TEX_M + (1 - fade) * 0.6), s / 4);
    }
    if (i < n) for (let k = 0; k < D.length - 1; k++) { const a = i * D.length + k, b = a + D.length; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mats().gravel); m.name = 'road-gravel'; m.receiveShadow = true;
  return m;
}

/** The pull-off: the gravel on an oval pad, its middle all loose gravel, its rim going to grass and breaking up. */
function pullOffPad(meshHeight) {
  const P = ORO_ROAD.pullOff, RINGS = 9, SEG = 32, pos = [], uv = [], idx = [];
  for (let k = 0; k <= RINGS; k++) {
    const t = (k / RINGS) * 1.12;
    for (let j = 0; j < SEG; j++) {
      const a = (j / SEG) * Math.PI * 2, wob = 1 + 0.05 * Math.sin(a * 5 + 1.3) + 0.04 * Math.sin(a * 9);
      const x = P.x + Math.cos(a) * P.rx * t * wob, z = P.z + Math.sin(a) * P.rz * t * wob;
      pos.push(x, meshHeight(x, z) + 0.045, z);
      // the middle samples the gravel band across its width (a fixed column stretched into streaks), the rim runs out
      // through the shoulder to the grass edge
      const g = 1.1 + 0.7 * Math.abs(((x * 0.37 + z * 0.11) % 2 + 2) % 2 - 1), rim = Math.max(0, t - 0.55) / 0.57;
      uv.push(Math.min(0.999, (g + (1.35 + rim * 2.05 - g) * Math.min(1, rim * 1.6)) / ROAD_TEX_M), (x * 0.6 + z) / 4);
    }
  }
  for (let k = 0; k < RINGS; k++) for (let j = 0; j < SEG; j++) {
    const a = k * SEG + j, b = k * SEG + ((j + 1) % SEG), c = a + SEG, d = b + SEG;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mats().gravel); m.name = 'road-pulloff'; m.receiveShadow = true;
  return m;
}

const box = (w, h, d, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.castShadow = m.receiveShadow = true; return m; };
/** A rod from a to b (a gate tube, a wire), `r` thick, `sides` faceted. */
function rod(a, b, r, mat, sides = 6) {
  const len = a.distanceTo(b), g = new THREE.CylinderGeometry(r, r, len, sides, 1);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  g.translate(a.x, a.y, a.z);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; return m;
}

/**
 * Lay the road's pieces. heightAt: the ground; meshHeight: the ground mesh's own surface (the strip drapes on it);
 * trailStart: { x, z, dx, dz } where the hiking trail leaves the pull-off (and the way it goes).
 * Returns { group, colliders (Box3s: the gate, its fence, the posts), stops ([{ x, z, r, msg }]: walking up to the gate) }.
 */
export function buildOroRoad(scene, { heightAt, meshHeight, trailStart }) {
  const group = new THREE.Group(); group.name = 'oro-road';
  const M = mats(), colliders = [];
  group.add(roadRibbon(meshHeight), pullOffPad(meshHeight));
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const blockLine = (a, b, top) => {   // small boxes along a line (the fence runs on a slant): no gaps to slip through
    const n = Math.max(1, Math.ceil(a.distanceTo(b) / 0.4));
    for (let i = 0; i <= n; i++) {
      const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n, y = heightAt(x, z);
      colliders.push(new THREE.Box3(V(x - 0.22, y - 0.5, z - 0.22), V(x + 0.22, y + top, z + 0.22)));
    }
  };

  // --- the gate, closed across the road, and its fence off into the woods both sides
  const G = roadGate(), nx = -G.dz, nz = G.dx, gy = heightAt(G.x, G.z);
  const postAt = (d) => ({ x: G.x + nx * d, z: G.z + nz * d });
  for (const sd of [-1, 1]) {
    const p = postAt(sd * G.half), y = heightAt(p.x, p.z);
    const post = box(0.2, 1.65, 0.2, M.cedar); post.position.set(p.x, y + 0.72, p.z); post.rotation.y = Math.atan2(G.dx, G.dz); group.add(post);
    const cap = box(0.24, 0.05, 0.24, M.cedarDark); cap.position.set(p.x, y + 1.57, p.z); cap.rotation.y = post.rotation.y; group.add(cap);
  }
  {
    const a = postAt(-G.half + 0.14), b = postAt(G.half - 0.14), yA = heightAt(a.x, a.z), yB = heightAt(b.x, b.z);
    for (const hgt of [0.28, 0.5, 0.72, 0.94, 1.16]) group.add(rod(V(a.x, yA + hgt, a.z), V(b.x, yB + hgt, b.z), 0.028, M.steel));   // five bars
    for (const t of [0, 0.5, 1]) { const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = yA + (yB - yA) * t; group.add(rod(V(x, y + 0.24, z), V(x, y + 1.2, z), 0.028, M.steel)); }   // the stiles
    group.add(rod(V(a.x, yA + 0.28, a.z), V(a.x + (b.x - a.x) * 0.5, yA + (yB - yA) * 0.5 + 1.16, a.z + (b.z - a.z) * 0.5), 0.022, M.steel));   // the brace
    // PLEASE CLOSE GATE: white routed letters on signal red, wired to the middle of the gate facing the car
    const bd = letterBoard(['PLEASE CLOSE', 'GATE'], { bg: '#7a2018', ink: '#e0dcd0', shadow: '#4a0e14', edge: '#4a0e14' });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(bd.w * 1.3, bd.h * 1.3), new THREE.MeshStandardMaterial({ map: bd.tex, roughness: 0.8, side: THREE.DoubleSide }));
    const mid = { x: (a.x + b.x) / 2 + G.dx * -0.05, z: (a.z + b.z) / 2 + G.dz * -0.05 };
    sign.position.set(mid.x + (a.x - mid.x) * 0.45, (yA + yB) / 2 + 0.83, mid.z + (a.z - mid.z) * 0.45);
    sign.rotation.y = Math.atan2(-G.dx, -G.dz); sign.name = 'road-gate-sign';   // facing back up the road, at the car
    group.add(sign);
    blockLine(V(a.x, 0, a.z), V(b.x, 0, b.z), 1.4);
  }
  // the page-wire fence: posts every ~2.6 m out to 16 m each side, three strands, leaning a little as old posts do
  for (const sd of [-1, 1]) {
    const tops = [];
    for (let d = G.half + 2.6, k = 0; d <= G.half + 16; d += 2.6, k++) {
      const p = postAt(sd * d), y = heightAt(p.x, p.z), lean = Math.sin(k * 2.3 + sd) * 0.06;
      const post = box(0.13, 1.25, 0.13, k % 2 ? M.cedar : M.cedarDark);
      post.position.set(p.x, y + 0.5, p.z); post.rotation.set(lean, Math.atan2(G.dx, G.dz) + k * 0.4, lean * 0.5); group.add(post);
      tops.push({ ...p, y });
    }
    const first = postAt(sd * G.half);
    tops.unshift({ ...first, y: heightAt(first.x, first.z) });
    for (let i = 1; i < tops.length; i++) {
      const a = tops[i - 1], b = tops[i];
      for (const hgt of [0.35, 0.7, 1.05]) group.add(rod(V(a.x, a.y + hgt, a.z), V(b.x, b.y + hgt - 0.03, b.z), 0.01, M.wire, 4));
    }
    blockLine(V(first.x, 0, first.z), V(tops.at(-1).x, 0, tops.at(-1).z), 1.2);
  }

  // --- hydro poles along the west verge; the line ends (guyed) at the pull-off
  const poles = [];
  for (const s of [3, 34, 66]) {
    const p = roadPoint(s), x = p.x + -p.dz * 7.6, z = p.z + p.dx * 7.6, y = heightAt(x, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 9.4, 8), M.pole); pole.castShadow = true;
    pole.position.set(x, y + 4.5, z); group.add(pole);
    const arm = box(1.9, 0.1, 0.11, M.cedarDark); arm.position.set(x, y + 8.5, z); arm.rotation.y = Math.atan2(p.dx, p.dz) + Math.PI / 2; group.add(arm);
    const ax = Math.cos(-arm.rotation.y), az = Math.sin(-arm.rotation.y);
    const ins = [-0.8, 0, 0.8].map((o) => ({ x: x + ax * o, z: z + az * o, y: y + (o ? 8.7 : 9.05) }));
    for (const q of ins) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 6), M.insulator); c.position.set(q.x, q.y - 0.04, q.z); group.add(c); }
    colliders.push(new THREE.Box3(V(x - 0.2, y - 0.5, z - 0.2), V(x + 0.2, y + 9, z + 0.2)));
    poles.push({ x, z, y, ins, dir: { x: p.dx, z: p.dz } });
  }
  for (let i = 1; i < poles.length; i++) for (let w = 0; w < 3; w++) {   // the wires sag between poles
    const a = poles[i - 1].ins[w], b = poles[i].ins[w], N = 8;
    for (let k = 0; k < N; k++) {
      const t0 = k / N, t1 = (k + 1) / N, sag = (t) => 4 * t * (1 - t) * 0.7;
      const p0 = V(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0 + 0.06 - sag(t0), a.z + (b.z - a.z) * t0), p1 = V(a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1 + 0.06 - sag(t1), a.z + (b.z - a.z) * t1);
      group.add(rod(p0, p1, 0.014, M.wire, 4));
    }
  }
  { const p = poles[0], g = V(p.x - p.dir.x * 3.2, heightAt(p.x - p.dir.x * 3.2, p.z - p.dir.z * 3.2), p.z - p.dir.z * 3.2); group.add(rod(g, V(p.x, p.y + 7.8, p.z), 0.012, M.wire, 4)); }   // the guy wire

  // --- the trailhead post where the hiking trail leaves the pull-off, its board facing the car
  if (trailStart) {
    const T = trailStart, side = { x: T.dz, z: -T.dx }, x = T.x + side.x * 1.6 + T.dx * 0.6, z = T.z + side.z * 1.6 + T.dz * 0.6, y = heightAt(x, z);
    const post = box(0.2, 1.75, 0.2, M.cedar); post.position.set(x, y + 0.8, z); group.add(post);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.14, 4), M.cedarDark); cap.rotation.y = Math.PI / 4; cap.position.set(x, y + 1.74, z); group.add(cap);
    const bd = letterBoard(['TRAILHEAD', 'ORO TRAIL'], { blaze: '#f0b040' });
    const face = Math.atan2(-T.dx, -T.dz);   // back down the trail: toward the car and whoever arrives
    const board = new THREE.Mesh(new THREE.BoxGeometry(bd.w * 1.15, bd.h * 1.15, 0.04), [M.cedarDark, M.cedarDark, M.cedarDark, M.cedarDark, new THREE.MeshStandardMaterial({ map: bd.tex, roughness: 0.9 }), M.cedarDark]);
    board.position.set(x - T.dx * 0.12, y + 1.3, z - T.dz * 0.12); board.rotation.y = face; board.castShadow = true; board.name = 'trailhead-board';
    group.add(board);
    colliders.push(new THREE.Box3(V(x - 0.16, y - 0.5, z - 0.16), V(x + 0.16, y + 1.8, z + 0.16)));
  }
  scene.add(group);
  return { group, colliders, stops: [{ x: G.x - G.dx * 0.6, z: G.z - G.dz * 0.6, r: 2.6, msg: ORO_ROAD.stopLine }], gate: G };
}
