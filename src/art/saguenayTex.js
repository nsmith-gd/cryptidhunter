import { pixelTexture } from './pixelTex.js';

// #349 Pixel textures for the Saguenay rock-and-woods kit (Oro-Medonte): speckled grey granite, bright
// yellow-green moss caps, pale birch bark with dark flecks, roots, broad understory leaves and red-brown leaf
// litter. Painted straight from the look bible's palette (granite #8a88a8, moss #8a8a40, birch #e0dcd0, umber
// #3a2a1a) plus the master palette's rock / moss / litter ramps: each ramp is 4-6 hue-shifted values (shadows lean
// violet, lights lean warm) with a one-texel darkest outline on cracks and fissures. Nearest sampled, 32 texels/m
// on world surfaces (a 32 px tile covers 1 m).

const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];

// Granite: violet-grey in shadow up to the cold-lit concrete grey, a warm lichen light on top.
export const GRANITE = ['#1e1f2e', '#2f3042', '#45465a', '#5e5e72', '#77768e', '#8a88a8', '#a3a0b4'];
// Moss: deep green to the bright yellow-green of the references (#8a8a40 swamp moss and the moss ramp's top).
export const MOSS = ['#1a2a1a', '#2f4a1f', '#4c6d2d', '#678838', '#8a8a40', '#a4ad4c'];
// Birch: umber flecks, a cold shadow grey, the bible's birch white as the brightest lit value.
export const BIRCH = ['#2a2030', '#3a2a1a', '#6a6478', '#a8a4a8', '#c8c4bc', '#e0dcd0'];
// Leaf litter: umber gaps, rust and red-brown leaves, a few amber ones.
export const LITTER = ['#24151a', '#3a2a1a', '#5b2c20', '#7a3e24', '#98552b', '#b56f36', '#c89a48'];

/** Speckled granite, 32 x 32 (tiles). v 0 boulder grey, 1 a darker shaded grey (banks), 2 flat slab (lighter, worn). */
// #455 Oro-Medonte's granite: the same painting on a warm ramp (violet-brown shadows, warm grey lights), so at dusk the
// rocks read as stone, not as blue-lavender blobs.
export const ORO_GRANITE = ['#1e1a22', '#2f282e', '#463c3e', '#5e5450', '#786c64', '#8e8276', '#a89a8a'];
export function graniteTexture(v = 0, { ramp = GRANITE, key = 'sagGranite' } = {}) {
  const GRANITE = ramp;
  return pixelTexture(`${key}${v}`, 32, 32, (g, px, r, w, h) => {
    const base = v === 1 ? 2 : v === 2 ? 4 : 3;
    // Broad blotches in 3 values (not all-over noise): low-frequency bands with a Bayer-ish edge.
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = Math.sin(x * 0.31 + y * 0.12 + v) + Math.sin(y * 0.27 - x * 0.09 + 2 * v) * 0.8;
      const band = n > 0.9 ? 1 : n < -0.8 ? -1 : 0;
      px(x, y, GRANITE[base + band]);
    }
    // Speckle: the granite grain, single texels a value up or down.
    for (let i = 0; i < 150; i++) px(Math.floor(r() * w), Math.floor(r() * h), r() < 0.55 ? GRANITE[base - 2] : GRANITE[Math.min(6, base + 2)]);
    // Cracks: one-texel darkest line with a lit lip above.
    for (let c = 0; c < (v === 2 ? 2 : 3); c++) {
      let x = Math.floor(r() * w), y = Math.floor(r() * h);
      for (let k = 0; k < 10 + Math.floor(r() * 10); k++) {
        px(x, y, GRANITE[0]); px(x, y - 1, GRANITE[Math.min(6, base + 2)]);
        x += 1; if (r() < 0.4) y += r() < 0.5 ? -1 : 1;
      }
    }
    // Grime low in blocky 2-4 texel patches (the bottom rows of the tile sit at the base of a face).
    for (let i = 0; i < 6; i++) {
      const x0 = Math.floor(r() * w), y0 = h - 2 - Math.floor(r() * 8), bw = 2 + Math.floor(r() * 3), bh = 2 + Math.floor(r() * 2);
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) px(x0 + x, y0 + y, GRANITE[base - 1]);
    }
    // Focal detail: one pale lichen rosette.
    const cx = Math.floor(r() * w), cy = Math.floor(r() * h);
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (x * x + y * y <= 4 && r() < 0.8) px(cx + x, cy + y, x * x + y * y <= 1 ? '#a3a878' : '#7a8a5e');
  }, { seed: 3490 + v });
}

/** Moss cap, 32 x 32 with alpha: clumped yellow-green cushions with ragged holes, so caps read as patches. */
export function mossCapTexture(v = 0) {
  return pixelTexture(`sagMoss${v}`, 32, 32, (g, px, r, w, h) => {
    // Cushions: overlapping blobs, lit on top, dark at the rim.
    for (let i = 0; i < 22; i++) {
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h), rad = 3 + Math.floor(r() * 4);
      for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) {
        const d = Math.hypot(x, y);
        if (d > rad) continue;
        const lit = y < -rad * 0.3 ? 5 : y < rad * 0.3 ? 4 : 3;
        px(cx + x, cy + y, MOSS[d > rad - 1 ? 2 : Math.min(5, lit - (v ? 1 : 0))]);
      }
    }
    // Stems and sporophytes: single bright texels.
    for (let i = 0; i < 30; i++) px(Math.floor(r() * w), Math.floor(r() * h), r() < 0.5 ? MOSS[5] : MOSS[1]);
  }, { seed: 3500 + v, alpha: true });
}

/** Birch bark, 16 x 32: pale bark, dark horizontal lenticels, black-umber patches and one knot. */
export function birchBarkTexture() {
  return pixelTexture('sagBirch', 16, 32, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, BIRCH[x < 3 || x > 12 ? 4 : 5]);   // the trunk's turned edge a value down
    for (let i = 0; i < 18; i++) {   // lenticels: 2-5 texel dark dashes
      const y = Math.floor(r() * h), x0 = Math.floor(r() * w), len = 2 + Math.floor(r() * 4);
      for (let k = 0; k < len; k++) px(x0 + k, y, BIRCH[r() < 0.7 ? 1 : 2]);
    }
    for (let i = 0; i < 4; i++) {    // dark flecks / peeled patches
      const x0 = Math.floor(r() * w), y0 = Math.floor(r() * h);
      for (let y = 0; y < 2 + Math.floor(r() * 3); y++) for (let x = 0; x < 2 + Math.floor(r() * 2); x++) px(x0 + x, y0 + y, BIRCH[r() < 0.6 ? 0 : 1]);
    }
    for (let i = 0; i < 10; i++) px(Math.floor(r() * w), Math.floor(r() * h), BIRCH[3]);   // grey peel
    // Knot: a dark chevron (the birch "eye").
    const kx = 5 + Math.floor(r() * 6), ky = 6 + Math.floor(r() * 20);
    for (let k = -3; k <= 3; k++) px(kx + k, ky + (Math.abs(k) >> 1), BIRCH[0]);
  }, { seed: 3510 });
}

/** Roots, 16 x 16: grey-brown bark with long cracks along the root. */
export function rootTexture() {
  return pixelTexture('sagRoot', 16, 16, (g, px, r, w, h) => {
    const pal = ['#1f1a1c', '#3a2a1a', '#584434', '#6f563f', '#8a7462'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, pal[2 + (r() < 0.25 ? 1 : 0)]);
    for (let c = 0; c < 4; c++) { const x = Math.floor(r() * w); for (let y = 0; y < h; y++) if (r() < 0.8) { px(x, y, pal[0]); px(x + 1, y, pal[4]); } }
  }, { seed: 3520 });
}

/** Deciduous canopy, 32 x 32 (tiles): layered leaf clusters, dark gaps, lit tops. v 1 is the birch's yellower crown. */
export function canopyTexture(v = 0) {
  return pixelTexture(`sagCanopy${v}`, 32, 32, (g, px, r, w, h) => {
    const pal = v ? ['#141a12', '#33411c', '#4c6d2d', '#678838', '#8aa449'] : ['#101914', '#1b3328', '#273d1f', '#375425', '#4c6d2d'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, pal[1]);
    for (let i = 0; i < 70; i++) {
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h);
      px(cx, cy, pal[2]); px(cx + 1, cy, pal[3]); px(cx, cy - 1, pal[3]); px(cx + 1, cy - 1, pal[4]); px(cx - 1, cy + 1, pal[2]);
    }
    for (let i = 0; i < 20; i++) px(Math.floor(r() * w), Math.floor(r() * h), pal[0]);
  }, { seed: 3530 + v });
}

/** Broad-leaf understory card, 32 x 32 with alpha: 5 broad oval leaves with a midrib, on short stems. v 1 is lighter. */
export function broadLeafCard(v = 0) {
  return pixelTexture(`sagBroad${v}`, 32, 32, (g, px, r, w, h) => {
    const pal = v ? ['#1b3328', '#375425', '#4c6d2d', '#678838', '#8a8a40'] : ['#12221f', '#264532', '#355a3c', '#4a7149', '#668a5a'];
    const leaves = [[16, 8, 6, 9, 0], [7, 15, 5, 7, -0.6], [25, 14, 5, 7, 0.6], [11, 22, 5, 6, -0.9], [21, 22, 5, 6, 0.9]];
    for (const [cx, cy, a, b, tilt] of leaves) {
      for (let y = -b; y <= b; y++) for (let x = -a; x <= a; x++) {
        const u = x * Math.cos(tilt) + y * Math.sin(tilt), t = -x * Math.sin(tilt) + y * Math.cos(tilt);
        const d = (u * u) / (a * a) + (t * t) / (b * b);
        if (d > 1) continue;
        px(cx + x, cy + y, d > 0.75 ? pal[0] : Math.abs(u) < 0.7 ? pal[4] : u < 0 ? pal[3] : pal[2]);   // rim, midrib, lit / shaded halves
      }
      for (let k = 0; k < 6; k++) px(Math.round(cx - Math.sin(tilt) * (b + k)), Math.round(cy + Math.cos(tilt) * (b + k)), pal[0]);   // stem
    }
    for (let i = 0; i < 4; i++) px(Math.floor(r() * w), Math.floor(r() * h * 0.8), '#7a3e24');   // a chewed, browned spot
  }, { seed: 3540 + v, alpha: true });
}

/** Leaf-litter ground, 32 x 32 (tiles): red-brown and rust leaves over umber, a few amber leaves and twigs. */
export function leafLitterTexture() {
  return pixelTexture('sagLitter', 32, 32, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, LITTER[r() < 0.3 ? 0 : 1]);
    for (let i = 0; i < 80; i++) {   // leaves: small ovals 3-4 texels, a dark edge below; mostly red-brown, rarely amber
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h), c = 2 + Math.floor(r() * r() * 3), amber = r() < 0.03;
      const col = amber ? LITTER[6] : LITTER[c];
      for (let x = -1; x <= 1; x++) px(cx + x, cy, col);
      px(cx, cy - 1, amber ? LITTER[5] : LITTER[Math.min(5, c + 1)]);
      px(cx + (r() < 0.5 ? 2 : -2), cy, col);
      px(cx, cy + 1, LITTER[0]);
    }
    for (let t = 0; t < 3; t++) {   // twigs
      let x = Math.floor(r() * w), y = Math.floor(r() * h); const dx = r() < 0.5 ? 1 : -1;
      for (let k = 0; k < 7; k++) { px(x, y, '#1f1a1c'); px(x, y - 1, '#584434'); x += dx; if (r() < 0.3) y += 1; }
    }
    for (let i = 0; i < 5; i++) px(Math.floor(r() * w), Math.floor(r() * h), pick(r, ['#4c6d2d', '#375425']));   // a sprout or two
  }, { seed: 3550 });
}
