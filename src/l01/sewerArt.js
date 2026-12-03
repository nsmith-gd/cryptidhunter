import * as THREE from 'three';
import { pixelTexture } from '../art/pixelTex.js';
import { LOOK, lookMaterial } from '../art/look.js';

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

// Round 4 (#233, director: "the pixel density of textures might be a bit low ... a mix of pixel meets
// painterly"): brick, floor and vault repainted at 64 texels/m, twice the old density, over the same world
// coverage (UVs unchanged). Painterly: every brick, slab and board is painted as its own small shape with a
// lit lip, a shadowed underside and a couple of brush dabs of the neighbouring tone, and broad low-frequency
// washes (damp, soot, old leaks) run across them. Pixel: every value still snaps to a hue-shifted ramp with
// Bayer dither only at the band edges, nearest-filtered. Still dark: the ramps stay in the low values.
const BRICK8 = ['#1a0e26', '#2e1428', '#461a26', '#5e2420', '#76301f', '#8e4228'];
const MORTAR4 = ['#0c0b1e', '#120f22', '#181428', '#221c30'];
const CONC7 = ['#0f1434', '#141a40', '#20224a', '#2c2e52', '#3c3c5c', '#52506c', '#6a6880'];
/** A soft, low-frequency field in about -1..1 (a few crossed sines): the painterly washes. */
const wash = (x, y, k = 1, seed = 0) => (Math.sin(x * 0.045 * k + seed) * Math.cos(y * 0.06 * k - seed * 0.7) + Math.sin((x + y) * 0.023 * k + seed * 1.9) * 0.6 + Math.sin(x * 0.11 * k - y * 0.035 * k + seed * 3.1) * 0.35) / 1.95;
const ramp = (R, v, x, y, edge = 0.4) => R[band(Math.max(0, Math.min(0.999, v)), R.length, x, y, edge)];

/** Brick wall, 128 x 204 texels: 2 m wide, floor to vault spring (3.2 m), 64 texels/m; canvas bottom = floor. */
export function sewerBrickTexture() {
  return pixelTexture('sewer-brick-r4', 128, 204, (g, px, r, w, h) => {
    const Y = (fromFloor) => h - 1 - fromFloor;              // texel row measured up from the floor
    // Wall-wide washes: damp rising from the floor, a soot band under the haunch, an old leak stain.
    const damp = (x, fy) => Math.max(0, 1 - fy / 70) * 0.18 + Math.max(0, wash(x, fy, 1, 2.3)) * 0.1;
    const soot = (x, fy) => Math.max(0, (fy - 170) / 34) * 0.16;
    const leak = (x, fy) => (Math.abs(x - 92 - Math.sin(fy * 0.08) * 3) < 6 + fy * 0.02 && fy > 40 && fy < 180 ? 0.12 : 0);
    // Concrete plinth, 0-0.4 m (26 texels): cast concrete with board marks, the tide line at 0.3 m.
    for (let fy = 0; fy < 26; fy++) for (let x = 0; x < w; x++) {
      const v = 0.5 + wash(x, fy, 2, 0.4) * 0.12 - (fy % 9 === 0 ? 0.1 : 0) - damp(x, fy) * 0.8 - (fy < 3 ? 0.15 : 0);
      px(x, Y(fy), ramp(CONC7, v, x, fy, 0.5));
    }
    for (let x = 0; x < w; x++) { px(x, Y(26), MORTAR4[0]); px(x, Y(25), CONC7[5]); if ((x * 7) % 13 < 7) px(x, Y(19), CONC7[1]); if (r() < 0.25) px(x, Y(20), CONC7[2]); }
    // Brick courses: 15 x 4 faces, 1-texel mortar, half-offset per course; each brick its own painted shape.
    for (let course = 0, fy = 27; fy + 4 < h; course++, fy += 5) {
      for (let x = 0; x < w; x++) { px(x, Y(fy), MORTAR4[1]); }
      const off = course % 2 ? 8 : 0;
      for (let bx = -16 + off; bx < w; bx += 16) {
        const base = 0.42 + r() * 0.24 + (r() < 0.06 ? 0.14 : 0) - (r() < 0.08 ? 0.18 : 0);   // a few hot and a few burnt bricks
        const dabs = []; for (let k = 0; k < 2 + Math.floor(r() * 2); k++) dabs.push([1 + Math.floor(r() * 11), 1 + Math.floor(r() * 2), 2 + Math.floor(r() * 3), r() < 0.5 ? 0.17 : -0.17]);
        const chip = r() < 0.18 ? (r() < 0.5 ? 0 : 14) : -1;
        for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 15; dx++) {
          const x = bx + dx; if (x < 0 || x >= w) continue;
          const fyy = fy + 1 + dy;
          if (fyy >= h) continue;
          let v = base + (dy === 3 ? 0.2 : dy === 0 ? -0.2 : 0) + (dx === 0 ? 0.08 : dx === 14 ? -0.12 : 0) + (dy === 3 && dx < 4 ? 0.08 : 0);   // lit top lip, shadowed underside, sides
          for (const [ox, oy, len, dv] of dabs) if (dy === oy && dx >= ox && dx < ox + len) v += dv;          // brush dabs
          v += wash(x, fyy, 1.3, 0.9) * 0.08 - damp(x, fyy) - soot(x, fyy) - leak(x, fyy);
          if (chip >= 0 && Math.abs(dx - chip) <= 1 && dy >= 2) { px(x, Y(fyy), MORTAR4[2]); continue; }    // a chipped corner
          px(x, Y(fyy), ramp(BRICK8, v, x, fyy, 0.22));
        }
        px(((bx + 15) % w + w) % w, Y(fy + 1), MORTAR4[0]); px(((bx + 15) % w + w) % w, Y(fy + 2), MORTAR4[0]); px(((bx + 15) % w + w) % w, Y(fy + 3), MORTAR4[1]); px(((bx + 15) % w + w) % w, Y(fy + 4), MORTAR4[1]);
      }
    }
    // Grime: blocky 2-6 texel patches gathered low (most below 1.2 m), about a fifth of the wall.
    for (let i = 0; i < 150; i++) {
      const fy0 = Math.floor(Math.pow(r(), 2.4) * 150), x0 = Math.floor(r() * w), bw = 2 + Math.floor(r() * 5), bh = 2 + Math.floor(r() * 4);
      const c = r() < 0.6 ? GRIME : '#241a2a';
      for (let dy = 0; dy < bh; dy++) for (let dx = 0; dx < bw; dx++) if (r() < 0.75) px((x0 + dx) % w, Y(Math.min(h - 1, fy0 + dy)), c);
    }
    // Soot drips running down from the haunch, 1-2 texels wide.
    for (let i = 0; i < 9; i++) { const x0 = Math.floor(r() * w), len = 10 + Math.floor(r() * 30); for (let k = 0; k < len; k++) { if (r() < 0.85) px(x0, Y(h - 1 - k), '#1a1226'); if (k < len * 0.5 && r() < 0.5) px(x0 + 1, Y(h - 1 - k), '#1a1226'); } }
    // Salt bloom along and just above the tide line (efflorescence), in small clusters.
    for (let i = 0; i < 26; i++) { const x0 = Math.floor(r() * w), fy0 = 26 + Math.floor(r() * 7); for (let k = 0; k < 2 + Math.floor(r() * 3); k++) px(x0 + k, Y(fy0 + (k % 2)), k % 2 ? '#8a8078' : SALT); }
    // Focal detail: a rust streak running down from a bracket bolt high on the wall.
    const sx = 82;
    for (const [dx, dy, c] of [[0, 0, '#8a88a8'], [1, 0, '#6a6880'], [0, 1, '#52506c'], [1, 1, '#3c3c5c']]) px(sx + dx, Y(168 - dy), c);
    for (let fy = 166; fy > 60; fy--) {
      const wob = Math.round(Math.sin(fy * 0.15) * 0.8), t = (166 - fy) / 106;
      px(sx + wob, Y(fy), t < 0.4 ? RUST : RUST_DARK); px(sx + 1 + wob, Y(fy), t < 0.7 ? RUST : RUST_DARK);
      if (r() < 0.4 && t < 0.6) px(sx + 2 + wob, Y(fy), RUST_DARK);
    }
  }, { seed: 233 });
}

/** Floor, 128 x 128 texels (2 m, 64 texels/m; round 4): cast concrete in 1 m slabs, each joint a dark
 *  break with a lit lip; each slab its own painted value with soft washes (a worn walking line down the
 *  middle, damp at the edges), aggregate in small clusters, cracks, grime along the joints, wet patches
 *  with hard 1-2 texel glints. */
export function sewerFloorTexture() {
  return pixelTexture('sewer-floor-r4', 128, 128, (g, px, r, w, h) => {
    const slab = [0, 1, 2, 3].map(() => 0.5 + r() * 0.14);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const sx = x & 63, sy = y & 63;
      const edge = sx < 3 || sy < 3 || sx > 61 || sy > 61 ? 0.06 : 0;                    // slab arrises worn pale
      const walk = Math.max(0, 1 - Math.abs(x - 64) / 26) * 0.06;                          // the worn walking line
      const v = slab[(x >> 6) + (y >> 6) * 2] + edge + walk + wash(x, y, 1.6, 1.2) * 0.07 - Math.max(0, wash(x, y, 0.8, 4.4)) * 0.09;
      px(x, y, ramp(CONC7, v, x, y, 0.4));
    }
    for (let i = 0; i < w; i++) for (const j of [0, 64]) { px(i, j, CONC7[0]); px(j, i, CONC7[0]); px(i, j + 1, CONC7[1]); px(j + 1, i, CONC7[1]); px(i, j + 2, CONC7[6]); px(j + 2, i, CONC7[6]); }
    for (let i = 0; i < 140; i++) {                              // aggregate: 2-3 texel clusters
      const x0 = Math.floor(r() * w), y0 = Math.floor(r() * h), c = r() < 0.5 ? CONC7[2] : CONC7[5];
      px(x0, y0, c); px(x0 + 1, y0, c); if (r() < 0.5) px(x0, y0 + 1, c); if (r() < 0.3) px(x0 + 1, y0 + 1, CONC7[1]);
    }
    for (let i = 0; i < 3; i++) {                                // cracks: one-texel break with a lit lip, forking once
      let x = 8 + Math.floor(r() * 112), y = 6 + Math.floor(r() * 50);
      for (let k = 0; k < 48; k++) { px(x, y, CONC7[0]); px(x + 1, y, CONC7[4]); if (k === 20) { let fx = x, fy = y; for (let j = 0; j < 14; j++) { px(fx, fy, CONC7[0]); fx += 1; fy += r() < 0.6 ? 1 : 0; } } x += Math.round(r() * 2 - 1); y += 1; }
    }
    for (let i = 0; i < 70; i++) {                               // grime gathered along the joints
      const along = Math.floor(r() * w), side = r() < 0.5, j = (r() < 0.5 ? 3 : 67) + Math.floor(r() * 2), bw = 2 + Math.floor(r() * 5), bh = 2 + Math.floor(r() * 3);
      for (let dy = 0; dy < bh; dy++) for (let dx = 0; dx < bw; dx++) if (r() < 0.75) px(side ? along + dx : j + dx, side ? j + dy : along + dy, GRIME);
    }
    for (let i = 0; i < 4; i++) {                                // wet patches: a darker painted pool, hard glints
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h), rx = 6 + Math.floor(r() * 8), ry = 4 + Math.floor(r() * 4);
      for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) { const d = (x * x) / (rx * rx) + (y * y) / (ry * ry); if (d < 1) px(cx + x, cy + y, d > 0.7 ? CONC7[2] : CONC7[1]); }
      px(cx - 2, cy - 1, '#8090d0'); px(cx - 1, cy - 1, '#8090d0'); px(cx, cy - 1, '#5a5ab0'); px(cx + 3, cy + 1, '#d8e4ff');
    }
  }, { seed: 2331 });
}

/** The heron mural, 192 x 96 texels over its 6 x 3 m wall (32 texels/m; round 2, #218). A faded
 *  public-works heron standing in reeds over a painted river, in flat posterised poster colours held to
 *  mid values (the caged bulb above it must not blow it out), with a painted border, flaking paint
 *  (seeded, blocky) and a tag sprayed over one corner. Alpha-cut where the paint has flaked off. */
export function sewerMuralTexture() {
  // Round 4 (#233): 384 x 192, 64 texels/m. The round 2 painting is laid in at 2 x 2, then a fine pass at full
  // density paints over it: brush dabs in the sky and water, feather strokes on the heron, finer flaking.
  return pixelTexture('sewer-mural-r4', 384, 192, (g, pxFine, r, W2, H2) => {
    g.clearRect(0, 0, W2, H2);
    const w = 192, h = 96;
    const px = (x, y, c) => { pxFine(x * 2, y * 2, c); pxFine(x * 2 + 1, y * 2, c); pxFine(x * 2, y * 2 + 1, c); pxFine(x * 2 + 1, y * 2 + 1, c); };
    const sky = ['#46445e', '#5a5878'], water = ['#2a3a5a', '#3a4a6a', '#5a6a8a'], reed = ['#3a4a2a', '#5a6a3a', '#8a8a40'];
    const body = ['#5a5a80', '#7a7aa0', '#a8a6c0'], ochre = ['#8a6010', '#c89a20'], ink = '#2a2440';
    // Ground: a pale painted sky band and the river.
    for (let y = 4; y < 92; y++) for (let x = 4; x < 188; x++) px(x, y, y < 66 ? sky[band((y - 4) / 62, 2, x, y)] : water[band(1 - (y - 66) / 26, 3, x, y)]);
    for (let y = 70; y < 90; y += 5) for (let x = 6; x < 186; x++) if (((x + y * 3) % 23) < 9) px(x, y, water[2]);   // ripples
    // Reeds: clumps of 1-2 texel stalks with seed heads.
    for (let i = 0; i < 46; i++) {
      const x = 8 + Math.floor(r() * 176), top = 36 + Math.floor(r() * 26), c = reed[Math.floor(r() * 2)];
      for (let y = top; y < 80; y++) { px(x, y, c); if (r() < 0.3) px(x + 1, y, reed[0]); }
      if (r() < 0.6) for (let y = top - 5; y < top; y++) { px(x, y, ochre[0]); px(x + 1, y, ochre[0]); }
    }
    // The heron: body, S-neck, head, bill, legs, with a 1-texel ink outline.
    const cx = 92, cy = 44;
    const inBody = (x, y) => ((x - cx) / 22) ** 2 + ((y - cy) / 12) ** 2 < 1;
    const inNeck = (x, y) => { for (let t = 0; t <= 1; t += 0.05) { const nx = cx + 14 + Math.sin(t * Math.PI) * 8, ny = cy - 6 - t * 26; if ((x - nx) ** 2 + (y - ny) ** 2 < 10) return true; } return false; };
    const inHead = (x, y) => ((x - (cx + 16)) / 6) ** 2 + ((y - (cy - 34)) / 4) ** 2 < 1;
    const heron = (x, y) => inBody(x, y) || inNeck(x, y) || inHead(x, y);
    for (let y = 2; y < 70; y++) for (let x = 60; x < 140; x++) if (heron(x, y)) px(x, y, body[band(0.75 - (y - cy) / 40 - (x - cx) / 120, 3, x, y)]);
    for (let y = 2; y < 70; y++) for (let x = 60; x < 140; x++) if (!heron(x, y) && (heron(x + 1, y) || heron(x - 1, y) || heron(x, y + 1) || heron(x, y - 1))) px(x, y, ink);
    for (let k = 0; k < 18; k++) { px(cx + 22 + k, cy - 34 + Math.round(k * 0.15), ochre[1]); px(cx + 22 + k, cy - 33 + Math.round(k * 0.15), ochre[0]); }   // bill
    px(cx + 18, cy - 35, ink); px(cx + 19, cy - 35, '#e0dcd0');                                                    // eye
    for (let k = 0; k < 10; k++) { px(cx - 18 - k * 2, cy - 2 + k, body[0]); px(cx - 19 - k * 2, cy - 2 + k, body[0]); }   // tail feathers
    for (const lx of [cx - 4, cx + 4]) for (let y = cy + 11; y < 84; y++) { px(lx, y, ochre[0]); px(lx + 1, y, ochre[1]); }   // legs into the water
    // Painted border, 2 texels, ochre over ink.
    for (let x = 2; x < 190; x++) { px(x, 2, ink); px(x, 3, ochre[0]); px(x, 92, ochre[0]); px(x, 93, ink); }
    for (let y = 2; y < 94; y++) { px(2, y, ink); px(3, y, ochre[0]); px(188, y, ochre[0]); px(189, y, ink); }
    // A tag sprayed over the lower right corner.
    for (let k = 0; k < 26; k++) { const x = 150 + k, y = 78 + Math.round(Math.sin(k * 0.6) * 4); px(x, y, '#7a2018'); px(x, y + 1, '#7a2018'); }
    // Fine pass (64 texels/m): brush dabs of the neighbouring tone across the sky and the river, feather
    // strokes down the heron's body and neck, a lit edge along its back.
    for (let i = 0; i < 900; i++) {
      const x = 8 + Math.floor(r() * 368), y = 8 + Math.floor(r() * 176), len = 2 + Math.floor(r() * 4);
      const hx = x / 2, hy = y / 2;
      if (heron(hx, hy)) continue;
      const c = hy < 66 ? sky[r() < 0.5 ? 0 : 1] : water[Math.floor(r() * 3)];
      for (let k = 0; k < len; k++) pxFine(x + k, y, c);
    }
    for (let y = 4; y < 140; y++) for (let x = 120; x < 280; x++) {
      const hx = x / 2, hy = y / 2;
      if (!heron(hx, hy)) continue;
      if (r() < 0.035 && heron(hx, hy + 2.5)) { const len = 3 + Math.floor(r() * 4); for (let k = 0; k < len; k++) pxFine(x + (k > 2 ? 1 : 0), y + k, k === 0 ? body[2] : body[0]); }   // feather strokes, scattered
      if (!heron(hx, hy - 1) && heron(hx, hy + 1)) pxFine(x, y + 1, body[2]);                                         // lit back edge
    }
    // Flaking: blocky chips of bare wall at full density (2-10 texels), more toward the bottom (damp).
    const d = g.getImageData(0, 0, W2, H2);
    for (let i = 0; i < 260; i++) {
      const x0 = Math.floor(r() * W2), y0 = Math.floor(Math.pow(r(), 0.6) * H2), bw = 2 + Math.floor(r() * 7), bh = 2 + Math.floor(r() * 4);
      for (let y = y0; y < Math.min(H2, y0 + bh); y++) for (let x = x0; x < Math.min(W2, x0 + bw); x++) if (!((x === x0 || x === x0 + bw - 1) && (y === y0 || y === y0 + bh - 1))) d.data[(y * W2 + x) * 4 + 3] = 0;
    }
    g.putImageData(d, 0, 0);
  }, { seed: 2182, alpha: true });
}

/** Vault (ceiling), 128 x 128 texels (2 m, 64 texels/m; round 4): board-formed concrete in shadow (the
 *  imprint of the formwork planks every ~20 cm, each a painted strip with a dark seam), soft soot washes,
 *  rust stains round old fixings and drip spots. Held in the low bands so lamp rings on it stay low. */
export function sewerVaultTexture() {
  return pixelTexture('sewer-vault-r4', 128, 128, (g, px, r, w, h) => {
    const plank = []; for (let i = 0; i < 10; i++) plank.push((r() - 0.5) * 0.08);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = Math.floor(y / 13) % plank.length, py = y % 13;
      const v = 0.2 + plank[p] + (py === 0 ? -0.08 : py === 1 ? 0.05 : 0) + wash(x, y, 1.2, 3.3) * 0.06 - Math.max(0, wash(x, y, 0.7, 6.1)) * 0.07;
      px(x, y, ramp(CONC7, v, x, y, 0.4));
    }
    for (let i = 0; i < 8; i++) {                                // rust stains round old fixings, a bolt at the centre
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h), rr = 3 + Math.floor(r() * 3);
      for (let y = -rr; y <= rr; y++) for (let x = -rr - 1; x <= rr + 1; x++) if (r() < 0.75 && x * x + y * y < rr * rr) px(cx + x, cy + y, x * x + y * y < rr * rr * 0.35 ? RUST : RUST_DARK);
      px(cx, cy, '#52506c');
    }
    for (let i = 0; i < 60; i++) { const x0 = Math.floor(r() * w), y0 = Math.floor(r() * h); for (let d = 0; d < 3 + Math.floor(r() * 4); d++) px(x0 + d, y0, GRIME); }
  }, { seed: 2332 });
}

/** Conduit, 16 x 16: dark painted metal round the 8 facets (2 texels each) with a 1-texel highlight on
 *  the top facet's edge and a rust run along the underside. Pipe UV u runs round the pipe. */
function pipeTexture() {
  return pixelTexture('sewer-pipe-r2', 16, 16, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, x % 2 ? '#3a3a50' : '#4a4860');
    for (let y = 0; y < h; y++) { px(4, y, '#8a88a8'); px(12, y, '#2a1c26'); if (r() < 0.4) px(11, y, RUST); }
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
  const pipeGeo = new THREE.CylinderGeometry(0.07, 0.07, cell, 8); pipeGeo.rotateZ(Math.PI / 2);
  const pipes = [], brackets = [], boxes = [];
  for (const wseg of walls) {
    if (rand() > 0.7) continue;
    const [ax, az] = wseg.a, [bx, bz] = wseg.b, n = wseg.n;
    const mx = (ax + bx) / 2 + n[0] * 0.13, mz = (az + bz) / 2 + n[2] * 0.13;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-(bz - az), bx - ax));
    pipes.push(m4.compose(v.set(mx, 2.55, mz), q, s).clone());
    brackets.push(m4.compose(v.set(ax + n[0] * 0.07 + (bx - ax) * 0.05, 2.55, az + n[2] * 0.07 + (bz - az) * 0.05), q, s).clone());
    if (rand() < 0.18) boxes.push(m4.compose(v.set(mx + n[0] * 0.05, 1.7, mz + n[2] * 0.05), q, s).clone());
  }
  const inst = (geo, mat, list, name) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length); im.name = name;
    list.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; group.add(im);
  };
  // Round 2 (#218): the 8-sided conduit carries a 1-texel highlight along its top facet; thick brackets
  // with a bevelled flange ring where they clamp the pipe.
  const pipeMat = lookMaterial({ kind: 'metal', color: '#ffffff', map: pipeTexture() }); pipeMat.map.repeat.set(1, 1);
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
  inst(new THREE.BoxGeometry(0.34, 0.42, 0.14), lookMaterial({ color: P.concreteCold.hex }), boxes, 'sewer:junction-box');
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
    exit: lamp('sewer:exit-sodium', { x: 58, y: 42.5 }, { color: P.practicalWarm.hex, intensity: 30, distance: 8, offset: [1.3, 0] }),
    junction: lamp('sewer:junction-vent', { x: 34.2, y: 10 }, { color: P.coldFill.hex, intensity: 12, distance: 10, angleDeg: 22, height: ceiling - 0.03, shade: false }),
  };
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
      if (!m?.isMeshStandardMaterial || m.userData.rim) continue;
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
