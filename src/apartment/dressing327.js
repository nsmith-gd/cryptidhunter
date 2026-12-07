// #327 Set dressing for the living room and the kitchenette, so they read as lived in like the workroom:
//   prints     a framed lake-at-dusk print over the TV, a made-up band's gig poster on the east wall, a small framed
//              canoe photo by the window: painted at the posters' 100 texels/m (propArt314.js), crisp 1-texel lettering
//   bookshelf  a tall pine bookcase on the living room's front wall: five shelves of books (spines in the palette's
//              umbers, reds and violets), a few leaning, a stack lying flat, a box file, a small radio
//   plant      a snake plant in a faceted terracotta pot between the gear bench and the window
//   kitchen    a proper kettle on the hob, mugs (one by the kettle, two in the rack), a cutting board with a loaf and
//              a knife between the hob and the sink, a wire dish rack with plates standing in it
// Everything is merged by material (a few draw calls). Positions are in the apartment's frame (apartmentRooms.js).
//   buildDressing(room, { layout }) -> { group, colliders }
import * as THREE from 'three';
import { LOOK, lookMaterial } from '../art/look.js';
import { pixelTexture } from '../art/pixelTex.js';
import { bevelBox } from '../l01/propArt.js';
import { drawText } from './propArt314.js';
import { tiled, mergeStatic } from './stationArt.js';
import { footprintOf } from './roomColliders.js';

const P = LOOK.palette;
const TPM = 100;   // texels per metre on the prints: the same as the workroom's posters
const HAS_CANVAS = typeof document !== 'undefined';

// ---- the prints (64 px or less a side) ------------------------------------------------------------------------------
const PRINTS = {
  // A lake at dusk: violet sky over a pink band and the last ember line, a ragged spruce treeline, the water
  // repeating it all darker with two moon glints. A cream mat round it.
  lake: [60, 40, 3271, (g, px, r, w, h) => {
    const sky = ['#2a1a6a', '#3a2a7a', '#5a3a80', '#a0507a', '#e080a0', '#e07050'];
    for (let y = 0; y < 22; y++) { g.fillStyle = sky[Math.min(5, Math.floor(y / 22 * 6))]; g.fillRect(0, y, w, 1); }
    for (let x = 0; x < w; x += 2) px(x, 15 + (x % 4 === 0 ? 1 : 0), sky[3]);   // dithered band edge
    g.fillStyle = '#141a40';
    for (let x = 0; x < w; x++) { const t = 4 + Math.floor(Math.abs(Math.sin(x * 1.7) * 3) + (x % 5 === 0 ? 4 : 0) + r() * 2); g.fillRect(x, 22 - t, 1, t); }   // spruce tops
    for (let y = 22; y < h; y++) { g.fillStyle = y < 25 ? '#3a2a6a' : y < 30 ? '#2a1a5a' : '#141a40'; g.fillRect(0, y, w, 1); }
    for (let i = 0; i < 9; i++) { const x = 10 + Math.floor(r() * 40), y = 24 + Math.floor(r() * 12); g.fillStyle = '#8090d0'; g.fillRect(x, y, 2 + Math.floor(r() * 3), 1); }   // glints
    px(46, 4, '#d8e4ff'); px(12, 6, '#5aa0ff'); px(30, 3, '#5aa0ff');   // a star or two
    g.fillStyle = '#d0c4b0'; g.fillRect(0, 0, w, 2); g.fillRect(0, h - 2, w, 2); g.fillRect(0, 0, 2, h); g.fillRect(w - 2, 0, 2, h);   // the mat
  }],
  // A made-up band's gig poster, screen-printed in two inks on cream: LOW TIDE, a loon, the date. Taped corners.
  gig: [40, 56, 3272, (g, px, r, w, h) => {
    g.fillStyle = '#d0c4a8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7a2018'; g.fillRect(3, 3, w - 6, 30);
    drawText(g, 5, 6, 'LOW TIDE', '#d0c4a8');
    // a loon on the water, in cream on the red block
    g.fillStyle = '#d0c4a8'; g.fillRect(10, 24, 16, 3); g.fillRect(24, 20, 3, 5); g.fillRect(26, 19, 4, 2); g.fillRect(8, 23, 4, 2);
    g.fillStyle = '#4a0e14'; g.fillRect(4, 28, w - 8, 1); g.fillRect(6, 30, w - 12, 1);
    drawText(g, 5, 38, 'LIVE', '#141a40'); drawText(g, 5, 45, 'FRI 9PM', '#141a40');
    for (const [x, y] of [[0, 0], [w - 4, 0], [0, h - 3], [w - 4, h - 3]]) { g.fillStyle = '#c8b890'; g.fillRect(x, y, 4, 3); }   // tape
    for (let i = 0; i < 10; i++) px(Math.floor(r() * w), Math.floor(r() * h), '#b8a890');   // handling marks
  }],
  // A small snapshot: a red canoe pulled up on a rocky shore, the lake behind, white border.
  canoe: [30, 24, 3273, (g, px, r, w, h) => {
    g.fillStyle = '#5a5ab0'; g.fillRect(0, 0, w, 10); g.fillStyle = '#1f3590'; g.fillRect(0, 10, w, 6);
    g.fillStyle = '#3a2a1a'; g.fillRect(0, 16, w, h - 16);
    g.fillStyle = '#2a3a20'; for (let x = 0; x < w; x++) g.fillRect(x, 7 - (x % 3), 1, 3 + (x % 3));   // far shore trees
    g.fillStyle = '#7a2018'; g.fillRect(6, 15, 16, 2); g.fillRect(8, 17, 12, 1); px(5, 14, '#7a2018'); px(22, 14, '#7a2018');   // the canoe
    for (let i = 0; i < 12; i++) px(Math.floor(r() * w), 18 + Math.floor(r() * 5), '#6a4a28');   // rocks
    g.fillStyle = '#e0dcd0'; g.fillRect(0, 0, w, 2); g.fillRect(0, h - 3, w, 3); g.fillRect(0, 0, 2, h); g.fillRect(w - 2, 0, 2, h);
  }],
};
const printMats = new Map();
function printMaterial(key) {
  if (printMats.has(key)) return printMats.get(key);
  let map = null;
  if (HAS_CANVAS) { const [w, h, seed, draw] = PRINTS[key]; map = pixelTexture(`print327-${key}`, w, h, draw, { seed }).clone(); const [mw, mh] = printSize(key); map.repeat.set(1 / mw, 1 / mh); map.offset.set(0.5, 0.5); map.needsUpdate = true; }
  const m = lookMaterial({ color: map ? '#ffffff' : '#7a2018', map }); m.name = `print327:${key}`;
  printMats.set(key, m); return m;
}
/** A print's size in metres: its texture at 100 texels/m. */
export const printSize = (key) => [PRINTS[key][0] / TPM, PRINTS[key][1] / TPM];

export function buildDressing(room, { layout: L }) {
  const g = new THREE.Group(); g.name = 'dressing327';
  const mats = new Map(), mat = (c, kind) => { const k = `${c}|${kind ?? ''}`; if (!mats.has(k)) mats.set(k, lookMaterial({ color: c, ...(kind ? { kind } : {}) })); return mats.get(k); };
  const add = (geo, m, x, y, z, ry = 0, rx = 0, rz = 0, parent = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o; };
  const box = (w, h, d, m, x, y, z, { ry = 0, rx = 0, rz = 0, b = 0.006, parent = g } = {}) => add(bevelBox(w, h, d, Math.min(b, w / 3, h / 3, d / 3)), m, x, y, z, ry, rx, rz, parent);
  const cyl = (r0, r1, h, m, x, y, z, { seg = 10, rx = 0, rz = 0, ry = 0, parent = g } = {}) => add(new THREE.CylinderGeometry(r0, r1, h, seg), m, x, y, z, ry, rx, rz, parent);
  const WALL = 0.06, colliders = [];

  // ---- the prints ----------------------------------------------------------------------------------------------------
  const walnut = tiled('walnut');
  const framed = (key, x, y, z, ry, { frame = 0.025, depth = 0.02 } = {}) => {
    const [w, h] = printSize(key), grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.y = ry; g.add(grp);
    box(w + 2 * frame, frame, depth, walnut, 0, (h + frame) / 2, depth / 2, { parent: grp }); box(w + 2 * frame, frame, depth, walnut, 0, -(h + frame) / 2, depth / 2, { parent: grp });
    box(frame, h, depth, walnut, -(w + frame) / 2, 0, depth / 2, { parent: grp }); box(frame, h, depth, walnut, (w + frame) / 2, 0, depth / 2, { parent: grp });
    box(w, h, 0.004, printMaterial(key), 0, 0, 0.006, { b: 0.001, parent: grp });
  };
  // Over the TV on the shared wall (faces +x), the lake print; the snapshot on the back wall by the window (faces -z).
  framed('lake', L.living.x0 + WALL, 1.72, L.tvZ, Math.PI / 2);
  framed('canoe', 5.62, 1.62, L.living.z1 - WALL, Math.PI, { frame: 0.018 });
  // The gig poster, taped flat on the east wall between the kitchenette and the floor lamp (faces -x).
  { const [w, h] = printSize('gig'); box(w, h, 0.003, printMaterial('gig'), L.bounds.x1 - WALL - 0.002, 1.5, -0.25, { ry: -Math.PI / 2, rz: 0.02, b: 0.001 }); }

  // ---- the bookshelf: pine, 0.84 x 1.8 x 0.3 m, on the living room's front wall (faces +z) ----------------------------
  {
    const x = 5.15, z = L.living.z0 + WALL + 0.15, W = 0.84, H = 1.8, D = 0.3, pine = tiled('oak'), back = tiled('walnut');
    const shelf = new THREE.Group(); shelf.position.set(x, 0, z); g.add(shelf);
    for (const sx of [-1, 1]) box(0.025, H, D, pine, sx * (W / 2 - 0.0125), H / 2, 0, { parent: shelf });
    box(W, 0.025, D, pine, 0, H - 0.0125 + 0.003, 0, { parent: shelf });   // (#325 3 mm proud of the sides: no z-fight)
    box(W - 0.05, 0.008, 0.004, back, 0, H / 2, -D / 2 + 0.004, { parent: shelf });   // (the back panel's seam)
    box(W - 0.05, H - 0.05, 0.006, back, 0, H / 2, -D / 2 + 0.003, { parent: shelf });
    const levels = [0.06, 0.42, 0.78, 1.14, 1.48];
    for (const y of levels) box(W - 0.05, 0.022, D - 0.01, pine, 0, y, 0, { parent: shelf });
    const spines = [P.signalRed.hex, P.umberShadow.hex, P.violetAmbient.hex, P.bloodDark.hex, '#4a3a6a', P.sodiumDark.hex, P.beigePainted.hex, '#2a3a5a', P.furMid.hex, '#5a2a3a'];
    let seed = 327; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    levels.forEach((y, li) => {
      if (li === 0) {   // the bottom shelf: a box file and a small radio
        box(0.3, 0.26, 0.24, tiled('cardboard'), -0.2, y + 0.011 + 0.13, 0, { parent: shelf });
        box(0.22, 0.13, 0.1, mat(P.umberShadow.hex), 0.2, y + 0.011 + 0.065, 0.03, { parent: shelf, b: 0.012 });
        cyl(0.03, 0.03, 0.006, mat(P.lavenderAppliance.hex), 0.15, y + 0.011 + 0.075, 0.081, { rx: Math.PI / 2, parent: shelf });   // its dial
        return;
      }
      let bx = -W / 2 + 0.04;
      const end = W / 2 - 0.04, gapAt = li === 2 ? 0.1 : li === 4 ? -0.15 : 9;
      while (bx < end - 0.02) {
        if (Math.abs(bx - gapAt) < 0.06) {   // a stack lying flat, then a leaning one
          for (let k = 0; k < 3; k++) box(0.17, 0.03, 0.2, mat(spines[(li + k * 3) % spines.length]), bx + 0.06, y + 0.011 + 0.015 + k * 0.031, 0, { parent: shelf, ry: (k - 1) * 0.08, b: 0.004 });
          bx += 0.18; continue;
        }
        const t = 0.022 + rnd() * 0.022, hh = 0.2 + rnd() * 0.09, dd = 0.16 + rnd() * 0.07, c = spines[Math.floor(rnd() * spines.length)];
        const lean = rnd() < 0.08 ? 0.18 : 0;
        box(t, hh, dd, mat(c), bx + t / 2 + (lean ? 0.03 : 0), y + 0.011 + hh / 2, -0.02 + (D - dd) / 2 - 0.03, { parent: shelf, rz: -lean, b: 0.003 });
        if (rnd() < 0.3) box(t * 0.9, 0.012, 0.004, mat(P.dryReed.hex), bx + t / 2, y + 0.011 + hh * 0.75, -0.02 + (D - dd) / 2 - 0.03 + dd / 2 + 0.001, { parent: shelf, b: 0.001 });   // a lettered band
        bx += t + 0.002 + (lean ? 0.06 : 0);
      }
    });
    shelf.updateMatrixWorld(true);
    colliders.push(footprintOf(shelf, 'bookshelf'));
  }

  // ---- the plant: a snake plant in a faceted terracotta pot, between the bench and the window ---------------------------
  {
    const x = 3.82, z = L.living.z1 - WALL - 0.3, pot = mat(P.brickRust.hex), soil = mat(P.nightFloor.hex);
    const plant = new THREE.Group(); plant.position.set(x, 0, z); g.add(plant);
    cyl(0.15, 0.11, 0.3, pot, 0, 0.15, 0, { parent: plant });
    cyl(0.165, 0.165, 0.04, pot, 0, 0.3, 0, { parent: plant });   // the rim
    cyl(0.14, 0.14, 0.01, soil, 0, 0.3, 0, { parent: plant });
    const leaf = [mat('#4a5a2a'), mat(P.swampMoss.hex), mat('#3a4a2a')];
    let s = 91; const rn = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 11; i++) {
      const a = i / 11 * Math.PI * 2 + rn() * 0.4, rr = 0.04 + rn() * 0.06, hh = 0.45 + rn() * 0.4;
      box(0.055, hh, 0.012, leaf[i % 3], Math.cos(a) * rr, 0.3 + hh / 2, Math.sin(a) * rr, { parent: plant, ry: -a, rx: Math.sin(a) * 0.12, rz: -Math.cos(a) * 0.12, b: 0.003 });
      box(0.012, hh * 0.8, 0.013, mat(P.dryReed.hex), Math.cos(a) * rr, 0.3 + hh * 0.42, Math.sin(a) * rr, { parent: plant, ry: -a, rx: Math.sin(a) * 0.12, rz: -Math.cos(a) * 0.12, b: 0.002 });   // the pale leaf edge
    }
    plant.updateMatrixWorld(true);
    colliders.push(footprintOf(plant, 'plant'));
  }

  // ---- the kitchen counter: kettle, mugs, cutting board, a loaf and a knife, a dish rack with plates ------------------
  {
    const kx = L.bounds.x1 - WALL, top = 0.9, at = (lx, lz) => [kx - lz, L.kitchenZ + lx];   // the counter run's frame: lx along the wall, lz out from it
    const steel = tiled('steel'), mugs = [mat(P.signalRed.hex), mat(P.beigePainted.hex), mat('#2a3a5a')];
    // The kettle on the back ring of the hob: a faceted body, a lid knob, a spout, a handle over the top.
    { const [x, z] = at(-0.38, 0.28); cyl(0.085, 0.1, 0.17, steel, x, top + 0.115, z, { seg: 10 }); cyl(0.05, 0.07, 0.03, steel, x, top + 0.215, z, { seg: 10 }); cyl(0.015, 0.015, 0.02, mat(P.nightFloor.hex), x, top + 0.24, z, { seg: 6 });
      cyl(0.012, 0.022, 0.11, steel, x + 0.11, top + 0.12, z, { seg: 6, rz: -0.9 }); box(0.025, 0.025, 0.16, mat(P.nightFloor.hex), x, top + 0.29, z, { rx: 0, b: 0.006 }); }
    // A mug by the kettle.
    const mug = (lx, lz, m, rot = 0) => { const [x, z] = at(lx, lz); cyl(0.042, 0.038, 0.1, m, x, top + 0.05, z, { seg: 10 }); box(0.012, 0.06, 0.04, m, x + Math.cos(rot) * 0.05, top + 0.055, z + Math.sin(rot) * 0.05, { ry: -rot, b: 0.004 }); cyl(0.036, 0.036, 0.004, mat(P.umberShadow.hex), x, top + 0.092, z, { seg: 10 }); };
    mug(-0.05, 0.42, mugs[0], 0.8);
    // The cutting board between the hob and the sink: end-grain pine, a loaf on it, a knife.
    { const [x, z] = at(0.3, 0.35); box(0.36, 0.022, 0.26, tiled('oak'), x, top + 0.011, z, { ry: Math.PI / 2 + 0.08, b: 0.006 });
      box(0.11, 0.09, 0.2, mat('#6a4428'), x + 0.03, top + 0.067, z - 0.04, { ry: 0.1, b: 0.03 });   // the loaf
      box(0.1, 0.07, 0.03, mat('#a08868'), x + 0.03, top + 0.057, z + 0.075, { ry: 0.1, b: 0.012 });  // a cut slice
      box(0.2, 0.006, 0.025, steel, x - 0.06, top + 0.026, z + 0.1, { ry: -0.5, b: 0.002 }); box(0.09, 0.016, 0.02, mat(P.nightFloor.hex), x - 0.16, top + 0.03, z + 0.15, { ry: -0.5, b: 0.004 }); }
    // The dish rack by the window end: a wire basket, three plates on edge, two mugs upside down on the drip tray.
    { const [x, z] = at(1.2, 0.3), wire = mat(P.lavenderAppliance.hex);
      box(0.24, 0.012, 0.34, wire, x, top + 0.006, z, { b: 0.003 });               // the drip tray
      for (const sx of [-1, 1]) box(0.008, 0.1, 0.32, wire, x + sx * 0.11, top + 0.06, z, { b: 0.002 });
      for (let i = 0; i < 7; i++) box(0.22, 0.006, 0.006, wire, x, top + 0.03, z - 0.15 + i * 0.05, { b: 0.002 });
      for (let i = 0; i < 3; i++) { const p = add(new THREE.CylinderGeometry(0.11, 0.11, 0.012, 12), mat('#c8c0d0'), x - 0.02, top + 0.125, z - 0.08 + i * 0.06); p.rotation.set(0, 0, Math.PI / 2 - 0.15); }
      for (const [dz, m] of [[0.1, mugs[1]], [0.04, mugs[2]]]) cyl(0.038, 0.042, 0.1, m, x + 0.06, top + 0.062, z + dz, { seg: 10 }); }
  }
  room.add(g);
  mergeStatic(g);
  return { group: g, colliders };
}
