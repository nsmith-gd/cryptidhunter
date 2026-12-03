import * as THREE from 'three';
import { pixelTexture } from '../art/pixelTex.js';
import { lookMaterial } from '../art/look.js';

// Level 1 first-person hand gear (look bible v1): the torch viewmodel and a painted pass over the
// photo camera body. Low-poly and faceted (10-segment lathes, never smooth), every hard edge bevelled
// so it catches a one-texel highlight painted into the texture, 64 texels per metre, 3-5 posterised
// bands from one hue-shifted ramp (violet shadows, warm lights), Bayer dither only at band edges,
// blocky edge scuffs and one or two focal details per piece.
//
// UV rule for the lathes: u runs once round the part (u = 0 is the top, camera +Y), v runs down the
// profile with every profile span given a whole number of texel rows (its length at 64 texels/m,
// at least one). So each bevel owns exactly one texel row and its highlight never bleeds.

const TPM = 64;                 // texels per metre
const SEG = 10;                 // facets round every curved part

// --- painting helpers (copied from sewerArt.js's approach) -------------------------------------------
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16;
/** Ramp index for a value 0..1 across n bands, with a Bayer-dithered edge about `edge` of a band wide. */
const band = (v, n, x, y, edge = 0.35) => Math.max(0, Math.min(n - 1, Math.floor(v * n + (bayer(x, y) - 0.5) * edge * 2)));
/** How much column x of a w-wide wrap faces up (1 top, -1 underside); u = 0 is the top. */
const facing = (x, w) => Math.cos((2 * Math.PI * (x + 0.5)) / w);

// Ramps, dark to light.
const PAINT = ['#141a40', '#2a2a48', '#46445e', '#6a6880', '#8a88a8'];   // dark painted metal
const METAL = ['#2a2a48', '#46445e', '#6a6880', '#8a88a8', '#b0a8e0'];   // bare / brushed metal
const RUBBER = ['#0c0b1e', '#16162e', '#22223a', '#34344c'];             // tail cap, switch boot
const STRAP = ['#4a0e14', '#7a2018', '#a07a48'];                         // small accent only
const BARE = '#b0a8e0', WARM = '#c8a888', SCUFF = '#232236', INK = '#0c0b1e';

/** Blocky 2-4 texel scuff of `col` at (x0, y0), wrapping round the part. */
function scuff(px, r, x0, y0, col, maxW = 4, maxH = 2) {
  const bw = 2 + Math.floor(r() * (maxW - 1)), bh = 1 + Math.floor(r() * maxH);
  for (let dy = 0; dy < bh; dy++) for (let dx = 0; dx < bw; dx++) if (dx === 0 || r() < 0.85) px(x0 + dx, y0 + dy, col);
}

// --- geometry helpers --------------------------------------------------------------------------------

/**
 * A faceted lathe from a profile of [radius, axial] points (axial increasing toward the front for side
 * walls; discs run outward at the back, inward at the front so they face out). Returns the geometry
 * (axis still +Y) and the texel row each profile point sits on.
 */
function lathe(profile, segments = SEG) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, segments);
  const rows = [0];
  for (let j = 1; j < pts.length; j++) rows.push(rows[j - 1] + Math.max(1, Math.round(pts[j].distanceTo(pts[j - 1]) * TPM)));
  const H = rows[rows.length - 1];
  const uv = geo.attributes.uv;
  for (let i = 0; i <= segments; i++) for (let j = 0; j < pts.length; j++) uv.setXY(i * pts.length + j, i / segments, 1 - rows[j] / H);
  uv.needsUpdate = true;
  return { geo, rows, H };
}

const DIRS = [];
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) DIRS.push([x, y, z]);

/**
 * A box with every edge and corner chamfered by c (6 faces, 12 edge strips, 8 corner triangles: 44
 * tris). rects maps each axis face (px, nx, py, ny, pz, nz) to a texel rect { x, y, w, h } in a W x H
 * texture: the face fills the rect's inside and its chamfers land on the rect's one-texel border.
 * Chamfers touching the top/bottom go to the py/ny rects, vertical edges to pz/nz.
 */
function chamferBox(hx, hy, hz, c, rects, W, H) {
  const P = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    P.push([sx * hx, sy * (hy - c), sz * (hz - c)], [sx * (hx - c), sy * hy, sz * (hz - c)], [sx * (hx - c), sy * (hy - c), sz * hz]);
  }
  const f = (t, h, x0, n) => (t >= h - 1e-9 ? x0 + n : t <= -h + 1e-9 ? x0 : x0 + 1 + ((t + (h - c)) / (2 * (h - c))) * (n - 2));
  const plane = {
    pz: (p) => [p[0], p[1], hx, hy], nz: (p) => [-p[0], p[1], hx, hy],
    py: (p) => [p[0], -p[2], hx, hz], ny: (p) => [p[0], p[2], hx, hz],
    px: (p) => [-p[2], p[1], hz, hy], nx: (p) => [p[2], p[1], hz, hy],
  };
  const pos = [], uvs = [];
  for (const d of DIRS) {
    const n = new THREE.Vector3(...d).normalize();
    let best = -Infinity;
    for (const p of P) best = Math.max(best, p[0] * d[0] + p[1] * d[1] + p[2] * d[2]);
    const face = [];
    for (const p of P) if (p[0] * d[0] + p[1] * d[1] + p[2] * d[2] > best - 1e-9 && !face.some((q) => q.every((v, k) => Math.abs(v - p[k]) < 1e-9))) face.push(p);
    const cen = face.reduce((a, p) => a.add(new THREE.Vector3(...p)), new THREE.Vector3()).multiplyScalar(1 / face.length);
    const t1 = new THREE.Vector3(...(Math.abs(n.x) < 0.9 ? [1, 0, 0] : [0, 1, 0])).cross(n).normalize();
    const t2 = new THREE.Vector3().crossVectors(n, t1);
    face.sort((a, b) => {
      const va = new THREE.Vector3(...a).sub(cen), vb = new THREE.Vector3(...b).sub(cen);
      return Math.atan2(va.dot(t2), va.dot(t1)) - Math.atan2(vb.dot(t2), vb.dot(t1));
    });
    const key = d[1] ? (d[1] > 0 ? 'py' : 'ny') : d[2] ? (d[2] > 0 ? 'pz' : 'nz') : d[0] > 0 ? 'px' : 'nx';
    const R = rects[key];
    const uvOf = (p) => { const [a, b, ha, hb] = plane[key](p); return [f(a, ha, R.x, R.w) / W, 1 - f(-b, hb, R.y, R.h) / H]; };
    for (let k = 1; k < face.length - 1; k++) for (const p of [face[0], face[k], face[k + 1]]) { pos.push(...p); uvs.push(...uvOf(p)); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}
/** Texel size of a chamferBox face rect along a half-extent h: the inside at 64 texels/m plus a border texel each side. */
const rectSize = (h, c) => Math.max(3, Math.round(2 * (h - c) * TPM) + 2);
/** The same rect for all six faces (small parts: a 3 x 3 cell, centre = faces, border = bevels). */
const cell = (x, y, w = 3, h = 3) => { const R = { x, y, w, h }; return { px: R, nx: R, py: R, ny: R, pz: R, nz: R }; };
/** Squeeze a geometry's 0..1 UVs into a texel rect. */
function uvInto(geo, { x, y, w, h }, W, H) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / W, 1 - (y + (1 - uv.getY(i)) * h) / H);
  uv.needsUpdate = true;
  return geo;
}

/** Triangles in an object tree (indexed or not). */
export function countTriangles(root) {
  let n = 0;
  root.traverse((o) => { if (o.isMesh && o.geometry) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return n;
}

const mesh = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.renderOrder = 5; return m; };

// --- the torch ---------------------------------------------------------------------------------------
// Profiles are [radius, axial] in metres, axial 0 at the tail and 0.238 at the lens face.

const CAP = [[0, 0], [0.017, 0], [0.0235, 0.008], [0.0235, 0.028], [0.0225, 0.030]];
const BODY = [
  [0.0215, 0.030], [0.0225, 0.034],                       // tail lip bevel
  [0.0225, 0.150],                                        // 4.5 cm tube
  [0.0300, 0.180],                                        // 3 cm flare to the 6 cm head
  [0.0300, 0.196], [0.0291, 0.199], [0.0300, 0.202],      // V groove where the head screws on
  [0.0300, 0.208], [0.0285, 0.220],                       // front chamfer
];
const GRIP = [[0.0225, 0.058], [0.0247, 0.062], [0.0247, 0.108], [0.0225, 0.112]];
const BEZEL = [[0.0285, 0.220], [0.0310, 0.224], [0.0310, 0.232], [0.0290, 0.238], [0.0240, 0.238], [0.0230, 0.235]];
const LENGTH = 0.238, MID = 0.12;   // the group's origin sits 12 cm up from the tail (mid-grip)

function torchBodyTexture(rows, H) {
  const W = 12;
  // Spans: 0 tail lip, 1 tube, 2 flare, 3 head, 4 groove in, 5 groove out, 6 head, 7 front chamfer.
  return pixelTexture('l01-torch-body', W, H, (g, px, r) => {
    const spanOf = (y) => { let s = 0; while (s < rows.length - 2 && y >= rows[s + 1]) s++; return s; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const s = spanOf(y), up = facing(x, W);
      let v = 0.4 + 0.24 * up + (s >= 2 ? 0.05 : 0);
      px(x, y, PAINT[band(v, 5, x, y)]);
      if (s === 0 || s === 7) px(x, y, up > 0.3 ? BARE : up > -0.4 ? PAINT[4] : PAINT[2]);                 // bevel highlights
      if (s === 2 && y === rows[2]) px(x, y, up > 0.3 ? BARE : PAINT[3]);                                  // flare's lit shoulder
      if (s === 4) px(x, y, PAINT[0]);                                                                     // groove in shadow
      if (s === 5) px(x, y, up > 0.3 ? WARM : PAINT[3]);                                                   // groove's lit lip (warm)
    }
    // Wear: blocky scuffs on the worn ends, and paint chipped to bare metal on the front chamfer.
    for (let k = 0; k < 3; k++) scuff(px, r, Math.floor(r() * W), 1, SCUFF, 3, 1);
    for (let k = 0; k < 2; k++) scuff(px, r, Math.floor(r() * W), rows[7] - 1, SCUFF, 3, 1);
    px(1, rows[7], WARM); px(2, rows[7], BARE); px(7, rows[7], PAINT[2]);
    // Focal 1: a scratched-off patch on the head showing bare metal.
    const hy = rows[3];
    px(10, hy, PAINT[4]); px(11, hy, BARE); px(0, hy, PAINT[4]); px(11, hy + 3, PAINT[4]);
    // Focal 2: a small printed label in 1-texel strokes on the inner (left) side, ahead of the grip.
    const ly = rows[2] - 2;
    px(7, ly, WARM); px(9, ly, WARM); px(7, ly + 1, WARM); px(8, ly + 1, WARM); px(9, ly + 1, WARM);
  }, { seed: 2301 });
}

function torchGripTexture(H) {
  const W = 12;
  return pixelTexture('l01-torch-grip', W, H, (g, px, r) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const up = facing(x, W);
      if (y === 0) { px(x, y, up > 0.3 ? PAINT[4] : PAINT[2]); continue; }                               // rear chamfer
      if (y === H - 1) { px(x, y, up > 0.3 ? BARE : PAINT[3]); continue; }                                // front chamfer
      const ridge = (x + y) % 2 === 0;                                                                     // diamond knurl
      px(x, y, PAINT[band(0.3 + 0.22 * up + (ridge ? 0.2 : 0), 5, x, y, 0.2)]);
    }
    px(0, 2, BARE); px(1, 2, BARE); px(11, 1, METAL[3]);                                                   // knurl ridges worn bright
    scuff(px, r, 5, 1, SCUFF, 3, 1);
  }, { seed: 2302 });
}

function torchCapTexture(H) {
  const W = 12;
  return pixelTexture('l01-torch-cap', W, H, (g, px, r) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const up = facing(x, W);
      if (y === 0) px(x, y, RUBBER[1]);                                                                    // end disc
      else if (y === 1) px(x, y, up > 0.3 ? PAINT[2] : RUBBER[2]);                                         // chamfer: lit rubber edge
      else if (y === H - 1) px(x, y, RUBBER[0]);                                                           // lip into the tube
      else px(x, y, x % 2 ? RUBBER[1 + (up > 0 ? 1 : 0)] : RUBBER[band(0.5 + 0.3 * up, 4, x, y)]);         // grip ribs
    }
    scuff(px, r, 3, 2, '#2a2a40', 2, 1);
  }, { seed: 2303 });
}

function torchBezelTexture(H) {
  const W = 12;
  // Rows: 0 rear chamfer, 1 side, 2 front chamfer, 3 face, 4 inner lip.
  return pixelTexture('l01-torch-bezel', W, H, (g, px, r) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const up = facing(x, W), facet = x % 2 ? 0.08 : -0.04;                                             // facets alternate a touch
      let col = METAL[band(0.35 + 0.3 * up + facet, 5, x, y)];
      if (y === 0) col = up > 0.3 ? METAL[3] : METAL[1];
      if (y === 2) col = up > 0.3 ? BARE : METAL[2];
      if (y === 3) col = METAL[band(0.3 + 0.2 * up, 5, x, y)];
      if (y === 4) col = PAINT[0];
      px(x, y, col);
    }
    px(0, 2, WARM);                                                                                        // warm glint on the lit chamfer
    px(6, 1, PAINT[1]); px(7, 1, PAINT[1]);                                                                // knocked dent underneath
  }, { seed: 2304 });
}

function switchTexture() {
  return pixelTexture('l01-torch-switch', 4, 4, (g, px) => {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) px(x, y, y === 0 ? PAINT[3] : RUBBER[band(0.75 - y * 0.2, 4, x, y, 0.2)]);
    px(1, 1, PAINT[4]); px(2, 2, RUBBER[3]);
  }, { seed: 2305 });
}

/** Map a lathe built along +Y onto the torch: +Y -> -Z (forward), origin at mid-grip. */
const toTorch = (geo) => { geo.rotateX(-Math.PI / 2); geo.translate(0, 0, MID); return geo; };

/**
 * The first-person torch: a faceted, bevelled and painted hand torch pointing down -Z, 24 cm long, a
 * 4.5 cm tube flaring to a 6 cm head. userData.lens is the lens mesh, userData.setOn(on) lights it.
 */
export function buildTorchViewmodel({ on = true } = {}) {
  const group = new THREE.Group(); group.name = 'l01:torch-viewmodel';

  const body = lathe(BODY), grip = lathe(GRIP), cap = lathe(CAP), bezel = lathe(BEZEL);
  const mat = (map, kind) => lookMaterial({ kind, color: '#ffffff', map });
  group.add(
    mesh(toTorch(body.geo), mat(torchBodyTexture(body.rows, body.H)), 'torch:body'),
    mesh(toTorch(grip.geo), mat(torchGripTexture(grip.H), 'metal'), 'torch:grip'),
    mesh(toTorch(cap.geo), mat(torchCapTexture(cap.H)), 'torch:tail-cap'),
    mesh(toTorch(bezel.geo), mat(torchBezelTexture(bezel.H), 'metal'), 'torch:bezel'),
  );

  // Thumb switch on top, just behind the flare: an oval chamfered boot plate and a tapered rubber button.
  const swMat = mat(switchTexture());
  const plateGeo = new THREE.CylinderGeometry(0.0095, 0.011, 0.006, 8, 1); plateGeo.scale(1, 1, 1.5);
  const plate = mesh(plateGeo, swMat, 'torch:switch-plate'); plate.position.set(0, 0.0225, -(0.132 - MID));
  const button = mesh(new THREE.CylinderGeometry(0.0062, 0.0085, 0.005, 8, 1), swMat, 'torch:switch');
  button.position.set(0, 0.028, -(0.132 - MID));
  group.add(plate, button);

  // Lens: a 10-sided disc sitting in the bezel's inner lip, facing forward.
  const lensGeo = new THREE.CircleGeometry(0.023, SEG); lensGeo.rotateY(Math.PI); lensGeo.rotateZ(Math.PI / SEG);   // line its corners up with the bezel's facets
  const lensMat = new THREE.MeshBasicMaterial({ color: '#fff2c0', toneMapped: false });
  const lens = mesh(lensGeo, lensMat, 'torch:lens'); lens.position.z = -(0.235 - MID);
  group.add(lens);

  group.userData.lens = lens;
  group.userData.on = true;
  group.userData.setOn = (v) => {
    group.userData.on = !!v;
    lensMat.color.set(v ? '#fff2c0' : '#2a2a40');
    if (lensMat.toneMapped !== !v) { lensMat.toneMapped = !v; lensMat.needsUpdate = true; }
  };
  group.userData.setOn(on);
  group.userData.length = LENGTH;
  group.userData.triangles = countTriangles(group);
  return group;
}

// --- the photo camera body ---------------------------------------------------------------------------

const CB = { hx: 0.08, hy: 0.05, hz: 0.035, c: 0.01 };
const CW = 32, CH = 16;
const camRects = (() => {
  const a = rectSize(CB.hx, CB.c), b = rectSize(CB.hy, CB.c), d = rectSize(CB.hz, CB.c);   // 11, 7, 5
  return {
    pz: { x: 0, y: 0, w: a, h: b }, nz: { x: a, y: 0, w: a, h: b },
    px: { x: 2 * a, y: 0, w: d, h: b }, nx: { x: 2 * a + d, y: 0, w: d, h: b },
    py: { x: 0, y: b + 1, w: a, h: d }, ny: { x: a, y: b + 1, w: a, h: d },
  };
})();
const CELL = { grip: [22, 8], trim: [26, 8], lug: [22, 12], strap: [26, 12], shutter: [29, 12] };

function cameraTexture() {
  return pixelTexture('l01-camera-body', CW, CH, (g, px, r) => {
    const R = camRects;
    const fill = (rc, base, slope) => {
      for (let y = rc.y; y < rc.y + rc.h; y++) for (let x = rc.x; x < rc.x + rc.w; x++) {
        const t = (y - rc.y) / Math.max(1, rc.h - 1);
        px(x, y, PAINT[band(base + slope * (0.5 - t), 5, x, y)]);
      }
    };
    fill(R.pz, 0.36, 0.3); fill(R.nz, 0.3, 0.3); fill(R.px, 0.34, 0.3); fill(R.nx, 0.3, 0.3);
    fill(R.py, 0.62, 0.2); fill(R.ny, 0.12, 0);
    // Bevels: every top chamfer catches a one-texel highlight (warm at the corners), vertical edges a cooler
    // one, the underside stays in shadow.
    const border = (rc, col, corner) => {
      for (let x = rc.x; x < rc.x + rc.w; x++) { px(x, rc.y, col); px(x, rc.y + rc.h - 1, col); }
      for (let y = rc.y; y < rc.y + rc.h; y++) { px(rc.x, y, col); px(rc.x + rc.w - 1, y, col); }
      if (corner) for (const [x, y] of [[rc.x, rc.y], [rc.x + rc.w - 1, rc.y], [rc.x, rc.y + rc.h - 1], [rc.x + rc.w - 1, rc.y + rc.h - 1]]) px(x, y, corner);
    };
    border(R.py, BARE, WARM); border(R.ny, PAINT[1]);
    for (const rc of [R.pz, R.nz]) for (let y = rc.y; y < rc.y + rc.h; y++) { px(rc.x, y, PAINT[4]); px(rc.x + rc.w - 1, y, PAINT[4]); }
    for (const rc of [R.pz, R.nz, R.px, R.nx]) for (let x = rc.x + 1; x < rc.x + rc.w - 1; x++) px(x, rc.y + 1, PAINT[3]);   // trim line under the top plate
    // Wear: blocky scuffs where hands hold it (back edges) and bare-metal chips on the top chamfer.
    scuff(px, r, R.pz.x + 1, R.pz.y + R.pz.h - 3, SCUFF, 4, 2);
    scuff(px, r, R.pz.x + R.pz.w - 4, R.pz.y + 3, SCUFF, 3, 2);
    scuff(px, r, R.nz.x + 2, R.nz.y + R.nz.h - 3, SCUFF, 4, 1);
    px(R.py.x + 3, R.py.y, PAINT[3]); px(R.py.x + 4, R.py.y, WARM);
    // Focal 1: paint scratched off the top plate, bare metal showing.
    const sx = R.py.x + 6, sy = R.py.y + 1;
    px(sx, sy, PAINT[4]); px(sx + 1, sy, BARE); px(sx + 2, sy, PAINT[4]); px(sx + 1, sy + 1, PAINT[4]);
    // Focal 2: a small printed label on the back in 1-texel strokes, and a tiny red record dot (accent).
    const lx = R.pz.x + 2, ly = R.pz.y + 3;
    for (const [dx, dy] of [[0, 0], [1, 0], [2, 0], [4, 0], [0, 1], [4, 1], [5, 1], [6, 1]]) px(lx + dx, ly + dy, WARM);
    px(R.pz.x + R.pz.w - 3, R.pz.y + 2, STRAP[1]);
    // Small-part cells (centre = faces, border = bevels).
    const c3 = ([x0, y0], centre, edge, top) => {
      for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) px(x0 + x, y0 + y, x === 1 && y === 1 ? centre : y === 0 ? top : edge);
    };
    c3(CELL.grip, PAINT[1], PAINT[3], PAINT[4]);
    c3(CELL.trim, PAINT[2], PAINT[4], BARE);
    c3(CELL.lug, METAL[2], METAL[3], BARE);
    c3(CELL.strap, STRAP[1], STRAP[0], STRAP[2]);
    c3(CELL.shutter, METAL[3], METAL[2], BARE);
  }, { seed: 2311 });
}

// Lens barrel + bezel + glass as one lathe, [radius, axial] from the body's front face outward.
const CAM_LENS = [
  [0.0335, -0.002], [0.0365, 0.003],     // rear chamfer against the body
  [0.0365, 0.028],                        // barrel
  [0.0400, 0.033],                        // step out to the bezel ring
  [0.0400, 0.042],                        // bezel side
  [0.0365, 0.047],                        // front chamfer
  [0.0290, 0.047],                        // bezel face (printed markings)
  [0.0270, 0.043],                        // inner lip
  [0.0000, 0.043],                        // glass
];

function cameraLensTexture(rows, H) {
  const W = 16;
  // Spans: 0 rear chamfer, 1 barrel, 2 step chamfer, 3 bezel side, 4 front chamfer, 5 face, 6 lip, 7 glass.
  return pixelTexture('l01-camera-lens', W, H, (g, px) => {
    const spanOf = (y) => { let s = 0; while (s < rows.length - 2 && y >= rows[s + 1]) s++; return s; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const s = spanOf(y), up = facing(x, W);
      let col;
      if (s === 0) col = up > 0.3 ? PAINT[3] : PAINT[1];
      else if (s === 1) col = PAINT[band(0.3 + 0.22 * up, 5, x, y)];
      else if (s === 2) col = up > 0.3 ? BARE : METAL[1];
      else if (s === 3) col = METAL[band(0.35 + 0.3 * up + (x % 2 ? 0.06 : -0.04), 5, x, y)];
      else if (s === 4) col = up > 0.3 ? BARE : METAL[2];
      else if (s === 5) col = x % 4 === 0 ? WARM : PAINT[1];                                               // printed scale ticks
      else if (s === 6) col = INK;
      else col = y === rows[7] ? '#141a40' : '#2a1a6a';                                                    // glass, violet coating
      px(x, y, col);
    }
    px(1, rows[4], WARM);                                                                                  // warm glint on the bezel
    px(0, H - 1, '#8090d0'); px(15, H - 1, '#5a5ab0'); px(2, rows[7], '#f0b040');                         // glass glints
  }, { seed: 2312 });
}

/**
 * Repaint the photo camera's body group in place: the box becomes a chamfered, painted compact body,
 * the lens cylinder a 10-segment barrel with a bezel ring and glass, the red cube a painted strap lug
 * (with a short red strap stub, the only accent). Adds a grip, viewfinder hump and shutter button.
 * The group's own transform, name and renderOrder 5 are kept. Returns the group.
 */
export function paintCameraBody(group) {
  if (!group || group.userData.handGearPainted) return group;
  const meshes = group.children.filter((o) => o.isMesh);
  const isCyl = (m) => m.geometry?.type === 'CylinderGeometry';
  const vol = (m) => { const p = m.geometry?.parameters || {}; return (p.width || 0) * (p.height || 0) * (p.depth || 0); };
  const lensM = meshes.find(isCyl) ?? meshes[1];
  const boxes = meshes.filter((m) => m !== lensM).sort((a, b) => vol(b) - vol(a));
  const bodyM = boxes[0] ?? meshes[0], strapM = boxes[boxes.length - 1] ?? meshes[2];

  const tex = cameraTexture();
  const camMat = lookMaterial({ color: '#ffffff', map: tex });
  const camMetal = lookMaterial({ kind: 'metal', color: '#ffffff', map: tex });
  const swap = (m, geo, mat) => {
    m.geometry?.dispose?.();
    for (const old of [].concat(m.material || [])) if (old !== camMat && old !== camMetal) old.dispose?.();
    m.geometry = geo; m.material = mat; m.renderOrder = 5;
  };

  // Body: 0.16 x 0.1 x 0.07, 1 cm chamfers all round.
  swap(bodyM, chamferBox(CB.hx, CB.hy, CB.hz, CB.c, camRects, CW, CH), camMat);
  bodyM.position.set(0, 0, 0); bodyM.rotation.set(0, 0, 0);

  // Lens: barrel + bezel + glass, out of the front face (-Z) at the old lens's x.
  const L = lathe(CAM_LENS); L.geo.rotateX(-Math.PI / 2);
  swap(lensM, L.geo, lookMaterial({ kind: 'metal', color: '#ffffff', map: cameraLensTexture(L.rows, L.H) }));
  lensM.position.set(0.02, 0, -CB.hz); lensM.rotation.set(0, 0, 0); lensM.name = lensM.name || 'camera:lens';

  // Strap lug on the top-left corner (where the red cube was), plus a short strap stub hanging off it.
  swap(strapM, chamferBox(0.008, 0.006, 0.01, 0.003, cell(...CELL.lug), CW, CH), camMetal);
  strapM.position.set(-0.07, 0.05, 0); strapM.rotation.set(0, 0, 0);
  const strap = mesh(chamferBox(0.0025, 0.016, 0.007, 0.0012, cell(...CELL.strap), CW, CH), camMat, 'camera:strap');
  strap.position.set(-0.08, 0.042, 0); strap.rotation.z = -0.35;

  // Extra detail: right-hand grip bulge on the front, viewfinder hump on top, shutter button.
  const grip = mesh(chamferBox(0.011, 0.046, 0.007, 0.004, cell(...CELL.grip), CW, CH), camMat, 'camera:grip');
  grip.position.set(0.069, 0, -CB.hz - 0.004);
  const hump = mesh(chamferBox(0.02, 0.008, 0.022, 0.004, cell(...CELL.trim), CW, CH), camMat, 'camera:viewfinder');
  hump.position.set(-0.03, CB.hy + 0.004, 0.006);
  const shutter = mesh(uvInto(new THREE.CylinderGeometry(0.0065, 0.0075, 0.006, 8, 1), { x: CELL.shutter[0], y: CELL.shutter[1], w: 3, h: 3 }, CW, CH), camMetal, 'camera:shutter');
  shutter.position.set(0.05, CB.hy + 0.003, -0.012);
  group.add(strap, grip, hump, shutter);

  group.traverse((o) => { o.renderOrder = 5; });
  group.userData.handGearPainted = true;
  group.userData.triangles = countTriangles(group);
  return group;
}
