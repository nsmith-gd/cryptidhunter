import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pixelTexture } from '../art/pixelTex.js';
import { tunnelMaterials, signSize, TUNNEL_PALETTE as P } from './tunnelMaterials.js';
import { TM_FUR } from '../art/tunnelMonsterTex.js';

// Props and interactables pass (#229): the greybox pickups and dressing replaced with low-poly,
// pixel-textured props in the tunnel set (#206 palette, look bible v1). Hero props (the things you pick
// up or look at) are painted at 64 texels per metre; bevelled boxes take metric UVs (1 UV = 1 m), so one
// 64 px tile is one metre on every face. Each prop is built to read by its silhouette and one accent
// colour under the torch from about 3 m:
//   food        wrapped bars with foil crimps (chocolate, granola, energy), a trail-snack pouch,
//               a dented soup flask, a tin of beans; any kind via buildFood(kind) (the swipe's drop)
//   containers  a steel locker with vents and a number plate, a slatted crate, a brick ledge
//   lights      a caged work lamp: wall bracket, conduit, enamel shade, bent wire cage
//   water       a standpipe and a wall tap: iron pipe, flanges, a blue-painted valve wheel (water = blue,
//               as the bottle cap)
//   clues       a rusted drain grate over a black hole; the creature's fur tuft (its own grey fur ramp);
//               hair strands; the debris nest in its den (rags, newspaper, sticks, a gnawed tin, bones)
//   dressing    crate stacks, a rat-bait sign with its bait box, a sealed door with a chain and padlock
// Red (#7a2018) stays off all of it: the bible keeps it for gear and clues.

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16;
const band = (v, n, x, y, edge = 0.35) => Math.max(0, Math.min(n - 1, Math.floor(v * n + (bayer(x, y) - 0.5) * edge * 2)));
const clamp01 = (v) => Math.max(0, Math.min(1, v));

export const PROP_PALETTE = Object.freeze({
  steel: ['#16182e', '#24283e', '#343c4c', '#46525a', '#5e6a6a'],   // locker green-grey, ultramarine in its shadow
  iron: ['#141228', '#1e1c34', '#2c2a42', '#3e3c54', '#585670'],    // painted black iron (never black: violet)
  wood: ['#2a1420', '#3a2814', '#5a3a2a', '#6a4a28', '#8a6438'],
  water: ['#141a40', '#1f3590', '#3a5ab0', '#5aa0ff'],              // the valve wheels, the bottle's blue
  foil: ['#46445e', '#8a88a8', '#b0a8c0'],
  bone: ['#6a5e66', '#a89c90', '#c8b8a0'],
  cloth: ['#140e1c', '#1e1424', '#2e2436', '#4a3e4c'],
  paper: ['#2e2436', '#4a4450', '#6a645e'],
  choc: ['#1c0c18', '#2a1420', '#3a1a2a'],
  gold: ['#8a6a28', '#c8a23a'],
  granola: ['#141a10', '#1e2a1a', '#2e4a24', '#3a5a28'],
  energy: ['#0c0b1e', '#141a40', '#1f3590'],
  pouch: ['#2a1420', '#4a1e1c', '#6a2a1a', '#8a3e24'],
  tartan: ['#141a40', '#2a3a6a', '#4a2a3a', '#6a5a3a'],
});
const C = PROP_PALETTE;
/** Small pickups are built a quarter over life size so they read at a glance under the torch (#229). */
export const PICKUP_SCALE = 1.25;

// ---- shapes ------------------------------------------------------------------------------------
/** A box with a 45-degree chamfer `b` on every edge, centred, with metric UVs (64 px texture = 1 m). */
export function bevelBox(w, h, d, b = 0.012) {
  b = Math.min(b, w / 3, h / 3, d / 3);
  const s = new THREE.Shape(), x = w / 2 - b, y = h / 2 - b;
  s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.lineTo(-x, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, steps: 1 });
  g.translate(0, 0, -(d - 2 * b) / 2);
  g.computeVertexNormals();
  return g;
}
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });
const mesh = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; if (name) m.name = name; return m; };
const mats = new Map();
/** One shared material per texture (props that share a texture share a material). */
function texMat(key, tex, o = {}) {
  if (!mats.has(key)) mats.set(key, std({ map: tex, ...o }));
  return mats.get(key);
}

// ---- textures (64 texels per metre unless noted) -----------------------------------------------
/** Painted steel, 64 x 64 (1 m): green-grey paint, scuffs to bare metal, a rust bloom low down. */
export function steelTexture() {
  return pixelTexture('t229-steel', 64, 64, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = 0.55 + 0.08 * Math.sin(x * 0.3 + y * 0.07) - 0.06 * (y / h);
      px(x, y, C.steel[1 + band(clamp01(v), 4, x, y)]);
    }
    for (let i = 0; i < 14; i++) {   // horizontal scuffs: a bright scratch with a dark lip under it
      const x0 = Math.floor(r() * w), y0 = Math.floor(r() * h), L = 3 + Math.floor(r() * 8);
      for (let k = 0; k < L; k++) { px(x0 + k, y0, C.steel[4]); if (r() < 0.6) px(x0 + k, y0 + 1, C.steel[0]); }
    }
    for (let y = h - 14; y < h; y++) for (let x = 0; x < w; x++) {   // rust creeping up from the wet floor
      const v = (y - (h - 14)) / 14 + 0.25 * Math.sin(x * 0.5);
      if (v + (bayer(x, y) - 0.5) * 0.5 > 0.45) px(x, y, P.rust[1 + band(clamp01(1 - v), 3, x, y)]);
    }
  }, { seed: 2291 });
}
/** The locker door face, 44 x 120 (0.68 x 1.86 m): six vents, a number plate, the latch, dents, rust. */
export function lockerDoorTexture() {
  return pixelTexture('t229-locker-door', 44, 120, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const edge = Math.min(x, w - 1 - x, y, h - 1 - y);
      const v = 0.6 + 0.06 * Math.sin(y * 0.11) - (edge < 2 ? 0.2 : 0);
      px(x, y, C.steel[band(clamp01(v), 5, x, y)]);
    }
    for (let k = 0; k < 6; k++) for (let x = 12; x < 32; x++) { const y = 8 + k * 3; px(x, y, C.steel[0]); px(x, y + 1, C.steel[4]); }   // vents: slot, lit lip
    for (let y = 30; y < 36; y++) for (let x = 17; x < 27; x++) px(x, y, y === 30 || y === 35 || x === 17 || x === 26 ? C.foil[0] : P.paint[2]);
    const one = [[19, 31], [20, 31], [20, 32], [20, 33], [20, 34]], four = [[23, 31], [23, 32], [23, 33], [24, 33], [25, 33], [25, 31], [25, 32], [25, 34]];
    for (const [x, y] of [...one, ...four]) px(x, y, P.brick[0]);   // "14"
    for (let y = 56; y < 70; y++) { px(36, y, C.foil[1]); px(37, y, C.steel[0]); }   // latch bar
    for (let x = 34; x < 39; x++) { px(x, 62, C.foil[2]); px(x, 63, C.steel[0]); }
    for (let i = 0; i < 4; i++) {   // dents: a dark crescent with a lit rim
      const cx = 6 + Math.floor(r() * 32), cy = 40 + Math.floor(r() * 60);
      for (let a = 0; a < 8; a++) { const t = a / 8 * Math.PI; px(cx + Math.round(Math.cos(t) * 3), cy + Math.round(Math.sin(t) * 2), C.steel[0]); px(cx + Math.round(Math.cos(t) * 3), cy - Math.round(Math.sin(t) * 2), C.steel[4]); }
    }
    for (let y = h - 22; y < h; y++) for (let x = 0; x < w; x++) {
      const v = (y - (h - 22)) / 22 + 0.3 * Math.sin(x * 0.6 + y * 0.1);
      if (v + (bayer(x, y) - 0.5) * 0.5 > 0.5) px(x, y, P.rust[1 + band(clamp01(1 - v), 3, x, y)]);
    }
  }, { seed: 2292 });
}
/** Crate boards, 64 x 64 (1 m): four planks with dark gaps, grain, nail heads, a stencilled arrow. */
export function crateTexture() {
  return pixelTexture('t229-crate', 64, 64, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const plank = Math.floor(y / 16), v = 0.55 + 0.15 * Math.sin(x * 0.18 + plank * 2 + Math.sin(y * 0.9) * 0.6) - plank * 0.03;
      px(x, y, y % 16 === 0 ? C.wood[0] : y % 16 === 1 ? C.wood[4] : C.wood[1 + band(clamp01(v), 3, x, y)]);
    }
    for (let p = 0; p < 4; p++) for (const x of [4, 59]) { px(x, p * 16 + 6, C.foil[1]); px(x, p * 16 + 10, C.foil[1]); px(x + 1, p * 16 + 7, P.rust[1]); }
    for (let i = 0; i < 6; i++) { const x0 = Math.floor(r() * w), y0 = Math.floor(r() * h); for (let k = 0; k < 5; k++) px(x0 + k, y0, C.wood[0]); }   // checks
    // A faded stencil arrow (this way up) and a bar under it.
    const ink = P.paint[0];
    for (let y = 22; y < 40; y++) { px(31, y, ink); px(32, y, ink); }
    for (let k = 0; k < 6; k++) { px(31 - k, 22 + k, ink); px(32 + k, 22 + k, ink); }
    for (let x = 24; x < 40; x++) if (r() < 0.8) px(x, 44, ink);
  }, { seed: 2293 });
}
/** Brick ledge, 64 x 64 (1 m): small bricks, lit top course, soot. */
export function ledgeTexture() {
  return pixelTexture('t229-ledge', 64, 64, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, P.mortar[1]);
    for (let course = 0; course * 5 < h; course++) {
      const off = course % 2 ? 7 : 0;
      for (let bx = -14 + off; bx < w; bx += 14) {
        const v = 0.45 + r() * 0.3;
        for (let dy = 1; dy < 5; dy++) for (let dx = 1; dx < 14; dx++) { const x = bx + dx, y = course * 5 + dy; if (x >= 0 && x < w && y < h) px(x, y, P.brick[band(clamp01(v + (dy === 1 ? 0.2 : 0)), 5, x, y)]); }
      }
    }
    for (let i = 0; i < 30; i++) px(Math.floor(r() * w), Math.floor(r() * h), P.grime);
  }, { seed: 2294 });
}
/** Painted iron, 64 x 64 (1 m): black-violet paint chipped to rust. */
export function ironTexture() {
  return pixelTexture('t229-iron', 64, 64, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = 0.5 + 0.12 * Math.sin(x * 0.2 + Math.sin(y * 0.3));
      px(x, y, C.iron[1 + band(clamp01(v), 3, x, y)]);
    }
    for (let i = 0; i < 12; i++) {   // chips to rust with a lit paint edge above
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h), rw = 1 + Math.floor(r() * 3);
      for (let dx = -rw; dx <= rw; dx++) { px(cx + dx, cy, P.rust[3]); px(cx + dx, cy + 1, P.rust[2]); px(cx + dx, cy - 1, C.iron[4]); }
    }
  }, { seed: 2295 });
}
/** Blue enamel for the valve wheels, 16 x 16. */
export function valveTexture() {
  return pixelTexture('t229-valve', 16, 16, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, C.water[1 + band(clamp01(0.5 + 0.3 * Math.sin(x * 0.7)), 3, x, y)]);
    for (let i = 0; i < 10; i++) px(Math.floor(r() * w), Math.floor(r() * h), P.rust[2]);
  }, { seed: 2296 });
}
/** Food wrappers, 32 x 16 each (the bar's top and sides): one accent colour and an icon per kind. */
export function wrapperTexture(kind) {
  return pixelTexture(`t229-wrap:${kind}`, 32, 16, (g, px, r, w, h) => {
    const base = { chocolateBar: C.choc, granolaBar: C.granola, energyBar: C.energy, trailSnack: C.pouch, packedLunch: C.paper }[kind] ?? C.pouch;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = 0.55 + 0.25 * Math.sin(y * 0.5 + 1) * 0.6 + (y < 3 ? 0.25 : 0) - (y > 12 ? 0.25 : 0);
      px(x, y, base[band(clamp01(v), base.length, x, y)]);
    }
    if (kind === 'chocolateBar') {        // a gold band and a row of chocolate squares
      for (let x = 0; x < w; x++) { px(x, 4, C.gold[1]); px(x, 11, C.gold[0]); }
      for (let k = 0; k < 4; k++) for (let y = 6; y < 10; y++) for (let x = 0; x < 4; x++) px(6 + k * 6 + x, y, x === 0 || y === 6 ? C.choc[2] : C.wood[1]);
    } else if (kind === 'granolaBar') {   // oat flecks and a cream label patch
      for (let i = 0; i < 26; i++) px(Math.floor(r() * w), 2 + Math.floor(r() * 12), P.salt);
      for (let y = 5; y < 11; y++) for (let x = 11; x < 21; x++) px(x, y, y === 5 || y === 10 ? C.paper[1] : C.paper[2]);
      for (let x = 13; x < 19; x += 2) px(x, 8, C.granola[1]);
    } else if (kind === 'energyBar') {    // a yellow lightning bolt
      const bolt = [[18, 2], [17, 3], [16, 4], [15, 5], [14, 6], [15, 7], [16, 7], [17, 7], [16, 8], [15, 9], [14, 10], [13, 11], [12, 12], [13, 13]];
      for (const [x, y] of bolt) { px(x, y, C.gold[1]); px(x + 1, y, C.gold[1]); px(x + 2, y, C.gold[0]); }
      for (let x = 0; x < w; x += 3) px(x, 14, C.energy[2]);
    } else if (kind === 'trailSnack') {   // a clear window full of nuts and raisins
      for (let y = 4; y < 12; y++) for (let x = 8; x < 24; x++) {
        const nut = r(); px(x, y, y === 4 || y === 11 || x === 8 || x === 23 ? C.foil[0] : nut < 0.35 ? C.wood[4] : nut < 0.6 ? P.salt : nut < 0.8 ? C.choc[1] : C.wood[3]);
      }
    } else {                              // packed lunch: a paper-wrapped sandwich, string tied
      for (let y = 0; y < h; y++) px(15, y, P.brick[3]);
      for (let i = 0; i < 12; i++) px(Math.floor(r() * w), Math.floor(r() * h), C.paper[0]);
    }
  }, { seed: 2297 });
}
/** Foil crimp, 8 x 8: serrated silver-lavender. */
export function foilTexture() {
  return pixelTexture('t229-foil', 8, 8, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, C.foil[(x + (y >> 1)) % 3 === 0 ? 2 : (x % 2 ? 1 : 0)]);
  }, { seed: 2298 });
}
/** Tin label, 64 x 16 (round a 0.08 m tin, wraps once): orange paper, a bowl of beans, rust at the seam. */
export function tinTexture() {
  return pixelTexture('t229-tin', 64, 16, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, y < 2 || y > 13 ? C.foil[y % 2] : C.pouch[1 + band(clamp01(0.5 + 0.3 * Math.sin(x * 0.2)), 3, x, y)]);
    for (let k = 0; k < 2; k++) {   // the icon twice so one always faces you: a bowl of beans
      const ox = 10 + k * 32;
      for (let x = 0; x < 10; x++) { px(ox + x, 10, C.paper[2]); if (x > 0 && x < 9) px(ox + x, 11, C.paper[1]); }
      for (let i = 0; i < 9; i++) px(ox + 1 + Math.floor(r() * 8), 8 + Math.floor(r() * 2), P.brick[3]);
    }
    for (let y = 0; y < h; y++) if (r() < 0.7) px(0, y, P.rust[2]);
  }, { seed: 2299 });
}
/** Flask body, 32 x 16 (wraps once): navy tartan band, dented enamel above and below. */
export function flaskTexture() {
  return pixelTexture('t229-flask', 32, 16, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const tart = y > 4 && y < 12;
      px(x, y, tart ? ((x % 6 < 2) !== (y % 6 < 2) ? C.tartan[2] : (x % 6 < 2 && y % 6 < 2) ? C.tartan[3] : C.tartan[1]) : C.iron[2 + band(clamp01(0.4 + 0.3 * Math.sin(x * 0.4)), 3, x, y)]);
    }
    for (let i = 0; i < 6; i++) px(Math.floor(r() * w), r() < 0.5 ? 2 : 13, C.foil[2]);   // chips to bare steel
  }, { seed: 2300 });
}
/** Rag cloth, 32 x 32 (0.5 m): faded stripes, frayed holes (alpha). */
export function ragTexture() {
  return pixelTexture('t229-rag', 32, 32, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (r() < 0.04 || ((x === 0 || x === w - 1) && r() < 0.5)) continue;
      px(x, y, (y >> 2) % 3 === 0 ? C.cloth[3] : C.cloth[1 + band(clamp01(0.4 + 0.2 * Math.sin(x * 0.5 + y * 0.2)), 2, x, y)]);
    }
  }, { seed: 2301, alpha: true });
}
/** Newspaper, 32 x 32 (0.5 m): columns of grey text lines, a headline block, a water stain. */
export function newsTexture() {
  return pixelTexture('t229-news', 32, 32, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, C.paper[2]);
    for (let x = 2; x < 30; x++) for (let y = 2; y < 6; y++) if (r() < 0.75) px(x, y, C.paper[0]);
    for (let col = 0; col < 3; col++) for (let y = 8; y < 30; y += 2) for (let x = 2 + col * 10; x < 9 + col * 10; x++) if (r() < 0.7) px(x, y, C.paper[1]);
    for (let y = 18; y < 32; y++) for (let x = 14; x < 32; x++) if (Math.hypot(x - 24, y - 26) < 7 + r() * 2) px(x, y, C.paper[(x + y) % 5 === 0 ? 0 : 1]);
  }, { seed: 2302 });
}
/** The rat plate, 48 x 32 (0.75 x 0.5 m): enamel, a dark border, a rat in profile, two screw heads. */
export function ratPlateTexture() {
  return pixelTexture('t229-rat-plate', 48, 32, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const edge = Math.min(x, w - 1 - x, y, h - 1 - y);
      px(x, y, edge === 0 ? P.brick[0] : edge === 2 ? P.paint[1] : P.paint[2]);
    }
    // The rat: an oval body, a pointed head to the right, an ear, a long curled tail to the left.
    const ink = P.brick[0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const body = ((x - 22) / 9) ** 2 + ((y - 17) / 5) ** 2 < 1;
      const head = x >= 29 && x <= 38 && Math.abs(y - 16) <= (38 - x) * 0.45 + 0.5;
      if (body || head) px(x, y, ink);
    }
    for (const [x, y] of [[30, 11], [31, 11], [30, 12], [31, 12], [32, 12]]) px(x, y, ink);   // ear
    for (let x = 4; x < 14; x++) px(x, 20 + Math.round(Math.sin(x * 0.6) * 1.5), ink);       // tail
    for (const x of [17, 20, 25, 28]) { px(x, 22, ink); px(x, 23, ink); }                     // legs
    px(35, 15, P.paint[2]);                                                                    // eye
    // The red diagonal stays off it (red is for gear and clues): a dark bar across instead.
    for (let k = 4; k < 44; k++) { const y = Math.round(28 - k * 0.55); if (y > 2 && y < 30) { px(k, y, P.paint[0]); px(k, y + 1, P.paint[0]); } }
    for (const [x, y] of [[3, 3], [44, 3], [3, 28], [44, 28]]) { px(x, y, C.foil[1]); px(x + 1, y + 1, P.rust[1]); }
    for (let i = 0; i < 40; i++) { const x = Math.floor(r() * w), y = Math.floor(r() * h); px(x, y, r() < 0.5 ? P.rust[2] : P.paint[1]); }   // chipped enamel
  }, { seed: 2303 });
}

// ---- builders ----------------------------------------------------------------------------------
const steelMat = () => texMat('steel', steelTexture(), { roughness: 0.6, metalness: 0.25 });
const ironMat = () => texMat('iron', ironTexture(), { roughness: 0.7, metalness: 0.2 });
const crateMat = () => texMat('crate', crateTexture(), { roughness: 0.95 });
const ledgeMat = () => texMat('ledge', ledgeTexture(), { roughness: 1 });
const valveMat = () => texMat('valve', valveTexture(), { roughness: 0.5, metalness: 0.2 });
const foilMat = () => texMat('foil', foilTexture(), { roughness: 0.35, metalness: 0.5 });
const wrapMat = (kind) => texMat(`wrap:${kind}`, wrapperTexture(kind), { roughness: 0.55, emissive: 0x0c0a14 });

/** A wrapped bar (chocolate, granola, energy, or the packed lunch's sandwich): the body and two crimps. */
export function buildBar(kind, { l = 0.2, w = 0.08, h = 0.025 } = {}) {
  const g = new THREE.Group(); g.name = `food-model:${kind}`;
  l *= PICKUP_SCALE; w *= PICKUP_SCALE; h *= PICKUP_SCALE;
  const body = mesh(new THREE.BoxGeometry(l, h, w), wrapMat(kind)); body.position.y = h / 2;   // origin on the surface it lies on
  g.add(body);
  for (const s of [-1, 1]) {   // crimped ends: flat foil fans a little wider than the bar
    const crimp = mesh(new THREE.BoxGeometry(0.018, h * 0.35, w * 1.08), foilMat());
    crimp.position.set(s * (l / 2 + 0.008), h / 2, 0); crimp.rotation.x = s * 0.08;
    g.add(crimp);
  }
  return g;
}
/** The trail-snack pouch: a pillow with a crimped top seal and a tear notch. */
export function buildPouch() {
  const g = new THREE.Group(); g.name = 'food-model:trailSnack';
  const geo = new THREE.BoxGeometry(0.15, 0.2, 0.045, 1, 2, 1);
  const pos = geo.attributes.position;   // puff the middle row out, pinch the top and bottom
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (Math.abs(y) < 0.01) pos.setZ(i, pos.getZ(i) * 1.4); else pos.setZ(i, pos.getZ(i) * 0.6); }
  geo.computeVertexNormals();
  const body = mesh(geo, wrapMat('trailSnack')); g.add(body);
  const seal = mesh(new THREE.BoxGeometry(0.152, 0.02, 0.012), foilMat()); seal.position.y = 0.105; g.add(seal);
  return g;
}
/** A tin of beans: a ribbed 10-facet can, lid rims, a dent. */
export function buildTin({ dented = true } = {}) {
  const g = new THREE.Group(); g.name = 'food-model:tin';
  const prof = [[0, 0], [0.036, 0], [0.04, 0.004], [0.04, 0.106], [0.036, 0.11], [0, 0.11]].map(([x, y]) => new THREE.Vector2(x, y));
  const can = mesh(new THREE.LatheGeometry(prof, 10), std({ color: C.foil[1], roughness: 0.4, metalness: 0.5, flatShading: true }));
  const label = mesh(new THREE.CylinderGeometry(0.0405, 0.0405, 0.086, 10, 1, true), texMat('tin', tinTexture(), { roughness: 0.8 }));
  label.position.y = 0.055;
  if (dented) {   // push one facet in
    const p = label.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getX(i) > 0.03 && p.getZ(i) > -0.01 && p.getZ(i) < 0.03) { p.setX(i, p.getX(i) * 0.82); }
    label.geometry.computeVertexNormals();
  }
  g.add(can, label);
  return g;
}
/** The soup flask: a lathe body with a dent, the tartan band, a cup cap and a grip ring. */
export function buildFlask() {
  const g = new THREE.Group(); g.name = 'food-model:soupFlask';
  const prof = [[0, -0.13], [0.052, -0.13], [0.058, -0.122], [0.058, 0.08], [0.05, 0.1], [0.032, 0.11], [0, 0.11]].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(prof, 10);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i); if (x < -0.04 && z > 0 && Math.abs(y + 0.03) < 0.06) { p.setX(i, x * 0.85); p.setZ(i, z * 0.9); } }
  geo.computeVertexNormals();
  const body = mesh(geo, texMat('flask', flaskTexture(), { roughness: 0.45, metalness: 0.3 }));
  const cup = mesh(new THREE.CylinderGeometry(0.056, 0.05, 0.07, 10), std({ color: C.iron[3], roughness: 0.5, metalness: 0.3, flatShading: true }));
  cup.position.y = 0.14;
  const grip = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 10), std({ color: C.tartan[3], roughness: 0.8, flatShading: true }));
  grip.position.y = 0.105;
  g.add(body, cup, grip);
  return g;
}
/** Any food kind as a model (the swipe's drop uses this so what spills is what you lost). */
export function buildFood(kind) {
  if (kind === 'soupFlask') { const f = buildFlask(); f.rotation.z = Math.PI / 2; f.position.y = 0.06; return wrap(f, kind); }
  if (kind === 'trailSnack') { const f = buildPouch(); f.rotation.x = -Math.PI / 2; f.position.y = 0.025; return wrap(f, kind); }
  const dims = { chocolateBar: { l: 0.2, w: 0.09 }, granolaBar: { l: 0.18, w: 0.06, h: 0.03 }, energyBar: { l: 0.19, w: 0.07 }, packedLunch: { l: 0.16, w: 0.12, h: 0.06 } }[kind] ?? {};
  return wrap(buildBar(kind, dims), kind);
}
function wrap(inner, kind) { const g = new THREE.Group(); g.name = `food:${kind}`; g.add(inner); return g; }

/** The junction locker: a bevelled steel carcass, a shelf, the door swung open (hinged on +x). Origin on the floor, opening +z. */
export function buildLocker() {
  const g = new THREE.Group(); g.name = 'junction:locker';
  const steel = steelMat();
  const back = mesh(bevelBox(0.7, 1.9, 0.04, 0.008), steel); back.position.set(0, 0.95, -0.23);
  const top = mesh(bevelBox(0.72, 0.05, 0.52, 0.012), steel); top.position.set(0, 1.92, 0);
  const plinth = mesh(bevelBox(0.7, 0.1, 0.48, 0.01), std({ color: C.steel[0], roughness: 0.8 })); plinth.position.set(0, 0.05, 0);
  const shelf = mesh(bevelBox(0.62, 0.03, 0.44, 0.006), steel); shelf.position.set(0, 1.05, 0);
  const shelf2 = mesh(bevelBox(0.62, 0.03, 0.44, 0.006), steel); shelf2.position.set(0, 1.6, 0);
  g.add(back, top, plinth, shelf, shelf2);
  for (const sx of [-0.33, 0.33]) { const side = mesh(bevelBox(0.04, 1.9, 0.5, 0.008), steel); side.position.set(sx, 0.95, 0); g.add(side); }
  // The door: a steel leaf with its painted face on the outside, hung from the right edge.
  const door = new THREE.Group(); door.position.set(0.33, 0.95, 0.25); door.rotation.y = 2.0;
  const leaf = mesh(bevelBox(0.66, 1.86, 0.03, 0.008), steel); leaf.position.x = -0.33;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 1.82), texMat('locker-door', lockerDoorTexture(), { roughness: 0.6, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }));
  face.position.set(-0.33, 0, 0.0155);
  door.add(leaf, face); g.add(door);
  // Things left behind: a tin on the top shelf, a rag hanging off the lower one.
  const tin = buildTin(); tin.position.set(0.18, 1.615, -0.05); g.add(tin);
  const rag = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.3), texMat('rag', ragTexture(), { roughness: 1, alphaTest: 0.5, side: THREE.DoubleSide }));
  rag.position.set(-0.2, 0.92, 0.2); rag.rotation.x = 0.15; g.add(rag);
  return g;
}
/** A slatted crate with corner battens, origin on the floor. */
export function buildCrate(w = 0.8, h = 0.6, d = 0.6, name = 'dress:crate') {
  const g = new THREE.Group(); g.name = name;
  const box = mesh(bevelBox(w, h, d, 0.02), crateMat()); box.position.y = h / 2; g.add(box);
  const batten = std({ color: C.wood[1], roughness: 1, flatShading: true });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const b = mesh(bevelBox(0.05, h + 0.01, 0.05, 0.008), batten); b.position.set(sx * (w / 2 - 0.02), h / 2, sz * (d / 2 - 0.02)); g.add(b);
  }
  return g;
}
/** A brick ledge (w along x, d out from the wall along z), origin at its top centre. */
export function buildLedge(w, d, name) {
  const m = mesh(bevelBox(w, 0.1, d, 0.015), ledgeMat(), name); m.position.y = -0.05;
  const g = new THREE.Group(); g.name = name; g.add(m); return g;
}

/** A caged work lamp, origin at the bulb's centre, the wall behind it toward -z. The bulb itself is the caller's. */
export function buildWorkLamp({ conduit = 1.0, reach = 0.26 } = {}) {
  const g = new THREE.Group(); g.name = 'dress:work-lamp';
  const iron = ironMat();
  if (reach > 0) {   // on a wall bracket `reach` out from the wall
    const plate = mesh(bevelBox(0.16, 0.22, 0.03, 0.008), iron); plate.position.set(0, 0.06, -reach); g.add(plate);
    const arm = mesh(bevelBox(0.04, 0.04, reach, 0.006), iron); arm.position.set(0, 0.13, -reach / 2); g.add(arm);
  }   // else a pendant: hung on its conduit from the roof
  if (conduit > 0) { const c = mesh(new THREE.CylinderGeometry(0.014, 0.014, conduit, 6), iron); c.position.set(0, (reach > 0 ? 0.17 : 0.15) + conduit / 2, -reach); g.add(c); }
  // An enamel shade over the bulb: an open 10-facet cone, dark outside, pale inside.
  const shadeGeo = new THREE.CylinderGeometry(0.05, 0.16, 0.1, 10, 1, true);
  const shadeOut = mesh(shadeGeo, std({ color: C.iron[2], roughness: 0.6, metalness: 0.3, flatShading: true, side: THREE.FrontSide }));
  const shadeIn = new THREE.Mesh(shadeGeo, std({ color: P.paint[1], roughness: 0.5, emissive: 0x3a2a1a, side: THREE.BackSide }));
  shadeOut.position.y = shadeIn.position.y = 0.1;
  g.add(shadeOut, shadeIn);
  // The cage: a bottom ring and four bent wires from the shade's rim down round the bulb.
  const wire = std({ color: C.iron[3], roughness: 0.5, metalness: 0.4, flatShading: true });
  const ring = mesh(new THREE.TorusGeometry(0.11, 0.008, 4, 10), wire); ring.rotation.x = Math.PI / 2; ring.position.y = -0.08; g.add(ring);
  const cap = mesh(new THREE.TorusGeometry(0.05, 0.008, 4, 8), wire); cap.rotation.x = Math.PI / 2; cap.position.y = -0.16; g.add(cap);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4, dx = Math.cos(a), dz = Math.sin(a);
    const upper = mesh(new THREE.BoxGeometry(0.012, 0.13, 0.012), wire); upper.position.set(dx * 0.135, -0.01, dz * 0.135); upper.rotation.set(dz * 0.2, 0, -dx * 0.2); g.add(upper);
    const lower = mesh(new THREE.BoxGeometry(0.012, 0.1, 0.012), wire); lower.position.set(dx * 0.08, -0.12, dz * 0.08); lower.rotation.set(-dz * 0.6, 0, dx * 0.6); g.add(lower);
  }
  return g;
}

/** Iron pipe with flanges and a valve wheel: the standpipe and the grate tap share these. */
export function pipeRun(len, r = 0.05, { flanges = [] } = {}) {
  const g = new THREE.Group();
  const iron = ironMat();
  const p = mesh(new THREE.CylinderGeometry(r, r, len, 10), iron); g.add(p);
  for (const t of flanges) { const f = mesh(new THREE.CylinderGeometry(r * 1.6, r * 1.6, 0.03, 10), iron); f.position.y = (t - 0.5) * len; g.add(f); }
  return g;
}
export function buildValveWheel(radius = 0.07) {
  const g = new THREE.Group(); g.name = 'valve-wheel';
  const m = valveMat();
  const rim = mesh(new THREE.TorusGeometry(radius, radius * 0.18, 4, 10), m); g.add(rim);
  for (let k = 0; k < 2; k++) { const s = mesh(new THREE.BoxGeometry(radius * 2, radius * 0.16, radius * 0.16), m); s.rotation.z = k * Math.PI / 2; g.add(s); }   // four spokes
  const hub = mesh(new THREE.CylinderGeometry(radius * 0.25, radius * 0.25, radius * 0.4, 8), ironMat()); hub.rotation.x = Math.PI / 2; g.add(hub);
  return g;
}
/** A cast tap body with its spout pointing down, origin at the spout's mouth. */
export function buildTapBody() {
  const g = new THREE.Group();
  const iron = ironMat();
  const prof = [[0, 0], [0.032, 0], [0.032, 0.02], [0.04, 0.05], [0.03, 0.1], [0, 0.1]].map(([x, y]) => new THREE.Vector2(x, y));
  const spout = mesh(new THREE.LatheGeometry(prof, 8), iron); g.add(spout);
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.02, 8), std({ color: P.night })); mouth.rotation.x = Math.PI / 2; mouth.position.y = -0.001; g.add(mouth);
  return g;
}

/** A rusted drain grate across a black hole, 1.2 x 0.8 m, facing +z, origin at its centre. */
export function buildDrainGrate(rust = tunnelMaterials().rust) {
  const g = new THREE.Group(); g.name = 'trace:grate';
  const W2 = 0.6, H2 = 0.4, t = 0.06;
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), new THREE.MeshBasicMaterial({ color: P.night })); hole.position.z = -0.05; g.add(hole);
  const frame = [[0, H2 - 0.04, 1.2, 0.08], [0, -H2 + 0.04, 1.2, 0.08], [-W2 + 0.04, 0, 0.08, 0.8], [W2 - 0.04, 0, 0.08, 0.8]];
  for (const [x, y, w, h] of frame) { const f = mesh(bevelBox(w, h, t, 0.015), rust); f.position.set(x, y, 0); g.add(f); }
  for (let k = 0; k < 7; k++) { const b = mesh(bevelBox(0.035, 0.74, 0.045, 0.008), rust); b.position.set(-0.45 + k * 0.15, 0, 0); g.add(b); }
  const cross = mesh(bevelBox(1.1, 0.035, 0.045, 0.008), rust); cross.position.set(0, 0.02, 0.005); g.add(cross);
  // One bar bent outward near the bottom: the gap the creature squeezed through.
  const bent = g.children.at(-4); bent.rotation.x = -0.18; bent.position.z = 0.04;
  return g;
}

/**
 * #262 The creature's bolt hole: a low, broken-out gap at the foot of a den wall where the brick has fallen in,
 * 0.9 m wide and 0.75 m tall with a faceted top. It's the visible way out: it scuttles into this instead of sinking
 * through the floor. Faces +z, origin on the floor at the wall face.
 */
export function buildBoltHole() {
  const g = new THREE.Group(); g.name = 'dress:bolt-hole';
  const W2 = 0.45, H = 0.75, seg = 8;
  const shape = new THREE.Shape(); shape.moveTo(-W2, 0); shape.lineTo(-W2, H - W2);
  for (let i = 0; i <= seg; i++) { const a = Math.PI - (i / seg) * Math.PI; shape.lineTo(Math.cos(a) * W2, H - W2 + Math.sin(a) * W2); }
  shape.lineTo(W2, 0); shape.lineTo(-W2, 0);
  const hole = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: '#0c0b1e' }));
  hole.position.z = 0.012; hole.name = 'bolt-hole:dark'; g.add(hole);
  // Broken brick round the lip: chunky bevelled bricks, some proud of the wall, a few fallen on the floor.
  const brick = std({ color: '#6a2a1a', flatShading: true }), dark = std({ color: '#3a2a1a', flatShading: true });
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI - (i / 10) * Math.PI, r = W2 + 0.06;
    const x = Math.cos(a) * r, y = H - W2 + Math.sin(a) * r;
    const b = mesh(bevelBox(0.2, 0.08, 0.1 + (i % 3) * 0.03, 0.012), i % 4 === 1 ? dark : brick);
    b.position.set(x, y, 0.03 + (i % 2) * 0.03); b.rotation.z = a - Math.PI / 2 + (i % 3 - 1) * 0.15; g.add(b);
  }
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    const b = mesh(bevelBox(0.2, 0.08, 0.1, 0.012), k === 1 ? dark : brick);
    b.position.set(s * (W2 + 0.07), 0.05 + k * 0.09, 0.04 + (k % 2) * 0.03); b.rotation.z = (k - 1) * 0.12 * s; g.add(b);
  }
  const fallen = [[-0.55, 0.3, 0.6], [0.6, 0.22, -0.4], [0.25, 0.42, 1.1], [-0.2, 0.55, 2.0]];
  for (const [x, z, r] of fallen) { const b = mesh(bevelBox(0.2, 0.08, 0.1, 0.012), brick); b.position.set(x, 0.04, z); b.rotation.set(0, r, 0.1); g.add(b); }
  // Claw scrapes on the floor in front: it uses this hole.
  const scrape = new THREE.MeshBasicMaterial({ color: '#3a2a1a' });
  for (let k = 0; k < 3; k++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.5), scrape); s.rotation.x = -Math.PI / 2; s.position.set(-0.1 + k * 0.1, 0.006, 0.45); g.add(s); }
  return g;
}

/** Strands as a merged mesh of 3-sided cones, rooted at the origin, colour from root to tip. */
function strandGeometry(rand, { count, len, spread, dir = new THREE.Vector3(0, -1, 0), colours, width = 0.006 }) {
  const geos = [];
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  for (let i = 0; i < count; i++) {
    const L = len * (0.55 + rand() * 0.6);
    const geo = new THREE.ConeGeometry(width * (0.8 + rand() * 0.6), L, 3, 1).toNonIndexed();
    geo.translate(0, L / 2, 0);   // root at 0, tip at +L
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    for (let k = 0; k < pos.count; k++) {
      const t = pos.getY(k) / L, idx = Math.min(colours.length - 1, Math.floor(t * colours.length * 0.999 + (rand() - 0.5) * 0.6));
      c.set(colours[Math.max(0, idx)]).convertSRGBToLinear(); col.set([c.r, c.g, c.b], k * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const d = dir.clone().add(new THREE.Vector3((rand() - 0.5) * spread, (rand() - 0.5) * spread, (rand() - 0.5) * spread)).normalize();
    q.setFromUnitVectors(up, d); geo.applyQuaternion(q);
    geo.translate((rand() - 0.5) * 0.03, (rand() - 0.5) * 0.02, (rand() - 0.5) * 0.02);
    geos.push(geo);
  }
  return mergeGeometries(geos);
}
const furColours = [TM_FUR.root, TM_FUR.root2, TM_FUR.body, TM_FUR.body2, TM_FUR.tip];
let furMat = null;
const strandMat = () => (furMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, emissive: 0x16141c }));

/** The fur tuft caught on the grate: a matted clump in the creature's own grey ramp, hanks hanging off it. */
export function buildFurTuft(seed = 229) {
  let s = seed; const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const g = new THREE.Group(); g.name = 'pickup:fur';
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), std({ color: TM_FUR.root2, roughness: 1, flatShading: true }));
  core.scale.set(1.5, 0.8, 0.7); core.castShadow = true; g.add(core);
  const hang = new THREE.Mesh(strandGeometry(rand, { count: 34, len: 0.3, spread: 0.8, colours: furColours, width: 0.012 }), strandMat());
  const tufts = new THREE.Mesh(strandGeometry(rand, { count: 14, len: 0.12, spread: 1.6, dir: new THREE.Vector3(0, 0.3, 1), colours: furColours, width: 0.01 }), strandMat());
  g.add(hang, tufts);
  return g;
}
/** Hair snagged on a bracket (the clue): a hank of strands hanging down, origin at the snag. */
export function buildHairHank(seed = 31) {
  let s = seed; const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return new THREE.Mesh(strandGeometry(rand, { count: 16, len: 0.2, spread: 0.35, colours: furColours, width: 0.005 }), strandMat());
}

/** The creature's nest in its den: rags, newspaper, sticks, a gnawed tin, bones and shed fur, ~1.3 m across. Origin on the floor. */
export function buildNest(seed = 2290) {
  let s = seed; const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const g = new THREE.Group(); g.name = 'dress:nest';
  const rag = texMat('rag', ragTexture(), { roughness: 1, alphaTest: 0.5, side: THREE.DoubleSide });
  const news = texMat('news', newsTexture(), { roughness: 1, side: THREE.DoubleSide });
  // A ring of heaped stuff round a trodden hollow.
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2 + rand() * 0.3, r = 0.42 + rand() * 0.2;
    const isPaper = i % 3 === 0;
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.32 + rand() * 0.15, 0.22 + rand() * 0.1, 2, 1), isPaper ? news : rag);
    const p = sheet.geometry.attributes.position; for (let k = 0; k < p.count; k++) if (Math.abs(p.getX(k)) < 0.01) p.setZ(k, 0.05 + rand() * 0.05);   // crumpled up the middle
    sheet.geometry.computeVertexNormals();
    sheet.position.set(Math.cos(a) * r, 0.04 + rand() * 0.12, Math.sin(a) * r);
    sheet.rotation.order = 'YXZ'; sheet.rotation.set(-Math.PI / 2 + (rand() - 0.5) * 0.9 + (r > 0.5 ? 0.35 : 0), a + Math.PI / 2 + (rand() - 0.5), (rand() - 0.5) * 0.8);   // flat-ish, banked up the rim
    sheet.receiveShadow = true;
    g.add(sheet);
  }
  const stick = std({ color: C.wood[2], roughness: 1, flatShading: true });
  for (let i = 0; i < 12; i++) {
    const a = rand() * Math.PI * 2, r = 0.35 + rand() * 0.3, L = 0.3 + rand() * 0.35;
    const m = mesh(new THREE.CylinderGeometry(0.012, 0.016, L, 5), stick);
    m.position.set(Math.cos(a) * r, 0.04 + rand() * 0.1, Math.sin(a) * r); m.rotation.order = 'YXZ'; m.rotation.set(Math.PI / 2 + (rand() - 0.5) * 0.3, a + Math.PI / 2 + (rand() - 0.5) * 0.8, 0);   // lying round the rim
    g.add(m);
  }
  const bone = std({ color: C.bone[1], roughness: 0.8, flatShading: true });
  for (let i = 0; i < 5; i++) {   // small bones: a shaft with knobbed ends
    const b = new THREE.Group(), L = 0.1 + rand() * 0.08;
    const shaft = mesh(new THREE.CylinderGeometry(0.008, 0.008, L, 5), bone); shaft.rotation.z = Math.PI / 2; b.add(shaft);
    for (const e of [-1, 1]) { const k = mesh(new THREE.IcosahedronGeometry(0.016, 0), bone); k.position.x = e * L / 2; b.add(k); }
    const a = rand() * Math.PI * 2, r = 0.1 + rand() * 0.35;
    b.position.set(Math.cos(a) * r, 0.015, Math.sin(a) * r); b.rotation.y = rand() * 3; g.add(b);
  }
  const tin = buildTin(); tin.rotation.z = Math.PI / 2; tin.position.set(0.2, 0.04, -0.15); tin.rotation.y = 0.6; g.add(tin);
  for (let i = 0; i < 4; i++) {   // shed fur in the hollow
    const t = new THREE.Mesh(strandGeometry(rand, { count: 10, len: 0.14, spread: 2.2, dir: new THREE.Vector3(1, 0.1, 0), colours: furColours, width: 0.008 }), strandMat());
    const a = rand() * Math.PI * 2; t.position.set(Math.cos(a) * 0.2, 0.02, Math.sin(a) * 0.2); t.rotation.y = rand() * 6; g.add(t);
  }
  return g;
}

/** The rat-bait sign and its bait box, facing +z, origin on the floor at the wall. */
export function buildRatSign() {
  const g = new THREE.Group(); g.name = 'dress:rat-sign';
  const plate = mesh(bevelBox(0.75, 0.5, 0.02, 0.006), std({ color: P.paint[1], roughness: 0.6 }));
  plate.position.set(0, 1.6, 0.02); g.add(plate);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.5), texMat('rat-plate', ratPlateTexture(), { roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }));
  face.position.set(0, 1.6, 0.031); g.add(face);
  const text = 'RAT BAIT\nDO NOT TOUCH', sz = signSize(text);
  const words = new THREE.Mesh(new THREE.PlaneGeometry(sz.w * 0.32, sz.h * 0.32), tunnelMaterials().sign(text));   // a small enamel notice, not a wall stencil (#261: bigger letters, so scaled down to keep its size)
  words.position.set(0, 1.32 - sz.h * 0.16, 0.012); g.add(words);
  // The bait station on the floor below: a squat lidded box with an entry hole each end.
  const box = new THREE.Group(); box.name = 'dress:bait-box';
  const body = mesh(bevelBox(0.3, 0.12, 0.16, 0.02), std({ color: C.granola[1], roughness: 0.7, flatShading: true })); body.position.y = 0.06;
  const lid = mesh(bevelBox(0.32, 0.03, 0.18, 0.01), std({ color: C.granola[2], roughness: 0.7, flatShading: true })); lid.position.y = 0.135;
  box.add(body, lid);
  for (const e of [-1, 1]) { const h = new THREE.Mesh(new THREE.CircleGeometry(0.03, 8), std({ color: P.night })); h.position.set(e * 0.151, 0.05, 0); h.rotation.y = e * Math.PI / 2; box.add(h); }
  box.position.set(0.1, 0, 0.3); g.add(box);
  return g;
}

/** A sealed service door in the wall, facing +z, origin on the floor at the wall face: frame, rusted leaf, chain and padlock. */
export function buildSealedDoor(rust = tunnelMaterials().rust) {
  const g = new THREE.Group(); g.name = 'dress:sealed-door';
  const iron = ironMat();
  const frame = [[0, 2.02, 1.12, 0.1], [-0.52, 1.0, 0.08, 2.0], [0.52, 1.0, 0.08, 2.0]];
  for (const [x, y, w, h] of frame) { const f = mesh(bevelBox(w, h, 0.1, 0.015), iron); f.position.set(x, y, 0.05); g.add(f); }
  const leaf = mesh(bevelBox(0.96, 1.96, 0.06, 0.012), rust); leaf.position.set(0, 0.99, 0.03); g.add(leaf);
  for (const y of [0.4, 1.0, 1.6]) { const strap = mesh(bevelBox(0.9, 0.06, 0.02, 0.006), iron); strap.position.set(0, y, 0.07); g.add(strap); }
  for (const y of [0.3, 1.7]) { const hinge = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 8), iron); hinge.position.set(-0.49, y, 0.08); g.add(hinge); }
  // A chain looped through the handle and a staple in the frame, a padlock hanging off it.
  const steel = std({ color: C.foil[0], roughness: 0.45, metalness: 0.6, flatShading: true });
  const handle = mesh(bevelBox(0.04, 0.18, 0.05, 0.008), iron); handle.position.set(0.36, 1.05, 0.09); g.add(handle);
  for (let k = 0; k < 7; k++) {
    const link = mesh(new THREE.TorusGeometry(0.022, 0.006, 4, 8), steel);
    link.position.set(0.36 + k * 0.03, 1.05 - Math.sin(k / 6 * Math.PI) * 0.1, 0.12); link.rotation.set(0, k % 2 ? Math.PI / 2 : 0, 0.4);
    g.add(link);
  }
  const lock = mesh(bevelBox(0.06, 0.07, 0.03, 0.008), std({ color: C.gold[0], roughness: 0.5, metalness: 0.5, flatShading: true })); lock.position.set(0.47, 0.91, 0.13); g.add(lock);
  const shackle = mesh(new THREE.TorusGeometry(0.02, 0.005, 4, 8, Math.PI), steel); shackle.position.set(0.47, 0.945, 0.13); g.add(shackle);
  const text = 'NO ENTRY', sz = signSize(text);
  const words = new THREE.Mesh(new THREE.PlaneGeometry(sz.w * 0.32, sz.h * 0.32), tunnelMaterials().sign(text));   // #261: sized to stay inside the door
  words.position.set(0, 1.45, 0.071); g.add(words);
  return g;
}

/**
 * Dress Level 1 with the non-interactive props (#229). Visual only, except the crate stack, which is solid
 * (its box goes into `colliders`). Places, by grid cell:
 *   the nest        the creature's den at the dead end of the pump-room spur (20,28), against its end wall
 *   crate stack     the pump room's south-west corner (13,25)
 *   rat-bait sign   the stair passage's west wall (32,8), its bait box on the floor below
 *   sealed door     the lower gallery's north wall (43,32), chained and padlocked
 */
export function dressProps(root, { colliders, cellToWorld, rust }) {
  const group = new THREE.Group(); group.name = 'l01:dressing';
  root.add(group);
  const nestAt = cellToWorld({ x: 20, y: 28 });
  const nest = buildNest(); nest.position.set(nestAt.x, 0, nestAt.z + 0.9); group.add(nest);

  const cs = cellToWorld({ x: 13, y: 25 });
  const stack = new THREE.Group(); stack.name = 'dress:crate-stack';
  const big = buildCrate(0.8, 0.6, 0.6); stack.add(big);
  const small = buildCrate(0.5, 0.4, 0.45); small.position.set(0.05, 0.6, 0.02); small.rotation.y = 0.35; stack.add(small);
  const tin = buildTin(); tin.position.set(0.28, 0.6, -0.18); stack.add(tin);
  stack.position.set(cs.x - 1.35, 0, cs.z + 1.4); stack.rotation.y = 0.1;
  group.add(stack);
  stack.updateMatrixWorld(true);
  colliders.push(new THREE.Box3().setFromObject(big));

  const rs = cellToWorld({ x: 32, y: 8 });
  const sign = buildRatSign(); sign.position.set(rs.x - 2 + 0.03, 0, rs.z + 0.4); sign.rotation.y = Math.PI / 2;
  group.add(sign);

  const ds = cellToWorld({ x: 43, y: 32 });
  const door = buildSealedDoor(rust); door.position.set(ds.x, 0, ds.z - 2 + 0.02);
  group.add(door);
  return group;
}
