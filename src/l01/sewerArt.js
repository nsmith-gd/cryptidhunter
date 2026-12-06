import * as THREE from 'three';
import { pixelTexture } from '../art/pixelTex.js';
import { LOOK, lookMaterial } from '../art/look.js';
import { hardMetal } from './hardMetal.js';
import { throughPost } from './tunnelMonsterRim.js';

// Cabbagetown Sewers art, round 1 (#216; look bible v1). Hand-painted pixel textures and set dressing
// for the Level 1 tunnels, built on the look kit (src/art/look.js).
//
// Textures follow the bible's material rules: 3-5 posterised bands from one hue-shifted ramp (shadows
// lean violet, lights lean warm), 4x4 Bayer dither 1-2 texels wide at band edges, no all-over noise,
// blocky 2-6 texel grime patches gathered low and under drips (15-30% cover), 1-2 focal details,
// one-texel painted outlines on material breaks (mortar, cracks), 32 texels per metre.
//
// Dressing is visual only (no colliders, no lights), so it can't change how Level 1 plays: conduit
// pipe runs with brackets and junction boxes along the walls, puddles, and litter with a reason to be
// there (newspaper and tins washed down from the street, rags from a past squatter).

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16;
/** Ramp index for a value 0..1 across n bands, with a Bayer-dithered edge about `edge` of a band wide. */
const band = (v, n, x, y, edge = 0.35) => Math.max(0, Math.min(n - 1, Math.floor(v * n + (bayer(x, y) - 0.5) * edge * 2)));

// Hue-shifted ramps, dark to light (palette anchors from the bible, in-betweens on the same hue path).
// Round 3 (#220): one hue-shifted brick ramp, violet shadow -> dull lit brick (lit S~0.5, V<=0.55), and
// mortar in the night-floor family, darker than any brick (round 2's pale mortar read as blue stripes).
const BRICK = ['#2a1430', '#4a1a28', '#6a2a1a', '#8a3c28'];
const MORTAR = ['#0c0b1e', '#151224', '#1c1828'];
const CONCRETE = ['#141a40', '#2a2a48', '#46445e', '#6a6880', '#8a88a8'];   // ultramarine shadow -> concrete cold
const GRIME = '#1e1424', RUST = '#6a2a1a', RUST_DARK = '#4a0e14', SALT = '#c8a888';

/** Brick wall, 64 x 102 texels: 2 m wide, floor to vault spring (3.2 m), canvas bottom = floor. */
export function sewerBrickTexture() {
  return pixelTexture('sewer-brick-r3', 64, 102, (g, px, r, w, h) => {
    const Y = (fromFloor) => h - 1 - fromFloor;              // texel row measured up from the floor
    // Concrete plinth, 0-0.4 m, with the high-water tide line at 0.3 m.
    for (let fy = 0; fy < 13; fy++) for (let x = 0; x < w; x++) px(x, Y(fy), CONCRETE[band(0.42 + fy * 0.01, 5, x, fy)]);
    for (let x = 0; x < w; x++) { px(x, Y(13), MORTAR[0]); if ((x * 7) % 11 < 6) px(x, Y(10), CONCRETE[1]); }
    // Brick courses above it: 7 x 2 brick faces with a 1-texel mortar outline, half-offset per course.
    for (let course = 0, fy = 14; fy < h; course++, fy += 3) {
      for (let x = 0; x < w; x++) px(x, Y(fy), MORTAR[1]);
      const off = course % 2 ? 4 : 0;
      for (let bx = -8 + off; bx < w; bx += 8) {
        const v = 0.38 + r() * 0.3 + (fy > 70 ? -0.08 : 0);   // mostly the two middle bands; the lip catches the top band
        for (let dy = 1; dy <= 2 && fy + dy < h; dy++) for (let dx = 0; dx < 7; dx++) {
          const x = bx + dx; if (x < 0 || x >= w) continue;
          px(x, Y(fy + dy), BRICK[band(v + (dy === 2 && dx < 3 ? 0.18 : 0), 4, x, fy + dy)]);   // lit top-left lip
        }
        px(((bx + 7) % w + w) % w, Y(fy + 1), MORTAR[0]); px(((bx + 7) % w + w) % w, Y(fy + 2), MORTAR[0]);
      }
    }
    // Grime: blocky 2-6 texel patches, gathered low (most below 1.2 m), about a fifth of the wall.
    for (let i = 0; i < 70; i++) {
      const fy0 = Math.floor(Math.pow(r(), 2.2) * 80), x0 = Math.floor(r() * w), bw = 2 + Math.floor(r() * 5), bh = 2 + Math.floor(r() * 4);
      for (let dy = 0; dy < bh; dy++) for (let dx = 0; dx < bw; dx++) if (r() < 0.8) px((x0 + dx) % w, Y(Math.min(h - 1, fy0 + dy)), GRIME);
    }
    // Salt bloom along the tide line (efflorescence), sparse.
    for (let x = 0; x < w; x++) if (r() < 0.22) px(x, Y(14 + Math.floor(r() * 3)), SALT);
    // Focal detail: a rust streak running down from a bracket bolt high on the wall.
    const sx = 41;
    px(sx, Y(84), '#8a88a8'); px(sx + 1, Y(84), '#8a88a8');
    for (let fy = 83; fy > 30; fy--) { px(sx, Y(fy), fy > 60 ? RUST : RUST_DARK); if (r() < 0.5) px(sx + 1, Y(fy), RUST); if (r() < 0.15) px(sx - 1, Y(fy), RUST_DARK); }
  }, { seed: 216 });
}

/** Floor, 64 x 64 texels (2 m, 32 texels/m; round 2, #218): cast concrete in 1 m slabs, each joint a
 *  1-texel dark break with a 1-texel lit lip; flat posterised slab values (no all-over noise), aggregate
 *  in small clusters, two cracks, grime gathered along the joints, wet patches with hard glints. */
export function sewerFloorTexture() {
  return pixelTexture('sewer-floor-r2', 64, 64, (g, px, r, w, h) => {
    const slab = [[0, 0], [1, 0], [0, 1], [1, 1]].map(() => 0.48 + r() * 0.16);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = slab[(x >> 5) + (y >> 5) * 2] + ((x & 31) < 2 || (y & 31) < 2 ? 0.08 : 0);   // edges of each slab worn paler
      px(x, y, CONCRETE[band(v, 5, x, y, 0.2)]);
    }
    for (let i = 0; i < 64; i++) { px(i, 0, CONCRETE[0]); px(0, i, CONCRETE[0]); px(i, 32, CONCRETE[0]); px(32, i, CONCRETE[0]); px(i, 1, CONCRETE[4]); px(1, i, CONCRETE[4]); px(i, 33, CONCRETE[4]); px(33, i, CONCRETE[4]); }
    for (let i = 0; i < 40; i++) {                               // aggregate: 2-3 texel clusters
      const x0 = Math.floor(r() * w), y0 = Math.floor(r() * h), c = r() < 0.5 ? CONCRETE[1] : CONCRETE[4];
      px(x0, y0, c); px(x0 + 1, y0, c); if (r() < 0.5) px(x0, y0 + 1, c);
    }
    for (let i = 0; i < 2; i++) {                                // cracks: one-texel break with a lit lip
      let x = 4 + Math.floor(r() * 56), y = 4 + Math.floor(r() * 24);
      for (let k = 0; k < 22; k++) { px(x, y, CONCRETE[0]); px(x + 1, y, CONCRETE[3]); x += Math.round(r() * 2 - 1); y += 1; }
    }
    for (let i = 0; i < 30; i++) {                               // grime gathered along the joints
      const along = Math.floor(r() * w), side = r() < 0.5, j = r() < 0.5 ? 2 : 34, bw = 2 + Math.floor(r() * 4), bh = 2 + Math.floor(r() * 2);
      for (let dy = 0; dy < bh; dy++) for (let dx = 0; dx < bw; dx++) if (r() < 0.8) px(side ? along + dx : j + dx, side ? j + dy : along + dy, GRIME);
    }
    for (let i = 0; i < 3; i++) {                                // wet patches: darker, hard glints
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h), rx = 3 + Math.floor(r() * 4), ry = 2 + Math.floor(r() * 2);
      for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x * x) / (rx * rx) + (y * y) / (ry * ry) < 1) px(cx + x, cy + y, CONCRETE[1]);
      px(cx - 1, cy - 1, '#8090d0'); px(cx, cy - 1, '#8090d0'); px(cx + 2, cy, '#d8e4ff');
    }
  }, { seed: 2181 });
}

/** The heron mural, 192 x 96 texels over its 6 x 3 m wall (32 texels/m; round 2, #218). A faded
 *  public-works heron standing in reeds over a painted river, in flat posterised poster colours held to
 *  mid values (the caged bulb above it must not blow it out), with a painted border, flaking paint
 *  (seeded, blocky) and a tag sprayed over one corner. Alpha-cut where the paint has flaked off. */
export function sewerMuralTexture() {
  // #270 (critic r7: the mural read as a ~25 px-texel cream/olive blob): painted natively at 64 texels/m,
  // 384 x 192 for 6 x 3 m, no 2 x 2 under-painting. Shapes are evaluated per texel at full density, so the
  // heron's outline, its feathers and the reeds are crisp. A flat poster: a dark ground (night river under a
  // deep sky) so the pale heron is the one focal shape, held to #8e8882 at most; 1-texel ink outlines;
  // grime and flaking gathered low and in drips (alpha-cut).
  return pixelTexture('sewer-mural-r8', 384, 192, (g, px, r, W, H) => {
    g.clearRect(0, 0, W, H);
    const sky = ['#22243a', '#2c2e46', '#363852'], water = ['#16203a', '#1e2a46', '#2a3a58'], reed = ['#26301e', '#3a4626', '#566030'];
    const body = ['#302c3a', '#4a4652', '#625e66', '#767072'], ochre = ['#8a6010', '#c89a20'], ink = '#141226', moon = '#c8a888';
    const horizon = 128;
    // Ground: three flat sky bands, a pale painted moon, the river in bands with painted ripple strokes.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (y < horizon) px(x, y, sky[band(1 - y / horizon, 3, x, y, 0.25)]);
      else px(x, y, water[band(1 - (y - horizon) / (H - horizon), 3, x, y, 0.25)]);
    }
    for (let y = 0; y < horizon; y++) for (let x = 0; x < W; x++) { const d = Math.hypot(x - 300, y - 40); if (d < 16) px(x, y, d < 14 ? moon : body[2]); }
    for (let y = horizon + 6; y < H - 6; y += 7) for (let x = 8; x < W - 8; x++) if (((x + y * 5) % 37) < 12) { px(x, y, water[2]); if (Math.hypot(x - 300, y - horizon - 20) < 30 && (x % 3)) px(x, y, body[1]); }   // ripples, the moon's path
    // Reeds, two depths: crisp 1-2 texel stalks, a few with ochre seed heads.
    for (let i = 0; i < 70; i++) {
      const x = 10 + Math.floor(r() * (W - 20)), top = 70 + Math.floor(r() * 56), c = reed[i < 30 ? 0 : 1 + Math.floor(r() * 2)], lean = (r() - 0.5) * 0.15;
      for (let y = top; y < horizon + 30; y++) { const xx = Math.round(x + (y - top) * lean); px(xx, y, c); if (i >= 30) px(xx + 1, y, reed[0]); }
      if (r() < 0.5) for (let y = top - 8; y < top; y++) { px(x, y, ochre[0]); px(x + 1, y, y < top - 6 ? ochre[0] : ochre[1]); }
    }
    // The heron: body, S-neck, head and bill, legs, at full density with a 1-texel ink outline.
    const cx = 184, cy = 88;
    const inBody = (x, y) => ((x - cx) / 44) ** 2 + ((y - cy) / 24) ** 2 < 1 && !(y > cy + 8 && x < cx - 24);
    const neck = (t) => [cx + 28 + Math.sin(t * Math.PI) * 16, cy - 12 - t * 52];
    const inNeck = (x, y) => { for (let t = 0; t <= 1; t += 0.02) { const [nx, ny] = neck(t); if ((x - nx) ** 2 + (y - ny) ** 2 < 36 - t * 14) return true; } return false; };
    const inHead = (x, y) => ((x - (cx + 32)) / 11) ** 2 + ((y - (cy - 68)) / 7) ** 2 < 1;
    const inTail = (x, y) => y > cy - 6 && y < cy + 20 && x < cx - 30 && x > cx - 72 && (y - cy) > (cx - 30 - x) * 0.25 - 6 && (y - cy) < (cx - 30 - x) * 0.55;
    const heron = (x, y) => inBody(x, y) || inNeck(x, y) || inHead(x, y) || inTail(x, y);
    for (const lx of [cx - 8, cx + 8]) for (let y = cy + 20; y < horizon + 24; y++) { px(lx, y, ink); px(lx + 1, y, ochre[0]); px(lx + 2, y, ochre[1]); px(lx + 3, y, ink); }   // legs into the water
    for (let y = 0; y < horizon + 10; y++) for (let x = 90; x < 260; x++) {
      if (!heron(x, y)) continue;
      // Value: lit from upper right (the bulb), three bands, dithered only at the band edges.
      const v = 0.62 - (y - cy) / 60 + (x - cx) / 160 - (inTail(x, y) && !inBody(x, y) ? 0.25 : 0);
      px(x, y, body[band(Math.max(0, Math.min(0.99, v)), 4, x, y, 0.3)]);
    }
    for (let y = 1; y < horizon + 10; y++) for (let x = 90; x < 260; x++) if (!heron(x, y) && (heron(x + 1, y) || heron(x - 1, y) || heron(x, y + 1) || heron(x, y - 1))) px(x, y, ink);
    // Feathers: crisp strokes down the wing in the shadow band, a lit edge along the back.
    for (let row = 0; row < 4; row++) for (let k = 0; k < 7; k++) {
      const fx = cx - 30 + k * 9 + row * 3, fy = cy - 10 + row * 7;
      for (let j = 0; j < 6; j++) if (inBody(fx + j * 0.4, fy + j) ) px(Math.round(fx + j * 0.4), fy + j, j === 0 ? body[3] : body[1]);
    }
    for (let y = 1; y < horizon; y++) for (let x = 90; x < 260; x++) if (heron(x, y) && !heron(x, y - 1) && !inTail(x, y)) { px(x, y + 1, body[3]); }
    for (let k = 0; k < 34; k++) { const y = cy - 70 + Math.round(k * 0.12); px(cx + 42 + k, y, ochre[1]); px(cx + 42 + k, y + 1, ochre[0]); px(cx + 42 + k, y + 2, ink); }   // bill
    px(cx + 35, cy - 70, ink); px(cx + 36, cy - 70, ink); px(cx + 35, cy - 71, '#e0dcd0');   // eye
    for (let k = 0; k < 14; k++) { px(cx + 26 - k, cy - 72 - Math.round(k * 0.3), ink); px(cx + 26 - k, cy - 71 - Math.round(k * 0.3), body[0]); }   // the crest plume
    // Lettering under the painting: CABBAGETOWN in the 5x7 sign font at 2 texels per font pixel, ochre.
    const word = 'CABBAGETOWN', ox = Math.floor((W - word.length * 12 * 2 / 2) / 2), oy = H - 24;
    [...word].forEach((ch, i) => { const f = FONT_MURAL[ch]; if (!f) return; for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < 5; gx++) if (f[gy * 5 + gx] === '1') for (let k = 0; k < 4; k++) px(ox + i * 12 + gx * 2 + (k & 1), oy + gy * 2 + (k >> 1), ochre[gy < 3 ? 1 : 0]); });
    // Painted border, 2 texels: ochre over ink.
    for (let x = 4; x < W - 4; x++) { px(x, 4, ink); px(x, 5, ochre[0]); px(x, H - 6, ochre[0]); px(x, H - 5, ink); }
    for (let y = 4; y < H - 4; y++) { px(4, y, ink); px(5, y, ochre[0]); px(W - 6, y, ochre[0]); px(W - 5, y, ink); }
    // A tag sprayed over the lower right corner: a 2-texel red stroke with a dark drop shadow.
    for (let k = 0; k < 52; k++) { const x = 300 + k, y = 156 + Math.round(Math.sin(k * 0.3) * 8); px(x + 1, y + 1, ink); px(x, y, '#7a2018'); px(x, y + 1, '#7a2018'); }
    // Damp: bare-wall drips (alpha-cut) from a few points, and a ragged grime band along the bottom, in 2-texel blocks.
    const d = g.getImageData(0, 0, W, H), at = (x, y) => (y * W + x) * 4;
    const bare = (x, y) => { for (let k = 0; k < 4; k++) { const X = x + (k & 1), Y = y + (k >> 1); if (X >= 0 && X < W && Y >= 0 && Y < H) d.data[at(X, Y) + 3] = 0; } };
    const dirt = (x, y) => { for (let k = 0; k < 4; k++) { const X = x + (k & 1), Y = y + (k >> 1); if (X >= 0 && X < W && Y >= 0 && Y < H && d.data[at(X, Y) + 3]) { const i = at(X, Y); d.data[i] = 0x24; d.data[i + 1] = 0x1c; d.data[i + 2] = 0x1a; } } };
    for (let i = 0; i < 12; i++) {
      const x = 12 + Math.floor(r() * (W - 24)) & ~1, y0 = 40 + Math.floor(r() * 80) & ~1;
      for (let y = y0; y < H; y += 2) { bare(x, y); if (y > y0 + 8) bare(x + 2, y); if (y > y0 + 20 && r() < 0.5) dirt(x + 4, y); }
    }
    for (let x = 0; x < W; x += 2) { const top = H - 14 - (Math.floor(r() * 8) * 2); for (let y = top; y < H; y += 2) { if (y > top + 8 && r() < 0.6) bare(x, y); else dirt(x, y); } }
    g.putImageData(d, 0, 0);
  }, { seed: 2182, alpha: true });
}
const FONT_MURAL = {
  C: '01111100001000010000100001000001111', A: '01110100011000111111100011000110001', B: '11110100011000111110100011000111110',
  G: '01111100001000010111100011000101111', E: '11111100001000011110100001000011111', T: '11111001000010000100001000010000100',
  O: '01110100011000110001100011000101110', W: '10001100011000110101101011101110001', N: '10001110011010110011100011000110001',
};

/** Vault (ceiling), 64 x 64 texels: darker concrete, soot, rust drip stains. */
export function sewerVaultTexture() {
  return pixelTexture('sewer-vault-r3', 64, 64, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, CONCRETE[band(0.18 + 0.08 * Math.sin(x * 0.2), 4, x, y, 0.25)]);   // #220: the vault sits in shadow (#141a40-#2a2a48), so lamp rings on it stay low
    for (let i = 0; i < 5; i++) {                                // rust stains around old fixings
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h);
      for (let y = -2; y <= 2; y++) for (let x = -3; x <= 3; x++) if (r() < 0.7 && x * x + y * y < 8) px(cx + x, cy + y, r() < 0.5 ? RUST : RUST_DARK);
    }
    for (let i = 0; i < 30; i++) { const x0 = Math.floor(r() * w), y0 = Math.floor(r() * h); for (let d = 0; d < 4; d++) px(x0 + d, y0, GRIME); }
  }, { seed: 218 });
}

/** Conduit, 16 x 16: dark painted metal round the 8 facets (2 texels each) with a 1-texel highlight on
 *  the top facet's edge and a rust run along the underside. Pipe UV u runs round the pipe. */
function pipeTexture() {
  return pixelTexture('sewer-pipe-r2', 16, 16, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, x % 2 ? '#3a3a50' : '#4a4860');
    for (let y = 0; y < h; y++) { px(4, y, '#8090d0'); px(12, y, '#2a1c26'); if (r() < 0.4) px(11, y, RUST); }   // #244: the bevel highlight is cold fill
  }, { seed: 2183 });
}

/**
 * Set dressing along the tunnels. walls: [{ a: [x, z], b: [x, z], n: [nx, 0, nz] }] wall segments
 * (each one cell wide) from the map builder; floors: [{ x, z, y, kind }] floor cell centres.
 * rand: seeded () => [0, 1). Returns the group (visual only).
 */
export function dressSewers(root, { walls, floors, rand, cell = 4, ceiling = 3.2 }) {
  const group = new THREE.Group(); group.name = 'sewer-dressing';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  const P = LOOK.palette;
  // Conduit: a 14 cm pipe along most walls at 2.55 m, brackets at each end, a junction box now and then.
  const pipeGeo = new THREE.CylinderGeometry(0.07, 0.07, cell, 10); pipeGeo.rotateZ(Math.PI / 2);
  const pipes = [], brackets = [], boxes = [];
  for (const wseg of walls) {
    if (rand() > 0.7) continue;
    const [ax, az] = wseg.a, [bx, bz] = wseg.b, n = wseg.n;
    const mx = (ax + bx) / 2 + n[0] * 0.13, mz = (az + bz) / 2 + n[2] * 0.13;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-(bz - az), bx - ax));
    pipes.push(m4.compose(v.set(mx, 2.55, mz), q, s).clone());
    brackets.push(m4.compose(v.set(ax + n[0] * 0.07 + (bx - ax) * 0.05, 2.55, az + n[2] * 0.07 + (bz - az) * 0.05), q, s).clone());
    // #330 a small coupling box on the pipe itself, not a panel at hand height (that read as a breaker you could throw)
    if (rand() < 0.18) boxes.push(m4.compose(v.set(mx, 2.55, mz), q, s).clone());
  }
  const inst = (geo, mat, list, name) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length); im.name = name;
    list.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; group.add(im);
  };
  // Round 2 (#218): the 8-sided conduit carries a 1-texel highlight along its top facet; thick brackets
  // with a bevelled flange ring where they clamp the pipe.
  const pipeMat = hardMetal(lookMaterial({ kind: 'metal', color: '#ffffff', map: pipeTexture() }));   // #236: hard spec line, banded diffuse pipeMat.map.repeat.set(1, 1);
  inst(pipeGeo, pipeMat, pipes, 'sewer:conduit');
  inst(new THREE.BoxGeometry(0.1, 0.32, 0.24, 1, 1, 1), lookMaterial({ kind: 'metal', color: P.brickRust.hex }), brackets, 'sewer:bracket');
  const flangeGeo = new THREE.TorusGeometry(0.085, 0.022, 4, 8); flangeGeo.rotateY(Math.PI / 2);
  inst(flangeGeo, lookMaterial({ kind: 'metal', color: '#6a6880' }), brackets, 'sewer:flange');
  // Chamfers (#218): a 2 cm 45-degree bevel where every wall meets the floor and the vault, painted as a
  // 1-texel highlight line (a lit chamfer catches the light the flat faces either side don't).
  const chamferGeo = new THREE.BoxGeometry(cell, 0.028, 0.028); chamferGeo.rotateX(Math.PI / 4);
  const low = [], high = [];
  for (const wseg of walls) {
    const [ax, az] = wseg.a, [bx, bz] = wseg.b;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-(bz - az), bx - ax));
    low.push(m4.compose(v.set((ax + bx) / 2, 0, (az + bz) / 2), q, s).clone());
    high.push(m4.compose(v.set((ax + bx) / 2, ceiling, (az + bz) / 2), q, s).clone());
  }
  inst(chamferGeo, lookMaterial({ color: P.concreteCold.hex }), low, 'sewer:chamfer-floor');
  // (#220: the vault-side strip is replaced by round 3's 0.6 m brick haunch, sewerDressR3.js.)
  inst(new THREE.BoxGeometry(0.2, 0.2, 0.2), lookMaterial({ kind: 'metal', color: '#6a6880' }), boxes, 'sewer:junction-box');
  // Puddles on dry floor cells, and litter washed down from the street.
  const puddles = [], papers = [], tins = [], rags = [];
  for (const f of floors) {
    if (f.kind !== 1) continue;
    if (rand() < 0.22) puddles.push(m4.compose(v.set(f.x + (rand() - 0.5) * 2.4, f.y + 0.006, f.z + (rand() - 0.5) * 2.4), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 3), s.set(0.6 + rand() * 0.9, 1, 0.4 + rand() * 0.6)).clone());
    if (rand() < 0.12) papers.push(m4.compose(v.set(f.x + (rand() - 0.5) * 3, f.y + 0.01, f.z + (rand() - 0.5) * 3), q.setFromEuler(new THREE.Euler(0, rand() * 6, 0)), s.set(1, 1, 1)).clone());
    if (rand() < 0.08) tins.push(m4.compose(v.set(f.x + (rand() - 0.5) * 3, f.y + 0.04, f.z + (rand() - 0.5) * 3), q.setFromEuler(new THREE.Euler(Math.PI / 2, rand() * 6, 0)), s.set(1, 1, 1)).clone());
    if (rand() < 0.05) rags.push(m4.compose(v.set(f.x + (rand() - 0.5) * 3, f.y + 0.03, f.z + (rand() - 0.5) * 3), q.setFromEuler(new THREE.Euler(0, rand() * 6, 0)), s.set(1, 1, 1)).clone());
  }
  s.set(1, 1, 1);
  const puddleGeo = new THREE.CircleGeometry(1, 10); puddleGeo.rotateX(-Math.PI / 2);
  inst(puddleGeo, new THREE.MeshStandardMaterial({ color: P.ultramarineShadow.hex, roughness: 0.4, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), puddles, 'sewer:puddle');
  inst(new THREE.BoxGeometry(0.42, 0.015, 0.3), lookMaterial({ color: P.beigePainted.hex }), papers, 'sewer:newspaper');
  inst(new THREE.CylinderGeometry(0.035, 0.035, 0.11, 8), lookMaterial({ kind: 'metal', color: P.signalRed.hex }), tins, 'sewer:tin');
  inst(new THREE.BoxGeometry(0.5, 0.05, 0.35), lookMaterial({ color: '#3a3040' }), rags, 'sewer:rag');
  root.add(group);
  return group;
}

/**
 * Round 2 (#218): warm against cold in every beat. The pump room is the template: a sodium work lamp's
 * ringed pool inside cold violet ambient. Adds a caged sodium lamp over the flooded culvert and by the
 * exit ladder, and a cold shaft from a street vent into the junction beside the mural. Each spot has
 * penumbra 1 so the banded falloff (art/bandedLights.js) lays its pool in even rings; that also keeps
 * its hard inner cone under lightPools.js's minimum radius, so these make no gameplay pool (fear and
 * the creature's lure play exactly as before; check-t185 lists the pools).
 */
export function addSewerLightsR2(scene, { cellToWorld, ceiling = 3.2 }) {
  const root = new THREE.Group(); root.name = 'sewer:lights-r2';
  const P = LOOK.palette;
  const lamp = (name, c, { color, intensity, distance = 9, angleDeg = 38, height = ceiling - 0.12, shade = true, offset = [0, 0] }) => {
    const w = cellToWorld(c), x = w.x + offset[0], z = w.z + offset[1];
    const l = new THREE.SpotLight(color, intensity, distance, THREE.MathUtils.degToRad(angleDeg), 1, 2);
    l.position.set(x, height, z); l.target.position.set(x, 0, z); l.name = name; l.castShadow = false;
    root.add(l, l.target);
    if (shade) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ color: P.warmHot.hex, toneMapped: false })); bulb.position.set(x, height - 0.04, z);
      const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.2, 0.14, 8, 1, true), lookMaterial({ kind: 'metal', color: '#3a3a48' })); hood.material.side = THREE.DoubleSide; hood.position.set(x, height + 0.02, z);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, ceiling - height, 6), lookMaterial({ kind: 'metal', color: '#3a3a48' })); rod.position.set(x, (ceiling + height) / 2, z);
      root.add(bulb, hood, rod);
    } else {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.9), lookMaterial({ kind: 'metal', color: '#2a2a40' })); vent.position.set(x, ceiling - 0.01, z);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshBasicMaterial({ color: P.fluorescentWhite.hex, toneMapped: false })); glow.rotation.x = Math.PI / 2; glow.position.set(x, ceiling - 0.035, z);
      root.add(vent, glow);
    }
    return l;
  };
  const lights = {
    culvert: lamp('sewer:culvert-sodium', { x: 21, y: 36 }, { color: P.practicalWarm.hex, intensity: 34, distance: 8 }),
    exit: lamp('sewer:exit-sodium', { x: 58, y: 43.3 }, { color: P.practicalWarm.hex, intensity: 30, distance: 8, offset: [0.55, 0] }),   // #270: over the ladder, so it stands dark against the pool
    junction: lamp('sewer:junction-vent', { x: 34.2, y: 10 }, { color: P.coldFill.hex, intensity: 12, distance: 10, angleDeg: 22, height: ceiling - 0.03, shade: false }),
  };
  // #236 (critic): the culvert's walls fell to #1a1030, one value plane. A cold edge light low over the water
  // at the near end rakes both walls' stone and brick, so the culvert reads near cold walls -> the sodium pool
  // -> the haze beyond. Look only like the lamps above (main makes every light here look-only).
  {
    const w = cellToWorld({ x: 19.6, y: 36 });
    const edge = new THREE.PointLight('#c8d4d8', 1.2, 6, 1.6); edge.name = 'sewer:culvert-edge';
    edge.position.set(w.x, 1.9, w.z); root.add(edge); lights.culvertEdge = edge;
  }
  scene.add(root);
  return lights;
}

// ---- dressing in the lit pools (round 2, #218) ------------------------------------------------------
// The critic's ask: dense, readable detail where the light falls. Every prop is painted at 64 texels/m
// (twice the walls), so it holds up in the pools where the player stops and looks. Visual only.

/** Wooden crate, 32 x 32 for a 0.5 m face: planks with 1-texel gaps, a lit top edge, a stencil mark. */
function crateTexture() {
  return pixelTexture('sewer-crate-r2', 32, 32, (g, px, r, w, h) => {
    const wood = ['#3a2a1a', '#6a4a28', '#8a6a42', '#a07a48'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, wood[band(0.45 + ((y >> 3) % 2) * 0.15 + Math.sin(x * 0.7 + (y >> 3)) * 0.05, 4, x, y, 0.2)]);
    for (let x = 0; x < w; x++) for (const y of [7, 15, 23]) { px(x, y, wood[0]); px(x, y + 1, wood[3]); }
    for (let y = 0; y < h; y++) { px(0, y, wood[0]); px(1, y, wood[3]); px(30, y, wood[1]); px(31, y, wood[0]); }
    for (let x = 0; x < w; x++) { px(x, 0, wood[3]); px(x, 31, wood[0]); }
    for (let k = 0; k < 8; k++) { px(11 + k, 12, '#2a1c26'); px(11 + k, 19, '#2a1c26'); }   // stencil bars
    for (let i = 0; i < 6; i++) { const x0 = Math.floor(r() * 28), y0 = 22 + Math.floor(r() * 8); for (let k = 0; k < 3; k++) px(x0 + k, y0, GRIME); }
  }, { seed: 2184 });
}
/** Brick rubble, 16 x 8 for a 0.25 x 0.125 m chunk face: a broken brick with a lit edge. */
function rubbleTexture() {
  return pixelTexture('sewer-rubble-r2', 16, 8, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, BRICK[band(0.45 + r() * 0.2, 4, x, y)]);
    for (let x = 0; x < w; x++) { px(x, 0, BRICK[3]); px(x, 7, BRICK[0]); }
    for (let y = 0; y < h; y++) { px(15, y, MORTAR[1]); }
  }, { seed: 2185 });
}
/** Paint tin, 32 x 12 round a 0.16 m tin: label band, rim highlight, drips. */
function tinTexture() {
  return pixelTexture('sewer-tin-r2', 32, 12, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, y < 2 || y > 9 ? '#8a88a8' : '#7a2018');
    for (let x = 0; x < w; x++) { px(x, 0, '#d8e4ff'); if (x % 9 < 4) px(x, 5, '#c8a888'); }
    for (let i = 0; i < 4; i++) { const x = Math.floor(r() * w); for (let y = 2; y < 2 + Math.floor(r() * 6); y++) px(x, y, '#e0dcd0'); }
  }, { seed: 2186 });
}
/** Cardboard sheet, 38 x 26 for 0.6 x 0.4 m: flattened box, fold lines, a printed logo, wet corner. */
function cardboardTexture() {
  return pixelTexture('sewer-card-r2', 38, 26, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, ['#6a4a28', '#8a6a42', '#a08068'][band(0.5 + Math.sin(x * 1.6) * 0.06, 3, x, y, 0.3)]);
    for (let y = 0; y < h; y++) { px(12, y, '#3a2a1a'); px(13, y, '#a08068'); }
    for (let k = 0; k < 6; k++) for (let j = 0; j < 4; j++) px(20 + k, 8 + j, k % 2 ? '#7a2018' : '#4a0e14');
    for (let y = 18; y < 26; y++) for (let x = 0; x < 10 - (y - 18); x++) px(x, y, '#3a2a1a');
  }, { seed: 2187 });
}

/**
 * Scatter readable props inside the floor pools of the level's lights.
 * pools: [{ name, x, z, r }] (lightPools.js). isFloor(x, z): true where a prop may stand (an open, dry
 * cell, clear of its walls). rand: seeded () => [0, 1). floorAt(x, z): floor height.
 */
export function dressLitPools(scene, { pools, isFloor, rand, floorAt = () => 0 }) {
  const group = new THREE.Group(); group.name = 'sewer:pool-dressing';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
  const kinds = {
    crate: { geo: new THREE.BoxGeometry(0.5, 0.5, 0.5), mat: lookMaterial({ color: '#ffffff', map: crateTexture() }), y: 0.25, w: 3 },
    rubble: { geo: new THREE.BoxGeometry(0.25, 0.07, 0.125), mat: lookMaterial({ color: '#ffffff', map: rubbleTexture() }), y: 0.035, w: 6, tilt: 0.3 },
    tin: { geo: new THREE.CylinderGeometry(0.08, 0.08, 0.18, 8), mat: lookMaterial({ kind: 'metal', color: '#ffffff', map: tinTexture() }), y: 0.09, w: 3 },
    card: { geo: new THREE.BoxGeometry(0.6, 0.01, 0.4), mat: lookMaterial({ color: '#ffffff', map: cardboardTexture() }), y: 0.006, w: 2 },
  };
  const list = Object.fromEntries(Object.keys(kinds).map((k) => [k, []]));
  const pick = () => { let t = rand() * 14; for (const [k, d] of Object.entries(kinds)) { if ((t -= d.w) < 0) return k; } return 'rubble'; };
  for (const p of pools) {
    if (!(p.r > 0.8)) continue;
    const n = Math.min(14, Math.max(5, Math.round(p.r * 3)));
    for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) {
      const a = rand() * Math.PI * 2, d = p.r * (0.35 + rand() * 0.6), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      if (!isFloor(x, z)) continue;
      const k = pick(), kd = kinds[k];
      e.set(kd.tilt ? (rand() - 0.5) * kd.tilt : 0, rand() * Math.PI * 2, kd.tilt ? (rand() - 0.5) * kd.tilt : 0);
      list[k].push(m4.compose(v.set(x, floorAt(x, z) + kd.y, z), q.setFromEuler(e), sc).clone());
      if (k === 'rubble') for (let j = 0; j < 2; j++) {   // rubble comes in little heaps
        e.set((rand() - 0.5) * 0.4, rand() * 6, (rand() - 0.5) * 0.4);
        list.rubble.push(m4.compose(v.set(x + (rand() - 0.5) * 0.4, floorAt(x, z) + 0.035 + j * 0.05, z + (rand() - 0.5) * 0.4), q.setFromEuler(e), sc).clone());
      }
      i++;
    }
  }
  for (const [k, ms] of Object.entries(list)) {
    if (!ms.length) continue;
    const im = new THREE.InstancedMesh(kinds[k].geo, kinds[k].mat, ms.length); im.name = `sewer:pool-${k}`;
    ms.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; im.receiveShadow = true;
    group.add(im);
  }
  scene.add(group);
  return group;
}

/** A cold rim on a creature (#218): a fresnel edge term added to its lit materials' emission, so its
 *  outline reads against a dark ground in any beat. Not a light: nothing else in the scene changes. */
export function addRimLight(model, { color = LOOK.palette.coldFill.hex, strength = 0.35, power = 2.5 } = {}) {
  const rim = new THREE.Color(color).multiplyScalar(strength);
  model.traverse((o) => {
    const mats = o.isMesh ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) {
      // #248: skip materials that carry their own rim (the Tunnel Monster's warm rim and cold fill,
      // tunnelMonsterRim.js): this pass used to replace that shader in game, leaving a flat-facet cold fresnel
      // that broke into slivers over the body and no warm rim or cold fill at all.
      if (!m?.isMeshStandardMaterial || m.userData.rim || m.userData.ownRim) continue;
      m.userData.rim = true;
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uRim = { value: rim };
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  totalEmissiveRadiance += uRim * pow( 1.0 - saturate( dot( normalize( normal ), normalize( vViewPosition ) ) ), ${power.toFixed(2)} );`);
      };
      m.customProgramCacheKey = () => 'rim';
      m.needsUpdate = true;
    }
  });
}

// #276 (critic r8: the heron was a featureless cream oval in a big stair-stepped olive halo that read as a
// glowing blob): the mural is painted in its lit state and drawn unlit, so the light on it is exactly the one
// the critic asked for. The bulb's narrow cone lands as a 3-4 ring ellipse (#8a6010 -> #c89a20 -> #f0b040)
// round the heron; outside it the paint falls to the dark wall (#2a1a3a / #3a2a1a), no halo. The heron is in
// value bands (#5a4a3a / #8a7458 / #b09870, never above #c8a888) with 1-texel #3a2814 feather lines and an
// ink outline; the CABBAGETOWN panel sits inside the outer ring. Each texel is painted as the colour it must
// land on screen, run backwards through the look post (exposure, ACES), so the material is basic and untoned.
const hexRGB = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const rgbHex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const encodeCache = new Map();
function encode(hex) {
  let e = encodeCache.get(hex); if (e) return e;
  const enc = (l) => (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055) * 255;
  e = rgbHex(throughPost(hex).map(enc)); encodeCache.set(hex, e); return e;
}
export function sewerMuralTextureR9() {
  return pixelTexture('sewer-mural-r12', 384, 192, (g, px, r, W, H) => {
    const out = new Array(W * H).fill(null), put = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) out[y * W + x] = c; };
    const wall = ['#1e1630', '#2a1a3a', '#3a2a1a'], sky = ['#1a1838', '#22203e', '#2a2440'], water = ['#141a40', '#1a2048', '#22284e'];
    const reed = ['#1e2418', '#2a3220', '#3a4226'], herB = ['#6a5028', '#a08048', '#c8a868'], herHi = '#c8a868', feather = '#3a2814', ink = '#141226', ochre = ['#8a6010', '#c89a20'];
    const horizon = 128, cx = 184, cy = 88;
    // The painting's ground: sky bands, river bands, ripple strokes; a dull moon.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, y < horizon ? sky[band(1 - y / horizon, 3, x, y, 0.25)] : water[band(1 - (y - horizon) / (H - horizon), 3, x, y, 0.25)]);
    for (let y = 0; y < horizon; y++) for (let x = 0; x < W; x++) { const d = Math.hypot(x - 312, y - 36); if (d < 13) put(x, y, d < 11 ? '#5a5ab0' : sky[2]); }
    for (let y = horizon + 6; y < H - 6; y += 7) for (let x = 8; x < W - 8; x++) if (((x + y * 5) % 37) < 12) put(x, y, water[2]);
    for (let i = 0; i < 80; i++) {
      const x = 10 + Math.floor(r() * (W - 20)), top = 70 + Math.floor(r() * 56), c = reed[i < 30 ? 0 : 1 + Math.floor(r() * 2)], lean = (r() - 0.5) * 0.15;
      for (let y = top; y < horizon + 30; y++) put(Math.round(x + (y - top) * lean), y, c);
      if (r() < 0.4) for (let y = top - 7; y < top; y++) put(x, y, ochre[0]);
    }
    // The heron.
    const inBody = (x, y) => ((x - cx) / 44) ** 2 + ((y - cy) / 24) ** 2 < 1 && !(y > cy + 8 && x < cx - 24);
    const neck = (t) => [cx + 28 + Math.sin(t * Math.PI) * 16, cy - 12 - t * 52];
    const inNeck = (x, y) => { for (let t = 0; t <= 1; t += 0.02) { const [nx, ny] = neck(t); if ((x - nx) ** 2 + (y - ny) ** 2 < 36 - t * 14) return true; } return false; };
    const inHead = (x, y) => ((x - (cx + 32)) / 11) ** 2 + ((y - (cy - 68)) / 7) ** 2 < 1;
    const inTail = (x, y) => y > cy - 6 && y < cy + 20 && x < cx - 30 && x > cx - 72 && (y - cy) > (cx - 30 - x) * 0.25 - 6 && (y - cy) < (cx - 30 - x) * 0.55;
    const heron = (x, y) => inBody(x, y) || inNeck(x, y) || inHead(x, y) || inTail(x, y);
    for (const lx of [cx - 8, cx + 8]) for (let y = cy + 20; y < horizon + 24; y++) { put(lx, y, ink); put(lx + 1, y, ochre[0]); put(lx + 2, y, ink); }
    for (let y = 0; y < horizon + 10; y++) for (let x = 90; x < 260; x++) {
      if (!heron(x, y)) continue;
      const v = 0.55 - (y - cy) / 70 + (x - cx) / 170 - (inTail(x, y) && !inBody(x, y) ? 0.3 : 0);   // lit from the upper right
      put(x, y, herB[band(Math.max(0, Math.min(0.99, v)), 3, x, y, 0.3)]);
    }
    const isHeron = new Uint8Array(W * H);   // #280: the heron keeps its own ramp; the light rings only tint the ground
    for (let y = 0; y < horizon + 10; y++) for (let x = 90; x < 260; x++) if (heron(x, y)) isHeron[y * W + x] = 1;
    for (let y = 1; y < horizon + 10; y++) for (let x = 90; x < 260; x++) if (!heron(x, y) && (heron(x + 1, y) || heron(x - 1, y) || heron(x, y + 1) || heron(x, y - 1))) put(x, y, ink);
    // Feathers: rows of 1-texel #3a2814 strokes over the wing and the breast, the plume and a lit back edge.
    for (let row = 0; row < 5; row++) for (let k = 0; k < 9; k++) {
      const fx = cx - 36 + k * 8 + row * 3, fy = cy - 14 + row * 6;
      for (let j = 0; j < 5; j++) if (inBody(fx + j * 0.5, fy + j)) put(Math.round(fx + j * 0.5), fy + j, feather);
    }
    for (let k = 0; k < 6; k++) for (let j = 0; j < 10; j++) { const [nx, ny] = neck(0.25 + k * 0.1); if (j % 3 === 0) put(Math.round(nx - 2 + j * 0.2), Math.round(ny + j * 0.4), feather); }
    for (let y = 1; y < horizon; y++) for (let x = 90; x < 260; x++) if (heron(x, y) && !heron(x, y - 1) && !inTail(x, y) && x > cx - 20) put(x, y + 1, herHi);
    for (let k = 0; k < 34; k++) { const y = cy - 70 + Math.round(k * 0.12); put(cx + 42 + k, y, ochre[1]); put(cx + 42 + k, y + 1, ochre[0]); put(cx + 42 + k, y + 2, ink); }   // bill
    put(cx + 35, cy - 70, ink); put(cx + 36, cy - 70, ink); put(cx + 35, cy - 71, '#c89a20');   // eye
    for (let k = 0; k < 16; k++) { put(cx + 26 - k, cy - 72 - Math.round(k * 0.3), ink); put(cx + 26 - k, cy - 71 - Math.round(k * 0.3), feather); }   // the crest plume
    // The CABBAGETOWN panel: a beige plate with a dark rim, the word in 2x2 font pixels, ink on beige.
    const word = 'CABBAGETOWN', pw = word.length * 12 + 10, ox = Math.floor((W - pw) / 2), oy = H - 32;
    for (let y = 0; y < 22; y++) for (let x = 0; x < pw; x++) put(ox + x, oy + y, y === 0 || y === 21 || x === 0 || x === pw - 1 ? ink : y === 1 ? '#c8a888' : '#8a7458');
    [...word].forEach((ch, i) => { const f = FONT_MURAL[ch]; if (!f) return; for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < 5; gx++) if (f[gy * 5 + gx] === '1') for (let k = 0; k < 4; k++) put(ox + 5 + i * 12 + gx * 2 + (k & 1), oy + 4 + gy * 2 + (k >> 1), ink); });
    for (let x = 4; x < W - 4; x++) { put(x, 4, ink); put(x, 5, ochre[0]); put(x, H - 6, ochre[0]); put(x, H - 5, ink); }
    for (let y = 4; y < H - 4; y++) { put(4, y, ink); put(5, y, ochre[0]); put(W - 6, y, ochre[0]); put(W - 5, y, ink); }
    // The light: the cone's ellipse round the heron in 4 rings; outside it the paint sinks toward the dark wall.
    const RINGS = [['#f0b040', 0.42, 1.05], ['#c89a20', 0.62, 0.95], ['#8a6010', 0.82, 0.8], ['#3a2a1a', 1.0, 0.62]];   // [tint, radius, value]
    const ex = cx + 6, ey = cy - 18, rx = 150, ry = 92;
    // #280 (critic r11: the backing outside the light was a #2e2a3e/#3a3448 checker): flat lime plaster in three
    // bands, lighter toward the bulb at the top, with blocky 3-8 texel peel showing the brick behind (a dark face, a
    // #6a2a1a lip along each patch's top edge).
    const PLASTER = ['#221a30', '#2a2238', '#322a40'];
    const peel = new Uint8Array(W * H);
    for (let i = 0; i < 26; i++) {
      const px0 = Math.floor(r() * W), py0 = Math.floor(r() * H), pw = 3 + Math.floor(r() * 6), ph = 2 + Math.floor(r() * 4);
      for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) if (px0 + x < W && py0 + y < H) peel[(py0 + y) * W + px0 + x] = y === 0 ? 2 : 1;
    }
    const plaster = (x, y) => peel[y * W + x] === 2 ? '#6a2a1a' : peel[y * W + x] ? '#3a1a2a' : PLASTER[2 - band(y / H, 3, x, y, 0.3)];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = out[y * W + x]; if (!c) continue;
      const d = Math.hypot((x - ex) / rx, (y - ey) / ry) + (bayer(x, y) - 0.5) * 0.05;
      const ring = RINGS.findIndex((q) => d < q[1]);
      let rgb = hexRGB(c);
      if (ring < 0) { const wv = hexRGB(plaster(x, y)); rgb = rgb.map((v, i) => v * 0.2 + wv[i] * 0.8); }
      else if (isHeron[y * W + x] && ring < 3) { if (ring === 2) rgb = rgb.map((v) => v * 0.85); }
      else { const [tint, , val] = RINGS[ring], t = hexRGB(tint), mix = ring === 3 ? 0.25 : 0.18; rgb = rgb.map((v, i) => v * val * (1 - mix) + t[i] * mix); }
      const lum = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2], cap = 0.2126 * 200 + 0.7152 * 168 + 0.0722 * 136;   // never above #c8a888
      if (lum > cap) rgb = rgb.map((v) => v * cap / lum);
      out[y * W + x] = rgbHex(rgb);
    }
    // Damp: a ragged grime band along the bottom and a few drips, darker paint (no bright texels).
    for (let x = 0; x < W; x += 2) { const top = H - 12 - Math.floor(r() * 6) * 2; for (let y = top; y < H; y++) if (out[y * W + x]) { out[y * W + x] = '#241c1a'; if (x + 1 < W) out[y * W + x + 1] = '#241c1a'; } }
    for (let i = 0; i < 10; i++) { const x = 12 + Math.floor(r() * (W - 24)), y0 = 40 + Math.floor(r() * 80); for (let y = y0; y < H; y += 1) if (r() < 0.8) out[y * W + x] = '#1e1630'; }
    g.clearRect(0, 0, W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = out[y * W + x]; if (c) px(x, y, encode(c)); }
  }, { seed: 2762, alpha: true });
}
