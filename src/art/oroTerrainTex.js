import { pixelTexture } from './pixelTex.js';
import { GRANITE, MOSS, LITTER } from './saguenayTex.js';

// #362 Oro-Medonte ground: small tiling pixel textures, painted in code, for the terrain splat (oroTerrainMaterial).
// Each is 64 x 64 texels and tiles every 2 m: the world-surface density of the look bible and #329 (32 texels a metre).
// Each uses one hue-shifted ramp in 4-5 posterised bands (shadows lean violet, lights warm), blocky 2-6 texel wear and
// one or two focal details, nearest-filtered (pixelTexture). The level is an afternoon, so values are daylight values;
// the grade and lights do the rest.
//   litter   red-brown leaves and pine needles over umber, the woods floor
//   sod      meadow sod: grass blades over dark soil, a few straw tips
//   granite  bare Shield granite: grain, a joint crack, lichen spots
//   mud      shore mud: wet umber, puddle glints, reed bits
//   sand     shore sand: pale warm grains, pebbles, a shell bit
//   tread    worn trail tread: packed pale dirt, scuffs, a few small stones

export const TERRAIN_TEX = { size: 64, metres: 2 };
// #372 sod banded in four clear values of one hue-shifted ramp (violet-brown soil, olive, moss #8a8a40, dry reed
// #c8a868), not a flat #6a6a38 with dark plum blade strokes
// #384 muted toward straw and grey-brown (the #362 report: sod read too yellow-lime in the afternoon grade)
export const SOD = ['#3a2e2a', '#524a38', '#686044', '#7a7250', '#8a8258', '#c8a868'];
export const MUD = ['#1c1418', '#2c1e1c', '#3e2a22', '#56392a', '#6e4e36', '#8a8a78'];
export const SAND = ['#4a3a30', '#706254', '#968670', '#b4a488', '#ccbea0', '#e0dcd0'];
export const TREAD = ['#2a2220', '#3a2e26', '#4e4234', '#5e5040', '#6c5e4c', '#8a7c68'];   // #384 grey-brown (was #54422e..#76604a, too yellow in frame)   // #372 packed umber dirt, toned down (was reading #a07046 in frame)
// #372 the meadow's worn game path: a dirt ramp from umber #3a2a1a to #8a6a48 (in frame), desaturated, not orange
export const PATH_DIRT = ['#2e2218', '#3a2a1a', '#4c3a28', '#5e4a34', '#6e5a40', '#8a7458'];
// #401 Calm Shield granite: warm pink-grey, violet-brown in shadow, rosy-beige in the light. No blue, no red, no cold grey
// (the Saguenay GRANITE ramp it replaced read as blue-lavender blotches on the Oro hillsides). Lichen is muted olive and
// warm grey, a step off the stone, not lavender.
export const SHIELD = ['#241e22', '#362e30', '#4a4040', '#605654', '#786c68', '#90847e', '#a89e96'];   // greyer: the in-game grade pushed the first pass toward brick
export const SHIELD_LICHEN = ['#6e6a50', '#857a6a'];

const S = TERRAIN_TEX.size;
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

/** Base field: a smooth, tiling value pattern (sums of whole-period sines) posterised to the ramp's bands, with a
 *  4x4 Bayer dither at each band edge (one texel wide). bands: indices into ramp, darkest first. */
function bandField(px, ramp, bands, ph, amp = 1) {
  const T = (2 * Math.PI) / S;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = (Math.sin(x * T * 2 + ph) * 0.5 + Math.sin(y * T * 3 + ph * 1.7) * 0.4 + Math.sin((x + y) * T * 5 + ph * 2.3) * 0.3
      + Math.sin((x - 2 * y) * T * 7 + ph) * 0.2) * amp;
    const t = Math.max(0, Math.min(0.999, 0.5 + n * 0.38)) * bands.length;
    const i = Math.floor(t), f = t - i;
    const dith = f > 0.75 && BAYER[y & 3][x & 3] / 16 < (f - 0.75) * 4 ? 1 : 0;
    px(x, y, ramp[bands[Math.min(bands.length - 1, i + dith)]]);
  }
}
/** Blocky wear: n patches of 2-6 texels in colour col. */
function patches(px, r, n, col, min = 2, max = 6) {
  for (let i = 0; i < n; i++) {
    const x0 = Math.floor(r() * S), y0 = Math.floor(r() * S), w = min + Math.floor(r() * (max - min + 1)), h = min + Math.floor(r() * (max - min + 1));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x + y) % 5 !== 4 || r() < 0.5) px(x0 + x, y0 + y, col);
  }
}

// #372 (look critic: the in-game day ground read saturated orange) Oro's leaf litter on a muted umber ramp instead of
// the Saguenay's red-orange one: the same seven steps, desaturated toward the dirt ramp (#3a2a1a .. #8a6a48).
const OLITTER = ['#24151a', '#3a2a1a', '#4a3424', '#5c4230', '#6e5238', '#86663f', '#a08048'];
export function terrainLitterTexture() {
  return pixelTexture('oroLitter', S, S, (g, px, r) => {
    bandField(px, OLITTER, [1, 2, 2, 3], 0.4);   // mid browns, so the Gouger's dark prints read on it
    patches(px, r, 10, '#2c1c1c', 2, 5);                    // damp dark hollows
    for (let i = 0; i < 230; i++) {                          // leaves: 3-texel ovals, lit top, dark edge under
      const cx = Math.floor(r() * S), cy = Math.floor(r() * S), c = 2 + Math.floor(r() * r() * 4), amber = r() < 0.025;
      const col = amber ? OLITTER[6] : OLITTER[c];
      for (let x = -1; x <= 1; x++) px(cx + x, cy, col);
      px(cx, cy - 1, amber ? OLITTER[5] : OLITTER[Math.min(5, c + 1)]);
      px(cx + (r() < 0.5 ? 2 : -2), cy, col);
      px(cx, cy + 1, OLITTER[0]);
    }
    for (let i = 0; i < 26; i++) {                           // pine needles: 4-6 texel strokes, lit tip
      let x = Math.floor(r() * S), y = Math.floor(r() * S); const dx = r() < 0.5 ? 1 : -1, dy = r() < 0.5 ? 1 : 0, n = 4 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) { px(x, y, k === n - 1 ? '#a07a48' : '#6a4a28'); x += dx; y += dy && k % 2 ? 1 : 0; }
    }
    for (let t = 0; t < 2; t++) {                            // a twig each way, the focal detail
      let x = Math.floor(r() * S), y = Math.floor(r() * S); const dx = t ? 1 : -1;
      for (let k = 0; k < 11; k++) { px(x, y, '#1f1a1c'); px(x, y - 1, '#584434'); x += dx; if (r() < 0.3) y += 1; }
    }
    for (let i = 0; i < 4; i++) { const x = Math.floor(r() * S), y = Math.floor(r() * S); px(x, y, MOSS[3]); px(x + 1, y, MOSS[2]); px(x, y + 1, MOSS[2]); }   // moss tufts
  }, { seed: 3621 });
}

export function terrainSodTexture() {
  return pixelTexture('oroSod', S, S, (g, px, r) => {
    bandField(px, SOD, [1, 2, 3, 4], 1.3, 1.25);                // #372 four values, Bayer only at the band edges
    patches(px, r, 6, SOD[0], 2, 4);                         // soil showing between clumps
    for (let i = 0; i < 140; i++) {                          // blades: 1 x 2-4 texels, a value up from the ground under them
      const x = Math.floor(r() * S), y = Math.floor(r() * S), h = 2 + Math.floor(r() * 3), c = r() < 0.5 ? 3 : 2;
      for (let k = 0; k < h; k++) px(x, y - k, k === h - 1 ? SOD[Math.min(4, c + 1)] : SOD[c]);
    }
    for (let i = 0; i < 30; i++) { const x = Math.floor(r() * S), y = Math.floor(r() * S); px(x, y, SOD[5]); px(x, y + 1, '#a07a48'); }   // straw tips
    for (let i = 0; i < 3; i++) { const x = Math.floor(r() * S), y = Math.floor(r() * S); px(x, y, '#e0dcd0'); px(x + 1, y, '#c89a20'); }   // a clover flower or two
  }, { seed: 3622 });
}

/** #401 crack: false paints the same stone without the joint crack, for rock showing through thin soil on open ground
 *  (cracks only show on real rock faces, not as squiggles across the hillsides). */
export function terrainGraniteTexture({ crack = true } = {}) {
  return pixelTexture(crack ? 'oroGranite' : 'oroGraniteNoCrack', S, S, (g, px, r) => {
    bandField(px, SHIELD, [2, 3, 3, 4], 2.1, 0.8);
    for (let i = 0; i < 380; i++) px(Math.floor(r() * S), Math.floor(r() * S), r() < 0.55 ? SHIELD[2] : SHIELD[5]);   // grain
    for (let i = 0; i < 40; i++) px(Math.floor(r() * S), Math.floor(r() * S), SHIELD[6]);   // feldspar glints, warm
    let x = 10 + Math.floor(r() * 40), y = 0;                // a joint crack, top to bottom: the focal detail
    for (; y < S; y++) { if (crack) { px(x, y, SHIELD[1]); px(x + 1, y, SHIELD[5]); } if (r() < 0.3) x += r() < 0.5 ? -1 : 1; }
    patches(px, r, 6, SHIELD[2], 2, 5);                     // weathered patches
    for (let i = 0; i < 5; i++) {                            // lichen rosettes
      const cx = Math.floor(r() * S), cy = Math.floor(r() * S), col = SHIELD_LICHEN[i % 2];   // #401 muted, low contrast (was olive and lavender)
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1]]) px(cx + dx, cy + dy, col);
    }
  }, { seed: 3623 });
}

export function terrainMudTexture() {
  return pixelTexture('oroMud', S, S, (g, px, r) => {
    bandField(px, MUD, [2, 3, 3, 4], 0.9);   // lighter than a print pressed into it
    patches(px, r, 14, MUD[1], 3, 6);                        // wet dark smears
    for (let i = 0; i < 4; i++) {                            // shallow puddles: a dark pool with a 1-texel sky glint
      const cx = Math.floor(r() * S), cy = Math.floor(r() * S), w = 4 + Math.floor(r() * 4);
      for (let x = 0; x < w; x++) for (let y = 0; y < 2; y++) px(cx + x, cy + y, MUD[0]);
      px(cx + 1, cy, MUD[5]); px(cx + 2, cy, MUD[5]);
    }
    for (let i = 0; i < 14; i++) {                           // reed bits and grass washed up
      let x = Math.floor(r() * S), y = Math.floor(r() * S);
      for (let k = 0; k < 4; k++) { px(x, y, k ? '#8a6010' : '#c8a868'); x++; if (r() < 0.4) y++; }
    }
    for (let i = 0; i < 60; i++) px(Math.floor(r() * S), Math.floor(r() * S), MUD[4]);   // silt
  }, { seed: 3624 });
}

export function terrainSandTexture() {
  return pixelTexture('oroSand', S, S, (g, px, r) => {
    bandField(px, SAND, [2, 3, 3, 4], 3.3, 0.7);
    for (let i = 0; i < 520; i++) px(Math.floor(r() * S), Math.floor(r() * S), SAND[r() < 0.5 ? 2 : 4]);   // grains
    for (let i = 0; i < 16; i++) {                           // pebbles: 2x2 granite, lit top-left
      const x = Math.floor(r() * S), y = Math.floor(r() * S);
      px(x, y, GRANITE[5]); px(x + 1, y, GRANITE[4]); px(x, y + 1, GRANITE[3]); px(x + 1, y + 1, GRANITE[2]); px(x + 1, y + 2, SAND[1]);
    }
    for (let i = 0; i < 3; i++) {                            // ripple lines left by the water
      const y0 = Math.floor(r() * S);
      for (let x = 0; x < S; x++) if ((x + i * 7) % 9 < 6) px(x, y0 + Math.round(Math.sin(x / 6 + i) * 1.5), SAND[1]);
    }
    const sx = Math.floor(r() * S), sy = Math.floor(r() * S);   // a broken shell, the focal detail
    for (const [dx, dy] of [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [1, 2]]) px(sx + dx, sy + dy, '#e0dcd0');
    px(sx + 2, sy + 1, SAND[0]);
  }, { seed: 3625 });
}

export function terrainTreadTexture() {
  return pixelTexture('oroTread', S, S, (g, px, r) => {
    bandField(px, TREAD, [3, 3, 4, 4], 4.1, 0.8);              // #424 a step paler (was 2,3,3,4: it sank into the litter)
    patches(px, r, 18, TREAD[2], 2, 6);                      // scuffed, packed patches
    // #401 no boot-rut lines: the tile is world-projected, so they ran north-south whichever way the trail went and read
    // as stray squiggles; scuffs (above) carry the wear
    for (let i = 0; i < 18; i++) {                           // small stones in the tread
      const x = Math.floor(r() * S), y = Math.floor(r() * S);
      px(x, y, GRANITE[5]); px(x + 1, y, GRANITE[4]); px(x, y + 1, TREAD[0]); px(x + 1, y + 1, TREAD[0]);
    }
    for (let i = 0; i < 70; i++) px(Math.floor(r() * S), Math.floor(r() * S), TREAD[5]);   // dry dust grains
    // #401 no root squiggle in the tile either (it repeated every 2 m at one angle); the trail shader lays roots across
    // the trail. The focal detail is a flat pale stone instead.
    const fx = Math.floor(r() * S), fy = Math.floor(r() * S);
    for (const [dx, dy] of [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]]) px(fx + dx, fy + dy, dy ? TREAD[3] : TREAD[5]);
    px(fx, fy + 2, TREAD[0]); px(fx + 1, fy + 2, TREAD[0]); px(fx + 2, fy + 2, TREAD[0]);
  }, { seed: 3626 });
}

/** #372 The game path's dirt (the meadow ribbon), 64 x 64 at 32 texels/m: four bands of PATH_DIRT, Bayer at the
 *  edges, a few boot scuffs and small stones. */
export function pathDirtTexture() {
  return pixelTexture('oroPathDirt', S, S, (g, px, r) => {
    bandField(px, PATH_DIRT, [2, 3, 3, 4], 5.2, 1.1);
    patches(px, r, 10, PATH_DIRT[1], 2, 4);                  // damp, scuffed hollows
    for (let i = 0; i < 12; i++) {                           // small stones
      const x = Math.floor(r() * S), y = Math.floor(r() * S);
      px(x, y, GRANITE[4]); px(x + 1, y, GRANITE[3]); px(x, y + 1, PATH_DIRT[0]); px(x + 1, y + 1, PATH_DIRT[0]);
    }
    for (let i = 0; i < 40; i++) px(Math.floor(r() * S), Math.floor(r() * S), PATH_DIRT[5]);   // dry dust
  }, { seed: 3627 });
}

// #384 Large ground features: three more ground textures the shader lays in 3-10 m patches over the litter.
//   needles  a pine and hemlock needle carpet: rusty straight strokes over dark umber, a cone
//   moss     a moss mat: rounded cushions in four greens, lit tops, dark gaps
//   roots    a root mat: gnarled roots over the litter, bark lit on top, dark under
export const NEEDLES = ['#24151a', '#3a2418', '#4e3020', '#643e26', '#7a4e2e', '#a07a48'];
export function terrainNeedlesTexture() {
  return pixelTexture('oroNeedles', S, S, (g, px, r) => {
    bandField(px, NEEDLES, [3, 3, 4, 4], 5.7, 0.9);   // light enough that the Gouger's dark prints read on it
    for (let i = 0; i < 170; i++) {                          // needles: straight 3-6 texel strokes in any of 4 directions
      let x = Math.floor(r() * S), y = Math.floor(r() * S); const d = Math.floor(r() * 4), n = 3 + Math.floor(r() * 4), c = 3 + Math.floor(r() * 2);
      const [dx, dy] = [[1, 0], [0, 1], [1, 1], [1, -1]][d];
      for (let k = 0; k < n; k++) { px(x, y, k === n - 1 && r() < 0.5 ? NEEDLES[5] : NEEDLES[c]); x += dx; y += dy; }
    }
    patches(px, r, 6, NEEDLES[0], 2, 4);                     // shadowed gaps in the carpet
    const cx = Math.floor(r() * S), cy = Math.floor(r() * S);   // a fallen cone, the focal detail
    for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) px(cx + x, cy + y, (x + y) % 2 ? '#3a2814' : '#6a4a28');
    px(cx + 1, cy - 1, '#a07a48');
  }, { seed: 3841 });
}
export function terrainMossTexture() {
  return pixelTexture('oroMossMat', S, S, (g, px, r) => {
    bandField(px, MOSS, [1, 2, 2, 3], 6.1, 0.9);
    for (let i = 0; i < 46; i++) {                           // cushions: lit top-left, dark rim bottom-right
      const cx = Math.floor(r() * S), cy = Math.floor(r() * S), rad = 2 + Math.floor(r() * 3), c = 2 + Math.floor(r() * 3);
      for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) {
        const d = x * x + y * y; if (d > rad * rad) continue;
        px(cx + x, cy + y, d > (rad - 1) * (rad - 1) && x + y > 0 ? MOSS[1] : x + y < -rad ? MOSS[Math.min(5, c + 2)] : MOSS[c]);
      }
    }
    for (let i = 0; i < 12; i++) { const x = Math.floor(r() * S), y = Math.floor(r() * S); px(x, y, '#8a8a40'); px(x, y - 1, '#c8a868'); }   // spore stalks
  }, { seed: 3842 });
}
export function terrainRootsTexture() {
  return pixelTexture('oroRoots', S, S, (g, px, r) => {
    bandField(px, OLITTER, [1, 1, 2, 3], 7.3, 0.8);
    for (let i = 0; i < 40; i++) px(Math.floor(r() * S), Math.floor(r() * S), OLITTER[4]);   // a few leaves
    for (let t = 0; t < 6; t++) {                            // roots: 3-texel-thick wandering ribbons that tile across the edge
      let x = Math.floor(r() * S), y = Math.floor(r() * S), a = r() * 6.283;
      for (let k = 0; k < 40; k++) {
        const ix = Math.round(x), iy = Math.round(y);
        px(ix, iy - 1, '#a07a48'); px(ix, iy, '#6a4a28'); px(ix, iy + 1, '#3a2814'); px(ix, iy + 2, '#24151a');
        x += Math.cos(a); y += Math.sin(a) * 0.6; a += (r() - 0.5) * 0.6;
      }
    }
    for (let i = 0; i < 6; i++) { const x = Math.floor(r() * S), y = Math.floor(r() * S); px(x, y, MOSS[3]); px(x + 1, y, MOSS[2]); }   // moss on the roots
  }, { seed: 3843 });
}

/** The six ground textures in splat order (0 litter, 1 sod, 2 granite, 3 mud, 4 sand, 5 tread). */
export const TERRAIN_NAMES = ['litter', 'sod', 'granite', 'mud', 'sand', 'tread'];
export function terrainTextures() {
  return [terrainLitterTexture(), terrainSodTexture(), terrainGraniteTexture(), terrainMudTexture(), terrainSandTexture(), terrainTreadTexture()];
}
/** #384 the feature textures: 6 needles, 7 moss, 8 roots; #401 9 granite without its joint crack (thin-soil rock). */
export function terrainFeatureTextures() {
  return [terrainNeedlesTexture(), terrainMossTexture(), terrainRootsTexture(), terrainGraniteTexture({ crack: false })];
}
