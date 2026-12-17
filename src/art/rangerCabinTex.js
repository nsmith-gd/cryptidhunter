import { pixelTexture } from './pixelTex.js';

// #475 The Oro-Medonte ranger cabin's pixel textures, 32 texels a metre (world surfaces), each one hue-shifted ramp
// in 3-5 value bands (shadows lean violet-umber, lights warm), a 1-texel painted outline on material breaks, blocky
// 2-6 texel grime gathered low and at edges, and one focal detail.
//   batten   32 x 32 (1 m): cream-painted board-and-batten (#c8a888 lit), a batten every 8 texels, paint peeling to
//            grey wood low down, a damp splash line at the foot; focal: one rust nail streak.
//   shingle  32 x 32 (1 m): cedar shingles in 4-texel courses, staggered butts, weathered grey-brown, moss in the
//            lower courses; focal: one split shingle.
//   trim     8 x 8: the window and door trim and porch posts, oxblood paint (#6a2a1a) with a lit bevel edge.
//   window   16 x 24 (0.5 x 0.75 m): a four-pane sash; glass dark by day (#141a40 / #1f3590), the frame painted out.
//   lit      the same sash with warm panes (#f0b040 core, #c89a20 rims): the emissive map after dusk.
//   logEnd   8 x 8: a split log's end grain (rings round a pale heart) for the firewood stack.
//   canoe    16 x 16: a red canvas hull (#7a2018), shadow #4a0e14, a lit keel strip and scuffs.
//   stone    16 x 16: fieldstone for the piers under the sills.

export const BATTEN = ['#3a2a1a', '#8a7868', '#a89478', '#c8a888', '#d0b098'];   // outline, shadow, low, lit, bevel
export const WOOD_GREY = ['#5a4a40', '#8a8a78'];
const SHINGLE = ['#1e1a26', '#3a2a1a', '#4e3e32', '#6a5a4a', '#8a8a78'];
const TRIM = ['#241018', '#3a1418', '#4e1e18', '#6a2a1a'];   // oxblood kept dark: the red accent stays near its 3% budget
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

export function battenTexture() {
  return pixelTexture('cabinBatten', 32, 32, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      // the board faces: lit; a lower band steps down a value (the eave's shadow is real lighting, this is wear)
      let b = y > 24 ? 2 : 3;
      if (y === 24 && BAYER[y & 3][x & 3] < 8) b = 2;
      px(x, y, BATTEN[b]);
    }
    // grain streaks, a value down, short and vertical
    for (let i = 0; i < 40; i++) { const x = Math.floor(r() * w), y = Math.floor(r() * h); g.fillStyle = BATTEN[2]; g.fillRect(x, y, 1, 2 + Math.floor(r() * 4)); }
    // battens: 2 texels proud every 8, the left texel lit (bevel), a dark gap line on their right (painted outline)
    for (let x0 = 0; x0 < w; x0 += 8) {
      g.fillStyle = BATTEN[4]; g.fillRect(x0, 0, 1, h);
      g.fillStyle = BATTEN[3]; g.fillRect(x0 + 1, 0, 1, h);
      g.fillStyle = BATTEN[1]; g.fillRect(x0 + 2, 0, 1, h);
      g.fillStyle = BATTEN[0]; g.fillRect(x0 + 2, 0, 1, 1 + Math.floor(r() * 2));
    }
    // peeling paint to grey wood: blocky patches, mostly in the bottom third and at the batten edges
    for (let i = 0; i < 9; i++) {
      const pw = 2 + Math.floor(r() * 4), ph = 2 + Math.floor(r() * 4), y = r() < 0.75 ? 18 + Math.floor(r() * 10) : Math.floor(r() * 18);
      const x = Math.floor(r() * (w - pw));
      g.fillStyle = WOOD_GREY[0]; g.fillRect(x, y, pw, ph);
      g.fillStyle = WOOD_GREY[1]; g.fillRect(x, y, pw, 1);   // the paint's lifted lip catches the light
    }
    // the damp splash line at the foot (rain off the eaves): two darker rows, broken
    for (let x = 0; x < w; x++) { const t = h - 2 - (r() < 0.4 ? 1 : 0); for (let y = t; y < h; y++) px(x, y, y === h - 1 ? BATTEN[0] : '#5a4a40'); }
    // focal: one nail with a rust streak running down the board
    px(13, 6, '#3a2a1a'); for (let y = 7; y < 15; y++) if (r() < 0.8) px(13, y, y < 11 ? '#6a2a1a' : '#8a6a58');
  }, { seed: 4751 });
}

export function shingleTexture() {
  return pixelTexture('cabinShingle', 32, 32, (g, px, r, w, h) => {
    for (let row = 0; row < 8; row++) {
      const y0 = row * 4, off = row % 2 ? 3 : 0;
      for (let x = 0; x < w; x++) for (let y = y0; y < y0 + 4; y++) px(x, y, SHINGLE[y === y0 + 3 ? 1 : y === y0 ? 3 : 2]);
      // the shingle joints: staggered widths of 4-7 texels, a dark gap line and a lit left edge
      let x = off;
      while (x < w + 8) {
        const sw = 4 + Math.floor(r() * 4);
        px(x, y0, SHINGLE[1]); px(x, y0 + 1, SHINGLE[1]); px(x, y0 + 2, SHINGLE[1]);
        px(x + 1, y0, SHINGLE[4]);
        if (r() < 0.3) { g.fillStyle = SHINGLE[3]; g.fillRect(((x + 2) % w), y0 + 1, Math.min(sw - 3, 3), 1); }   // a weathered, bleached shingle
        x += sw;
      }
      // the butt line: the darkest value, a course's shadow on the one below
      g.fillStyle = SHINGLE[0]; g.fillRect(0, y0 + 3, w, 1);
    }
    // moss in the lower courses, blocky
    for (let i = 0; i < 7; i++) { const x = Math.floor(r() * 28), y = 20 + Math.floor(r() * 10); g.fillStyle = r() < 0.5 ? '#5a5a30' : '#8a8a40'; g.fillRect(x, y, 2 + Math.floor(r() * 3), 1 + Math.floor(r() * 2)); }
    // focal: one split shingle (a dark crack down it)
    for (let y = 9; y < 12; y++) px(17, y, SHINGLE[0]);
  }, { seed: 4752 });
}

export function trimTexture() {
  return pixelTexture('cabinTrim', 8, 8, (g, px, r, w, h) => {
    g.fillStyle = TRIM[2]; g.fillRect(0, 0, w, h);
    g.fillStyle = TRIM[3]; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h);       // lit bevel
    g.fillStyle = TRIM[0]; g.fillRect(0, h - 1, w, 1); g.fillRect(w - 1, 0, 1, h); // outline
    px(3, 4, TRIM[1]); px(4, 4, TRIM[1]); px(5, 2, '#8a8a78');                      // chips
  }, { seed: 4753 });
}

/** The four-pane sash. `lit`: warm panes for the emissive map (the frame stays black so only the glass glows). */
export function windowTexture(lit = false) {
  return pixelTexture(lit ? 'cabinWindowLit' : 'cabinWindow', 16, 24, (g, px, r, w, h) => {
    const frame = lit ? '#0c0b1e' : TRIM[2], frameLit = lit ? '#0c0b1e' : TRIM[3], frameDk = lit ? '#0c0b1e' : TRIM[0];
    g.fillStyle = frame; g.fillRect(0, 0, w, h);
    const panes = [[2, 2], [9, 2], [2, 13], [9, 13]];
    for (const [x0, y0] of panes) for (let y = 0; y < 9; y++) for (let x = 0; x < 5; x++) {
      let c;
      if (lit) c = x === 0 || y === 0 || x === 4 || y === 8 ? '#c89a20' : (y > 4 && BAYER[y & 3][x & 3] < 6) ? '#c89a20' : '#f0b040';
      else c = y < 3 ? '#1f3590' : y === 3 && BAYER[y & 3][x & 3] < 8 ? '#1f3590' : '#141a40';
      px(x0 + x, y0 + y, c);
    }
    if (!lit) { px(3, 3, '#8090d0'); px(4, 4, '#5a5ab0'); px(10, 14, '#5a5ab0'); }   // a glint of sky
    if (lit) { for (let y = 3; y < 10; y++) px(10, y, '#8a6010'); for (let x = 9; x < 14; x++) px(x, 6, '#8a6010'); }   // a curtain's edge
    g.fillStyle = frameLit; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h);
    g.fillStyle = frameDk; g.fillRect(0, h - 1, w, 1); g.fillRect(w - 1, 0, 1, h);
  }, { seed: 4754 });
}

export function logEndTexture() {
  return pixelTexture('cabinLogEnd', 8, 8, (g, px) => {
    const c = ['#3a2a1a', '#6a4a28', '#a07a48', '#c8a868'];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const d = Math.hypot(x - 3.5, y - 3.5); px(x, y, d > 3.4 ? c[0] : d > 2.6 ? c[1] : d > 1.4 ? c[3] : d > 0.8 ? c[2] : c[1]); }
    px(5, 2, c[0]); px(6, 3, c[0]);   // a check
  }, { seed: 4755 });
}

export function canoeTexture() {
  return pixelTexture('cabinCanoe', 16, 16, (g, px, r, w, h) => {
    const c = ['#4a0e14', '#5e161a', '#7a2018', '#8a3020'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, c[y < 3 ? 3 : y < 11 ? 2 : y < 14 ? 1 : 0]);
    for (let x = 0; x < w; x++) if (BAYER[3][x & 3] < 8) px(x, 11, c[1]);
    for (let i = 0; i < 5; i++) { const x = Math.floor(r() * 13); g.fillStyle = '#5a3a2a'; g.fillRect(x, 12 + Math.floor(r() * 3), 2 + Math.floor(r() * 2), 1); }   // scuffs low on the hull
    g.fillStyle = '#a07a48'; g.fillRect(0, h - 1, w, 1);   // the wooden gunwale
  }, { seed: 4756 });
}

export function stoneTexture() {
  return pixelTexture('cabinStone', 16, 16, (g, px, r, w, h) => {
    const c = ['#1e1a26', '#4a4858', '#6a6878', '#8a88a8'];
    g.fillStyle = c[0]; g.fillRect(0, 0, w, h);
    for (const [x0, y0, sw, sh] of [[0, 0, 7, 5], [8, 0, 8, 6], [0, 6, 5, 5], [6, 7, 10, 4], [0, 12, 9, 4], [10, 12, 6, 4]]) {
      g.fillStyle = c[2]; g.fillRect(x0 + 1, y0 + 1, sw - 1, sh - 1);
      g.fillStyle = c[3]; g.fillRect(x0 + 1, y0 + 1, sw - 2, 1);
      g.fillStyle = c[1]; g.fillRect(x0 + 1, y0 + sh - 1, sw - 1, 1);
    }
    px(3, 2, '#8a8a40'); px(4, 2, '#5a5a30'); px(11, 13, '#5a5a30');   // lichen
  }, { seed: 4757 });
}
