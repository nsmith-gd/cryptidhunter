import { pixelTexture } from './pixelTex.js';

// #364 Pixel textures for the Oro-Medonte meadow and ground cover: cutout cards (alpha, alphaTest only: no blending)
// for tall grass, the five wildflowers, sedge and bracken, and leaf masses for the two shrubs. Look bible v1 palette:
// greens from the moss ramp, dry stems toward the dry reed #c8a868, nothing brighter than the birch white #e0dcd0.
// Cards are 32 x 32 (a 1 m card: 32 texels/m) unless noted; nearest sampled.

// #372 one hue-shifted ramp, violet-brown at the foot to swamp moss lit (was green-black at the foot, which the day
// grade turned to plum strokes)
const G = ['#3a2a2a', '#4e4a2c', '#6a6a38', '#7e7e3c', '#8a8a40'];   // stem / leaf greens, dark to lit
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const DRY = ['#5a4a2a', '#8a7440', '#a89850', '#c8a868'];             // late-summer straw
const flower = (px, x, y, c, lit) => { px(x, y, c); px(x + 1, y, c); px(x, y - 1, lit); px(x + 1, y - 1, c); };

/** A stem from the card's bottom up to (x, top), wandering a texel, in greens (or straw). */
function stem(px, r, x, top, h, pal = G) {
  for (let y = h - 1; y >= top; y--) { px(x, y, pal[y < top + 4 ? 3 : 2]); if (r() < 0.15) x += r() < 0.5 ? -1 : 1; }
  return x;
}

/** Tall meadow grass, v 0 green, 1 going to seed (straw tips), 2 mostly dry. #372 Each blade is banded along its
 *  height in four values (foot, mid, lit, tip), dithered with a 4x4 Bayer only at the band edges. */
export function meadowGrassCard(v = 0) {
  return pixelTexture(`oroMeadowGrass${v}`, 32, 32, (g, px, r, w, h) => {
    const GREEN = [G[1], G[2], G[3], G[4]], STRAW = [G[1], DRY[1], DRY[2], DRY[3]];
    for (let b = 0; b < 22; b++) {
      let x = 1 + Math.floor(r() * 30); const top = 2 + Math.floor(r() * 14), lean = r() < 0.5 ? -1 : 1;
      const dry = r() < [0.06, 0.35, 0.8][v], P = dry ? STRAW : GREEN;
      for (let y = h - 1; y >= top; y--) {
        const t = ((h - 1 - y) / Math.max(1, h - 1 - top)) * 3.2 + (BAYER[y & 3][x & 3] / 16 - 0.5) * 0.35;
        px(x, y, P[Math.max(0, Math.min(3, Math.floor(t + 0.3)))]);
        if (r() < 0.12) x += lean;
      }
      if (dry && r() < 0.6) for (let k = 0; k < 4; k++) px(x + (k % 2), top - k, DRY[2 + (k % 2)]);   // a seed head
    }
  }, { seed: 3640 + v, alpha: true });
}

/** Goldenrod: arching plumes of tiny yellow heads on leafy stems (about 1.1 m). */
export function goldenrodCard() {
  return pixelTexture('oroGoldenrod', 32, 32, (g, px, r, w, h) => {
    const Y = ['#7a5a18', '#b08420', '#d0a428', '#e0bc40'];
    for (let s = 0; s < 5; s++) {
      const x0 = 4 + s * 6 + Math.floor(r() * 3), top = 3 + Math.floor(r() * 6);
      const x = stem(px, r, x0, top + 4, h);
      for (let k = 0; k < 6; k++) px(x0 + (r() < 0.5 ? -1 : 1), top + 8 + k * 3, G[3]);   // leaves
      for (let k = 0; k < 14; k++) {   // the plume: arching one way, heads lit on top
        const t = k / 13, px0 = x + Math.round(t * 5), py = top + Math.round(Math.sin(t * 2.4) * -2 + t * 6);
        px(px0, py, Y[2]); px(px0, py - 1, Y[3]); if (r() < 0.5) px(px0 + 1, py + 1, Y[1]);
      }
    }
  }, { seed: 3650, alpha: true });
}

/** New England aster: bushy stems with lilac-purple daisies, yellow eyes (about 0.8 m). */
export function asterCard() {
  return pixelTexture('oroAster', 32, 32, (g, px, r, w, h) => {
    for (let s = 0; s < 6; s++) { const x = 3 + s * 5 + Math.floor(r() * 3); stem(px, r, x, 8 + Math.floor(r() * 8), h); }
    for (let i = 0; i < 16; i++) {
      const x = 2 + Math.floor(r() * 28), y = 4 + Math.floor(r() * 16);
      px(x - 1, y, '#5a4a90'); px(x + 1, y, '#7a64b0'); px(x, y - 1, '#a08ad0'); px(x, y + 1, '#5a4a90'); px(x, y, '#c89a28');
    }
  }, { seed: 3651, alpha: true });
}

/** Black-eyed Susan: yellow-orange rays round a dark brown cone (about 0.6 m). */
export function susanCard() {
  return pixelTexture('oroSusan', 32, 32, (g, px, r, w, h) => {
    for (let s = 0; s < 5; s++) {
      const x0 = 4 + s * 6 + Math.floor(r() * 2), top = 8 + Math.floor(r() * 10), x = stem(px, r, x0, top + 2, h);
      // #389 bigger heads that read from 1 m: a ring of drooping yellow rays round a 2 x 2 dark cone
      for (let dx = -3; dx <= 4; dx++) px(x + dx, top + (Math.abs(dx - 0.5) > 2.5 ? 1 : 0), Math.abs(dx - 0.5) > 2.5 ? '#b07018' : '#e0a828');
      for (let dx = -2; dx <= 3; dx++) px(x + dx, top - 1, dx === 0 || dx === 1 ? '#e8b830' : '#d8a020');
      px(x - 1, top + 1, '#b07018'); px(x + 2, top + 1, '#b07018'); px(x, top - 2, '#f0c040'); px(x + 1, top - 2, '#d8a020');
      px(x, top, '#3a2a1a'); px(x + 1, top, '#2a1a14'); px(x, top - 1, '#4a3424'); px(x + 1, top - 1, '#3a2a1a');
      if (r() < 0.5) { px(x - 1, top + 6, G[3]); px(x - 2, top + 7, G[3]); }
    }
  }, { seed: 3652, alpha: true });
}

/** Common milkweed: a stout stalk, broad paired oval leaves, dusky pink flower balls (about 1 m). */
export function milkweedCard() {
  return pixelTexture('oroMilkweed', 32, 32, (g, px, r, w, h) => {
    for (let s = 0; s < 2; s++) {
      const x = 9 + s * 13 + Math.floor(r() * 3), top = 3 + Math.floor(r() * 4);
      for (let y = h - 1; y >= top + 4; y--) { px(x, y, G[2]); px(x + 1, y, G[1]); }
      for (let k = 0; k < 4; k++) {   // paired broad leaves, a lit midrib
        const y = top + 8 + k * 5;
        for (let d = 1; d <= 4; d++) for (const sx of [-1, 1]) { px(x + sx * d + (sx > 0 ? 1 : 0), y - (d > 2 ? 1 : 0), d === 4 ? G[2] : G[3]); px(x + sx * d + (sx > 0 ? 1 : 0), y + 1, G[1]); }
      }
      for (let yy = -2; yy <= 2; yy++) for (let xx = -3; xx <= 3; xx++) if (xx * xx + yy * yy * 2 <= 9) px(x + xx, top + yy, yy < 0 ? '#c890a8' : (xx + yy) % 2 ? '#9a6080' : '#b07898');   // the umbel
    }
  }, { seed: 3653, alpha: true });
}

/** Queen Anne's lace: thin stems, flat off-white umbels (a dark floret in the middle), about 0.8 m. */
export function laceCard() {
  return pixelTexture('oroLace', 32, 32, (g, px, r, w, h) => {
    for (let s = 0; s < 5; s++) {
      const x0 = 3 + s * 6 + Math.floor(r() * 3), top = 5 + Math.floor(r() * 10), x = stem(px, r, x0, top + 1, h);
      for (let k = -3; k <= 3; k++) { px(x + k, top, Math.abs(k) === 3 ? '#a8a49c' : '#d8d4c8'); if (Math.abs(k) < 3) px(x + k, top - 1, '#c8c4bc'); }
      px(x, top, '#4a2a30');
      for (let k = -2; k <= 2; k += 2) px(x + k, top + 1, '#a8a49c');
    }
  }, { seed: 3654, alpha: true });
}

/** Sedge: arching narrow blades from a tussock, olive green with dry tips (wet margins). */
export function sedgeCard() {
  return pixelTexture('oroSedge', 32, 32, (g, px, r, w, h) => {
    for (let b = 0; b < 26; b++) {
      const dir = r() < 0.5 ? -1 : 1, top = 6 + Math.floor(r() * 12); let x = 14 + Math.floor(r() * 5);
      for (let y = h - 1; y >= top; y--) { px(x, y, y < top + 3 ? DRY[2] : y > h - 5 ? '#2a3a1a' : (y % 3 ? '#5a6a2a' : '#7a8a3a')); if ((h - y) > 6 && r() < 0.35) x += dir; }
    }
  }, { seed: 3655, alpha: true });
}

/** Bracken frond, 16 x 32: a central rachis, paired pinnae tapering to the tip (laid on an arching card). */
export function brackenCard() {
  return pixelTexture('oroBracken', 16, 32, (g, px, r, w, h) => {
    for (let y = 1; y < h; y++) {
      px(8, y, G[1]);
      const half = Math.round(6 * Math.min(1, (y / h) * 1.6) * (1 - y / (h * 1.15)) + 1);
      if (y % 2 === 0) for (let k = 1; k <= half; k++) { px(8 - k, y, k === half ? G[2] : G[3]); px(8 + k, y, k === half ? G[2] : G[4]); px(8 + k, y + 1, G[2]); }
    }
  }, { seed: 3656, alpha: true });
}

// #425 raspberry: soft mid-green with pale leaf undersides and a few red berries; juniper: dense blue-green needles
// with the odd frosted blue berry
const SHRUB_LEAF = {
  sumac: ['#141e14', '#2a3e1c', '#40602a', '#5a7c30', '#8a5a2a'], dogwood: ['#121c16', '#24381e', '#385628', '#527030', '#6e8a3a'],
  raspberry: ['#16201a', '#2a4024', '#42602e', '#6a8048', '#8a2a2a'], juniper: ['#101a1c', '#1e3230', '#2e4a40', '#46604e', '#7a8a9a'],
};
const SHRUB_SEED = { sumac: 3657, dogwood: 3658, raspberry: 4251, juniper: 4252 };

/** Shrub leaf masses, 32 x 32 (tiles): dogwood's opposite oval leaves, sumac's long leaflets turning at the tips. */
export function shrubLeafTexture(kind) {
  return pixelTexture(`oroShrub_${kind}`, 32, 32, (g, px, r, w, h) => {
    const P = SHRUB_LEAF[kind] ?? SHRUB_LEAF.dogwood;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, P[1]);
    if (kind === 'juniper') {   // short needle strokes on the diagonal, dark between
      for (let i = 0; i < 140; i++) { const cx = Math.floor(r() * w), cy = Math.floor(r() * h), c = P[2 + (i % 2)]; px(cx, cy, c); px(cx + 1, cy - 1, c); }
      for (let i = 0; i < 7; i++) px(Math.floor(r() * w), Math.floor(r() * h), P[4]);
    } else for (let i = 0; i < 60; i++) {
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h);
      if (kind === 'sumac') { for (let k = 0; k < 4; k++) px(cx + k, cy - (k >> 1), k === 3 && r() < 0.3 ? P[4] : P[2 + (k % 2)]); }
      else if (kind === 'raspberry') { px(cx, cy, P[2]); px(cx + 1, cy, P[3]); px(cx + 2, cy, P[2]); px(cx + 1, cy - 1, P[2]); if (i % 9 === 0) px(cx + 1, cy + 1, P[4]); }
      else { px(cx, cy, P[2]); px(cx + 1, cy, P[3]); px(cx, cy - 1, P[3]); px(cx + 1, cy - 1, P[4]); px(cx + 2, cy, P[2]); }
    }
    for (let i = 0; i < 20; i++) px(Math.floor(r() * w), Math.floor(r() * h), P[0]);
  }, { seed: SHRUB_SEED[kind] ?? 3658 });
}

/** #425 Ostrich fern, 16 x 32: a feather-shaped frond, widest two-thirds up, the pinnae paired off a pale rib. */
export function ostrichFernCard() {
  return pixelTexture('oroOstrichFern', 16, 32, (g, px, r, w, h) => {
    for (let y = 1; y < h; y++) {
      px(8, y, G[2]);
      const t = 1 - y / h, half = Math.round(7 * Math.sin(Math.min(1, t * 1.35) * Math.PI) ** 0.8 * (y > h - 6 ? (h - y) / 6 : 1));
      if (y % 2 === 1) for (let k = 1; k <= half; k++) { px(8 - k, y, k === half ? G[2] : G[3]); px(8 + k, y, k === half ? G[3] : G[4]); if (k < half) px(8 + k, y + 1, G[2]); }
    }
  }, { seed: 4253, alpha: true });
}

/** Red-osier dogwood stems / sumac's velvet branches, 16 x 16. */
export function shrubStemTexture(kind) {
  return pixelTexture(`oroShrubStem_${kind}`, 16, 16, (g, px, r, w, h) => {
    const P = kind === 'sumac' ? ['#2a1a14', '#4a3424', '#6a4e36', '#86684a'] : kind === 'raspberry' ? ['#24141e', '#422430', '#62383e', '#80564e'] : ['#2a0e10', '#5a1a18', '#8a2a20', '#a84030'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, P[x < 4 ? 1 : x > 11 ? 1 : 2]);
    for (let i = 0; i < 8; i++) px(Math.floor(r() * w), Math.floor(r() * h), P[r() < 0.5 ? 0 : 3]);
  }, { seed: kind === 'sumac' ? 3659 : kind === 'raspberry' ? 4254 : 3660 });
}

/** Sumac's fruit cone, 8 x 8: dark crimson clusters. */
export function sumacFruitTexture() {
  return pixelTexture('oroSumacFruit', 8, 8, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, (x + y) % 2 ? '#6a1a1c' : '#8a2424');
    for (let i = 0; i < 6; i++) px(Math.floor(r() * w), Math.floor(r() * h), '#a83a30');
  }, { seed: 3661 });
}

// #386 Under the lake. Olive-brown water plants (the green-brown murk tints them further).
const WEED = ['#22301a', '#3a4e22', '#5a722c', '#7e9238', '#a8a84a'];   // #389 lifted so the beds read through the murk
/** Pondweed, 16 x 32: a wavering stem with broad oval leaves alternating up it, lit edge on one side. */
export function pondweedCard() {
  return pixelTexture('oroPondweed', 16, 32, (g, px, r, w, h) => {
    let x = 8;
    for (let y = h - 1; y >= 2; y--) {
      px(x, y, WEED[1]);
      if (y % 5 === 2) {   // a leaf: an oval 4-6 texels long out to one side
        const dir = (y / 5) % 2 ? 1 : -1, L = 4 + Math.floor(r() * 3);
        for (let k = 1; k <= L; k++) for (let t = -1; t <= 1; t++) if (Math.abs(t) < 1.4 * Math.sin((Math.PI * k) / (L + 1))) px(x + dir * k, y - Math.round(k * 0.4) + t, t < 0 ? WEED[4] : t ? WEED[2] : WEED[3]);
      }
      if (r() < 0.25) x += r() < 0.5 ? -1 : 1; x = Math.max(4, Math.min(11, x));
    }
  }, { seed: 3861, alpha: true });
}
/** Eelgrass (tape grass), 16 x 32: long flat ribbons from the bed, a lit centre stripe, ragged tips. */
export function eelgrassCard() {
  return pixelTexture('oroEelgrass', 16, 32, (g, px, r, w, h) => {
    for (let b = 0; b < 7; b++) {
      let x = 2 + Math.floor(r() * 12); const top = 1 + Math.floor(r() * 10), dir = r() < 0.5 ? -1 : 1;
      for (let y = h - 1; y >= top; y--) {
        px(x, y, y > h - 4 ? WEED[0] : WEED[2]); px(x + 1, y, y < top + 2 ? WEED[1] : y % 4 ? WEED[3] : WEED[4]);
        if (h - y > 10 && r() < 0.18) x += dir;
      }
    }
  }, { seed: 3862, alpha: true });
}

/** #427 Water milfoil, 16 x 48: a tall stem with feathery whorls every few texels (fine combed leaves out both sides),
 *  thinning to a bare tip; the lit side on the left. */
export function milfoilCard() {
  return pixelTexture('oroMilfoil', 16, 48, (g, px, r, w, h) => {
    let x = 8;
    for (let y = h - 1; y >= 3; y--) {
      px(x, y, WEED[0]);
      if (y % 3 === 0) {   // a whorl: comb-tooth leaflets 2-5 texels out each side, shorter toward the top
        const L = Math.max(2, Math.round(5 * (y / h)) + (r() < 0.4 ? 1 : 0));
        for (let k = 1; k <= L; k++) { px(x - k, y - (k > 2 ? 1 : 0), k === L ? WEED[4] : WEED[3]); px(x + k, y - (k > 2 ? 1 : 0), k === L ? WEED[2] : WEED[1]); }
      }
      if (r() < 0.2) x += r() < 0.5 ? -1 : 1; x = Math.max(5, Math.min(10, x));
    }
  }, { seed: 4271, alpha: true });
}
/** #427 Tall (floating-leaf) pondweed, 16 x 48: a long wavering stem with narrow strap leaves angling up, a few broader
 *  leaves near the top that reach toward the light. */
export function tallPondweedCard() {
  return pixelTexture('oroTallPondweed', 16, 48, (g, px, r, w, h) => {
    let x = 7;
    for (let y = h - 1; y >= 1; y--) {
      px(x, y, WEED[1]);
      if (y % 6 === 3) {
        const dir = (y / 6) % 2 ? 1 : -1, L = y < h / 3 ? 5 + Math.floor(r() * 2) : 3 + Math.floor(r() * 2), wide = y < h / 3;
        for (let k = 1; k <= L; k++) { px(x + dir * k, y - Math.round(k * 0.7), wide && k > 1 && k < L ? WEED[4] : WEED[3]); if (wide && k > 1 && k < L) px(x + dir * k, y - Math.round(k * 0.7) + 1, WEED[2]); }
      }
      if (r() < 0.22) x += r() < 0.5 ? -1 : 1; x = Math.max(4, Math.min(11, x));
    }
  }, { seed: 4272, alpha: true });
}

/** #389 Lily pad, 16 x 16: a green pad mottled darker, a few pale veins from the middle, a rust-red rim in places. */
export function lilyPadTexture() {
  return pixelTexture('oroLilyPad', 16, 16, (g, px, r, w, h) => {
    const P = ['#2a3a1c', '#3e5a24', '#56782c', '#729438', '#9aa84a'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, P[2]);
    for (let i = 0; i < 40; i++) px(Math.floor(r() * w), Math.floor(r() * h), P[r() < 0.6 ? 1 : 3]);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; for (let d = 1; d < 8; d += 1) px(8 + Math.round(Math.cos(a) * d), 8 + Math.round(Math.sin(a) * d), P[4]); }
    for (let i = 0; i < 10; i++) px(Math.floor(r() * w), r() < 0.5 ? 0 : h - 1, '#8a4a2a');
  }, { seed: 3891 });
}

/** #389 Stems in the water, 16 x 16: lily stems olive-brown, the shallow-edge reeds green going to straw. */
export function waterStemTexture(kind) {
  return pixelTexture(`oroWaterStem_${kind}`, 16, 16, (g, px, r, w, h) => {
    const P = kind === 'reed' ? ['#3a3e1c', '#5e6a2c', '#8a8a3c', '#c8a868'] : ['#2e2a18', '#4e4a26', '#6e6a30', '#8a8040'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, P[x < 5 ? 1 : x > 10 ? 1 : 2]);
    for (let i = 0; i < 10; i++) px(Math.floor(r() * w), Math.floor(r() * h), P[r() < 0.5 ? 0 : 3]);
  }, { seed: kind === 'reed' ? 3892 : 3893 });
}
