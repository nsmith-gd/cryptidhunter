import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pixelTexture, pixelMaterial, reedTexture, plankTexture, rng } from './pixelTex.js';
import { RAMPS } from './palette.js';

// Lake-shore art kit (Lake Simcoe, #157): painted pixel textures for beach sand, shore granite,
// birch bark and carved sign boards, plus birch and reed prototypes for the forest kit. Same
// rules as the rest of the art: low-res canvases, palette ramps, outlines, nearest sampling.

const TAU = Math.PI * 2;

// Smooth tiling value noise on a w x h grid (cells per axis), for painting.
function tileNoise(r, w, h, cells) {
  const g = Array.from({ length: cells * cells }, () => r());
  const at = (i, j) => g[((j % cells) + cells) % cells * cells + (((i % cells) + cells) % cells)];
  return (x, y) => {
    const fx = (x / w) * cells, fy = (y / h) * cells, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
    const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    return (at(i, j) * (1 - su) + at(i + 1, j) * su) * (1 - sv) + (at(i, j + 1) * (1 - su) + at(i + 1, j + 1) * su) * sv;
  };
}
// Ordered-dither band pick (keeps gradients as crisp pixel steps).
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const band = (v, x, y, lo, hi) => {
  const d = BAYER[(y % 4) * 4 + (x % 4)] / 16 - 0.5;
  return Math.max(lo, Math.min(hi, Math.round(lo + (v + d * 0.18) * (hi - lo))));
};

const SAND = ['#2a2420', '#423a30', '#5c5040', '#76684f', '#8f8060', '#a89772', '#c2b088'];

/** Beach sand, 64 x 64 (2 m): fine grain, ripple lines from the wind, pebbles, shell flecks, wrack. */
export function sandTexture() {
  return pixelTexture('shore-sand', 64, 64, (g, px, r, w, h) => {
    const n = tileNoise(r, w, h, 4), m = tileNoise(r, w, h, 16);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ripple = Math.sin((y + n(x, y) * 10) * (TAU / 8)) * 0.08;          // wind ripples
      px(x, y, SAND[band(0.5 + (n(x, y) - 0.5) * 0.4 + (m(x, y) - 0.5) * 0.35 + ripple, x, y, 2, 5)]);
    }
    for (let k = 0; k < 260; k++) px(Math.floor(r() * w), Math.floor(r() * h), SAND[r() < 0.5 ? 1 : 6]);   // grains
    const K = RAMPS.rock;
    for (let k = 0; k < 16; k++) {                                                // pebbles
      const x = Math.floor(r() * w), y = Math.floor(r() * h), t = 3 + Math.floor(r() * 3);
      px(x, y, K[t]); px(x + 1, y, K[t - 1]); px(x, y - 1, K[Math.min(6, t + 1)]);
      px(x + 1, y + 1, SAND[0]); px(x + 2, y, SAND[1]);
    }
    for (let k = 0; k < 6; k++) { const x = Math.floor(r() * w), y = Math.floor(r() * h); px(x, y, '#d8d0bc'); px(x + 1, y, '#b8ae98'); }   // shell bits
    for (let k = 0; k < 3; k++) {                                                 // dark wrack / twigs
      let x = r() * w, y = r() * h; const a = r() * TAU;
      for (let s = 0; s < 6; s++) { x += Math.cos(a); y += Math.sin(a) * 0.4; px(Math.round(x), Math.round(y), RAMPS.bark[2]); }
    }
  }, { seed: 1571 });
}

/** Shore granite (bluff top, ridge), 64 x 64 (2 m): pink-grey feldspar, cracks, lichen rosettes. */
export function graniteTexture() {
  return pixelTexture('shore-granite', 64, 64, (g, px, r, w, h) => {
    // Darker and warmer than boulder rock: the bluff top faces the moon square-on.
    const K = ['#121316', '#1c1d22', '#26262b', '#323034', '#3e3a3a', '#4c4644', '#5c5450'], n = tileNoise(r, w, h, 4), m = tileNoise(r, w, h, 12);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, K[band(0.5 + (n(x, y) - 0.5) * 0.5 + (m(x, y) - 0.5) * 0.4, x, y, 1, 4)]);
    for (let k = 0; k < 90; k++) px(Math.floor(r() * w), Math.floor(r() * h), r() < 0.6 ? '#6a5a58' : K[5]);   // feldspar flecks
    for (let k = 0; k < 5; k++) {                                                 // cracks with a lit lip
      let x = r() * w, y = r() * h, a = r() * TAU;
      for (let s = 0; s < 18; s++) { a += (r() - 0.5) * 0.6; x += Math.cos(a); y += Math.sin(a); px(Math.round(x), Math.round(y), K[0]); px(Math.round(x), Math.round(y) - 1, K[5]); }
    }
    const L = RAMPS.lichen;                                                       // lichen rosettes
    for (let k = 0; k < 7; k++) {
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h), rad = 1 + Math.floor(r() * 3);
      for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) if (dx * dx + dy * dy <= rad * rad && r() < 0.75) px(cx + dx, cy + dy, L[1 + Math.floor(r() * 3)]);
    }
  }, { seed: 1572 });
}

/** Birch bark, 32 x 64: chalky cream with black lenticel dashes, dark knots and peeling curls. */
export function birchBarkTexture() {
  return pixelTexture('shore-birch', 32, 64, (g, px, r, w, h) => {
    const C = ['#3a3836', '#7c776c', '#a69f8e', '#c4bca8', '#d8d0bc'];
    const n = tileNoise(r, w, h, 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, C[band(0.6 + (n(x, y) - 0.5) * 0.5, x, y, 2, 4)]);
    for (let k = 0; k < 34; k++) {                                                // lenticels: short horizontal dashes
      const x = Math.floor(r() * w), y = Math.floor(r() * h), len = 2 + Math.floor(r() * 5);
      for (let i = 0; i < len; i++) px(x + i, y, C[0]);
      if (r() < 0.5) px(x, y + 1, C[1]);
    }
    for (let k = 0; k < 4; k++) {                                                 // black branch scars (chevrons)
      const x = Math.floor(r() * w), y = Math.floor(r() * h);
      for (let i = -3; i <= 3; i++) { px(x + i, y + Math.abs(i) / 2, '#1e1c1c'); px(x + i, y + 1 + Math.abs(i) / 2, C[0]); }
    }
    for (let k = 0; k < 6; k++) {                                                 // peeling curls (warm underbark)
      const x = Math.floor(r() * w), y = Math.floor(r() * h);
      px(x, y, '#b07a58'); px(x + 1, y, '#8a5a40'); px(x, y - 1, C[4]);
    }
  }, { seed: 1573 });
}

/** A carved wooden sign board with a name burnt in (nearest-sampled canvas text). */
export function signTexture(text) {
  return pixelTexture(`shore-sign-${text}`, 64, 16, (g, px, r, w, h) => {
    const W = RAMPS.wood;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, W[(y === 0 ? 6 : y === h - 1 ? 2 : (y % 5 === 0 ? 3 : 4 + (r() < 0.15 ? 1 : 0)))]);
    for (let x = 0; x < w; x++) { px(x, 0, W[5]); px(x, h - 1, W[1]); }
    g.fillStyle = RAMPS.bark[0];
    g.font = 'bold 9px monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text.toUpperCase(), w / 2, h / 2 + 1);
    px(2, h / 2, RAMPS.rust[3]); px(w - 3, h / 2, RAMPS.rust[3]);                  // nail heads
  }, { seed: 1574 });
}

/** Trailhead map board: a weathered paper map pinned under a little roof. */
export function mapBoardTexture() {
  return pixelTexture('shore-mapboard', 32, 24, (g, px, r, w, h) => {
    const P = ['#8a8270', '#a89e86', '#c2b89c'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, P[1 + (r() < 0.3 ? 1 : 0) - (r() < 0.1 ? 1 : 0)]);
    for (let x = 0; x < w; x++) { const z = Math.round(9 + 3 * Math.sin(x / 4) + 2 * Math.sin(x / 1.7)); for (let y = 0; y < z; y++) px(x, y, y === z - 1 ? '#3a5a6a' : '#5a7a8a'); }   // the lake
    for (let k = 0; k < 18; k++) { const x = Math.floor(r() * w), y = 13 + Math.floor(r() * 10); px(x, y, '#4a6a3a'); }   // woods
    for (let x = 4; x < 28; x++) px(x, Math.round(15 + Math.sin(x / 3) * 2), '#8a3a22');   // red trail line
    px(25, 20, '#c8402a'); px(26, 20, '#c8402a'); px(25, 21, '#c8402a');           // you-are-here
    for (let x = 0; x < w; x++) { px(x, 0, '#5a5040'); px(x, h - 1, '#5a5040'); }
  }, { seed: 1575 });
}

/**
 * Add lake-shore prototypes to a ForestKit: birch clumps ('birch:0..2') and reed beds ('reed:0..1').
 * Registers its own materials on the kit before defining.
 */
export function addShorePrototypes(kit, seed = 1576) {
  const r = rng(seed);
  kit.mats.birchBark = pixelMaterial(birchBarkTexture());
  kit.mats.reed0 = new THREE.MeshLambertMaterial({ map: reedTexture(0), side: THREE.DoubleSide, alphaTest: 0.5 });
  kit.mats.reed1 = new THREE.MeshLambertMaterial({ map: reedTexture(1), side: THREE.DoubleSide, alphaTest: 0.5 });
  // Birch: 1-3 slender leaning white stems (unit height), a loose crown of leaf clumps up top.
  for (let v = 0; v < 3; v++) {
    const bark = [], leaf = [], sprig = [];
    const stems = v + 1;
    for (let s = 0; s < stems; s++) {
      const lean = stems === 1 ? 0.03 : 0.07 + r() * 0.06, a = (s / stems) * TAU + r();
      const hgt = 1 - s * 0.12;
      const g = new THREE.CylinderGeometry(0.010, 0.022, hgt, 6, 4, true);
      g.translate(0, hgt / 2, 0);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {                    // bend the stem outward as it rises
        const t = p.getY(k) / hgt;
        p.setX(k, p.getX(k) + Math.cos(a) * lean * t * t * hgt * 1.6);
        p.setZ(k, p.getZ(k) + Math.sin(a) * lean * t * t * hgt * 1.6);
      }
      const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.5, uv.getY(k) * 6 * hgt);
      bark.push(g);
      const tx = Math.cos(a) * lean * hgt * 1.6, tz = Math.sin(a) * lean * hgt * 1.6;
      // Crown: clumps strung down the upper half of the stem, smaller at the top.
      for (let c = 0; c < 5; c++) {
        const t = 0.5 + c * 0.11, sc = 0.13 - c * 0.012 + r() * 0.03;
        const b = new THREE.IcosahedronGeometry(1, 1);
        const bp = b.attributes.position;
        for (let k = 0; k < bp.count; k++) bp.setXYZ(k, bp.getX(k) * (1 + (r() - 0.5) * 0.4), bp.getY(k) * (0.75 + (r() - 0.5) * 0.3), bp.getZ(k) * (1 + (r() - 0.5) * 0.4));
        b.scale(sc, sc * 0.85, sc);
        const off = (r() - 0.5) * 0.08, oa = r() * TAU;
        b.translate(tx * t * t + Math.cos(oa) * off, t * hgt, tz * t * t + Math.sin(oa) * off);
        leaf.push(b);
      }
      for (let k = 0; k < 8; k++) {                          // drooping sprays off the crown edge
        const t = 0.55 + r() * 0.4, sa = r() * TAU, len = 0.08 + r() * 0.05;
        const c = new THREE.PlaneGeometry(len * 0.8, len); c.translate(0, -len / 2, 0); c.rotateY(sa);
        c.translate(tx * t * t + Math.cos(sa) * 0.1, t * hgt, tz * t * t + Math.sin(sa) * 0.1);
        sprig.push(c);
      }
    }
    // Birch prototypes are unit height, so the leaf clumps would be scaled by the tree height too:
    // that is intended (instance scale = [w, h, w] with w ~ h * 0.55 keeps the crown in proportion).
    kit.protos.set(`birch:${v}`, { parts: [
      { mat: kit.mats.birchBark, geo: mergeGeometries(bark.map(clean)) },
      { mat: kit.mats.bush1, geo: mergeGeometries(leaf.map(clean)) },
      { mat: kit.mats.sprig1, geo: mergeGeometries(sprig.map(clean)) },
    ], cast: true });
    kit.instances.set(`birch:${v}`, []);
  }
  // Reed beds: a fan of crossed cards (real size, about 1.2 m tall).
  for (let v = 0; v < 2; v++) {
    const cards = [];
    for (let i = 0; i < 4; i++) {
      const wd = 0.9 + r() * 0.5, ht = 1.0 + r() * 0.5;
      const c = new THREE.PlaneGeometry(wd, ht); c.translate((r() - 0.5) * 0.4, ht / 2 - 0.05, 0); c.rotateY((i / 4) * Math.PI + r() * 0.3);
      cards.push(c);
    }
    kit.protos.set(`reed:${v}`, { parts: [{ mat: kit.mats[`reed${v}`], geo: mergeGeometries(cards.map(clean)) }], cast: false });
    kit.instances.set(`reed:${v}`, []);
  }
}

// Merge-ready: non-indexed with position / normal / uv only.
function clean(g) {
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
  n.computeVertexNormals();
  return n;
}

// #450 A 5×7 pixel font for the name boards: crisp 1-texel strokes (look bible: "signage uses crisp pixel lettering at a
// 1-texel stroke"), so the letters stay sharp at 540 rows instead of a smeared canvas font.
const GLYPHS = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'], B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'], D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'], F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'], H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'], J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'], L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'], N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'], P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'], R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'], T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'], V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'], X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'], Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};
/** Texels wide a name board needs for `text` (5-px glyphs, 1-px gaps, 4-px margins). */
export const nameBoardWidth = (text) => text.length * 6 - 1 + 8;
export const NAME_BOARD_H = 13;
/** #450 A wayfinding name board: a bevelled plank face with the name burnt in, in the 5×7 pixel font. */
export function nameBoardTexture(text) {
  const T = text.toUpperCase(), w = nameBoardWidth(T), h = NAME_BOARD_H;
  return pixelTexture(`shore-name-${T}`, w, h, (g, px, r) => {
    const face = ['#6a4a28', '#a07a48', '#c8a888'];   // fur-mid / fur-tip / beige painted: a weathered pale plank
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const band = y < 4 ? 2 : y < 9 ? 1 : 0, dith = ((x + y) & 1) && (y === 4 || y === 9);   // 3 bands, Bayer seam
      px(x, y, face[Math.max(0, band - (dith ? 1 : 0) - (r() < 0.06 ? 1 : 0))]);
    }
    for (let x = 0; x < w; x++) { px(x, 0, '#d0b098'); px(x, h - 1, '#3a2a1a'); }   // 1-texel bevel: lit top lip, dark under-edge
    for (let y = 0; y < h; y++) { px(0, y, '#3a2a1a'); px(w - 1, y, '#3a2a1a'); }
    for (let k = 0; k < 3; k++) { const gx = 2 + Math.floor(r() * (w - 6)); px(gx, h - 2, '#5a3a2a'); px(gx + 1, h - 2, '#5a3a2a'); }   // scuffs low on the board
    let cx = 4;
    for (const ch of T) {
      const gl = GLYPHS[ch] ?? GLYPHS[' '];
      for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) if (gl[y][x] === '1') px(cx + x, 3 + y, '#3a2814');
      cx += 6;
    }
    px(2, Math.floor(h / 2), '#6a2a1a'); px(w - 3, Math.floor(h / 2), '#6a2a1a');   // rusty nail heads
  }, { seed: 4500 });
}
