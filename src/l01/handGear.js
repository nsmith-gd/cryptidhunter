import * as THREE from 'three';
import { pixelTexture } from '../art/pixelTex.js';
import { lookMaterial } from '../art/look.js';
import { ATMOSPHERE, TUNNEL_GRADE } from './tunnelAtmosphere.js';

// Level 1 first-person hand gear (look bible v1): the torch viewmodel and a painted pass over the
// photo camera body. Low-poly and faceted (10-segment lathes, never smooth), every hard edge bevelled
// so it catches a one-texel highlight painted into the texture, 3-5 flat bands per material from one
// hue-shifted ramp (violet shadows, warm lights), Bayer dither only where two bands meet, blocky edge
// scuffs and real details (lens rings, glass glints, knurl, switch, strap, viewfinder).
//
// Density. These sit 0.26-0.5 m from the eye, so world hero density (64 texels/m) would put a texel at
// ~30 screen px. At 256 texels/m a texel is ~4 mm, i.e. ~4 render px = ~6-10 screen px at 1080p: the
// same on-screen texel size as the world. Every texture stays <= 128 px a side.
//
// UV rule for the lathes: u runs once round the part (u = 0 is the top, +Y), in whole texel columns per
// facet; v runs down the profile with every profile span given a whole number of texel rows (its
// length at TPM, at least one). So each bevel owns its own texel row and its highlight never bleeds.
//
// Colour. Every colour below is what should land ON SCREEN. src/l01/main.js shows the hand gear unlit
// (MeshBasicMaterial, its map times a fixed VIEWMODEL_FILL, then the look post: exposure, ACES,
// saturation), so `texel()` inverts that chain and paints the texel that lands on the wanted colour.

const TPM = 256;                // texels per metre (viewmodel density, see above)
const SEG = 10;                 // facets round every curved part
export const VIEWMODEL_FILL = '#6a6890';   // main.js tints the unlit hand gear with this
// The tunnel's post (#226/#236): its exposure and saturation, which is what the hand gear is seen through.
const POST = { exposure: ATMOSPHERE.exposure, saturation: TUNNEL_GRADE.saturation };

// --- screen colour -> texel -------------------------------------------------------------------------
const s2l = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const l2s = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const aces = (x) => Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const GAIN = rgb(VIEWMODEL_FILL).map((v) => s2l(v) * POST.exposure);
/** What the look post shows for an unlit texel t (sRGB 0..1) under the viewmodel fill. */
function shown(t) {
  const c = t.map((v, i) => l2s(aces(s2l(v) * GAIN[i])));
  const L = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return c.map((v) => Math.min(1, Math.max(0, L + POST.saturation * (v - L))));
}
const texels = new Map();
/** The texel colour that shows on screen as `hex` (never pure black or white). */
export function texel(hex) {
  if (texels.has(hex)) return texels.get(hex);
  const want = rgb(hex);
  let t = want.slice();
  for (let k = 0; k < 300; k++) { const o = shown(t); t = t.map((v, i) => Math.min(0.996, Math.max(0.004, v + (want[i] - o[i]) * 0.6))); }
  const out = '#' + t.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  texels.set(hex, out);
  return out;
}

// --- painting helpers --------------------------------------------------------------------------------
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16;
/** Band index for position t (in texels) past ascending band edges; Bayer-dithered within a texel of each edge. */
const bandAt = (t, edges, x, y) => { const d = (bayer(x, y) - 0.5) * 1.6; let i = 0; for (const e of edges) if (t + d > e) i++; return i; };

// Ramps (on-screen colours), dark to light.
const LEATHER = ['#141a40', '#2a2a48', '#3a3a4a', '#5a5a68'];             // camera body leatherette
const TRIM = ['#2a2a48', '#46445e', '#6a6880', '#8a88a8'];                // metal trim, bezels, steel
const ANOD = ['#0c0b1e', '#16162e', '#22223a', '#34344c'];                // torch: anodised body, rubber
const STRAP = ['#0c0b1e', '#16162e', '#22223a', '#34344c'];               // woven strap
const GLASS = ['#0c0b1e', '#141a40', '#2a1a6a', '#1f3590'];               // coated glass, rim to centre
const HI = '#b0a8e0';        // 1-texel highlight on metal only
const WARM = '#c8a888';      // warm 1-texel highlight on top bevels
const RED = '#7a2018', RED_DK = '#4a0e14';
const AMBER = ['#8a6010', '#c89a20'];
const GLINT = '#d8e4ff', COLD = '#8090d0';

/** Blocky 2-4 texel wear patch of `col` at (x0, y0). */
function scuff(put, r, x0, y0, col, maxW = 4, maxH = 2) {
  const bw = 2 + Math.floor(r() * (maxW - 1)), bh = 1 + Math.floor(r() * maxH);
  for (let dy = 0; dy < bh; dy++) for (let dx = 0; dx < bw; dx++) if (dx === 0 || dy === 0 || r() < 0.8) put(x0 + dx, y0 + dy, col);
}

// Light for the painted shading (the gear is unlit in game): from above, a touch toward screen centre.
const LX = -0.29, LY = 0.96;
/** Light on facet f of a SEG-facet lathe (u = 0 the top vertex, u growing toward +X). */
const facetLight = (f) => { const a = (2 * Math.PI * (f + 0.5)) / SEG; return Math.sin(a) * LX + Math.cos(a) * LY; };
const LIT = 0.7, SHADE = -0.5;
/**
 * Band per column of a W-wide wrap: one flat band per facet (cuts on the facet light), and where two
 * neighbouring facets differ the shared column is Bayer-dithered between them.
 */
function facetBand(x, y, W, cuts, bias = 0, n = cuts.length + 1) {
  const per = W / SEG, f = Math.floor(x / per) % SEG;
  const idx = (k) => Math.max(0, Math.min(n - 1, cuts.filter((c) => facetLight((k + SEG) % SEG) > c).length + bias));
  const b = idx(f);
  if (x - f * per === 0) { const p = idx(f - 1); if (p !== b) return bayer(x, y) < 0.5 ? p : b; }
  return b;
}
const CUTS = [SHADE, 0.1, LIT];                 // 4 bands
const facetOf = (x, W) => Math.floor(x / (W / SEG)) % SEG;
const litCol = (x, W) => facetLight(facetOf(x, W)) > LIT;
const midCol = (x, W) => facetLight(facetOf(x, W)) > 0.1;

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
/** Span index of texel row y in a lathe's rows. */
const spanOf = (rows, y) => { let s = 0; while (s < rows.length - 2 && y >= rows[s + 1]) s++; return s; };

const DIRS = [];
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) DIRS.push([x, y, z]);

/**
 * A box with every edge and corner chamfered by c (6 faces, 12 edge strips, 8 corner triangles: 44
 * tris). rects maps each axis face (px, nx, py, ny, pz, nz) to a texel rect { x, y, w, h } in a W x H
 * texture: the face fills the rect's inside and its chamfers land on the rect's one-texel border.
 * Chamfers touching the top/bottom go to the py/ny rects, vertical edges to pz/nz.
 * Rect orientation: pz/px/nx/nz top row = +Y; pz left = -X, nz left = +X, px left = +Z, nx left = -Z;
 * py top row = -Z (front), ny top row = +Z (back); py/ny left = -X.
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
/** Texel size of a chamferBox face rect along a half-extent h: the inside at TPM plus a border texel each side. */
const rectSize = (h, c) => Math.max(3, Math.round(2 * (h - c) * TPM) + 2);

/** A shelf packer for a W-wide atlas: alloc(w, h) -> { x, y }; height() is the atlas height so far. */
function packer(W) {
  let x = 0, y = 0, rowH = 0;
  return {
    alloc(w, h) { if (x + w > W) { x = 0; y += rowH; rowH = 0; } const at = { x, y }; x += w; rowH = Math.max(rowH, h); return at; },
    height: () => y + rowH,
  };
}
/** Six face rects for a chamferBox, packed as [pz nz px nx] over [py ny]. */
function boxLayout(pk, hx, hy, hz, c) {
  const a = rectSize(hx, c), b = rectSize(hy, c), d = rectSize(hz, c);
  const o = pk.alloc(2 * a + 2 * d, b + d);
  return {
    size: [hx, hy, hz, c],
    pz: { x: o.x, y: o.y, w: a, h: b }, nz: { x: o.x + a, y: o.y, w: a, h: b },
    px: { x: o.x + 2 * a, y: o.y, w: d, h: b }, nx: { x: o.x + 2 * a + d, y: o.y, w: d, h: b },
    py: { x: o.x, y: o.y + b, w: a, h: d }, ny: { x: o.x + a, y: o.y + b, w: a, h: d },
  };
}
/** A side strip (w x 2) and a cap square (s x s) for a small cylinder. */
function cylLayout(pk, w = 8, s = 4) { const o = pk.alloc(w + s, Math.max(2, s)); return { side: { x: o.x, y: o.y, w, h: 2 }, cap: { x: o.x + w, y: o.y, w: s, h: s } }; }
/** Remap a CylinderGeometry's UVs: its side into L.side, both caps into L.cap. */
function cylUV(geo, L, W, H) {
  const uv = geo.attributes.uv, idx = geo.index.array;
  geo.groups.forEach((g, gi) => {
    const R = gi === 0 ? L.side : L.cap, seen = new Set();
    for (let k = g.start; k < g.start + g.count; k++) {
      const i = idx[k];
      if (seen.has(i)) continue; seen.add(i);
      uv.setXY(i, (R.x + uv.getX(i) * R.w) / W, 1 - (R.y + (1 - uv.getY(i)) * R.h) / H);
    }
  });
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

/**
 * Paint a chamferBox's six rects from one ramp: flat bands per face (top lightest, underside darkest,
 * two bands down each side with a dithered seam), the back and right top bevels a 1-texel highlight
 * (warm at the corners), vertical edges a step lighter than their faces, the bottom bevels in shadow.
 */
function paintBox(put, L, ramp, { hi = ramp[ramp.length - 1], warm = WARM } = {}) {
  const n = ramp.length, top = n - 1;
  const fill = (rc, a, b) => {
    for (let y = 1; y < rc.h - 1; y++) for (let x = 1; x < rc.w - 1; x++) put(rc.x + x, rc.y + y, ramp[bandAt(y, [rc.h * 0.45], x, y) ? b : a]);
  };
  fill(L.py, top - 1, top); fill(L.pz, top - 1, top - 2); fill(L.px, top - 1, top - 2);
  fill(L.nx, top - 2, Math.max(0, top - 3)); fill(L.nz, top - 2, Math.max(0, top - 3)); fill(L.ny, 0, 0);
  const R = L.py;
  for (let x = 0; x < R.w; x++) { put(R.x + x, R.y + R.h - 1, hi); put(R.x + x, R.y, ramp[top]); }
  for (let y = 0; y < R.h; y++) { put(R.x + R.w - 1, R.y + y, hi); put(R.x, R.y + y, ramp[top]); }
  put(R.x + R.w - 1, R.y + R.h - 1, warm); put(R.x, R.y + R.h - 1, warm);
  for (const [rc, l, r] of [[L.pz, top - 1, top], [L.nz, top - 2, top - 2]]) for (let y = 0; y < rc.h; y++) { put(rc.x, rc.y + y, ramp[l]); put(rc.x + rc.w - 1, rc.y + y, ramp[r]); }
  const B = L.ny;
  for (let x = 0; x < B.w; x++) { put(B.x + x, B.y, ramp[Math.min(1, top)]); put(B.x + x, B.y + B.h - 1, ramp[0]); }
  for (let y = 0; y < B.h; y++) { put(B.x, B.y + y, ramp[0]); put(B.x + B.w - 1, B.y + y, ramp[0]); }
}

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
const TW = 40;                      // texels round every torch part (4 per facet)
const SWITCH_Z = 0.132;             // axial position of the thumb switch

function torchBodyTexture(rows, H) {
  // Spans: 0 tail lip, 1 tube, 2 flare, 3 head, 4 groove in, 5 groove out, 6 head, 7 front chamfer.
  return pixelTexture('l01-torch-body', TW, H, (g, px, r) => {
    const put = (x, y, c) => px(x, y, texel(c));
    for (let y = 0; y < H; y++) for (let x = 0; x < TW; x++) {
      const s = spanOf(rows, y), lit = litCol(x, TW), mid = midCol(x, TW);
      let col = ANOD[facetBand(x, y, TW, CUTS)];
      if (s === 0) col = lit ? TRIM[2] : mid ? ANOD[3] : ANOD[1];                                    // tail lip bevel
      else if (s === 2) col = ANOD[facetBand(x, y, TW, CUTS, y === rows[2] ? 1 : 0)];                // flare faces up/back
      else if (s === 4) col = ANOD[0];                                                                 // groove in shadow
      else if (s === 5) col = lit ? WARM : mid ? TRIM[1] : ANOD[2];                                    // groove's lit lip
      else if (s === 7) col = y === rows[7] ? (lit ? TRIM[3] : mid ? TRIM[1] : ANOD[2]) : ANOD[Math.max(0, facetBand(x, y, TW, CUTS) - 1)];
      if (s === 2 && y === rows[2] && lit) col = TRIM[2];                                              // flare's lit shoulder
      put(x, y, col);
    }
    // Rim highlight at the flare's start (1 texel, warm on the two top facets).
    for (let x = 0; x < TW; x++) if (litCol(x, TW) && x % 4 === 1) put(x, rows[2], WARM);
    // Wear: anodising chipped to bare metal at the worn ends and edges (blocky, 2-4 texels).
    scuff(put, r, 33, rows[0], TRIM[1], 3, 1);
    scuff(put, r, 2, rows[1] + 1, ANOD[3], 3, 1);
    scuff(put, r, 34, rows[7], TRIM[2], 3, 1); scuff(put, r, 4, rows[7] + 1, TRIM[1], 2, 1);
    scuff(put, r, 30, rows[6], TRIM[1], 2, 1);
    // A printed label on the inner (left, toward screen centre) side of the tube, ahead of the grip:
    // a framed block with 1-texel warm strokes.
    const lx = 26, ly = rows[1] + 22;
    for (let dy = 0; dy < 6; dy++) for (let dx = 0; dx < 5; dx++) put(lx + dx, ly + dy, dx === 0 || dx === 4 || dy === 0 || dy === 5 ? ANOD[3] : ANOD[1]);
    for (const [dx, dy] of [[1, 1], [2, 1], [3, 1], [2, 2], [1, 3], [3, 3], [2, 4]]) put(lx + dx, ly + dy, WARM);
    // Shadow under the thumb switch plate, and the lit edge ahead of it.
    const sy = rows[1] + Math.round((SWITCH_Z - 0.034) * TPM);
    for (let dx = -3; dx < 3; dx++) { put(dx, sy - 4, ANOD[1]); put(dx, sy + 3, ANOD[1]); }
  }, { seed: 2301 });
}

function torchGripTexture(H) {
  // Knurled grip band: a 4-texel diamond knurl, flat bands per facet, chamfers at both ends.
  return pixelTexture('l01-torch-grip', TW, H, (g, px, r) => {
    const put = (x, y, c) => px(x, y, texel(c));
    for (let y = 0; y < H; y++) for (let x = 0; x < TW; x++) {
      const lit = litCol(x, TW), mid = midCol(x, TW), b = facetBand(x, y, TW, CUTS);
      if (y === 0) { put(x, y, lit ? TRIM[3] : mid ? TRIM[1] : ANOD[1]); continue; }                 // rear chamfer: 1-texel highlight
      if (y === H - 1) { put(x, y, mid ? ANOD[2] : ANOD[0]); continue; }                             // front chamfer, facing away
      const a = ((x + y) % 4 + 4) % 4, d = ((x - y) % 4 + 4) % 4;
      let k = b;
      if (a === 0 || d === 0) k = Math.max(0, b - 1);                                                  // cross-cut grooves
      put(x, y, ANOD[k]);
      if (a === 2 && d === 2 && lit && y % 8 === 3) put(x, y, TRIM[1]);                                // a few peaks worn bright on top
    }
    put(2, 3, TRIM[2]); put(38, 5, TRIM[2]); put(2, 7, TRIM[2]);                                       // the most worn peaks
    scuff(put, r, 5, H - 2, TRIM[0], 3, 1);
  }, { seed: 2302 });
}

function torchCapTexture(rows, H) {
  // Rubber tail cap. Spans: 0 end disc (radial), 1 chamfer, 2 ribbed side, 3 lip into the tube.
  return pixelTexture('l01-torch-cap', TW, H, (g, px, r) => {
    const put = (x, y, c) => px(x, y, texel(c));
    for (let y = 0; y < H; y++) for (let x = 0; x < TW; x++) {
      const s = spanOf(rows, y), lit = litCol(x, TW), mid = midCol(x, TW), b = facetBand(x, y, TW, CUTS);
      let col;
      if (s === 0) col = y === 0 ? ANOD[0] : y === rows[1] - 1 ? ANOD[2] : ANOD[1];                   // end disc: dimple, ring, flat
      else if (s === 1) col = y === rows[1] ? (lit ? TRIM[1] : mid ? ANOD[3] : ANOD[1]) : ANOD[Math.min(3, b)];
      else if (s === 2) col = x % 4 === 0 ? ANOD[Math.max(0, b - 1)] : ANOD[b];                        // grip ribs
      else col = ANOD[0];
      put(x, y, col);
    }
    // Lanyard eyelet: a small steel ring on the top facets of the chamfer.
    const ey = rows[2] - 1;
    put(0, ey, TRIM[1]); put(1, ey, TRIM[3]); put(38, ey, TRIM[1]); put(39, ey, TRIM[2]);
    scuff(put, r, 6, rows[2] + 1, ANOD[3], 2, 1); scuff(put, r, 30, rows[1], ANOD[3], 3, 1);
  }, { seed: 2303 });
}

function torchBezelTexture(rows, H) {
  // Steel bezel ring. Spans: 0 rear chamfer, 1 side, 2 front chamfer, 3 face, 4 inner lip.
  return pixelTexture('l01-torch-bezel', TW, H, (g, px, r) => {
    const put = (x, y, c) => px(x, y, texel(c));
    for (let y = 0; y < H; y++) for (let x = 0; x < TW; x++) {
      const s = spanOf(rows, y), lit = litCol(x, TW), mid = midCol(x, TW), b = facetBand(x, y, TW, CUTS);
      let col;
      if (s === 0) col = lit ? HI : mid ? TRIM[2] : TRIM[0];                                           // rear bevel: the 1-texel catch
      else if (s === 1) col = TRIM[y === rows[1] ? b : Math.max(0, b - 1)];
      else if (s === 2) col = y === rows[2] ? (lit ? TRIM[3] : TRIM[1]) : TRIM[0];
      else if (s === 3) col = mid ? TRIM[1] : TRIM[0];
      else col = ANOD[0];
      put(x, y, col);
    }
    for (const x of [6, 16, 26, 36]) put(x, rows[2], ANOD[1]);                                         // grip notches in the front edge
    put(1, rows[0], WARM); put(38, rows[0], WARM);                                                     // warm glint on the lit bevel
    scuff(put, r, 18, rows[1], TRIM[0], 2, 1);                                                         // a knocked dent underneath
  }, { seed: 2304 });
}

const SWL = (() => { const pk = packer(16); const plate = cylLayout(pk, 8, 4), button = cylLayout(pk, 8, 4); return { plate, button, W: 16, H: pk.height() }; })();
function switchTexture() {
  return pixelTexture('l01-torch-switch', SWL.W, SWL.H, (g, px) => {
    const put = (x, y, c) => px(x, y, texel(c));
    const { plate, button } = SWL;
    for (let x = 0; x < 8; x++) {
      put(plate.side.x + x, plate.side.y, x < 2 || x > 5 ? ANOD[3] : ANOD[2]); put(plate.side.x + x, plate.side.y + 1, ANOD[1]);
      put(button.side.x + x, button.side.y, x < 2 || x > 5 ? WARM : RED); put(button.side.x + x, button.side.y + 1, RED_DK);
    }
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const edge = x === 0 || y === 0 || x === 3 || y === 3;
      put(plate.cap.x + x, plate.cap.y + y, edge ? ANOD[2] : ANOD[1]);
      put(button.cap.x + x, button.cap.y + y, edge ? RED_DK : RED);
    }
    put(button.cap.x + 1, button.cap.y + 2, WARM);                                                     // hard spec on the red button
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
    mesh(toTorch(grip.geo), mat(torchGripTexture(grip.H)), 'torch:grip'),
    mesh(toTorch(cap.geo), mat(torchCapTexture(cap.rows, cap.H)), 'torch:tail-cap'),
    mesh(toTorch(bezel.geo), mat(torchBezelTexture(bezel.rows, bezel.H), 'metal'), 'torch:bezel'),
  );

  // Thumb switch on top, just behind the flare: an oval rubber boot plate and a red push button.
  const swMat = mat(switchTexture());
  const plateGeo = cylUV(new THREE.CylinderGeometry(0.0095, 0.011, 0.006, 8, 1), SWL.plate, SWL.W, SWL.H); plateGeo.scale(1, 1, 1.5);
  const plate = mesh(plateGeo, swMat, 'torch:switch-plate'); plate.position.set(0, 0.0225, -(SWITCH_Z - MID));
  const button = mesh(cylUV(new THREE.CylinderGeometry(0.0062, 0.0085, 0.005, 8, 1), SWL.button, SWL.W, SWL.H), swMat, 'torch:switch');
  button.position.set(0, 0.028, -(SWITCH_Z - MID));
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
    // #257: colour only. Flipping toneMapped rebuilt the lens shader on the first F press (a hitch); untone-mapped,
    // the off lens is painted dark directly (#2a2a40 after the post, about what the tone curve gave it before).
    lensMat.color.set(v ? '#fff2c0' : '#1a1a2a');
  };
  group.userData.setOn(on);
  group.userData.length = LENGTH;
  group.userData.triangles = countTriangles(group);
  return group;
}

// --- the photo camera body ---------------------------------------------------------------------------

const CB = { hx: 0.08, hy: 0.05, hz: 0.035, c: 0.005 };
const PARTS = {   // half extents and chamfer of the small boxes, and where they sit on the body
  grip: [0.011, 0.046, 0.007, 0.003],
  hump: [0.02, 0.011, 0.02, 0.003],
  lug: [0.008, 0.006, 0.01, 0.002],
  strap: [0.0025, 0.03, 0.007, 0.001],
  eyepiece: [0.01, 0.0075, 0.003, 0.002],
};
const HUMP_AT = [-0.015, CB.hy + 0.009, 0.015];
const CW = 128;
const CAM = (() => {
  const pk = packer(CW);
  const L = { body: boxLayout(pk, CB.hx, CB.hy, CB.hz, CB.c) };
  for (const [k, s] of Object.entries(PARTS)) L[k] = boxLayout(pk, ...s);
  L.shutter = cylLayout(pk); L.knob = cylLayout(pk);
  L.H = pk.height();
  return L;
})();
const PLATE = 5;   // texel rows of bare metal top cover down each side of the body, above the leatherette

function cameraTexture() {
  return pixelTexture('l01-camera-body', CW, CAM.H, (g, px, r) => {
    const put = (x, y, c) => px(x, y, texel(c));
    const B = CAM.body;
    paintBox(put, B, LEATHER);
    // The four sides: a metal top cover (lit top row, a dark seam under it), then leatherette in two or
    // three flat bands with dithered seams.
    const side = (rc, bands) => {
      for (let y = 1; y < rc.h - 1; y++) for (let x = 1; x < rc.w - 1; x++) {
        let col;
        if (y === 1) col = TRIM[2];
        else if (y < PLATE - 1) col = TRIM[bandAt(y, [PLATE - 1.5], x, y) ? 1 : 2];
        else if (y === PLATE - 1) col = LEATHER[0];
        else col = LEATHER[bands[bandAt(y, [PLATE + (rc.h - PLATE) * 0.35, PLATE + (rc.h - PLATE) * 0.78], x, y)]];
        put(rc.x + x, rc.y + y, col);
      }
    };
    side(B.pz, [1, 1, 0]); side(B.px, [2, 1, 0]); side(B.nx, [1, 0, 0]); side(B.nz, [1, 1, 0]);
    // Vertical edge bevels: metal at the top cover, worn leather below; the right (+X, toward screen
    // centre) edge of the back catches the light.
    for (const [rc, col, metal] of [[B.pz, B.pz.w - 1, TRIM[3]], [B.pz, 0, TRIM[2]], [B.nz, 0, TRIM[1]], [B.nz, B.nz.w - 1, TRIM[1]]]) {
      for (let y = 1; y < rc.h - 1; y++) put(rc.x + col, rc.y + y, y < PLATE ? metal : col === rc.w - 1 && rc === B.pz ? LEATHER[3] : LEATHER[2]);
    }
    // Top plate: bare metal, two flat bands, the back top bevel a 1-texel warm highlight with nicks.
    const T = B.py;
    for (let y = 1; y < T.h - 1; y++) for (let x = 1; x < T.w - 1; x++) put(T.x + x, T.y + y, TRIM[bandAt(y, [T.h * 0.4], x, y) ? 2 : 1]);
    for (let x = 0; x < T.w; x++) put(T.x + x, T.y + T.h - 1, x < 4 || x > T.w - 6 || (x > 14 && x < 20) ? WARM : TRIM[3]);
    for (let y = 0; y < T.h; y++) { put(T.x + T.w - 1, T.y + y, TRIM[3]); put(T.x, T.y + y, TRIM[2]); }
    for (let x = 0; x < T.w; x++) put(T.x + x, T.y, TRIM[2]);
    put(T.x + T.w - 1, T.y + T.h - 1, HI); put(T.x + T.w - 2, T.y + T.h - 1, HI);
    for (const x of [7, 8, 23, 31]) put(T.x + x, T.y + T.h - 1, TRIM[1]);                             // nicks in the lit bevel
    // Top plate details: film advance lever (right, back), frame counter window, engraved strokes.
    const lv = { x: T.x + 27, y: T.y + 11 };
    for (let dx = 0; dx < 8; dx++) { put(lv.x + dx, lv.y, TRIM[3]); put(lv.x + dx, lv.y + 1, TRIM[0]); }
    put(lv.x + 7, lv.y - 1, TRIM[3]); put(lv.x + 7, lv.y + 2, TRIM[0]); put(lv.x, lv.y, HI);
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 4; dx++) put(T.x + 32 + dx, T.y + 7 + dy, dx === 0 || dy === 0 || dx === 3 || dy === 2 ? TRIM[0] : LEATHER[0]);
    put(T.x + 33, T.y + 8, WARM);                                                                         // frame number
    for (const [dx, dy] of [[0, 0], [1, 0], [3, 0], [5, 0], [6, 0], [0, 1], [2, 1], [3, 1], [5, 1]]) put(T.x + 26 + dx, T.y + 2 + dy, TRIM[0]);
    // Back: film door seam and latch, a film-reminder window (the warm box-end art), a red dot, wear.
    const P = B.pz;
    for (let y = PLATE + 1; y < P.h - 2; y++) put(P.x + 4, P.y + y, LEATHER[0]);                       // door hinge seam
    for (const y of [PLATE + 2, P.h - 5]) { put(P.x + 3, P.y + y, TRIM[1]); put(P.x + 4, P.y + y, TRIM[2]); }   // hinge knuckles
    for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) put(P.x + 35 + x, P.y + 10 + y, y === 0 ? TRIM[3] : x ? TRIM[0] : TRIM[1]);   // latch
    const wx = P.x + 22, wy = P.y + 12;
    for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) {
      const edge = x === 0 || y === 0 || x === 8 || y === 5;
      put(wx + x, wy + y, edge ? (y === 0 ? TRIM[3] : TRIM[1]) : y === 1 ? AMBER[1] : y === 4 ? RED_DK : AMBER[0]);
    }
    put(wx + 2, wy + 2, WARM); put(wx + 3, wy + 2, WARM); put(wx + 5, wy + 3, LEATHER[0]); put(wx + 6, wy + 3, LEATHER[0]);
    put(P.x + 33, P.y + 2, RED); put(P.x + 34, P.y + 2, RED);                                         // the one red accent
    for (const [dx, dy] of [[0, 0], [1, 0], [2, 0], [4, 0], [0, 1], [4, 1], [5, 1], [6, 1]]) put(P.x + 8 + dx, P.y + 2 + dy, TRIM[0]);   // engraved
    scuff(put, r, P.x + 1, P.y + P.h - 4, LEATHER[3], 4, 2);                                           // worn where the thumb sits
    scuff(put, r, P.x + P.w - 4, P.y + P.h - 3, LEATHER[3], 3, 1);
    scuff(put, r, P.x + 1, P.y + PLATE + 1, TRIM[1], 2, 2);                                            // leather peeled at the corner
    scuff(put, r, P.x + 30, P.y + 1, TRIM[3], 2, 1);
    // Right side: strap eyelet; left side: worn corner. Bottom: tripod socket.
    const S = B.px;
    put(S.x + 7, S.y + 2, TRIM[0]); put(S.x + 8, S.y + 2, TRIM[3]); put(S.x + 7, S.y + 3, TRIM[0]);
    scuff(put, r, S.x + 1, S.y + S.h - 3, LEATHER[3], 3, 1);
    scuff(put, r, B.nx.x + B.nx.w - 4, B.nx.y + 6, LEATHER[2], 3, 2);
    const N = B.ny, cx = N.x + 22, cy = N.y + 8;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) put(cx + dx, cy + dy, dx || dy ? TRIM[1] : ANOD[0]);

    // Small parts.
    paintBox(put, CAM.grip, LEATHER);
    paintBox(put, CAM.hump, TRIM, { hi: HI });
    paintBox(put, CAM.lug, TRIM, { hi: HI });
    paintBox(put, CAM.strap, STRAP, { hi: STRAP[3], warm: STRAP[3] });
    paintBox(put, CAM.eyepiece, ANOD, { hi: TRIM[2] });
    // Grip: vertical rib lines down its leather.
    for (const rc of [CAM.grip.nz, CAM.grip.px]) for (let y = 2; y < rc.h - 2; y += 3) for (let x = 1; x < rc.w - 1; x++) put(rc.x + x, rc.y + y, LEATHER[0]);
    // Hump: a dark seam where it meets the body; the front viewfinder window (glass with a glint).
    const Hf = CAM.hump.nz;
    for (let y = 2; y < Hf.h - 1; y++) for (let x = 3; x < Hf.w - 3; x++) put(Hf.x + x, Hf.y + y, y === 2 ? GLASS[0] : GLASS[2]);
    put(Hf.x + 4, Hf.y + 3, GLINT);
    for (const k of ['pz', 'px', 'nx', 'nz']) { const rc = CAM.hump[k]; for (let x = 1; x < rc.w - 1; x++) put(rc.x + x, rc.y + rc.h - 2, TRIM[0]); }
    // Strap: woven, a stitched stripe and a warm stitch every few texels.
    for (const k of ['pz', 'nz', 'px', 'nx']) {
      const rc = CAM.strap[k];
      for (let y = 1; y < rc.h - 1; y++) { if (y % 4 === 1) put(rc.x + Math.floor(rc.w / 2), rc.y + y, AMBER[0]); }
      if (rc.w > 3) for (let y = 1; y < rc.h - 1; y++) put(rc.x + rc.w - 2, rc.y + y, RED_DK);
    }
    // Eyepiece (back of the viewfinder): rubber frame round dark glass with a hard 2-texel glint.
    const E = CAM.eyepiece.pz;
    for (let y = 1; y < E.h - 1; y++) for (let x = 1; x < E.w - 1; x++) put(E.x + x, E.y + y, y === 1 ? GLASS[0] : GLASS[1]);
    put(E.x + 1, E.y + 2, GLASS[2]); put(E.x + 2, E.y + 2, GLINT); put(E.x + 3, E.y + 2, COLD);
    // Shutter button (bright metal) and rewind knob (knurled).
    const sh = CAM.shutter, kn = CAM.knob;
    for (let x = 0; x < 8; x++) {
      put(sh.side.x + x, sh.side.y, TRIM[3]); put(sh.side.x + x, sh.side.y + 1, TRIM[1]);
      put(kn.side.x + x, kn.side.y, x % 2 ? TRIM[3] : TRIM[1]); put(kn.side.x + x, kn.side.y + 1, x % 2 ? TRIM[1] : TRIM[0]);
    }
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const edge = x === 0 || y === 0 || x === 3 || y === 3;
      put(sh.cap.x + x, sh.cap.y + y, edge ? TRIM[2] : TRIM[3]);
      put(kn.cap.x + x, kn.cap.y + y, edge ? TRIM[2] : y === 1 || y === 2 ? (x === 1 ? TRIM[0] : TRIM[1]) : TRIM[1]);
    }
    put(sh.cap.x + 1, sh.cap.y + 2, HI);
  }, { seed: 2311 });
}

// Lens barrel + focus ring + bezel + glass as one lathe, [radius, axial] from the body's front face out.
const CAM_LENS = [
  [0.0335, -0.002], [0.0365, 0.003],     // rear chamfer against the body
  [0.0365, 0.010],                        // barrel
  [0.0380, 0.0115],                       // step up to the focus ring
  [0.0380, 0.024],                        // ridged focus ring
  [0.0365, 0.0255],                       // step down
  [0.0365, 0.028],                        // barrel
  [0.0400, 0.033],                        // step out to the bezel ring
  [0.0400, 0.042],                        // bezel side
  [0.0365, 0.047],                        // front chamfer
  [0.0290, 0.047],                        // bezel face (printed markings)
  [0.0270, 0.043],                        // inner lip
  [0.0000, 0.043],                        // glass
];
const LW = 60;   // texels round the lens (6 per facet)

function cameraLensTexture(rows, H) {
  // Spans: 0 rear chamfer, 1 barrel, 2 step up, 3 focus ring, 4 step down, 5 barrel, 6 step out,
  // 7 bezel side, 8 front chamfer, 9 face, 10 lip, 11 glass (rim to centre).
  return pixelTexture('l01-camera-lens', LW, H, (g, px) => {
    const put = (x, y, c) => px(x, y, texel(c));
    for (let y = 0; y < H; y++) for (let x = 0; x < LW; x++) {
      const s = spanOf(rows, y), lit = litCol(x, LW), mid = midCol(x, LW), b = facetBand(x, y, LW, CUTS);
      let col;
      if (s === 0) col = mid ? LEATHER[1] : LEATHER[0];
      else if (s === 1 || s === 5) col = LEATHER[Math.min(2, b)];
      else if (s === 2 || s === 6) col = lit ? (s === 6 ? HI : TRIM[3]) : mid ? TRIM[2] : TRIM[0];         // bevels catch the light
      else if (s === 3) col = (y - rows[3]) % 2 ? TRIM[Math.max(0, b - 1)] : x % 3 === 0 ? TRIM[0] : TRIM[b];   // concentric rings, ridged
      else if (s === 4) col = mid ? TRIM[1] : TRIM[0];
      else if (s === 7) col = TRIM[y === rows[7] ? b : Math.max(0, b - 1)];
      else if (s === 8) col = lit ? HI : mid ? TRIM[2] : TRIM[0];
      else if (s === 9) col = x % 6 === 0 ? WARM : LEATHER[0];                                             // printed scale ticks
      else if (s === 10) col = ANOD[0];
      else { const k = y - rows[11], n = H - rows[11]; col = k === 0 ? GLASS[0] : k < n * 0.45 ? GLASS[1] : k < n * 0.8 ? GLASS[2] : GLASS[3]; }
      put(x, y, col);
    }
    put(2, rows[8], WARM);                                                                                  // warm glint on the bezel
    const gy = rows[11] + 2;
    put(52, gy, GLINT); put(53, gy, COLD); put(52, gy + 1, COLD); put(22, gy + 3, '#5a5ab0');             // hard spec glints on the glass
  }, { seed: 2312 });
}

/**
 * #486 The photo camera on its own, as a fresh group: the same greybox parts PhotoCamera.buildBody makes
 * (body box, lens cylinder, strap-lug cube) passed through paintCameraBody, so every level shows one camera
 * (Level 2's hand model and the camera the Gouger knocks out of your hand).
 */
export function buildCameraModel() {
  const g = new THREE.Group();
  g.name = 'camera-model';
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.07));
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.07, 10));
  const lug = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02));
  g.add(body, lens, lug);
  return paintCameraBody(g);
}

/**
 * Repaint the photo camera's body group in place: the box becomes a chamfered compact body (metal top
 * cover over leatherette), the lens cylinder a 10-segment barrel with a ridged focus ring, a bezel ring
 * and glass, the red cube a steel strap lug with a woven strap hanging off it. Adds a grip, a viewfinder
 * hump with an eyepiece, a shutter button and a rewind knob. The group's own transform, name and
 * renderOrder 5 are kept. Returns the group.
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
  const box = (L) => chamferBox(...L.size, L, CW, CAM.H);

  // Body: 0.16 x 0.1 x 0.07, 5 mm chamfers all round.
  swap(bodyM, box(CAM.body), camMat);
  bodyM.position.set(0, 0, 0); bodyM.rotation.set(0, 0, 0);

  // Lens: barrel + focus ring + bezel + glass, out of the front face (-Z) at the old lens's x.
  const L = lathe(CAM_LENS); L.geo.rotateX(-Math.PI / 2);
  swap(lensM, L.geo, lookMaterial({ kind: 'metal', color: '#ffffff', map: cameraLensTexture(L.rows, L.H) }));
  lensM.position.set(0.02, 0, -CB.hz); lensM.rotation.set(0, 0, 0); lensM.name = lensM.name || 'camera:lens';

  // Strap lug on the top-left corner (where the red cube was), and a strap hanging off it.
  swap(strapM, box(CAM.lug), camMetal);
  strapM.position.set(-0.07, 0.05, 0); strapM.rotation.set(0, 0, 0);
  const strap = mesh(box(CAM.strap), camMat, 'camera:strap');
  strap.position.set(-0.083, 0.03, 0); strap.rotation.z = -0.25;

  // Extra detail: right-hand grip on the front, viewfinder hump + eyepiece, shutter button, rewind knob.
  const grip = mesh(box(CAM.grip), camMat, 'camera:grip');
  grip.position.set(0.069, 0, -CB.hz - 0.004);
  const hump = mesh(box(CAM.hump), camMetal, 'camera:viewfinder');
  hump.position.set(...HUMP_AT);
  const eye = mesh(box(CAM.eyepiece), camMat, 'camera:eyepiece');
  eye.position.set(HUMP_AT[0], HUMP_AT[1], HUMP_AT[2] + PARTS.hump[2] + PARTS.eyepiece[2]);
  const shutter = mesh(cylUV(new THREE.CylinderGeometry(0.0065, 0.0075, 0.006, 8, 1), CAM.shutter, CW, CAM.H), camMetal, 'camera:shutter');
  shutter.position.set(0.05, CB.hy + 0.003, -0.012);
  const knob = mesh(cylUV(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 8, 1), CAM.knob, CW, CAM.H), camMetal, 'camera:rewind');
  knob.position.set(-0.052, CB.hy + 0.003, 0.012);
  group.add(strap, grip, hump, eye, shutter, knob);

  group.traverse((o) => { o.renderOrder = 5; });
  group.userData.handGearPainted = true;
  group.userData.triangles = countTriangles(group);
  return group;
}
