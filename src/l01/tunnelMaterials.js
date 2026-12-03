import * as THREE from 'three';
import { pixelTexture } from '../art/pixelTex.js';

// Level 1 tunnel material set (#206; look bible v1). One world-space texel density for everything:
// 64 texels per metre for trim, props and signs; the brick walls, vault and floor are 32 texels per metre
// (#236: a 64-texel texture covers 2 m). All nearest-filtered with NearestMipmapNearest so
// distant walls step down cleanly instead of shimmering. Every texture paints from one shared, limited
// tunnel palette (below): bible anchors with in-betweens on the same hue path, darks violet or
// ultramarine, lights warm. Bands are posterised with a 4x4 Bayer dither 1-2 texels wide at the edges;
// grime is blocky 2-6 texel patches gathered low and under drips; each texture keeps 1-2 focal details.
//
//   wallLow    Victorian brick, the bottom 1.25 m of every dry wall: English bond, damp darkening at the
//              foot, a salt tide line, grime gathered low, a weep hole with a rust stain (focal)
//   wallHigh   the same brick from 1.25 m up to the vault spring (tiles every 2 m): spalled bricks,
//              a rust streak from an old fixing (focal)
//   floor      concrete slabs: joints every 2 m, cracks, puddles (wet: low roughness, hard glints), silt
//   vault      brick vault, darker: soot blooms, calcite drip stains, an iron hook with rust bleed (focal)
//   wetStone   the culvert's stone lining below 1.25 m: ashlar blocks, wet and slimed toward the water
//   waterline  trim decal: the scum line and slime band at the culvert's water surface (alpha)
//   rubble     broken brick, stone and mortar fragments (the cave-ins)
//   rust       rusted iron (ladder, grates, pipes, the pump): flaking old paint, pits, a rivet row (focal)
//   kerb       trim: the concrete kerb along the floor edge (front face, a lit chamfer, top)
//   archFace   trim: the face of a brick arch rib (two rings of voussoirs, a keystone, coursed spandrel)
//   archSoffit trim: the underside of an arch rib
//   sign(text) painted-sign surface: a weathered paint panel with hand-painted pixel lettering
//
// tunnelMaterials() builds the materials once; the map builder (tunnelMap.js) applies them.

export const TEXELS_PER_M = 64;

// ---- the shared tunnel palette ----------------------------------------------------------------
export const TUNNEL_PALETTE = Object.freeze({
  brick: ['#2a1420', '#4a1e1c', '#6a2a1a', '#8a3e24', '#a8583a'],      // violet-brown shadow -> brick and rust -> warm lit
  mortar: ['#1e1424', '#2e2436', '#4a3e4c', '#6a5e66'],
  concrete: ['#141a40', '#2a2a48', '#46445e', '#6a6880', '#8a88a8'],  // ultramarine shadow -> concrete cold
  stone: ['#16182e', '#24263e', '#3a3a52', '#56566a', '#76748a'],     // the culvert's stone, a touch darker and bluer
  slime: ['#2a2a1a', '#4a4a24', '#6a6a30', '#8a8a40'],               // swamp moss in the wet
  rust: ['#2a1420', '#4a0e14', '#6a2a1a', '#8a4a24', '#a8683a'],
  silt: ['#2a2024', '#3a2a1a', '#5a4434'],
  paint: ['#46445e', '#8a8a78', '#c8a888'],                         // faded paint: beige, its shadow, the bare primer
  signal: ['#4a0e14', '#7a2018'],
  grime: '#1e1424', night: '#0c0b1e', glint: '#8090d0', salt: '#c8a888', calcite: '#b0a8c0',
});
const P = TUNNEL_PALETTE;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16;
/** Ramp index for a value 0..1 across n bands, with a Bayer-dithered edge about `edge` of a band wide. */
const band = (v, n, x, y, edge = 0.35) => Math.max(0, Math.min(n - 1, Math.floor(v * n + (bayer(x, y) - 0.5) * edge * 2)));
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Blocky grime: n patches of 2-6 texels, biased toward `low` rows (fy measured up from the bottom). */
function grime(px, r, w, h, n, { color = P.grime, lowBias = 2.2, cover = 0.8, rows = h } = {}) {
  for (let i = 0; i < n; i++) {
    const fy0 = Math.floor(Math.pow(r(), lowBias) * rows), x0 = Math.floor(r() * w), bw = 2 + Math.floor(r() * 5), bh = 2 + Math.floor(r() * 4);
    for (let dy = 0; dy < bh; dy++) for (let dx = 0; dx < bw; dx++) if (r() < cover) px((x0 + dx) % w, h - 1 - Math.min(h - 1, fy0 + dy), color);
  }
}

/**
 * Victorian brick in English bond at 32 texels/m (#236, critic round 5): stretcher courses (bricks 8 texels
 * = 25 cm) alternate with header courses (4 texels), every course 4 texels (12.5 cm) with a 1-texel mortar
 * bed. Each brick face is 3-4 flat bands, no texel-level noise: a lit top row (with a 1-2 texel #a04a30
 * highlight on the left of the top edge), the brick's own value, a darker bottom row and a darker right end.
 * Bricks sit on the bible ramp #3a2a1a shadow -> #6a2a1a mid -> #8a4030 lit; #a04a30 is only ever the
 * top-edge highlight. `course0` is the global course index of the texture's bottom row, so stacked textures
 * keep the bond continuous. shade(x, fy, v) may shift a texel's value (damp, soot); where it does, the band
 * edge is Bayer-dithered, and only there.
 */
// #276 (critic r8: lit brick ran #b04030-#c86a38 and blanketed half of every frame): the ramp pulled down a step,
// #3a1a20 shadow -> #6a2a1a -> #8a3a24 at the top; the 1-texel highlight #9a4a30, so a lit face only nears
// #a05a3a inside a warm pool. The darkest band leans violet so cold-lit brick falls to violet-brown.
export const BRICK_RAMP = ['#1c1426', '#2e1a24', '#3a1a20', '#4e2220', '#6a2a1a', '#8a3a24'];
export const BRICK_HIGHLIGHT = '#9a4a30';
const BRICK_GRIME = '#20160e';   // wet soot-brown, not violet (#226)
// #278 (director r9, refs lowpol pix3/pix4 and ex): every brick reads as its own chunky, bevelled block. The
// mortar is a deep night line, each face has rounded corners, a lit top edge and left side with a pale
// 1-2 texel highlight, and a shadowed bottom and right end. Bricks are drawn from three hue families
// (brick red, plum-grey clinker, umber) so a wall is a painterly mix of tones, not one red field.
export const BRICK_FAMILIES = [
  BRICK_RAMP,
  ['#1c1426', '#2a2032', '#36293e', '#463850', '#5a4a62', '#6e6078'],   // plum-grey clinker
  ['#1c1426', '#2a1c18', '#3a2a1a', '#4a3420', '#5e4226', '#7a5630'],   // umber, a step under fur mid
];
const BRICK_HI = [BRICK_HIGHLIGHT, '#8a7c92', '#8e6a3c'];
const MORTAR_BED = '#110e20', MORTAR_JOINT = '#18142a';
// #279 (critic r10: bricks vanished in shadow, the bond drifted, clinker read as checkerboard): the big wall brick
// is a strict running bond, 16 x 8 texels (50 x 25 cm), half-brick offset per course, a continuous 1-texel
// #0c0b1e bed and perpends. Each brick is flat bands only: a lit lip along its top, its face tone, a face
// shadow row along the bottom, and the odd 1-2 texel chip. Three families: brick (face #3a1a2a-#5a2a2a, lip
// #7a3a28), clinker (#4a3a5a, lip #6a5a80) and umber (#3a2a1a / #4a3420, lip #6a4a28). No dither in the face.
// #280 (critic r11: the lit lips rendered ~#c04830 as 1-2 texel random-length streaks; clinker read as #6a5a80
// slabs): every brick is a whole 16 x 8 block in a 1-texel #141a40 mortar, its face flat #3a1a2a-#52262c with one
// continuous 1-texel #6a2a1a lip along the top. No chips (they cut the lips into dashes). At most one clinker brick
// in 6-8 (#4a3a5a, lip a step up, never #6a5a80), a few umber. The lit lip is held on screen by the brick cap
// (lampRhythm.js litCap): about #7a3a28 outside the warm pools, up to #a04a30 inside a lamp's #c89a20 ring.
const RUN = [
  { face: ['#3a1a2a', '#46202e', '#52262c'], low: '#3a1a2a', lip: '#6a2a1a' },
  { face: ['#42344e', '#4a3a5a', '#4a3a5a'], low: '#3a2e48', lip: '#54446a' },
  { face: ['#3a2a1a', '#46321e', '#46321e'], low: '#33261a', lip: '#5e4226' },
];
export const MORTAR_NIGHT = '#141a40';
/** Running bond, strict 16 x 8 bricks. family(hf): 1 clinker under 0.13 (about 1 in 7-8), 2 umber to 0.2, else brick. */
export const runFamily = (hf) => (hf < 0.13 ? 1 : hf < 0.2 ? 2 : 0);
function paintRunningBond(px, r, w, h, { course0 = 0, variant = 0, damp = 0, soot = 0 } = {}) {
  const C = 8, L = 16;
  for (let fy = 0; fy < h; fy++) {
    const k = course0 + Math.floor(fy / C), ry = fy % C, off = (k & 1) * (L / 2);
    for (let x = 0; x < w; x++) {
      const bx = ((x - off) % L + L) % L, brick = Math.floor((x - off) / L) + k * 31, y = h - 1 - fy;
      if (ry === 0 || bx === L - 1) { px(x, y, MORTAR_NIGHT); continue; }
      const hsh = Math.abs(Math.sin(brick * 12.9898 + k * 78.233 + variant * 7.31) * 43758.5453) % 1;
      const hf = Math.abs(Math.sin(brick * 4.1414 + k * 17.17 + variant * 3.7) * 9631.77) % 1;
      const F = RUN[runFamily(hf)];
      let t = hsh < 0.3 ? 0 : hsh < 0.75 ? 1 : 2;
      if ((damp && fy < damp) || (soot && fy >= h - soot)) t = 0;
      if (ry === C - 1) px(x, y, F.lip);
      else if (ry === 1) px(x, y, F.low);
      else px(x, y, F.face[t]);
    }
  }
}
export function paintBrick(px, r, w, h, { course0 = 0, base = 0.62, spread = 0.18, shade = null, ramp = null, spall = 0, highlight = null, variant = 0, mortar = null, course = 4 } = {}) {
  const C = course, top = C - 1, L = C * 2;                        // course height; a stretcher is 2 courses long
  for (let fy = 0; fy < h; fy++) {
    const k = course0 + Math.floor(fy / C), ry = fy % C;           // course, row within it (0 = mortar bed, top = lit edge)
    const stretcher = k % 2 === 0, len = stretcher ? L : C, off = stretcher ? (k % 4 === 0 ? 0 : C) : C >> 1;
    for (let x = 0; x < w; x++) {
      const bx = ((x - off) % len + len) % len, brick = Math.floor((x - off) / len) + k * 31;
      const y = h - 1 - fy;
      if (ry === 0) { px(x, y, mortar ? mortar[0] : MORTAR_BED); continue; }
      if (bx === len - 1) { px(x, y, mortar ? mortar[0] : MORTAR_JOINT); continue; }
      // Rounded corners: the face's four corner texels sink into the joint.
      if ((ry === top || ry === 1) && (bx === 0 || bx === len - 2)) { px(x, y, mortar ? mortar[1] : MORTAR_JOINT); continue; }
      const hsh = Math.abs(Math.sin(brick * 12.9898 + k * 78.233 + variant * 7.31) * 43758.5453) % 1;
      const hf = Math.abs(Math.sin(brick * 4.1414 + k * 17.17 + variant * 3.7) * 9631.77) % 1;
      const fam = ramp ? 0 : hf < 0.2 ? 1 : hf < 0.3 ? 2 : 0;
      const R = ramp || BRICK_FAMILIES[fam], n = R.length;
      let v = base + (hsh - 0.5) * spread * 2 - (hsh > 0.9 ? 0.2 : 0);
      if (C > 4) v += ((((x * 7 + fy * 13 + brick * 5) % 11) < 2) ? -0.06 : 0);   // a few pits in the bigger faces
      if (shade) v = shade(x, fy, v);
      let i = Math.max(1, Math.min(n - 2, Math.floor(v * (n - 1) + (shade ? (bayer(x, fy) - 0.5) * 0.5 : 0))));
      const lit = ry === top || (bx === 0 && ry > 1), dark = ry === 1 || bx === len - 2 || (C > 4 && (ry === 2 || bx === len - 3) && ((x + fy) & 1));
      if (lit) i = Math.min(n - 1, i + 1);
      else if (dark) i = Math.max(1, i - 2);
      const hi = ry === top && bx >= 1 && bx <= (len > C ? Math.max(2, C >> 1) : 1) && i >= n - 2;
      px(x, y, hi ? (highlight || BRICK_HI[fam]) : R[i]);
    }
  }
  const ramp0 = BRICK_RAMP, n = ramp0.length;
  // Spalled bricks: the face broken away, the darker core showing, a lit lip along the break.
  for (let i = 0; i < spall; i++) {
    const cx = 2 + Math.floor(r() * (w - 4)), cy = 2 + Math.floor(r() * (h - 4)), rw = 2 + Math.floor(r() * 2);
    for (let dx = -rw; dx <= rw; dx++) { px(cx + dx, cy, ramp0[1]); px(cx + dx, cy + 1, ramp0[0]); px(cx + dx, cy - 1, ramp0[n - 2]); }
  }
}

// #270 (critic r7: "mechanically tiled wallpaper"): two lower and three upper brick variants, laid on the walls
// by a hash of the wall's position, so no two neighbouring runs repeat. Each carries 15-30% blocky grime and
// damp (2-6 texel patches) gathered low and in the band under the pipe runs, salt efflorescence along joints,
// and its own focal detail. Tones: soot-brown grime, a damp brick a band darker, pale salt held to mid value.
const DAMP = '#2e1c18', SALT_BLOOM = ['#4e4448', '#6a5e66'];   // #276: a step paler so the blooms read at 5-10 m   // salt held to a dull mid: pale texels read as stars
/** Blocky stains over about `cover` of the rows [fy0, fy1) (measured up from the bottom), denser toward fy0. */
function stains(px, r, w, h, { fy0 = 0, fy1 = h, cover = 0.2, colors = [BRICK_GRIME, DAMP], bias = 1.6 } = {}) {
  const area = w * (fy1 - fy0) * cover, per = 4.5 * 3.5 * 0.85;   // a patch averages ~4.5 x 3.5 texels, 85% filled
  for (let i = 0; i < area / per; i++) {
    const fy = fy0 + Math.floor(Math.pow(r(), bias) * (fy1 - fy0)), x0 = Math.floor(r() * w), bw = 2 + Math.floor(r() * 5), bh = 2 + Math.floor(r() * 4);
    const c = colors[Math.floor(r() * colors.length)];
    for (let dy = 0; dy < bh; dy++) for (let dx = 0; dx < bw; dx++) if (r() < 0.85) px((x0 + dx) % w, h - 1 - Math.min(h - 1, fy + dy), c);
  }
}
/** Efflorescence: pale salt hanging from bed joints in 2-4 texel runs, gathered in clusters. */
function salt(px, r, w, h, { fy0 = 0, fy1 = h, clusters = 3, course0 = 0 } = {}) {
  for (let c = 0; c < clusters; c++) {
    const cx = Math.floor(r() * w), cfy = fy0 + Math.floor(r() * (fy1 - fy0));
    for (let i = 0; i < 9; i++) {
      const x = cx + Math.floor((r() - 0.5) * 12), fy = Math.floor((cfy + (r() - 0.5) * 8) / 4) * 4 + ((course0 * 4) % 4), len = 2 + Math.floor(r() * 3);
      for (let k = 0; k < len; k++) px(((x % w) + w) % w, h - 1 - Math.max(0, Math.min(h - 1, fy - k)), SALT_BLOOM[k === 0 ? 1 : 0]);
    }
  }
}
/** Rust drip from a fixing at (x, fy) down `len` texels: #6a2a1a at the top to #4a0e14, 1-2 texels wide. */
function rustDrip(px, r, h, x, fy, len) {
  for (let k = 0; k < len; k++) { const c = k < len * 0.45 ? P.rust[2] : P.rust[1]; px(x, h - 1 - (fy - k), c); if (k > 2 && r() < 0.35) px(x + 1, h - 1 - (fy - k), P.rust[1]); }
}

/** Wall, bottom 1.25 m (64 x 40 texels at 32/m): brick from the floor up, damp at the foot, tide line, grime low.
 *  #280 (critic r11: grime covered ~50% with black pocks): grime is held to the bottom 30% of the wall (this
 *  texture's lower rows), damp-brown and dark brick, never near-black; one focal per tile, on variant 0 only. */
const GRIME_SOFT = ['#2e1c18', '#2a1624'];   // damp brown and a shadow-brick violet: dark, but never a black pock
export function wallLowTexture(variant = 0) {
  return pixelTexture(`t280-wall-low-${variant}`, 64, 40, (g, px, r, w, h) => {
    paintRunningBond(px, r, w, h, { course0: 0, variant, damp: 8 });   // damp darkens the bottom 25 cm
    for (let x = 0; x < w; x++) if ((x * 7 + variant * 3) % 13 < 4) px(x, h - 1 - 10, P.brick[1]);                   // the tide line
    salt(px, r, w, h, { fy0: 10, fy1: 18, clusters: 2 });                                                            // salt along it
    stains(px, r, w, h, { fy0: 0, fy1: 22, cover: 0.14, colors: GRIME_SOFT, bias: 1.8 });                           // gathered at the foot
    if (variant === 0) {   // focal: a weep hole (a missing header) with rust and silt washed out below it
      const wx = 42, wy = 17;
      for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) px(wx + dx, h - 1 - (wy + dy), dy === 2 ? '#2a2448' : MORTAR_NIGHT);
      rustDrip(px, r, h, wx + 1, wy - 1, 12);
    }
  }, { seed: 2061 + variant * 101 });
}

/** Wall, 1.25 m to the vault spring (64 x 64 texels at 32/m, tiles every 2 m). #280: clean brick above the bottom
 *  30%: rust only under the pipe-bracket fixings (rows ~30, where the conduit runs), soot as a darker face tone at the
 *  top. One focal, on variant 1 only (a patched panel of newer brick), so a 4 m run carries 1-2 focal details. */
export function wallHighTexture(variant = 0) {
  return pixelTexture(`t280-wall-high-${variant}`, 64, 64, (g, px, r, w, h) => {
    paintRunningBond(px, r, w, h, { course0: 5, variant: variant + 1, soot: 6 });   // soot creeping down from the vault
    // Rust under the bracket fixings (the pipe brackets sit at 0.1 and 0.6 of a 4 m run: x 13 and 38 here).
    for (const bx of variant === 2 ? [13] : [13, 38]) rustDrip(px, r, h, bx, 30, 8 + Math.floor(r() * 8));
    if (variant === 1) {          // focal: a patched panel of newer, paler, even brick in clean mortar
      const x0 = 30, fy0 = 12, pw = 20, ph = 16;
      for (let fy = 0; fy < ph; fy++) for (let x = 0; x < pw; x++) {
        const ry = fy % 4, off = (Math.floor(fy / 4) % 2) * 4, bx = (x + off) % 8;
        px(x0 + x, h - 1 - (fy0 + fy), ry === 0 || bx === 7 ? '#2a2448' : ry === 3 ? '#6a2a1a' : '#52262c');
      }
      for (let x = -1; x <= pw; x++) { px(x0 + x, h - 1 - (fy0 - 1), MORTAR_NIGHT); px(x0 + x, h - 1 - (fy0 + ph), MORTAR_NIGHT); }
      for (let fy = -1; fy <= ph; fy++) { px(x0 - 1, h - 1 - (fy0 + fy), MORTAR_NIGHT); px(x0 + pw, h - 1 - (fy0 + fy), MORTAR_NIGHT); }
    }
  }, { seed: 2062 + variant * 101 });
}

/** Floor, 64 x 64 texels (2 m at 32/m): concrete slabs, joints, cracks, puddles with glints, silt drifts. */
export function floorTexture() {
  return pixelTexture('t280-floor', 64, 64, (g, px, r, w, h) => paintFloor(px, r, w, h, false), { seed: 2063 });
}
/** Roughness for the floor: puddles are wet (0.35), concrete dry (0.92). Same painting, same seed. */
export function floorRoughness() {
  const t = pixelTexture('t280-floor-rough', 64, 64, (g, px, r, w, h) => paintFloor(px, r, w, h, true), { seed: 2063 });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
// #270 (critic r7: the floor and the lower wall read as flat navy with noise flecks, "no form"): wet
// concrete flags, 1 m square (32 texels), each laid on one of four bands from #141a40 to #8a88a8 with a
// 1-texel lit arris on its near edges and a dark joint; silt drifts; puddles (roughness 0.4 on the roughness map) with
// 1-3 texel #8090d0 glints. No scattered single texels.
function paintFloor(px, r, w, h, rough) {
  const C = P.concrete;
  const put = (x, y, c, wet = false) => px(((x % w) + w) % w, ((y % h) + h) % h, rough ? (wet ? '#666666' : '#ebebeb') : c);
  const FLAG = [0.34, 0.5, 0.42, 0.58];   // the four flags in a tile, each its own band
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = x % 32, fy = y % 32, f = (x >> 5) + (y >> 5) * 2;
    let v = FLAG[f] + 0.06 * Math.sin((x + y * 0.7) * 0.11 + f);   // a slow wash across each flag
    let c = C[band(Math.max(0, Math.min(0.99, v)), 5, x, y, 0.3)];
    if (fx === 0 || fy === 0) c = C[0];                       // joint
    else if (fx === 1 || fy === 1) c = C[Math.min(4, band(v, 5, x, y, 0) + 1)];   // lit arris (chamfer)
    else if (fx === 31 || fy === 31) c = C[1];               // the far lip, in shadow
    put(x, y, c);
  }
  for (let i = 0; i < 3; i++) {                                    // cracks: one-texel, wandering, with a lit lip
    let x = 3 + Math.floor(r() * (w - 6)), y = Math.floor(r() * h);
    for (let k = 0; k < 14; k++) { put(x, y, C[0]); put(x + 1, y, C[3]); x += Math.round(r() * 2 - 1); y += r() < 0.75 ? 1 : 0; }
  }
  for (let i = 0; i < 10; i++) {                                   // silt and grime: blocky 2-6 texel drifts, mostly by the walls
    const x0 = r() < 0.7 ? (r() < 0.5 ? Math.floor(r() * 7) : w - 7 + Math.floor(r() * 5)) : Math.floor(r() * w), y0 = Math.floor(r() * h), bw = 2 + Math.floor(r() * 5), bh = 2 + Math.floor(r() * 4);
    for (let dy = 0; dy < bh; dy++) for (let dx = 0; dx < bw; dx++) if (r() < 0.85) put(x0 + dx, y0 + dy, i % 3 ? P.silt[1] : P.grime);
  }
  // Puddles: wet, a band darker with a darker rim, hard 1-3 texel glints. Roughness 0.4 on the map.
  for (const [cx, cy, rx, ry] of [[20, 41, 6, 3], [50, 17, 4, 2], [9, 12, 3, 2]]) {
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
      const d = (x * x) / (rx * rx) + (y * y) / (ry * ry);
      if (d < 1) put(cx + x, cy + y, d > 0.55 ? C[0] : C[1], true);
    }
    for (let k = 0; k < Math.min(3, rx - 1); k++) put(cx - 2 + k, cy - 1, P.glint, true);
    put(cx + 2, cy + 1, P.glint, true);
  }
  // #280 (critic r11: the culvert and grate floors were a near-void): wet strips along the flags, a band darker
  // and glossy (roughness map), each with 1-3 texel #8090d0 glints, so the flags read in value steps toward a light.
  for (const [x0, y0, len] of [[4, 8, 18], [36, 24, 14], [10, 54, 22], [40, 46, 12], [22, 30, 10]]) {
    for (let k = 0; k < len; k++) { put(x0 + k, y0, C[1], true); put(x0 + k, y0 + 1, C[1], true); }
    for (let k = 2; k < len - 1; k += 5 + (k & 3)) { put(x0 + k, y0, P.glint, true); if (k & 1) put(x0 + k + 1, y0, P.glint, true); }
  }
  // Focal: a rust ring where an old pump stood, its four bolt stubs.
  for (let a = 0; a < 24; a++) { const t = (a / 24) * Math.PI * 2; put(Math.round(49 + Math.cos(t) * 5), Math.round(49 + Math.sin(t) * 5), a % 3 ? P.rust[2] : P.rust[1]); }
  for (const [dx, dy] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) put(49 + dx, 49 + dy, P.rust[3]);
}

/** Vault, 64 x 64 texels (2 m at 32/m): brick, darker, soot blooms, calcite drip stains, an iron hook (focal). */
export function vaultTexture() {
  // #276 (critic r8: brick ceilings put high-frequency red noise over the top 35-45% of the frame): the vault is
  // dark lime render (#1a1838 -> #2a2440) in quiet 2-6 texel patches, with one brick rib band across each 2 m tile
  // (6 texels, the dark end of the brick ramp), soot round the old lamp hook and a few calcite runs. A Zellers-quiet top third.
  const RENDER = ['#141228', '#1a1838', '#221e3c', '#2a2440'];
  return pixelTexture('t280-vault', 64, 64, (g, px, r, w, h) => {
    g.fillStyle = RENDER[1]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const x0 = Math.floor(r() * w), y0 = Math.floor(r() * h), bw = 2 + Math.floor(r() * 5), bh = 2 + Math.floor(r() * 4), c = RENDER[r() < 0.45 ? 2 : r() < 0.6 ? 0 : 3];
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (r() < 0.85) px((x0 + x) % w, (y0 + y) % h, c);
    }
    // #279 (critic r10: the ceilings were dead flat #12123a): two brick ribs per 2 m tile (every metre), 6 texels
    // deep in running bond, each with a #5a5ab0 lit edge that catches the cold fill and a night shadow edge.
    for (const y0 of [12, 44]) for (let x = 0; x < w; x++) {
      px(x, y0 - 1, '#0c0b1e'); px(x, y0 + 6, '#2a1a2a');   // #280: no painted outline; the lower lip's bevel is vaultEdgeTexture()
      for (let y = y0; y < y0 + 6; y++) { const k = y < y0 + 3 ? 0 : 1, bx = (x + k * 4) % 8; px(x, y, bx === 7 || y === y0 + 3 ? '#0c0b1e' : y === y0 + 2 || y === y0 + 5 ? '#4a2230' : '#3a1a2a'); }
    }
    // ...and the cross ribs, so the vault reads as brick coffers whichever way a corridor runs.
    for (const x0 of [12, 44]) for (let y = 0; y < h; y++) {
      if ((y >= 11 && y <= 19) || (y >= 43 && y <= 51)) continue;
      px(x0 - 1, y, '#0c0b1e'); px(x0 + 6, y, '#2a1a2a');
      for (let x = x0; x < x0 + 6; x++) { const k = x < x0 + 3 ? 0 : 1, by = (y + k * 4) % 8; px(x, y, by === 7 || x === x0 + 3 ? '#0c0b1e' : x === x0 + 2 || x === x0 + 5 ? '#4a2230' : '#3a1a2a'); }
    }
    // Calcite runs from a few cracks, held to mid value.
    for (let i = 0; i < 4; i++) { const x = Math.floor(r() * w), y = Math.floor(r() * 24) + (r() < 0.5 ? 0 : 38); for (let k = 0; k < 3 + Math.floor(r() * 3); k++) px(x, (y + k) % h, k ? '#3e3448' : P.mortar[3]); }
    // Focal: the iron lamp hook, soot bloomed round it, rust bled down.
    const hx = 46, hy = 14;
    for (let y = -4; y <= 4; y++) for (let x = -6; x <= 6; x++) if ((x * x) / 36 + (y * y) / 16 < 1 - r() * 0.4) px(hx + x, hy + y, RENDER[0]);
    for (let k = 0; k < 3; k++) px(hx, hy + k, P.rust[3]);
    px(hx + 1, hy + 2, P.rust[2]);
  }, { seed: 2764 });
}

/** #280 (critic r11: the vault ribs' #2a3ad0 edges read as an outline shader): the ribs' lower-lip bevel as a mask,
 *  one texel under each rib (the same 64 x 64 tile as vaultTexture). lampRhythm.js lights it as a #5a5ab0
 *  highlight that fades out between 8 and 12 m, so the far ceiling carries no lines. */
export function vaultEdgeTexture() {
  const t = pixelTexture('t280-vault-edge', 64, 64, (g, px, r, w, h) => {
    g.fillStyle = '#000000'; g.fillRect(0, 0, w, h);
    for (const y0 of [12, 44]) for (let x = 0; x < w; x++) px(x, y0 + 6, '#ffffff');
    for (const x0 of [12, 44]) for (let y = 0; y < h; y++) if (!((y >= 11 && y <= 19) || (y >= 43 && y <= 51))) px(x0 + 6, y, '#ffffff');
  }, { seed: 2801 });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** The culvert's stone lining, bottom 1.25 m of walls in water cells (128 x 80): wet ashlar, slime low. */
export function wetStoneTexture() {
  return pixelTexture('t206-wet-stone', 128, 80, (g, px, r, w, h) => {
    const S = P.stone;
    for (let fy = 0; fy < h; fy++) {
      const row = Math.floor(fy / 16), ry = fy % 16, off = row % 2 ? 16 : 0;
      for (let x = 0; x < w; x++) {
        const bx = ((x - off) % 32 + 32) % 32, y = h - 1 - fy, block = Math.floor((x - off) / 32) + row * 17;
        if (ry === 0 || bx === 31) { px(x, y, S[0]); continue; }             // joints, one texel
        const hsh = Math.abs(Math.sin(block * 91.7) * 9631.3) % 1;
        let v = 0.36 + (hsh - 0.5) * 0.24 - (fy < 40 ? 0.16 * (1 - fy / 40) : 0);   // wetter, darker toward the water
        if (ry === 15 && bx < 22) v += 0.18;                                       // lit top arris
        if (bx === 0) v += 0.08;
        px(x, y, S[band(clamp01(v), 5, x, fy, 0.12)]);
        if (ry === 15 && fy < 50 && r() < 0.06) px(x, y, P.glint);                 // hard wet glints on the arrises
      }
    }
    // Slime: hangs from the joints and thickens low (olive in the wet; moss where it catches light).
    for (let i = 0; i < 90; i++) {
      const x = Math.floor(r() * w), fy0 = Math.floor(Math.pow(r(), 1.8) * 48), len = 2 + Math.floor(r() * 7);
      for (let k = 0; k < len; k++) px(x, h - 1 - Math.max(0, fy0 - k), P.slime[k === 0 && r() < 0.3 ? 2 : k < 2 ? 1 : 0]);
    }
    grime(px, r, w, h, 26, { rows: 40, color: P.slime[0] });
    // Focal: an iron mooring ring set in one block, its rust stain below.
    const rx = 52, ry0 = 58;
    for (let a = 0; a < 16; a++) { const t = (a / 16) * Math.PI * 2; px(Math.round(rx + Math.cos(t) * 3), h - 1 - Math.round(ry0 + Math.sin(t) * 3), a < 6 ? P.rust[3] : P.rust[2]); }
    for (let fy = ry0 - 4; fy > ry0 - 24; fy--) if (r() < 0.8) px(rx + (r() < 0.5 ? 0 : 1), h - 1 - fy, P.rust[1]);
  }, { seed: 2065 });
}

/** Waterline trim decal, 64 x 24 with alpha (1 m x 0.375 m): a pale scum line, slime and drips below. */
export function waterlineTexture() {
  return pixelTexture('t206-waterline', 64, 24, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const top = 6;
    for (let x = 0; x < w; x++) {
      const t = top + (r() < 0.2 ? 1 : 0);
      px(x, t, r() < 0.55 ? P.salt : P.calcite);                                 // the scum line: pale, sharp
      px(x, t + 1, P.slime[3]);
      const len = 3 + Math.floor(r() * (h - t - 3));
      for (let y = t + 2; y < t + 2 + len && y < h; y++) px(x, y, y < t + 5 ? P.slime[2] : (y + x) % 3 ? P.slime[1] : P.slime[0]);
    }
    for (let i = 0; i < 8; i++) { const x = Math.floor(r() * w); for (let y = 1; y < top; y++) if (r() < 0.6) px(x, y, P.slime[1]); }   // tide marks reaching above it
  }, { seed: 2066, alpha: true });
}

/** Rubble, 64 x 64 texels (1 m, #240): what a fallen brick vault breaks into. Broken brick fragments on the
 *  wall's own ramp, lumps of old lime mortar, and pale brick-and-mortar dust packed between them. No concrete:
 *  the walls and vault here are brick. */
export function rubbleTexture() {
  return pixelTexture('t240-rubble', 64, 64, (g, px, r, w, h) => {
    const pts = Array.from({ length: 40 }, () => ({ x: r() * w, y: r() * h, kind: r() < 0.62 ? 'brick' : r() < 0.55 ? 'mortar' : 'dust', v: 0.3 + r() * 0.5 }));
    const near = (x, y) => {
      let best = null, d1 = Infinity, d2 = Infinity;
      for (const p of pts) for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
        const d = (x - p.x - ox) ** 2 + (y - p.y - oy) ** 2;
        if (d < d1) { d2 = d1; d1 = d; best = p; } else if (d < d2) d2 = d;
      }
      return { p: best, edge: Math.sqrt(d2) - Math.sqrt(d1) };
    };
    const DUST = ['#2a2024', '#3a2e2a', '#4e4038', '#5e5048'];               // brick dust and lime, warm grey
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const { p, edge } = near(x + 0.5, y + 0.5);
      if (edge < 1) { px(x, y, p.kind === 'dust' ? DUST[0] : P.night); continue; }   // the cracks between fragments
      const ramp = p.kind === 'brick' ? BRICK_RAMP.slice(1) : p.kind === 'mortar' ? P.mortar : DUST;
      let v = p.v;
      if (edge < 2 && (x + y) % 2 === 0) v += 0.22;                                  // a lit chipped edge
      px(x, y, ramp[band(clamp01(v), ramp.length, x, y)]);
    }
    for (let i = 0; i < 70; i++) px(Math.floor(r() * w), Math.floor(r() * h), r() < 0.6 ? DUST[3] : P.mortar[3]);   // grit and mortar crumbs
  }, { seed: 2401 });
}

/** Rusted iron, 64 x 64 texels (1 m): rust bands, flaking old paint, pits, a rivet row (focal). */
export function rustTexture() {
  return pixelTexture('t206-rust', 64, 64, (g, px, r, w, h) => {
    const R = P.rust;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = 0.5 + 0.18 * Math.sin(x * 0.23 + Math.sin(y * 0.17) * 2) + 0.1 * Math.sin(y * 0.41 + x * 0.05);
      px(x, y, R[1 + band(clamp01(v), 4, x, y)]);
    }
    // Old paint (grey-blue), flaking: blocky islands with a dark undercut edge below them.
    for (let i = 0; i < 9; i++) {
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h), rw = 3 + Math.floor(r() * 7), rh = 2 + Math.floor(r() * 4);
      for (let dy = -rh; dy <= rh; dy++) for (let dx = -rw; dx <= rw; dx++) if (Math.abs(dx) / rw + Math.abs(dy) / rh < 1 - r() * 0.3) px(cx + dx, cy + dy, dy === -rh + 1 ? P.paint[1] : P.paint[0]);
      for (let dx = -rw + 1; dx < rw; dx++) px(cx + dx, cy + rh + 1, R[0]);
    }
    for (let i = 0; i < 50; i++) px(Math.floor(r() * w), Math.floor(r() * h), R[0]);    // pits
    // Focal: a rivet row, each rivet lit top-left, a rust tear running down from each.
    for (let x = 6; x < w; x += 12) {
      px(x, 8, R[4]); px(x + 1, 8, R[3]); px(x, 9, R[3]); px(x + 1, 9, R[0]);
      for (let y = 11; y < 11 + 4 + ((x * 7) % 9); y++) px(x + (y % 3 === 0 ? 1 : 0), y, R[1]);
    }
  }, { seed: 2068 });
}

/** Kerb trim, 64 x 24 texels (1 m along): front face (v 0-10/24), a lit chamfer, then the top (12/24-1). */
export function kerbTexture() {
  return pixelTexture('t206-kerb', 64, 24, (g, px, r, w, h) => {
    const C = P.concrete;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const fy = h - 1 - y;                                                   // texel row up from v = 0
      if (fy < 10) px(x, y, C[band(0.42 - (fy < 3 ? 0.12 : 0), 5, x, fy)]);   // front face, damp at its foot
      else if (fy < 12) px(x, y, fy === 11 ? C[4] : C[3]);                    // the chamfer catches the light
      else px(x, y, C[band(0.58 + 0.06 * Math.sin(x * 0.3), 5, x, fy)]);     // top
    }
    for (let x = 0; x < w; x += 32) for (let y = 0; y < h; y++) px(x, y, C[0]);   // joints every 0.5 m
    for (let i = 0; i < 4; i++) { const x = Math.floor(r() * w); for (let k = 0; k < 3; k++) px(x + k, 12 - (k === 1 ? 1 : 0), C[1]); }   // chips out of the arris
    grime(px, r, w, h, 10, { rows: 10, color: P.silt[1] });
  }, { seed: 2069 });
}

// Arch rib geometry constants (shared with the builder): a segmental arch springing at SPRING m from
// the walls of a 4 m tunnel, crown (intrados) at CROWN m, two rings of brick voussoirs RING m deep.
export const ARCH = Object.freeze({ spring: 2.2, crown: 3.0, ring: 0.28, depth: 0.4, half: 2 });
export const ARCH_R = (ARCH.half ** 2 + (ARCH.crown - ARCH.spring) ** 2) / (2 * (ARCH.crown - ARCH.spring));   // 2.9 m
export const ARCH_CY = ARCH.crown - ARCH_R;                                                                   // centre height

/** Arch face, 128 x 64 texels: the left half of the rib's face, wall (u 0) to centre (u 1), spring
 *  (v 0) to the vault (v 1, 3.2 m). Voussoirs radiate from the arch centre; a pale keystone at the top. */
export function archFaceTexture() {
  return pixelTexture('t206-arch-face', 128, 64, (g, px, r, w, h) => {
    const B = P.brick, M = P.mortar;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = -ARCH.half + (x + 0.5) / 64, Y = ARCH.spring + (h - 1 - y + 0.5) / 64;
      const rr = Math.hypot(X, Y - ARCH_CY), th = Math.atan2(X, Y - ARCH_CY);
      if (rr < ARCH_R - 1 / 64) { px(x, y, P.night); continue; }             // open air under the arch (never drawn by the rib)
      if (rr < ARCH_R + 1 / 64) { px(x, y, B[4]); continue; }                 // the lit intrados lip
      if (rr < ARCH_R + ARCH.ring) {
        const ring = rr < ARCH_R + ARCH.ring / 2 ? 0 : 1, dth = 0.11 / ARCH_R;
        const idx = Math.floor((th + ring * dth / 2) / dth), f = ((th + ring * dth / 2) / dth) - idx;
        const ringEdge = Math.abs(rr - (ARCH_R + ARCH.ring / 2)) < 0.6 / 64;
        if (Math.abs(th) < dth * 0.9) { px(x, y, ringEdge ? P.concrete[2] : P.concrete[band(0.75, 5, x, y)]); continue; }   // the keystone
        if (f < 0.1 || ringEdge) { px(x, y, M[1]); continue; }               // radial joints and the joint between rings
        const hsh = Math.abs(Math.sin(idx * 37.1 + ring * 11.3) * 4561.7) % 1;
        px(x, y, B[band(clamp01(0.5 + (hsh - 0.5) * 0.4 + (f > 0.8 ? -0.1 : 0) + (rr > ARCH_R + ARCH.ring - 2 / 64 ? -0.12 : 0)), 5, x, y)]);
        continue;
      }
      // Spandrel: ordinary coursed brick, a little darker (it sits back in the vault's shadow).
      const fy = Math.floor((Y - 1.25) * 64), k = 10 + Math.floor(fy / 8), ry = fy % 8;
      const stretcher = k % 2 === 0, len = stretcher ? 16 : 8, off = stretcher ? (k % 4 === 0 ? 0 : 8) : 4, gx = x;
      const bx = ((gx - off) % len + len) % len;
      if (ry === 0 || bx === len - 1) { px(x, y, M[1]); continue; }
      const hsh = Math.abs(Math.sin((Math.floor((gx - off) / len) + k * 31) * 12.9898) * 43758.5453) % 1;
      px(x, y, B[band(clamp01(0.42 + (hsh - 0.5) * 0.4 + (ry === 7 ? 0.12 : 0)), 5, x, y)]);
    }
    grime(px, r, w, h, 10, { lowBias: 0.5, cover: 0.5, color: M[0] });       // soot, up under the vault
  }, { seed: 2070 });
}

/** Arch soffit, 64 x 32 texels (1 m along the arc x 0.5 m across): brick headers seen from below. */
export function archSoffitTexture() {
  return pixelTexture('t206-arch-soffit', 64, 32, (g, px, r, w, h) => {
    const B = P.brick;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const bx = x % 7, row = Math.floor(y / 13), ry = y % 13;
      if (bx === 6 || ry === 12) { px(x, y, P.mortar[1]); continue; }
      const hsh = Math.abs(Math.sin((Math.floor(x / 7) * 7 + row) * 17.3) * 3141.6) % 1;
      px(x, y, B[band(clamp01(0.45 + (hsh - 0.5) * 0.35 + (bx === 0 ? 0.12 : 0)), 5, x, y)]);
    }
  }, { seed: 2071 });
}

// ---- painted signs ------------------------------------------------------------------------------
// #261 Readable at torch distance. A 5 x 7 pixel font painted at 4 texels per font pixel (64 texels/m):
// letters 28 texels (44 cm) tall with 4-texel (6 cm) strokes. Dark ink on a cream panel, or cream on
// signal red for warnings with a 1-texel dark keyline so the letters hold under the torch's hotspot.
// Wear (chips, the panel worn through to brick, paint runs, grime) is kept two texels clear of every
// letter: it never eats a stroke. Text too long for one 4 m wall wraps to two or three balanced lines.
export const FONT = {
  A: '01110100011000111111100011000110001', B: '11110100011000111110100011000111110', C: '01111100001000010000100001000001111',
  D: '11110100011000110001100011000111110', E: '11111100001000011110100001000011111', F: '11111100001000011110100001000010000',
  G: '01111100001000010111100011000101111', H: '10001100011000111111100011000110001', I: '01110001000010000100001000010001110',
  K: '10001100101010011000101001001010001', L: '10000100001000010000100001000011111', M: '10001110111010110101100011000110001',
  N: '10001110011010110011100011000110001', O: '01110100011000110001100011000101110', P: '11110100011000111110100001000010000',
  R: '11110100011000111110101001001010001', S: '01111100001000001110000010000111110', T: '11111001000010000100001000010000100',
  U: '10001100011000110001100011000101110', V: '10001100011000110001100010101000100', X: '10001100010101000100010101000110001',
  Y: '10001100010101000100001000010000100', W: '10001100011000110101101011101110001', J: '00111000100001000010100101001001100',
  0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100010001000100011111',
  3: '11110000010000101110000010000111110', 4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110',
  6: '01110100001000011110100011000101110', 7: '11111000010001000100010000100001000', 8: '01110100011000101110100011000101110',
  9: '01110100011000101111000010000101110', '-': '00000000000000011111000000000000000', '<': '00000001000100011111010000010000000',
  '>': '00000001000001011111000100010000000', '↓': '00100001000010000100101010111000100', '↑': '00100011101010100100001000010000100', ' ': '00000000000000000000000000000000000',
};
const GLYPH_W = 5, GLYPH_H = 7, MAX_W = 3.8 * 64;          // a sign fits one 4 m wall
const tidy = (t) => t.replace(/\s+/g, ' ').trim();
const S = 4;                                                // 4 texels per font pixel: letters 28 texels (44 cm) tall
const PAD = 3 * S;                                          // panel margin round the lettering
const lineW = (t) => t.length * (GLYPH_W + 1) * S - S;
const fits = (t) => lineW(t) + 2 * PAD <= MAX_W;
const trimDash = (l) => l.replace(/\s+-$/, '').replace(/^-\s+/, '').trim();
/** Lines for a sign: one if it fits a 4 m wall, else the most balanced split into 2 (then 3) lines. */
export function signLines(text) {
  if (fits(text)) return [text];
  const words = text.split(' ');
  const splits = (n, from = 0) => {   // every way to cut words[from..] into n lines
    if (n === 1) return [[words.slice(from).join(' ')]];
    const out = [];
    for (let i = from + 1; i <= words.length - n + 1; i++) for (const rest of splits(n - 1, i)) out.push([words.slice(from, i).join(' '), ...rest]);
    return out;
  };
  for (const n of [2, 3]) {
    let best = null;
    for (const ls of splits(n)) {
      const lines = ls.map(trimDash).filter(Boolean);
      if (!lines.every(fits)) continue;
      const m = Math.max(...lines.map((l) => l.length));
      if (!best || m < best.m) best = { m, lines };
    }
    if (best) return best.lines;
  }
  return [text];
}
const LINE_GAP = 3 * S;
const signDims = (text) => { const lines = signLines(text); return { lines, w: Math.max(...lines.map(lineW)) + 2 * PAD, h: lines.length * GLYPH_H * S + (lines.length - 1) * LINE_GAP + 2 * PAD }; };
/** Plane size (m) for a sign's text at 64 texels per metre. */
export function signSize(text) { const d = signDims(tidy(text)); return { w: d.w / TEXELS_PER_M, h: d.h / TEXELS_PER_M }; }
const DANGER = /DANGER|NO EXIT|NO ENTRY|SEALED|DO NOT/;
const STENCIL = new Set([...'OQDB0PRA869G']);   // letters with closed counters get a stencil bridge top and bottom
/** Which texels of a sign are lettering: { lines, w, h, ink: Uint8Array(w*h) } (pure, for the tests too). */
export function signLayout(text) {
  text = tidy(text);
  const { lines, w, h } = signDims(text), ink = new Uint8Array(w * h);
  lines.forEach((line, li) => {
    const ox = PAD + Math.floor((w - 2 * PAD - lineW(line)) / 2), oy = PAD + li * (GLYPH_H * S + LINE_GAP);
    [...line].forEach((ch, i) => {
      const f = FONT[ch] ?? FONT[ch.toUpperCase()] ?? FONT[' '];
      for (let gy = 0; gy < GLYPH_H; gy++) for (let gx = 0; gx < GLYPH_W; gx++) {
        if (f[gy * GLYPH_W + gx] !== '1') continue;
        if (STENCIL.has(ch) && gx === 2 && (gy === 0 || gy === 6)) continue;   // #207: stencil bridges hold the counters in
        for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) ink[(oy + gy * S + sy) * w + ox + (i * (GLYPH_W + 1) + gx) * S + sx] = 1;
      }
    });
  });
  return { lines, w, h, ink };
}
/** A painted maintenance sign: a weathered paint panel, hand-lettered, chipped and dripping (alpha). */
export function signTexture(text) {
  text = tidy(text);
  const red = DANGER.test(text);
  const { w, h, ink } = signLayout(text);
  // Keep-clear mask: lettering grown by two texels. Nothing that wears or stains may touch it.
  const near = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (ink[y * w + x]) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) near[yy * w + xx] = 1;
  }
  return pixelTexture(`t261-sign:${text}`, w, h, (g, px, r) => {
    g.clearRect(0, 0, w, h);
    const ground = red ? [P.signal[1], '#8a2a1e'] : [P.paint[2], '#d8c0a0'];
    const letter = red ? '#e0dcd0' : P.brick[0], keyline = red ? P.signal[0] : null;
    // The panel: solid paint under and round the lettering; worn through to the brick toward its edges.
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const edge = Math.min(x, w - 1 - x, y, h - 1 - y), keep = near[y * w + x];
      const wear = edge < 2 ? 0.45 : 0.03 + (y / h) * 0.08;
      if (!keep && bayer(x, y) * 0.5 + r() * 0.5 < wear) continue;
      px(x, y, ground[(y < 2 || (!keep && (x * 3 + y * 7) % 23 === 0)) ? 1 : 0]);
    }
    // A painted border line, one texel, inset: frames the panel against the brick.
    for (let x = 2; x < w - 2; x++) for (const y of [2, h - 3]) if (r() > 0.12) px(x, y, red ? P.signal[0] : P.paint[1]);
    for (let y = 2; y < h - 2; y++) for (const x of [2, w - 3]) if (r() > 0.12) px(x, y, red ? P.signal[0] : P.paint[1]);
    // A paint run under a few letters, kept off the line below.
    for (let x = 0; x < w; x++) for (let y = 1; y < h; y++) {
      if (!ink[(y - 1) * w + x] || ink[y * w + x] || x % S !== 1 || r() > 0.05) continue;
      for (let k = 0; k < 2 + Math.floor(r() * 4) && y + k < h && !near[(y + k + 2 < h ? y + k + 2 : y + k) * w + x] ; k++) px(x, y + k, red ? letter : P.brick[1]);
    }
    // Lettering: solid, never chipped. On red, a dark keyline one texel down and right.
    if (keyline) for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) if (ink[y * w + x] && !ink[(y + 1) * w + x + 1]) px(x + 1, y + 1, keyline);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (ink[y * w + x]) px(x, y, letter);
    // Grime washes up over the bottom edge, below the lettering.
    for (let i = 0; i < Math.floor(w / 5); i++) { const x = Math.floor(r() * w); for (let k = 0; k < 2 + Math.floor(r() * 3); k++) { const xx = x + (k & 1), yy = h - 1 - (k >> 1); if (xx < w && !near[yy * w + xx]) px(xx, yy, P.grime); } }
  }, { seed: 2072 + text.length, alpha: true });
}

// ---- the materials ----------------------------------------------------------------------------------
let cached = null;
/** The tunnel material set (built once). All rough and non-metallic (the bible); wet and metal
 *  surfaces a little glossier: the floor's puddles via a roughness map, rusted iron at 0.7. */
export const BRICK_SELF = 0.07;
// #280 (critic r11: culvert and grate floors near-void, #10122a over a third of the frame): a cold #2a1a6a-leaning
// fill on the floor and the culvert water, carried by their own texture (emissiveMap = map) so the flags, joints and
// wet strips keep their steps: in the dark a mid flag lands near #2a2a58, a joint near the #101028 floor of the
// grade, a lit arris and the wet glints a step or two above. Linear emissive colours, tuned on the captures.
export const COLD_FILL = { floor: [0.09, 0.07, 0.15], water: [0.45, 0.34, 0.85] };
export const coldFill = (k) => new THREE.Color().setRGB(...COLD_FILL[k]);
export function tunnelMaterials() {
  if (cached) return cached;
  const mat = (map, o = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0, ...o });
  // #279 (critic r10: away from the pools the brick face and mortar both fell to ~#1a1838): the walls carry a faint
  // self-light from their own texture, so mortar (#0c0b1e) stays night and every face keeps its tone in shadow.
  const brick = (map) => { const m = mat(map, { side: THREE.DoubleSide, emissiveMap: map, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: BRICK_SELF }); m.userData.litCap = true; return m; };   // #280 cap, lampRhythm.js
  cached = {
    wallLow: brick(wallLowTexture(0)),
    wallLowB: brick(wallLowTexture(1)),
    wallHigh: brick(wallHighTexture(0)),
    wallHighB: brick(wallHighTexture(1)),
    wallHighC: brick(wallHighTexture(2)),
    wetStone: mat(wetStoneTexture(), { roughness: 0.55, side: THREE.DoubleSide }),
    floor: (() => { const t = floorTexture(); return mat(t, { roughness: 1, roughnessMap: floorRoughness(), emissiveMap: t, emissive: coldFill('floor'), emissiveIntensity: 1 }); })(),   // puddles 0.4 x 1 (#270); #280 cold fill
    vault: (() => { const t = vaultTexture(); const m = mat(t, { roughness: 0.95, emissiveMap: t, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: BRICK_SELF * 0.4 }); m.userData.ribEdge = true; return m; })(),
    waterline: mat(waterlineTexture(), { roughness: 0.5, alphaTest: 0.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    rubble: mat(rubbleTexture(), { roughness: 1, flatShading: true }),
    rust: mat(rustTexture(), { roughness: 0.7 }),
    kerb: mat(kerbTexture(), { side: THREE.DoubleSide }),
    archFace: mat(archFaceTexture(), { side: THREE.DoubleSide }),
    archSoffit: mat(archSoffitTexture(), { side: THREE.DoubleSide }),
    sign: (text) => mat(signTexture(text), { roughness: 1, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
  };
  return cached;
}

/** Every texture in the set with its name, size and the metres one tile covers (for the material sheet). */
export function materialSheetEntries() {
  return [
    ['Wall (lower 1.25 m): Victorian brick', wallLowTexture(0), '2 x 1.25 m'],
    ['Wall (lower), variant B: drain stub', wallLowTexture(1), '2 x 1.25 m'],
    ['Wall (upper): Victorian brick', wallHighTexture(0), '2 x 2 m'],
    ['Wall (upper), variant B: patched brick', wallHighTexture(1), '2 x 2 m'],
    ['Wall (upper), variant C: efflorescence', wallHighTexture(2), '2 x 2 m'],
    ['Floor: concrete, puddles, silt', floorTexture(), '2 x 2 m'],
    ['Vault: brick, soot, calcite', vaultTexture(), '2 x 2 m'],
    ['Wet stone: culvert lining', wetStoneTexture(), '2 x 1.25 m'],
    ['Waterline band (trim)', waterlineTexture(), '1 x 0.375 m'],
    ['Rubble', rubbleTexture(), '1 x 1 m'],
    ['Rusted iron: ladder, grates, pipes', rustTexture(), '1 x 1 m'],
    ['Kerb (trim)', kerbTexture(), '1 m: face, chamfer, top'],
    ['Arch rib face (trim, half, mirrored)', archFaceTexture(), '2 x 1 m'],
    ['Arch rib soffit (trim)', archSoffitTexture(), '1 x 0.5 m'],
    ['Painted sign', signTexture('PUMP RM'), 'sized to its text'],
    ['Painted sign (warning)', signTexture('DANGER - CAVE-IN'), 'sized to its text'],
  ];
}

/** The culvert's flood water (#236), 96 x 96 texels over 3 m (32/m): near-black ink with sparse, flat wet
 *  patches a step lighter and a few 1-3 texel glints, no ripple dashes. Neutral and dark, so the sodium
 *  lamp's pool on it reads as amber (#8a6010 -> #c89a20), not green. Deep water is a step darker. */
export function culvertWaterTexture(deep = false) {
  return pixelTexture(deep ? 't280-water-deep' : 't280-water', 96, 96, (g, px, r, w, h) => {
    const pal = deep ? ['#0a0e12', '#10161a', '#1a2226'] : ['#0e1214', '#161c1e', '#222a2c'];
    g.fillStyle = pal[1]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {                         // wet patches: flat, blocky, a step lighter or darker
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h), rx = 3 + Math.floor(r() * 6), ry = 2 + Math.floor(r() * 3), c = i % 3 ? pal[0] : pal[2];
      for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x * x) / (rx * rx) + (y * y) / (ry * ry) < 1) px((cx + x + w) % w, (cy + y + h) % h, c);
    }
    // #280 (critic r11: a near-void floor): long wet strips a step lighter, running with the flow, each with
    // 1-3 texel #8090d0 glints, so the surface reads in two or three value steps.
    for (let i = 0; i < 9; i++) {
      const x = Math.floor(r() * w), y = Math.floor(r() * h), len = 8 + Math.floor(r() * 18);
      for (let k = 0; k < len; k++) px((x + k) % w, y, pal[2]);
      for (let k = 2; k < len; k += 6 + Math.floor(r() * 5)) { const n = 1 + Math.floor(r() * 3); for (let j = 0; j < n; j++) px((x + k + j) % w, y, '#8090d0'); }
    }
  }, { seed: deep ? 2367 : 2366 });
}
