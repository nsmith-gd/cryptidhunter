// #312 The spare room's painted pixel materials: the five stations and the props on the walls between them,
// hand-painted at low resolution the look bible's way (3-5 value bands from one hue-shifted ramp, shadows violet,
// lights warm; wear as blocky 2-6 texel patches gathered low and at edges; one or two focal details each; a
// 1-texel dark outline on material breaks). Nearest-filtered, no texture over 128 px.
//
//   STATION_ART.<key>  a material (lookMaterial with a painted map). Tiling materials are sized in texels per
//                      metre: bevelBox UVs are in metres, so a repeat of density/size keeps the texel square.
//   fitted(key, w, h)  a material whose texture covers exactly one w x h m face (a card, a poster, the door).
//   mergeStatic(group) merges a station's plain meshes by material, so the paint costs no extra draw calls.
//
// Outside a browser (the node tests) there is no canvas: every material falls back to its flat base colour.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pixelTexture } from '../art/pixelTex.js';
import { lookMaterial } from '../art/look.js';
import { apartmentTextures } from './apartmentLook.js';

const HAS_CANVAS = typeof document !== 'undefined';

// Ramps, dark to light. Shadows lean violet, lights warm.
export const RAMPS = Object.freeze({
  oak: ['#2a1a20', '#4a2c20', '#6a4a28', '#8a6234', '#a07a48'],
  walnut: ['#1c1220', '#2e1e1e', '#3a2814', '#54381e', '#6a4a28'],
  beige: ['#4a3a40', '#7a6858', '#a8927a', '#c8a888', '#d8c0a0'],
  steel: ['#1c1a2e', '#34324a', '#4c4c68', '#6a6a88', '#8a88a8'],
  rust: ['#4a0e14', '#6a2a1a', '#8a4a20', '#a06a30'],
  canvas: ['#2a2a1a', '#4a4a26', '#6a6a30', '#8a8a40', '#a8a458'],
  redCanvas: ['#2e0c14', '#4a0e14', '#6a1a18', '#7a2018', '#9a3a28'],
  navy: ['#0c0b1e', '#141a40', '#1f2a60', '#2e3a78', '#4a5090'],
  paper: ['#8a8a78', '#b0a898', '#c8bca8', '#d8d0c0', '#e0dcd0'],
  peg: ['#4a3a28', '#7a6040', '#a08458', '#b89a68', '#c8a868'],
  door: ['#3a3048', '#6a6070', '#968a90', '#b8aaa8', '#c8b8b0'],
  brass: ['#3a2814', '#6a4a10', '#8a6010', '#c89a20', '#e0b850'],
  rubber: ['#0c0b1e', '#141a40', '#1e2040', '#2a2a50'],
  iron: ['#2a1e28', '#5a4a50', '#8a7a78', '#b0a090', '#c8b8a0'],
});
const R = RAMPS;

// A Bayer-ish 2-texel dither on a band edge: alternate texels of two values along a line.
const ditherRow = (g, x0, x1, y, a, b) => { for (let x = x0; x < x1; x++) { g.fillStyle = (x + y) % 2 ? a : b; g.fillRect(x, y, 1, 1); } };
// Blocky wear: n patches of 2-6 texels, weighted toward the bottom rows (low on walls and furniture).
const wear = (g, r, w, h, col, n, { low = 0.6 } = {}) => {
  for (let i = 0; i < n; i++) {
    const pw = 2 + Math.floor(r() * 5), ph = 1 + Math.floor(r() * 3);
    const y = r() < low ? h - ph - Math.floor(r() * h * 0.3) : Math.floor(r() * (h - ph));
    g.fillStyle = col; g.fillRect(Math.floor(r() * (w - pw)), y, pw, ph);
  }
};

// ---- painted textures ---------------------------------------------------------------------------------------------
const PAINT = {
  // Desk and bench top: long oak grain along U, plank joints, a knot (focal), scuffs and a burn by the front edge.
  oak: [32, 3121, (g, px, r, w, h) => {
    const c = R.oak; g.fillStyle = c[3]; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) { let x = 0; while (x < w) { const n = 3 + Math.floor(r() * 10); g.fillStyle = r() < 0.35 ? c[2] : r() < 0.8 ? c[3] : c[4]; g.fillRect(x, y, n, 1); x += n; } }
    g.fillStyle = c[0]; g.fillRect(0, 15, w, 1); g.fillRect(0, 31, w, 1);                 // plank joints (painted outline)
    g.fillStyle = c[4]; g.fillRect(0, 16, w, 1); g.fillRect(0, 0, w, 1);                  // the lit lip after each joint
    for (const [x, y] of [[21, 7], [22, 7], [21, 8], [20, 8], [22, 9], [21, 9]]) px(x, y, c[1]); px(21, 8, c[0]);   // a knot
    for (let a = 0; a < 6; a++) { px(18 + a, 6 - (a % 2), c[2]); px(18 + a, 10 + (a % 2), c[2]); }  // grain bending round it
    wear(g, r, w, h, c[1], 7, { low: 0.7 });                                             // scuffs
    g.fillStyle = c[0]; g.fillRect(5, 27, 3, 2); px(8, 28, c[1]);                         // a cigarette-sized burn
  }],
  // Dark walnut stain: legs, pedestal, frames, shelves. Quiet grain, chipped edges showing paler wood.
  walnut: [32, 3122, (g, px, r, w, h) => {
    const c = R.walnut; g.fillStyle = c[2]; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) { let x = 0; while (x < w) { const n = 4 + Math.floor(r() * 12); g.fillStyle = r() < 0.3 ? c[1] : r() < 0.85 ? c[2] : c[3]; g.fillRect(x, y, n, 1); x += n; } }
    for (let i = 0; i < 6; i++) { g.fillStyle = c[4]; g.fillRect(Math.floor(r() * w), r() < 0.5 ? 0 : h - 1, 2 + Math.floor(r() * 3), 1); }   // chips on the edges
    wear(g, r, w, h, c[0], 6);
  }],
  // CRT and keyboard plastic: sun-yellowed beige, vent slots (focal), a peeled sticker, grubby patches.
  beige: [32, 3123, (g, px, r, w, h) => {
    const c = R.beige; g.fillStyle = c[3]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 24; i++) px(Math.floor(r() * w), Math.floor(r() * h), r() < 0.5 ? c[2] : c[4]);   // moulded texture, quiet
    for (let y = 4; y < 12; y += 2) { g.fillStyle = c[0]; g.fillRect(20, y, 9, 1); g.fillStyle = c[4]; g.fillRect(20, y + 1, 9, 1); }   // vent slots, lit lip
    g.fillStyle = '#e0dcd0'; g.fillRect(4, 20, 7, 4); g.fillStyle = c[2]; g.fillRect(10, 22, 1, 2); g.fillRect(5, 21, 4, 1);   // a half-peeled sticker
    g.fillStyle = '#b09468'; g.fillRect(0, 0, w, 2); ditherRow(g, 0, w, 2, '#b09468', c[3]);   // yellowed top, dithered into the beige
    wear(g, r, w, h, c[2], 6);
    g.fillStyle = c[0]; g.fillRect(0, h - 1, w, 1);                                      // seam
  }],
  // Shelf steel: grey-violet enamel, slot holes on the uprights, rust blooms and drips low and at the edges.
  steel: [32, 3124, (g, px, r, w, h) => {
    const c = R.steel, k = R.rust; g.fillStyle = c[2]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) { g.fillStyle = c[3]; g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 3, 1); }
    g.fillStyle = c[4]; g.fillRect(0, 0, w, 1);                                          // folded edge highlight
    for (let y = 3; y < h; y += 6) for (const x of [2, 18]) { g.fillStyle = c[0]; g.fillRect(x, y, 2, 3); px(x, y + 3, c[4]); }   // slot holes
    for (const [x, y, ww, hh] of [[8, 26, 5, 3], [14, 28, 4, 4], [24, 25, 6, 3], [27, 22, 3, 3], [0, 29, 4, 3]]) { g.fillStyle = k[1]; g.fillRect(x, y, ww, hh); g.fillStyle = k[2]; g.fillRect(x + 1, y, Math.max(1, ww - 2), 1); }   // rust blooms, low
    for (const x of [10, 25]) for (let y = 14; y < 26; y++) if (r() < 0.75) px(x, y, y > 20 ? k[1] : k[0]);   // a rust drip (focal)
    wear(g, r, w, h, c[1], 5);
  }],
  // Canvas gear (sleeping mat, jacket, tarp): olive 2x2 weave, a stitched seam, a darned patch, grime low.
  canvas: [32, 3125, (g, px, r, w, h) => {
    const c = R.canvas; g.fillStyle = c[3]; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) for (let x = (y / 2) % 2; x < w; x += 2) px(x, y, c[2]);   // the weave
    for (let y = 1; y < h; y += 4) for (let x = 0; x < w; x += 4) px(x + 1, y, c[4]);
    g.fillStyle = c[0]; g.fillRect(0, 12, w, 1); for (let x = 0; x < w; x += 3) px(x, 13, c[4]);   // stitched seam
    g.fillStyle = c[1]; g.fillRect(20, 20, 6, 5); g.strokeStyle = c[0]; for (let x = 20; x < 26; x += 2) px(x, 19, c[0]);   // a darned patch
    wear(g, r, w, h, c[1], 6, { low: 0.8 });
  }],
  // The red pack: the same weave in signal red, a buckle strip.
  redCanvas: [32, 3126, (g, px, r, w, h) => {
    const c = R.redCanvas; g.fillStyle = c[3]; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) for (let x = (y / 2) % 2; x < w; x += 2) px(x, y, c[2]);
    g.fillStyle = c[0]; g.fillRect(14, 0, 4, h); g.fillStyle = c[1]; g.fillRect(15, 0, 2, h);   // webbing strap
    g.fillStyle = '#8a88a8'; g.fillRect(13, 10, 6, 3); px(15, 11, '#0c0b1e');                   // buckle (focal)
    wear(g, r, w, h, c[1], 7, { low: 0.8 });
  }],
  // Chair fabric: navy tweed, a worn shiny patch where you sit.
  navy: [16, 3127, (g, px, r, w, h) => {
    const c = R.navy; g.fillStyle = c[2]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) px(Math.floor(r() * w), Math.floor(r() * h), r() < 0.5 ? c[1] : c[3]);
    g.fillStyle = c[3]; g.fillRect(5, 6, 5, 3); px(7, 7, c[4]);
  }],
  // Pegboard (tiling part): hardboard with a hole every 3 texels, each with a lit lower lip.
  peg: [24, 3128, (g, px, r, w, h) => {
    const c = R.peg; g.fillStyle = c[3]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 20; i++) px(Math.floor(r() * w), Math.floor(r() * h), r() < 0.5 ? c[2] : c[4]);
    for (let y = 1; y < h; y += 3) for (let x = 1; x < w; x += 3) { px(x, y, c[0]); px(x, y + 1, c[4]); }
  }],
  // Rubber and black plastic: boot tray, lamp, chair base, flashlight.
  rubber: [16, 3129, (g, px, r, w, h) => {
    const c = R.rubber; g.fillStyle = c[2]; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) { g.fillStyle = c[1]; g.fillRect(0, y, w, 1); g.fillStyle = c[3]; g.fillRect(0, y + 1, w, 1); }
    wear(g, r, w, h, c[3], 3);
  }],
  // Brass, worn bright where the hand goes (the lever's end) and dark in the crevices.
  brass: [16, 3130, (g, px, r, w, h) => {
    const c = R.brass; g.fillStyle = c[2]; g.fillRect(0, 0, w, h);
    g.fillStyle = c[1]; g.fillRect(0, 0, 5, h); g.fillRect(0, h - 3, w, 3);           // tarnish at the root and underside
    g.fillStyle = c[3]; g.fillRect(8, 3, 8, 6); g.fillStyle = c[4]; g.fillRect(10, 4, 5, 2);   // rubbed bright by hands
    for (let i = 0; i < 8; i++) px(Math.floor(r() * w), Math.floor(r() * h), c[0]);
  }],
  // Cast-iron radiator paint: chalky cream over iron, chipped to rust at the feet.
  iron: [16, 3131, (g, px, r, w, h) => {
    const c = R.iron, k = R.rust; g.fillStyle = c[3]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) px(Math.floor(r() * w), Math.floor(r() * h), r() < 0.5 ? c[2] : c[4]);
    for (let i = 0; i < 5; i++) { g.fillStyle = k[1]; g.fillRect(Math.floor(r() * 13), 12 + Math.floor(r() * 3), 2 + Math.floor(r() * 2), 1 + Math.floor(r() * 2)); }
    g.fillStyle = c[1]; g.fillRect(0, h - 1, w, 1);
  }],
  // Skirting and trim paint: beige gloss gone grubby low.
  trim: [16, 3132, (g, px, r, w, h) => {
    const c = R.beige; g.fillStyle = c[2]; g.fillRect(0, 0, w, h); g.fillStyle = c[3]; g.fillRect(0, 0, w, 2);
    wear(g, r, w, h, c[1], 4, { low: 0.9 });
  }],
  // Grey cable sheath.
  cable: [8, 3133, (g, px, r, w, h) => { g.fillStyle = '#4c4c68'; g.fillRect(0, 0, w, h); g.fillStyle = '#6a6a88'; g.fillRect(0, 0, w, 2); g.fillStyle = '#1c1a2e'; g.fillRect(0, h - 1, w, 1); }],
};

// ---- fitted textures: one picture per face ------------------------------------------------------------------------
const FITTED = {
  // A lead written up on lined paper: blue rules, violet handwriting, a red underline.
  note: [16, 12, 3140, (g, px, r, w, h) => {
    const c = R.paper; g.fillStyle = c[4]; g.fillRect(0, 0, w, h); g.fillStyle = c[3]; g.fillRect(0, h - 2, w, 2);
    for (let y = 3; y < h - 1; y += 3) { g.fillStyle = '#b0a8e0'; g.fillRect(1, y, w - 2, 1); }
    for (let y = 2; y < h - 1; y += 3) { let x = 2; while (x < w - 3) { const n = 1 + Math.floor(r() * 4); g.fillStyle = '#2a1a6a'; g.fillRect(x, y, n, 1); x += n + 1; } }
    g.fillStyle = '#7a2018'; g.fillRect(2, 4, 6, 1);
    g.fillStyle = c[0]; g.fillRect(0, 0, 1, h); g.fillRect(w - 1, 0, 1, h);
  }],
  // A photo print: white border, a dark night shot with a pale smudge of something between trees.
  photo: [12, 16, 3141, (g, px, r, w, h) => {
    g.fillStyle = '#e0dcd0'; g.fillRect(0, 0, w, h); g.fillStyle = '#141a40'; g.fillRect(1, 1, w - 2, h - 4);
    g.fillStyle = '#2a1a6a'; g.fillRect(1, 8, w - 2, 4);
    for (const x of [2, 8]) { g.fillStyle = '#0c0b1e'; g.fillRect(x, 1, 2, 11); }
    g.fillStyle = '#6a4a28'; g.fillRect(5, 5, 2, 5); g.fillStyle = '#a07a48'; g.fillRect(5, 4, 2, 2); px(6, 5, '#ffb020');   // the blurry figure, eyeshine
    g.fillStyle = '#8a8a78'; g.fillRect(2, h - 2, 6, 1);                                   // date written on the border
  }],
  // The city map: blocks, streets, the ravine river in blue, a red ring round the tunnel entrance (focal).
  map: [32, 24, 3142, (g, px, r, w, h) => {
    g.fillStyle = '#c8bca8'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 5) { g.fillStyle = '#e0dcd0'; g.fillRect(x, 0, 1, h); }
    for (let y = 2; y < h; y += 4) { g.fillStyle = '#e0dcd0'; g.fillRect(0, y, w, 1); }
    g.fillStyle = '#8a8a40'; g.fillRect(20, 3, 7, 6);                                    // a park
    for (let y = 0; y < h; y++) { const x = 6 + Math.round(Math.sin(y / 3) * 2) + Math.floor(y / 4); g.fillStyle = '#5aa0ff'; g.fillRect(x, y, 2, 1); }   // the river
    for (let a = 0; a < 16; a++) { const t = (a / 16) * Math.PI * 2; px(Math.round(14 + Math.cos(t) * 3), Math.round(15 + Math.sin(t) * 3), '#7a2018'); }
    g.fillStyle = '#8a8a78'; g.fillRect(0, 0, w, 1); g.fillRect(0, h - 1, w, 1); for (const x of [10, 21]) g.fillRect(x, 0, 1, h);   // fold creases
  }],
  // The CRT screen: a cold-blue terminal with a heading, text lines, a little map and a blinking cursor.
  screen: [32, 24, 3143, (g, px, r, w, h) => {
    g.fillStyle = '#3a4aa0'; g.fillRect(0, 0, w, h); g.fillStyle = '#4a5ab0'; g.fillRect(1, 1, w - 2, h - 2);
    g.fillStyle = '#d8e4ff'; g.fillRect(2, 2, 14, 1);                                   // heading
    for (let y = 5; y < 18; y += 2) { let x = 2; const end = 4 + Math.floor(r() * 12); while (x < end) { const n = 1 + Math.floor(r() * 3); g.fillStyle = '#b0b8f0'; g.fillRect(x, y, n, 1); x += n + 1; } }
    g.fillStyle = '#2a3a90'; g.fillRect(19, 5, 11, 12); for (let i = 0; i < 6; i++) px(20 + i * 2, 6 + ((i * 5) % 10), '#b0b8f0');   // the sightings map
    g.fillStyle = '#ffb020'; g.fillRect(24, 10, 2, 2);                                    // the hot spot
    g.fillStyle = '#d8e4ff'; g.fillRect(2, 20, 3, 2);                                     // cursor
    g.fillStyle = '#2a3a90'; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h);              // the tube's dark rim
  }],
  // Pegboard with the shadow-board outlines painted round each tool (one outline empty: a tool out on a trip).
  pegboard: [48, 24, 3144, (g, px, r, w, h) => {
    const c = R.peg; g.fillStyle = c[3]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) px(Math.floor(r() * w), Math.floor(r() * h), r() < 0.5 ? c[2] : c[4]);
    for (let y = 1; y < h; y += 3) for (let x = 1; x < w; x += 3) px(x, y, c[0]);
    const o = '#2a1a20';   // marker outline
    const rect = (x, y, ww, hh) => { g.fillStyle = o; g.fillRect(x, y, ww, 1); g.fillRect(x, y + hh - 1, ww, 1); g.fillRect(x, y, 1, hh); g.fillRect(x + ww - 1, y, 1, hh); };
    rect(4, 5, 3, 13); rect(2, 4, 7, 3);           // hammer
    rect(13, 6, 3, 11); rect(12, 4, 5, 3);         // wrench
    rect(18, 3, 16, 5);                            // saw
    rect(36, 7, 5, 9);                             // pliers
    rect(42, 4, 3, 12); px(43, 3, o);              // the empty one: a screwdriver, out on the last trip (focal)
    wear(g, r, w, h, c[2], 5, { low: 0.8 });
  }],
  // The door: cream paint over panels, grey hand-grime round the lever, kick marks low, a chip to bare wood.
  door: [26, 64, 3145, (g, px, r, w, h) => {
    const c = R.door; g.fillStyle = c[3]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) px(Math.floor(r() * w), Math.floor(r() * h), r() < 0.5 ? c[2] : c[4]);
    g.fillStyle = c[2]; g.fillRect(19, 26, 6, 10); g.fillStyle = c[1]; g.fillRect(21, 28, 3, 6);   // hand grime round the lever (focal)
    for (let i = 0; i < 6; i++) { g.fillStyle = c[1]; g.fillRect(2 + Math.floor(r() * 20), h - 2 - Math.floor(r() * 5), 2 + Math.floor(r() * 4), 1); }   // kick marks
    g.fillStyle = '#6a4a28'; g.fillRect(3, 40, 3, 2);                                     // paint chipped to wood
    g.fillStyle = c[0]; g.fillRect(0, 0, 1, h); g.fillRect(w - 1, 0, 1, h);
  }],
  // A poster: a blurry trail-cam photo of something tall in the trees, a lettered band (no brands).
  poster: [32, 44, 3146, (g, px, r, w, h) => {
    g.fillStyle = '#c8bca8'; g.fillRect(0, 0, w, h); g.fillStyle = '#141a40'; g.fillRect(2, 2, w - 4, 30);
    g.fillStyle = '#1f3590'; g.fillRect(2, 2, w - 4, 8); ditherRow(g, 2, w - 2, 10, '#1f3590', '#141a40');
    for (const [x, ww] of [[4, 3], [11, 2], [23, 3], [27, 2]]) { g.fillStyle = '#0c0b1e'; g.fillRect(x, 6, ww, 26); }
    g.fillStyle = '#3a2814'; g.fillRect(15, 13, 5, 15); g.fillRect(14, 16, 7, 7); g.fillStyle = '#6a4a28'; g.fillRect(16, 12, 3, 3); g.fillRect(14, 16, 1, 8);   // the figure
    px(16, 13, '#ffb020'); px(18, 13, '#ffb020');
    g.fillStyle = '#2a2a50'; g.fillRect(2, 28, w - 4, 4);                                  // ground
    g.fillStyle = '#7a2018'; g.fillRect(2, 34, w - 4, 7);
    const T = { S: [7, 4, 2, 1, 7], E: [7, 4, 6, 4, 7], N: [6, 5, 5, 5, 5], '?': [6, 1, 2, 0, 2] };   // 3-wide pixel letters, 5 rows
    let x = 8; for (const ch of 'SEEN?') { const rows = T[ch]; for (let y = 0; y < 5; y++) for (let b = 0; b < 3; b++) if (rows[y] & (4 >> b)) px(x + b, 35 + y, '#e0dcd0'); x += 4; }
    g.fillStyle = '#8a8a78'; g.fillRect(0, 0, w, 1); px(1, 1, '#c89a20'); px(w - 2, 1, '#c89a20');   // tape corners
    wear(g, r, w, h, '#b0a898', 4, { low: 0.3 });
  }],
  // The calendar: a picture of a lake on top, a month grid below with days crossed off in red and one ringed.
  calendar: [24, 34, 3147, (g, px, r, w, h) => {
    g.fillStyle = '#e0dcd0'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1f3590'; g.fillRect(1, 1, w - 2, 8); g.fillStyle = '#8a8a40'; g.fillRect(1, 9, w - 2, 3); g.fillStyle = '#5a5ab0'; g.fillRect(1, 12, w - 2, 3);   // lake picture
    g.fillStyle = '#3a2814'; for (const x of [4, 9, 17]) g.fillRect(x, 6, 2, 6);
    g.fillStyle = '#7a2018'; g.fillRect(1, 16, w - 2, 2);                                 // month band
    for (let row = 0; row < 5; row++) for (let col = 0; col < 7; col++) {
      const x = 1 + col * 3 + 1, y = 19 + row * 3;
      const d = row * 7 + col;
      px(x, y, '#8a88a8');
      if (d < 18) { px(x - 1, y - 1, '#7a2018'); px(x + 1, y + 1, '#7a2018'); }           // crossed off
    }
    for (let a = 0; a < 10; a++) { const t = (a / 10) * Math.PI * 2; px(Math.round(1 + 4 * 3 + 1 + Math.cos(t) * 2), Math.round(19 + 2 * 3 + Math.sin(t) * 2), '#7a2018'); }   // a day ringed: the next trip
    g.fillStyle = '#8a8a78'; g.fillRect(0, 15, w, 1); g.fillRect(0, h - 1, w, 1);
  }],
  // The wall clock's face: cream dial, 12 ticks, hands at ten to eleven.
  clock: [24, 24, 3148, (g, px, r, w, h) => {
    g.fillStyle = '#d8d0c0'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; px(Math.round(12 + Math.sin(t) * 10), Math.round(12 - Math.cos(t) * 10), '#2a1a6a'); if (i % 3 === 0) px(Math.round(12 + Math.sin(t) * 9), Math.round(12 - Math.cos(t) * 9), '#2a1a6a'); }
    const hand = (ang, len, col) => { for (let k = 0; k <= len; k++) px(Math.round(12 + Math.sin(ang) * k), Math.round(12 - Math.cos(ang) * k), col); };
    hand((10.83 / 12) * Math.PI * 2, 5, '#141a40'); hand((50 / 60) * Math.PI * 2, 8, '#141a40'); hand((20 / 60) * Math.PI * 2, 8, '#7a2018');
    px(12, 12, '#7a2018');
  }],
  // Sticky note: pale yellow, a scrawl.
  sticky: [8, 8, 3149, (g, px, r, w, h) => {
    g.fillStyle = '#d8c078'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8a868'; g.fillRect(0, h - 2, w, 2); g.fillStyle = '#e0d098'; g.fillRect(0, 0, w, 1);
    for (const y of [2, 4]) for (let x = 1; x < 6; x++) if (r() < 0.75) px(x, y, '#2a1a6a');
  }],
  // #325 A hall runner tile, 24 x 24 texels = 0.75 m at 32 texels/m: a kilim strip that repeats along the length
  // (U) and spans the width (V). Navy borders with a beige stitch line, a brick field and one diamond per tile.
  runner: [24, 24, 3151, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const e = Math.min(y, h - 1 - y);                 // distance from the long edge
      let c;
      if (e === 0) c = '#3a2814';                       // binding
      else if (e <= 2) c = '#1f2a60';                   // navy border
      else if (e === 3) c = (x % 2) ? '#a8927a' : '#1f2a60';   // stitch line
      else {
        const d = Math.abs(x - 11.5) + Math.abs(y - 11.5);     // diamond, one per tile
        c = d < 3 ? '#c89a20' : d < 5 ? '#2e3a78' : d < 7 ? '#a8927a' : (x + y) % 6 === 0 ? '#4a0e14' : '#7a2018';
        if (d >= 7 && (x === 0 || x === w - 1) && y > 5 && y < h - 6) c = '#6a2a1a';   // a ladder between diamonds
      }
      px(x, y, c);
    }
    for (const [x, y, ww] of [[3, 15, 3], [17, 6, 2], [20, 17, 3]]) { g.fillStyle = '#4a1a1a'; g.fillRect(x, y, ww, 2); }   // foot scuffs
  }, false],
  // A braided oval-ish rug: concentric bands in faded red, navy and beige, frayed and dark where the chair rolls.
  rug: [48, 32, 3150, (g, px, r, w, h) => {
    const cols = ['#4a0e14', '#6a2a1a', '#2e3a78', '#a8927a', '#7a2018', '#1f2a60', '#8a6234'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = Math.max(0, Math.abs(x - 23.5) - 10) / 14, dy = Math.abs(y - 15.5) / 16, d = Math.hypot(dx, dy);
      if (d > 1) continue;
      const band = Math.floor((1 - d) * 9), col = cols[band % cols.length];
      px(x, y, (x + y + band) % 4 === 0 ? '#3a2814' : col);   // the braid's stitch
    }
    wear(g, r, w, h, '#2e1e1e', 5, { low: 0.2 });
  }, true],
};

// ---- materials ----------------------------------------------------------------------------------------------------
const FLAT = {   // the base colour each painted material falls back to without a canvas (node tests)
  oak: '#8a6234', walnut: '#3a2814', beige: '#c8a888', steel: '#4c4c68', canvas: '#8a8a40', redCanvas: '#7a2018', navy: '#1f2a60',
  peg: '#b89a68', rubber: '#141a40', brass: '#c89a20', iron: '#b0a090', trim: '#a8927a', cable: '#4c4c68', cork: '#8e6234', cardboard: '#8e6c40',
  note: '#d8d0c0', photo: '#2a1a6a', map: '#c8bca8', screen: '#8090d0', pegboard: '#b89a68', door: '#b8aaa8', poster: '#7a2018', calendar: '#e0dcd0',
  clock: '#d8d0c0', sticky: '#d8c078', rug: '#6a2a1a', runner: '#7a2018',
};
const KIND = { steel: 'metal', brass: 'metal', screen: 'emitter' };
// Texels per metre (look bible: world surfaces 32, hero props 64).
const DENSITY = { oak: 64, walnut: 64, beige: 64, steel: 64, canvas: 64, redCanvas: 64, navy: 64, peg: 64, rubber: 64, brass: 128, iron: 64, trim: 32, cable: 64, cork: 64, cardboard: 64 };

// #329 How many times each painted texture is up-resolved (pixelTex detailUpres): features keep their size, band
// edges dither one fine texel wide, and the texture lands near 1 texel per screen pixel at 540 rows from 2.5 m.
const UPRES = { trim: 4, rug: 5, runner: 4, door: 4, pegboard: 4, oak: 2, walnut: 2, beige: 2, steel: 2, canvas: 2, redCanvas: 2, navy: 2, peg: 2, rubber: 2, iron: 2, cable: 2, brass: 2 };

const cache = new Map();
function texture(key) {
  if (!HAS_CANVAS) return null;
  if (key === 'cork' || key === 'cardboard') return apartmentTextures()[key];
  const p = PAINT[key] ?? FITTED[key]; if (!p) return null;
  const up = { detail: UPRES[key] ?? 1, mips: false };   // #329 near 1 texel per screen pixel at 540 rows, no mipmaps
  if (PAINT[key]) { const [n, seed, draw] = p; return pixelTexture(`st312-${key}`, n, n, draw, { seed, ...up }); }
  const [w, h, seed, draw, alpha] = p; return pixelTexture(`st312-${key}`, w, h, draw, { seed, alpha: !!alpha, ...up });
}
function material(key, { repeat = null, offset = null, tint = '#ffffff' } = {}) {
  const id = `${key}|${repeat?.join(',') ?? ''}|${offset?.join(',') ?? ''}|${tint}`;
  if (cache.has(id)) return cache.get(id);
  let map = texture(key);
  if (map && (repeat || offset)) { map = map.clone(); if (repeat) map.repeat.set(...repeat); if (offset) map.offset.set(...offset); map.needsUpdate = true; }
  const kind = KIND[key] ?? 'rough';
  const m = kind === 'emitter' ? lookMaterial({ kind, color: map ? '#d8e4ff' : FLAT[key], map }) : lookMaterial({ kind, color: map ? tint : FLAT[key], map });
  if (key === 'rug' && map) { m.transparent = false; m.alphaTest = 0.5; }
  m.name = `st312:${key}`;
  cache.set(id, m);
  return m;
}

/** A tiling painted material for bevelBox faces (UVs in metres). */
export function tiled(key, tint) {
  const tex = PAINT[key] ? PAINT[key][0] : 32, d = DENSITY[key] ?? 64;
  return material(key, { repeat: [d / tex, d / tex], tint });
}
/** A material whose picture covers one w x h m bevelBox face exactly (bevelBox UVs are metres from its centre). */
export function fitted(key, w, h, tint) { return material(key, { repeat: [1 / w, 1 / h], offset: [0.5, 0.5], tint }); }
/** A picture on a 0..1-UV face (a plane or a circle). */
export function picture(key) { return material(key); }
/** #325 A picture repeated rx x ry times over a 0..1-UV face (square texels when rx:ry matches the face's aspect). */
export function repeated(key, rx, ry = 1) { return material(key, { repeat: [rx, ry] }); }

export const STATION_ART = new Proxy({}, { get: (_, k) => tiled(k) });

/**
 * #329 Rescale a non-indexed geometry's UVs so one UV unit is one metre along each texture axis (bevelBox's
 * convention, which tiled() sizes its repeat for). Each triangle's UV axes are measured in world space and its
 * UVs scaled about the origin, so the faces of a box or the side of a cylinder stay continuous.
 */
export function metreUVs(geo) {
  const p = geo.attributes.position, uv = geo.attributes.uv; if (!uv) return geo;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), du = new THREE.Vector3(), dv = new THREE.Vector3();
  for (let i = 0; i + 2 < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    e1.subVectors(b, a); e2.subVectors(c, a);
    const u1 = uv.getX(i + 1) - uv.getX(i), v1 = uv.getY(i + 1) - uv.getY(i), u2 = uv.getX(i + 2) - uv.getX(i), v2 = uv.getY(i + 2) - uv.getY(i);
    const det = u1 * v2 - u2 * v1; if (Math.abs(det) < 1e-12) continue;
    du.copy(e1).multiplyScalar(v2).addScaledVector(e2, -v1).divideScalar(det);   // dP/du
    dv.copy(e2).multiplyScalar(u1).addScaledVector(e1, -u2).divideScalar(det);   // dP/dv
    const su = du.length(), sv = dv.length();
    for (let k = i; k < i + 3; k++) uv.setXY(k, uv.getX(k) * su, uv.getY(k) * sv);
  }
  uv.needsUpdate = true;
  return geo;
}

// ---- merge static meshes by material (keeps the draw calls where the greybox had them) ---------------------------
/**
 * Merge the plain meshes under `group` into one mesh per material. Named meshes, lights and anything under a
 * named sub-group listed in `keep` stay as they are. Shadow flags carry over.
 */
export function mergeStatic(group, { keep = [] } = {}) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const byMat = new Map(), drop = [];
  group.traverse((o) => {
    if (!o.isMesh || o.name || o === group) return;
    for (let p = o.parent; p && p !== group; p = p.parent) if (keep.includes(p.name)) return;
    const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
    for (const a of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(a)) geo.deleteAttribute(a);
    if (!geo.attributes.uv) return;
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const map = o.material.map;   // #329 a tiled material on a 0..1-UV primitive (box, cylinder): UVs to metres, as bevelBox's
    if (map && o.geometry.type !== 'ExtrudeGeometry' && (map.repeat.x !== 1 || map.repeat.y !== 1) && !map.offset.x && !map.offset.y) metreUVs(geo);
    const k = o.material.uuid;
    if (!byMat.has(k)) byMat.set(k, { mat: o.material, geos: [], cast: false, receive: false });
    const e = byMat.get(k); e.geos.push(geo); e.cast ||= o.castShadow; e.receive ||= o.receiveShadow;
    drop.push(o);
  });
  for (const o of drop) o.parent.remove(o);
  for (const { mat, geos, cast, receive } of byMat.values()) {
    const merged = mergeGeometries(geos, false); if (!merged) continue;
    const m = new THREE.Mesh(merged, mat); m.castShadow = cast; m.receiveShadow = receive; m.userData.merged = geos.length;
    group.add(m);
  }
  return group;
}
