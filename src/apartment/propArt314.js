// #314 Prop pass: the case board's photos, cards and sticky notes (one atlas, so the board stays one draw call), three
// made-up posters, and a clean cast-iron radiator. Everything is hand-placed pixel art in the room palette.
//   PIXEL_FONT / drawText(g, x, y, text, ink, r)   a 3x5 capitals font for handwriting and print, 4 texels a letter
//   BOARD_ITEMS                                     what is pinned on the case board, where, and the string between
//   addBoardItems(group, cy, z)                     the pinned items as textured planes on the board (atlas)
//   posterMaterial(key, w, h)                       'believe' | 'ontario' | 'knuckler' fitted to a w x h m bevelBox face
//   buildRadiator({ columns })                      a 10-column cast-iron radiator, valve and floor pipe (THREE.Group)
import * as THREE from 'three';
import { lookMaterial } from '../art/look.js';
import { pixelTexture } from '../art/pixelTex.js';
import { bevelBox } from '../l01/propArt.js';
import { tiled } from './stationArt.js';

const HAS_CANVAS = typeof document !== 'undefined';

// ---- a 3x5 pixel font -----------------------------------------------------------------------------------------------
const G = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101',
  S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
  4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001110',
  ':': '000010000010000', '#': '101111101111101', ',': '000000000010100', '+': '000010111010000', '?': '110001010000010', '.': '000000000000010',
  '!': '010010010000010', '-': '000000111000000', "'": '010010000000000', '/': '001001010100100', ' ': '000000000000000',
};
export const PIXEL_FONT = Object.freeze({ glyphs: G, w: 3, h: 5, advance: 4, line: 6 });
/** Draw capitals at (x, y) (top left). With `r`, each word lifts a texel now and then: the hand isn't a printer. */
export function drawText(g, x, y, text, ink, r = null) {
  g.fillStyle = ink;
  let cx = x, lift = 0;
  for (const ch of String(text).toUpperCase()) {
    if (ch === ' ') { cx += 4; lift = r && r() < 0.35 ? 1 : 0; continue; }
    const bits = G[ch] ?? G['?'];
    for (let i = 0; i < 15; i++) if (bits[i] === '1') g.fillRect(cx + (i % 3), y + Math.floor(i / 3) - lift, 1, 1);
    cx += 4;
  }
  return cx - x;
}
export const textWidth = (text) => String(text).length * 4 - 1;

// ---- the case board ---------------------------------------------------------------------------------------------------
// Board texel density 160 texels/m: from 'Walk up to 1' (1.5 m out) a letter is about 8 render rows tall at 540 rows.
const TPM = 160;
const PAPER = '#e0dcd0', CARD = '#d8d0c0', INK = '#2a1a6a', RED = '#7a2018', STICKY = '#d8c078';
/**
 * Each item: key, kind, its atlas rect [x, y, w, h] in texels, where it sits on the board (centre, metres from the
 * board's middle) and a small tilt. Text items carry their lines.
 */
export const BOARD_ITEMS = Object.freeze([
  { key: 'map', kind: 'map', rect: [0, 0, 56, 40], at: [-0.37, 0.24], rz: 0.02 },
  { key: 'sighting', kind: 'card', rect: [56, 0, 48, 32], at: [0.02, 0.28], rz: -0.03, lines: ['SIGHTING #3', 'WELLESLEY', 'ST DRAIN', '2 AM'] },
  { key: 'tunnel', kind: 'photo', rect: [104, 0, 28, 22], at: [0.38, 0.3], rz: 0.06 },
  { key: 'clipping', kind: 'clipping', rect: [132, 0, 32, 42], at: [0.44, 0.04], rz: -0.04 },
  { key: 'silhouette', kind: 'photo', rect: [164, 0, 28, 22], at: [-0.45, -0.03], rz: -0.07 },
  { key: 'smell', kind: 'card', rect: [192, 0, 48, 32], at: [-0.15, 0.03], rz: 0.04, lines: ['SMELL:', 'WET DOG +', 'COPPER'] },
  { key: 'footprint', kind: 'photo', rect: [0, 42, 28, 22], at: [0.18, 0.06], rz: 0.05 },
  { key: 'prints', kind: 'card', rect: [28, 42, 48, 32], at: [-0.36, -0.28], rz: -0.02, lines: ['PRINTS 40CM', '3 TOES?', 'NOT A BEAR'] },
  { key: 'ladder', kind: 'card', rect: [76, 42, 48, 32], at: [0.05, -0.25], rz: 0.03, lines: ['LADDER AT', 'RIVER ST', 'UNLOCKED!'] },
  { key: 'crew', kind: 'sticky', rect: [124, 42, 26, 26], at: [0.42, -0.26], rz: 0.08, lines: ['ASK', 'TTC', 'CREW'] },
  { key: 'climb', kind: 'sticky', rect: [150, 42, 26, 26], at: [0.25, -0.1], rz: -0.09, lines: ['IT CAN', 'CLIMB'] },
]);
/** Red string, pin to pin (by key): the map to the sighting to the tunnel; the photo to the smell to the prints. */
export const BOARD_STRING = Object.freeze([['map', 'sighting'], ['sighting', 'tunnel'], ['clipping', 'sighting'], ['silhouette', 'smell'], ['smell', 'footprint'], ['smell', 'prints'], ['ladder', 'map'], ['footprint', 'climb']]);

const PAINTERS = {
  // A Cabbagetown street map, folded: blocks, the Don River on the right, Riverdale Park, a red ring round the drain.
  map(g, px, r, x, y, w, h) {
    g.fillStyle = '#c8bca8'; g.fillRect(x, y, w, h);
    g.fillStyle = '#e0dcd0'; for (let i = x + 3; i < x + w - 12; i += 6) g.fillRect(i, y + 8, 1, h - 9); for (let j = y + 10; j < y + h; j += 5) g.fillRect(x, j, w - 12, 1);
    g.fillStyle = '#8a8a40'; g.fillRect(x + w - 22, y + 14, 9, 14);                         // Riverdale Park
    for (let j = y + 8; j < y + h; j++) { g.fillStyle = '#5aa0ff'; g.fillRect(x + w - 10 + Math.round(Math.sin(j / 3) * 1.5), j, 2, 1); }   // the Don
    g.fillStyle = '#6a4a28'; g.fillRect(x, y, w, 7);                                         // title band
    drawText(g, x + 6, y + 1, 'CABBAGETOWN', PAPER);
    for (let a = 0; a < 16; a++) { const t = (a / 16) * Math.PI * 2; px(Math.round(x + 22 + Math.cos(t) * 3), Math.round(y + 26 + Math.sin(t) * 3), RED); }   // the drain
    px(x + 22, y + 26, RED);
    g.fillStyle = '#8a8a78'; g.fillRect(x + 18, y + 7, 1, h - 7); g.fillRect(x + 37, y + 7, 1, h - 7);                       // fold creases
  },
  card(g, px, r, x, y, w, h, it) {
    g.fillStyle = CARD; g.fillRect(x, y, w, h);
    // The heading sits under the pin, the red rule under it, then the body lines on blue rules.
    g.fillStyle = '#7a2018'; g.fillRect(x, y + 9, w, 1);                                      // the index card's red rule
    g.fillStyle = '#b0a8e0'; for (let j = y + 16; j < y + h - 1; j += 6) g.fillRect(x + 1, j, w - 2, 1);   // blue rules under each line
    it.lines.forEach((line, i) => drawText(g, x + 2, i ? y + 5 + i * 6 : y + 3, line, i ? INK : RED, i ? r : null));
    g.fillStyle = '#a8a090'; g.fillRect(x, y + h - 1, w, 1); g.fillRect(x + w - 1, y, 1, h);  // a shadowed edge
  },
  sticky(g, px, r, x, y, w, h, it) {
    g.fillStyle = STICKY; g.fillRect(x, y, w, h); g.fillStyle = '#e0d098'; g.fillRect(x, y, w, 2); g.fillStyle = '#c8a868'; g.fillRect(x, y + h - 2, w, 2);
    it.lines.forEach((line, i) => drawText(g, x + 1 + Math.floor((w - textWidth(line)) / 2) - 1, y + 4 + i * 7, line, INK, r));
  },
  // A newspaper clipping: masthead, headline, a halftone photo block, columns of grey type.
  clipping(g, px, r, x, y, w, h) {
    g.fillStyle = '#d8d0c0'; g.fillRect(x, y, w, h);
    g.fillStyle = '#3a2814'; g.fillRect(x + 1, y + 1, w - 2, 1);
    drawText(g, x + 6, y + 3, 'DRAIN', '#141a40'); drawText(g, x + 4, y + 9, 'BEAST?', '#141a40');
    g.fillStyle = '#5a5470'; g.fillRect(x + 2, y + 16, 14, 12);
    for (let j = 0; j < 12; j++) for (let i = 0; i < 14; i++) if ((i + j) % 2 === 0 && r() < 0.6) px(x + 2 + i, y + 16 + j, '#2a2a40');
    g.fillStyle = '#d8d0c0'; g.fillRect(x + 7, y + 20, 3, 6); px(x + 8, y + 19, '#d8d0c0');    // a pale blurred shape
    g.fillStyle = '#8a88a8'; for (let j = y + 17; j < y + h - 2; j += 2) { g.fillRect(x + 18, j, 11 - (j % 3), 1); }
    for (let j = y + 30; j < y + h - 2; j += 2) g.fillRect(x + 2, j, 14 - (j % 4), 1);
    g.fillStyle = '#b0a898'; g.fillRect(x + w - 3, y + h - 4, 3, 4); g.fillRect(x, y + h - 2, 4, 2);   // torn corners
  },
};
// The photos: a white border with a fat bottom edge, each a different night shot.
const PHOTOS = {
  // The tunnel mouth: a brick arch, black inside, a sodium pool on the wet floor.
  tunnel(g, px, r, x, y) {
    g.fillStyle = '#141a40'; g.fillRect(x, y, 26, 17);
    g.fillStyle = '#6a2a1a'; g.fillRect(x + 5, y + 3, 16, 14);
    for (let j = 0; j < 14; j += 2) for (let i = (j % 4 ? 0 : 1); i < 16; i += 3) px(x + 5 + i, y + 3 + j, '#4a0e14');   // brick courses
    g.fillStyle = '#0c0b1e'; g.fillRect(x + 8, y + 7, 10, 10); g.fillRect(x + 9, y + 6, 8, 1); g.fillRect(x + 10, y + 5, 6, 1);   // the arch
    g.fillStyle = '#8a6010'; g.fillRect(x + 4, y + 15, 18, 2); g.fillStyle = '#c89a20'; g.fillRect(x + 8, y + 15, 10, 1);       // the sodium pool
    px(x + 13, y + 10, '#ffb020'); px(x + 15, y + 10, '#ffb020');                              // something in there
  },
  // The silhouette: trunks against a lit band of sky, a tall smeared figure with eyeshine.
  silhouette(g, px, r, x, y) {
    g.fillStyle = '#141a40'; g.fillRect(x, y, 26, 17); g.fillStyle = '#1f3590'; g.fillRect(x, y, 26, 6);
    for (let i = 0; i < 26; i++) if (i % 2) px(x + i, y + 6, '#1f3590');
    for (const [i, ww] of [[2, 2], [7, 1], [19, 2], [23, 1]]) { g.fillStyle = '#0c0b1e'; g.fillRect(x + i, y, ww, 17); }
    g.fillStyle = '#3a2814'; g.fillRect(x + 12, y + 5, 3, 11); g.fillRect(x + 11, y + 7, 5, 5); g.fillStyle = '#6a4a28'; g.fillRect(x + 15, y + 6, 1, 9);   // smeared: it moved
    px(x + 12, y + 6, '#ffb020'); px(x + 14, y + 6, '#ffb020');
  },
  // The footprint: flash-lit mud, a long three-toed print, a yellow ruler for scale.
  footprint(g, px, r, x, y) {
    g.fillStyle = '#5a3a2a'; g.fillRect(x, y, 26, 17);
    for (let i = 0; i < 40; i++) px(x + Math.floor(r() * 26), y + Math.floor(r() * 17), r() < 0.5 ? '#6a4a28' : '#3a2a1a');
    g.fillStyle = '#2a1a1a'; g.fillRect(x + 9, y + 6, 7, 9); g.fillRect(x + 10, y + 5, 5, 1);   // heel and sole
    for (const i of [8, 12, 16]) { g.fillRect(x + i, y + 2, 2, 3); }                             // three toes
    g.fillStyle = '#f0b040'; g.fillRect(x + 2, y + 14, 22, 2);
    for (let i = 2; i < 24; i += 3) px(x + i, y + 14, '#3a2814');                                // the ruler's ticks
  },
};

let atlas = null;
function boardAtlas() {
  if (!HAS_CANVAS) return null;
  if (atlas) return atlas;
  atlas = pixelTexture('board314', 256, 128, (g, px, r) => {
    g.fillStyle = '#8e6234'; g.fillRect(0, 0, 256, 128);
    for (const it of BOARD_ITEMS) {
      const [x, y, w, h] = it.rect;
      if (it.kind === 'photo') { g.fillStyle = PAPER; g.fillRect(x, y, w, h); PHOTOS[it.key](g, px, r, x + 1, y + 1); g.fillStyle = '#c8c0b0'; g.fillRect(x, y + h - 1, w, 1); }
      else PAINTERS[it.kind](g, px, r, x, y, w, h, it);
    }
  }, { seed: 3140, mips: false });   // #329 already about 1 texel per pixel: no up-res, no mipmaps
  return atlas;
}
let boardMat = null;
function boardMaterial() {
  if (boardMat) return boardMat;
  const map = boardAtlas();
  boardMat = lookMaterial({ color: map ? '#ffffff' : PAPER, map });
  boardMat.name = 'st314:board-items';
  return boardMat;
}
/** The item's size on the board in metres (its atlas rect at the board's texel density). */
export const itemSize = (it) => [it.rect[2] / TPM, it.rect[3] / TPM];

/** Add the pinned items, their pins and the red string to the case board group (board face at z, centre height cy). */
export function addBoardItems(g, cy, z, pinMat, stringMat) {
  const mat = boardMaterial(), pins = {};
  BOARD_ITEMS.forEach((it, i) => {
    const [w, h] = itemSize(it), [x, y, tw, th] = it.rect;
    const geo = new THREE.PlaneGeometry(w, h), uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (x + uv.getX(k) * tw) / 256, 1 - (y + (1 - uv.getY(k)) * th) / 128);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(it.at[0], cy + it.at[1], z + 0.001 * (i % 4)); m.rotation.z = it.rz; m.receiveShadow = true;
    g.add(m);
    // The pin: top middle (stickies have none: they stick).
    const top = new THREE.Vector3(0, h / 2 - 0.009, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), it.rz);
    const p = new THREE.Vector3(it.at[0] + top.x, cy + it.at[1] + top.y, z + 0.008); pins[it.key] = p;
    if (it.kind !== 'sticky') { const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 6), pinMat); pin.rotation.x = Math.PI / 2; pin.position.copy(p); pin.castShadow = true; g.add(pin); }
  });
  for (const [a, b] of BOARD_STRING) {
    const p = pins[a], q = pins[b], dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy);
    const s = new THREE.Mesh(new THREE.BoxGeometry(L, 0.004, 0.003), stringMat);
    s.position.set((p.x + q.x) / 2, (p.y + q.y) / 2, z + 0.011); s.rotation.z = Math.atan2(dy, dx); g.add(s);
  }
  return pins;
}

// ---- posters --------------------------------------------------------------------------------------------------------
const POSTERS = {
  // An original "believe it" poster: a blurred figure between trunks under a sodium-lit sky, BELIEVE YOUR EYES.
  believe: [48, 64, 3141, (g, px, r, w, h) => {
    g.fillStyle = '#c8bca8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#141a40'; g.fillRect(3, 3, w - 6, 42);
    g.fillStyle = '#1f3590'; g.fillRect(3, 3, w - 6, 12); for (let x = 3; x < w - 3; x++) if (x % 2) px(x, 15, '#1f3590');
    g.fillStyle = '#5aa0ff'; for (const [x, y] of [[8, 6], [30, 5], [39, 9], [18, 8]]) px(x, y, '#5aa0ff');
    for (const [x, ww] of [[5, 4], [14, 2], [32, 3], [40, 4]]) { g.fillStyle = '#0c0b1e'; g.fillRect(x, 8, ww, 37); }
    g.fillStyle = '#3a2814'; g.fillRect(21, 17, 6, 22); g.fillRect(19, 22, 10, 9); g.fillRect(22, 14, 4, 4);   // the figure
    g.fillStyle = '#6a4a28'; g.fillRect(27, 18, 2, 18); g.fillRect(19, 22, 1, 12);                              // smeared rim
    px(23, 15, '#ffb020'); px(25, 15, '#ffb020');
    g.fillStyle = '#2a1a6a'; g.fillRect(3, 40, w - 6, 5);
    g.fillStyle = '#7a2018'; g.fillRect(3, 47, w - 6, 14);
    drawText(g, Math.floor((w - textWidth('BELIEVE')) / 2), 48, 'BELIEVE', '#e0dcd0');
    drawText(g, Math.floor((w - textWidth('YOUR EYES')) / 2), 55, 'YOUR EYES', '#f0b040');
    g.fillStyle = '#8a8a78'; g.fillRect(0, 0, w, 1); px(1, 1, '#c89a20'); px(w - 2, 1, '#c89a20');
  }],
  // A vintage map of Ontario: the lakes in blue on yellowed paper, Toronto starred, a compass, a title cartouche.
  ontario: [64, 48, 3142, (g, px, r, w, h) => {
    g.fillStyle = '#c8b890'; g.fillRect(0, 0, w, h); g.fillStyle = '#3a2814'; g.fillRect(1, 1, w - 2, 1); g.fillRect(1, h - 2, w - 2, 1); g.fillRect(1, 1, 1, h - 2); g.fillRect(w - 2, 1, 1, h - 2);
    const lake = (pts) => { g.fillStyle = '#5a5ab0'; for (const [x, y, ww, hh] of pts) g.fillRect(x, y, ww, hh); };
    lake([[4, 10, 18, 4], [6, 8, 12, 2], [3, 14, 10, 2]]);                     // Superior
    lake([[30, 14, 5, 12], [26, 18, 4, 9], [35, 16, 4, 4]]);                   // Huron and Georgian Bay
    lake([[44, 31, 14, 3], [46, 30, 9, 1]]);                                   // Ontario
    lake([[30, 37, 14, 3], [34, 36, 8, 1]]);                                   // Erie
    g.fillStyle = '#8a8a40'; for (let i = 0; i < 26; i++) px(4 + Math.floor(r() * 56), 4 + Math.floor(r() * 40), '#8a8a40');   // forest dots
    g.fillStyle = '#7a2018'; g.fillRect(45, 28, 2, 2); drawText(g, 33, 22, 'TORONTO', '#7a2018');
    g.fillStyle = '#6a4a28'; g.fillRect(3, 40, 30, 6); drawText(g, 5, 40, 'ONTARIO', '#e0dcd0');
    g.fillStyle = '#3a2814'; g.fillRect(56, 4, 1, 7); g.fillRect(53, 7, 7, 1); px(56, 3, '#7a2018');   // compass
    for (let i = 0; i < 6; i++) { g.fillStyle = '#b0a070'; g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2, 1); }      // foxing
  }],
  // A made-up creature-feature poster: a clawed hand up through a drain grate, NIGHT OF THE KNUCKLER.
  knuckler: [40, 60, 3143, (g, px, r, w, h) => {
    g.fillStyle = '#2a1a6a'; g.fillRect(0, 0, w, h); g.fillStyle = '#141a40'; g.fillRect(0, 30, w, 30);
    drawText(g, Math.floor((w - textWidth('NIGHT OF')) / 2), 3, 'NIGHT OF', '#e0dcd0');
    drawText(g, Math.floor((w - textWidth('THE')) / 2), 9, 'THE', '#e0dcd0');
    g.fillStyle = '#7a2018'; g.fillRect(2, 15, w - 4, 8); drawText(g, Math.floor((w - textWidth('KNUCKLER')) / 2), 17, 'KNUCKLER', '#f0b040');
    g.fillStyle = '#8a88a8'; g.fillRect(8, 44, 24, 8); g.fillStyle = '#0c0b1e'; for (let x = 10; x < 31; x += 3) g.fillRect(x, 45, 2, 6);   // the drain grate
    g.fillStyle = '#5a3a2a'; g.fillRect(17, 30, 6, 15); g.fillRect(14, 27, 12, 5);                  // the forearm and knuckles
    for (const x of [13, 17, 21, 25]) { g.fillStyle = '#5a3a2a'; g.fillRect(x, 23, 2, 5); px(x, 22, '#d0b098'); }   // long fingers, pale claws
    g.fillStyle = '#ffb020'; px(8, 35, '#ffb020'); px(10, 35, '#ffb020');                          // eyes down the drain
    g.fillStyle = '#8a88a8'; g.fillRect(4, 55, 32, 1); g.fillRect(8, 57, 24, 1);                    // the credits
  }],
};
const posterTex = new Map();
/** A poster picture fitted to one w x h m bevelBox face (bevelBox UVs are metres from the face centre). */
export function posterMaterial(key, w, h) {
  const id = `${key}|${w}|${h}`;
  if (posterTex.has(id)) return posterTex.get(id);
  let map = null;
  if (HAS_CANVAS) { const [tw, th, seed, draw] = POSTERS[key]; map = pixelTexture(`poster314-${key}`, tw, th, draw, { seed, mips: false }).clone(); map.repeat.set(1 / w, 1 / h); map.offset.set(0.5, 0.5); map.needsUpdate = true; }
  const m = lookMaterial({ color: map ? '#ffffff' : '#7a2018', map }); m.name = `st314:poster-${key}`;
  posterTex.set(id, m);
  return m;
}
export const POSTER_SIZES = Object.freeze({ believe: [0.48, 0.64], ontario: [0.64, 0.48], knuckler: [0.4, 0.6] });

// ---- the radiator ---------------------------------------------------------------------------------------------------
// Cast-iron column radiator in the room's iron paint: evenly spaced columns with rounded tops on a header tube top
// and bottom, two feet, a valve with a wheel on the supply side and its pipe into the floor through a brass collar.
// Built along +z, standing on the floor, its back against a wall at local x = 0 (the room is toward -x).
export function buildRadiator({ columns = 10, height = 0.62, pitch = 0.07, depth = 0.14 } = {}) {
  const g = new THREE.Group(); g.name = 'radiator';
  const iron = tiled('iron'), dark = tiled('rubber'), brass = tiled('brass');
  const len = columns * pitch, z0 = -len / 2 + pitch / 2, foot = 0.08, x = -depth / 2 - 0.012;
  const add = (geo, mat, px_, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px_, py, pz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  for (let i = 0; i < columns; i++) {
    const z = z0 + i * pitch;
    add(bevelBox(depth, height - 0.06, pitch - 0.016, 0.01), iron, x, foot + 0.03 + (height - 0.06) / 2, z);
    const cap = add(new THREE.CylinderGeometry((pitch - 0.016) / 2, (pitch - 0.016) / 2, depth - 0.004, 8), iron, x, foot + height - 0.06, z); cap.rotation.z = Math.PI / 2;   // rounded top
  }
  for (const y of [foot + 0.07, foot + height - 0.07]) { const t = add(new THREE.CylinderGeometry(0.022, 0.022, len, 8), iron, x, y, 0); t.rotation.x = Math.PI / 2; }   // header tubes
  for (const z of [z0 + pitch, z0 + (columns - 2) * pitch]) add(bevelBox(0.1, foot, 0.05, 0.01), dark, x, foot / 2, z);          // feet
  // Supply side: a short tube out of the bottom header, the valve body, its wheel and the pipe down into the floor.
  const vz = -len / 2 - 0.05;
  const stub = add(new THREE.CylinderGeometry(0.018, 0.018, 0.07, 8), iron, x, foot + 0.07, vz + 0.02); stub.rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.07, 8), brass, x, foot + 0.07, vz);
  add(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 8), dark, x, foot + 0.125, vz);   // the handwheel
  add(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6), brass, x, foot + 0.095, vz);
  add(new THREE.CylinderGeometry(0.018, 0.018, foot + 0.04, 8), iron, x, (foot + 0.04) / 2, vz);
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.012, 10), brass, x, 0.006, vz);                 // the floor collar
  g.userData.size = { length: len + 0.1, depth: depth + 0.03, height: foot + height };
  return g;
}
