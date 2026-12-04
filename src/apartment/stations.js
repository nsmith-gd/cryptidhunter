// #305 The spare room's five stations, as greybox blockouts that read by silhouette alone at 540 rows:
// from the doorway (about 4 m) and from 1.5 m. Greybox: flat look-kit materials in board colours, no final
// textures. Every hard edge is chamfered (bevelBox) so it catches a 1-texel highlight. Sizes are real
// furniture against the 1.6 m eye (look bible: 1.65 m):
//
//   case board    cork 1.2 x 0.9 m, centred at 1.55 m (eye level), on the wall: pinned leads, photos,
//                 a city map, red string between the pins. Reads as a big pale rectangle crowded with cards.
//   computer      desk top at 0.75 m, 1.2 x 0.6 m, a drawer pedestal; a chunky CRT whose screen glows cold,
//                 keyboard, mug, a gooseneck lamp with a warm head; an office chair pulled out (seat 0.46 m).
//   shelf + pack  a 1.8 m steel shelf unit (0.9 x 0.35 m, 4 boards) of hand-me-down gear and boxes, beside a
//                 folding table at 0.74 m with an open pack and the next trip's kit laid out.
//   bench         workbench at 0.9 m, 1.5 x 0.6 m, a pegboard behind (tool shapes), a vise, a clamp lamp.
//   door          0.82 x 2.03 m apartment door in a 7 cm frame, lever at 1.0 m, deadbolt, peephole at 1.5 m;
//                 coat hooks with a jacket, a boot tray and a mat.
//
// Each builder returns a THREE.Group with its origin on the floor at the middle of its footprint's back edge
// (the wall), facing +z (into the room). userData: { station, label, size: [w, h, d], eye: [x, y, z] (where to
// stand: 1.5 m out) }. Nothing here lights the room except the small practicals that belong to a station
// (the CRT glow and the desk lamp); the room's own rig is the gym's.
import * as THREE from 'three';
import { bevelBox } from '../l01/propArt.js';
import { lookMaterial } from '../art/look.js';
import { tiled, fitted, mergeStatic } from './stationArt.js';

export const EYE = 1.6;
export const STATION_SIZES = Object.freeze({
  board: { w: 1.2, h: 0.9, centreY: 1.55 },
  desk: { w: 1.2, d: 0.6, top: 0.75 },
  shelf: { w: 0.9, d: 0.35, h: 1.8 },
  packTable: { w: 1.0, d: 0.55, top: 0.74 },
  bench: { w: 1.5, d: 0.6, top: 0.9 },
  door: { w: 0.82, h: 2.03, handleY: 1.0, peepY: 1.5 },
});

// #312 Painted pixel materials (stationArt.js) in place of the #305 greybox flats: cork and paper on the board, oak
// grain and scuffs on the desk, a sun-yellowed beige CRT with a lit screen, rusty steel shelving and canvas gear,
// a pegboard with its tool outlines, a painted door with a worn brass lever.
const M = (() => {
  const c = {};
  c.cork = tiled('cork'); c.frame = tiled('walnut'); c.red = lookMaterial({ color: '#7a2018' });
  c.pin = tiled('brass'); c.wood = tiled('oak'); c.woodDark = tiled('walnut'); c.laminate = tiled('trim', '#c8c0d0');
  c.steel = tiled('steel'); c.steelDark = tiled('steel', '#8a88a8'); c.beige = tiled('beige'); c.lavender = tiled('beige');
  c.plastic = tiled('rubber'); c.fabric = tiled('navy'); c.fabricDark = tiled('navy', '#8a88a8'); c.cardboard = tiled('cardboard');
  c.cardDark = tiled('cardboard', '#a08878'); c.rubber = tiled('rubber'); c.doorFrame = tiled('trim'); c.olive = tiled('canvas');
  c.pack = tiled('redCanvas'); c.paper = lookMaterial({ color: '#d8d0c0' }); c.paperDim = lookMaterial({ color: '#c8a888' });
  c.door = fitted('door', STATION_SIZES.door.w, STATION_SIZES.door.h);
  c.peg = fitted('pegboard', 1.2, 0.6);
  c.map = fitted('map', 0.36, 0.26);
  c.screen = fitted('screen', 0.34, 0.26);
  c.bulb = lookMaterial({ kind: 'emitter', color: '#f0b040' });
  return c;
})();
export const STATION_MATERIALS = M;

const box = (w, h, d, mat, x, y, z, { b = 0.015, rx = 0, ry = 0, rz = 0, name } = {}) => {
  const m = new THREE.Mesh(bevelBox(w, h, d, b), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; if (name) m.name = name;
  return m;
};
const cyl = (rt, rb, h, mat, x, y, z, { seg = 10, rx = 0, rz = 0 } = {}) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = true; m.receiveShadow = true; return m;
};
const group = (station, label, size, eye) => { const g = new THREE.Group(); g.name = `station:${station}`; g.userData = { station, label, size, eye }; return g; };
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

/** The case board: cork in a dark frame at eye level, crowded with leads, photos and a map, red string between pins. */
export function buildCaseBoard() {
  const S = STATION_SIZES.board, g = group('board', 'Case board', [S.w, S.h, 0.05], [0, EYE, 1.5]);
  const cy = S.centreY;
  g.add(box(S.w, S.h, 0.025, M.cork, 0, cy, 0.0125, { b: 0.005 }));
  for (const [w, h, x, y] of [[S.w + 0.06, 0.04, 0, cy + S.h / 2 + 0.01], [S.w + 0.06, 0.04, 0, cy - S.h / 2 - 0.01], [0.04, S.h, -S.w / 2 - 0.01, cy], [0.04, S.h, S.w / 2 + 0.01, cy]]) g.add(box(w, h, 0.045, M.frame, x, y, 0.0225, { b: 0.01 }));
  // The city map, top left, and the cards: leads (paper), photos (dark), a few skewed.
  g.add(box(0.36, 0.26, 0.004, M.map, -0.36, cy + 0.2, 0.028, { b: 0.001, rz: 0.03 }));
  const r = seeded(305), pins = [];
  const cards = [[-0.38, -0.12, 'photo'], [-0.12, 0.25, 'paper'], [0.05, 0.02, 'photo'], [0.3, 0.26, 'paper'], [0.42, -0.05, 'paperDim'], [0.18, -0.27, 'paper'],
    [-0.2, -0.3, 'paperDim'], [-0.5, 0.05, 'paper'], [0.48, 0.3, 'photo'], [-0.05, -0.12, 'paper']];
  for (const [x, y, k] of cards) {
    const w = k === 'photo' ? 0.1 : 0.13, h = k === 'photo' ? 0.13 : 0.09, rz = (r() - 0.5) * 0.18;
    g.add(box(w, h, 0.003, k === 'photo' ? fitted('photo', w, h) : fitted('note', w, h, k === 'paperDim' ? '#d8c8b0' : '#ffffff'), x, cy + y, 0.03, { b: 0.001, rz }));
    const pin = new THREE.Vector3(x, cy + y + h / 2 - 0.015, 0.036); pins.push(pin);
    g.add(cyl(0.008, 0.008, 0.012, M.red, pin.x, pin.y, pin.z, { seg: 6, rx: Math.PI / 2 }));
  }
  // Red string: pin to pin along the case (a thin chamfered bar each).
  for (const [a, b] of [[0, 2], [2, 4], [2, 9], [9, 5], [1, 2], [3, 8], [7, 0]]) {
    const p = pins[a], q = pins[b], d = q.clone().sub(p), L = Math.hypot(d.x, d.y);
    g.add(box(L, 0.005, 0.003, M.red, (p.x + q.x) / 2, (p.y + q.y) / 2, 0.04, { b: 0.0005, rz: Math.atan2(d.y, d.x) }));
  }
  // A ledge under it: a pin tin and a torch-sized marker.
  g.add(box(0.5, 0.025, 0.08, M.woodDark, 0, cy - S.h / 2 - 0.06, 0.04));
  g.add(cyl(0.025, 0.025, 0.03, M.lavender, -0.12, cy - S.h / 2 - 0.03, 0.045, { seg: 8 }));
  return mergeStatic(g);   // #312 one mesh per material: the paint costs no extra draw calls
}

/** The desk computer: desk at 0.75 m, pedestal, a chunky CRT with a cold glowing screen, a warm gooseneck lamp, a chair. */
export function buildComputerDesk({ lights = true, lamp = true } = {}) {
  const S = STATION_SIZES.desk, g = group('computer', 'Computer · Shop', [S.w, 1.3, S.d + 0.5], [0, EYE, S.d + 1.5]);
  const z0 = S.d / 2 + 0.02;   // desk centre, a hand off the wall
  g.add(box(S.w, 0.03, S.d, M.wood, 0, S.top - 0.015, z0));
  for (const x of [-S.w / 2 + 0.04, S.w / 2 - 0.04]) g.add(box(0.04, S.top - 0.03, S.d - 0.04, M.woodDark, x, (S.top - 0.03) / 2, z0, { b: 0.008 }));
  g.add(box(0.4, S.top - 0.06, S.d - 0.06, M.woodDark, S.w / 2 - 0.24, (S.top - 0.06) / 2, z0, { b: 0.01 }));   // drawer pedestal
  for (const y of [0.18, 0.42, 0.6]) g.add(box(0.36, 0.012, 0.01, M.wood, S.w / 2 - 0.24, y, z0 + S.d / 2 - 0.02, { b: 0.003 }));
  g.add(box(S.w - 0.1, 0.32, 0.02, M.woodDark, 0, S.top - 0.2, 0.04, { b: 0.006 }));   // modesty panel
  // The CRT: a deep beige-lavender box, a bezel, a cold screen and its glow.
  const crt = new THREE.Group(); crt.name = 'desk:crt'; crt.position.set(-0.18, S.top, 0.22);
  crt.add(box(0.42, 0.36, 0.3, M.lavender, 0, 0.22, 0.05, { b: 0.025 }));
  crt.add(box(0.3, 0.27, 0.16, M.lavender, 0, 0.2, -0.16, { b: 0.03 }));   // the tube's back
  crt.add(box(0.24, 0.03, 0.2, M.lavender, 0, 0.02, 0.03, { b: 0.01 }));   // the foot
  crt.add(box(0.34, 0.26, 0.01, M.screen, 0, 0.23, 0.205, { b: 0.004, name: 'desk:crt-screen' }));
  crt.add(box(0.03, 0.012, 0.01, M.bulb, 0.17, 0.07, 0.205, { b: 0.002 }));   // power light
  for (const [x, y, rz] of [[-0.19, 0.36, 0.1], [0.19, 0.33, -0.08], [0.19, 0.1, 0.05]]) crt.add(box(0.06, 0.06, 0.003, fitted('sticky', 0.06, 0.06), x, y, 0.21, { b: 0.001, rz }));   // #312 sticky notes on the bezel
  g.add(crt);
  g.add(box(0.44, 0.025, 0.15, M.lavender, -0.18, S.top + 0.012, 0.5, { b: 0.008 }));   // keyboard
  g.add(box(0.07, 0.025, 0.11, M.lavender, 0.12, S.top + 0.012, 0.5, { b: 0.01 }));     // mouse
  g.add(cyl(0.04, 0.036, 0.1, M.red, 0.34, S.top + 0.05, 0.45, { seg: 8 }));            // mug
  for (let i = 0; i < 3; i++) g.add(box(0.22, 0.02, 0.3, i === 1 ? M.paperDim : M.paper, 0.25, S.top + 0.01 + i * 0.02, 0.22, { b: 0.002, ry: (i - 1) * 0.12 }));   // papers
  // Gooseneck lamp: base, a bent arm, a warm head.
  // (lamp: false when the room brings its own desk lamp: the spare room's red anglepoise from the look board.)
  const lx = 0.5, lz = 0.12;
  if (lamp) g.add(cyl(0.07, 0.08, 0.025, M.plastic, lx, S.top + 0.012, lz, { seg: 10 }));
  if (lamp) {
    g.add(box(0.02, 0.38, 0.02, M.plastic, lx, S.top + 0.2, lz, { b: 0.004 }));
    g.add(box(0.02, 0.22, 0.02, M.plastic, lx - 0.08, S.top + 0.43, lz + 0.05, { b: 0.004, rz: 1.0 }));
    const head = cyl(0.03, 0.07, 0.1, M.plastic, lx - 0.17, S.top + 0.48, lz + 0.09, { seg: 10, rz: 0.5 });
    g.add(head, cyl(0.03, 0.03, 0.01, M.bulb, lx - 0.2, S.top + 0.43, lz + 0.09, { seg: 8, rz: 0.5 }));
  }
  if (lights && lamp) {
    const warm = new THREE.SpotLight('#f0b040', 6, 3, 0.7, 0.4, 2); warm.name = 'desk:lamp';
    warm.position.set(lx - 0.2, S.top + 0.42, lz + 0.1); warm.target.position.set(0.1, S.top, 0.4); g.add(warm, warm.target);
  }
  if (lights) {
    const glow = new THREE.PointLight('#5a5ab0', 0.5, 1.6, 2); glow.name = 'desk:crt-glow'; glow.position.set(-0.18, S.top + 0.24, 0.55); g.add(glow);
  }
  // Office chair: five-star base, gas lift, seat at 0.46 m, back.
  const ch = new THREE.Group(); ch.name = 'desk:chair'; ch.position.set(0.12, 0, S.d + 0.22); ch.rotation.y = 0.3;   // tucked in, turned a little: you look over it at the screen
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; ch.add(box(0.3, 0.03, 0.04, M.plastic, Math.cos(a) * 0.15, 0.06, Math.sin(a) * 0.15, { b: 0.006, ry: -a })); }
  ch.add(cyl(0.025, 0.025, 0.36, M.steelDark, 0, 0.26, 0, { seg: 8 }));
  ch.add(box(0.48, 0.07, 0.46, M.fabric, 0, 0.46, 0, { b: 0.025 }));
  ch.add(box(0.44, 0.5, 0.06, M.fabric, 0, 0.78, 0.22, { b: 0.025, rx: -0.12 }));
  ch.add(box(0.05, 0.22, 0.04, M.steelDark, 0, 0.56, 0.23, { b: 0.008 }));
  g.add(ch);
  return mergeStatic(g);   // #312 one mesh per material: the paint costs no extra draw calls
}

/** Steel shelf unit of hand-me-down gear and boxes, and a folding packing table with an open pack and kit. */
export function buildShelfAndPack({ lights = true } = {}) {
  const S = STATION_SIZES.shelf, P = STATION_SIZES.packTable, g = group('shelf', 'Shelf · Pack', [S.w + 0.2 + P.w, S.h, 0.6], [0.55, EYE, 1.9]);
  const sx = -0.5, sz = S.d / 2 + 0.02;
  for (const x of [-S.w / 2, S.w / 2]) for (const z of [-S.d / 2, S.d / 2]) g.add(box(0.035, S.h, 0.035, M.steel, sx + x, S.h / 2, sz + z, { b: 0.006 }));
  const boards = [0.12, 0.58, 1.04, 1.5];
  for (const y of boards) g.add(box(S.w + 0.03, 0.025, S.d + 0.03, M.steelDark, sx, y, sz, { b: 0.006 }));
  g.add(box(S.w + 0.03, 0.025, S.d + 0.03, M.steelDark, sx, S.h - 0.01, sz, { b: 0.006 }));
  // Bottom: two cardboard boxes (one open), boots.
  g.add(box(0.4, 0.3, 0.3, M.cardboard, sx - 0.2, 0.12 + 0.165, sz, { b: 0.01 }));
  g.add(box(0.34, 0.26, 0.3, M.cardDark, sx + 0.2, 0.12 + 0.145, sz, { b: 0.01 }));
  g.add(box(0.34, 0.12, 0.01, M.cardboard, sx + 0.2, 0.12 + 0.33, sz + 0.2, { b: 0.003, rx: -0.9 }));   // its flap open
  // Shelf 2: a coiled rope, a lantern, a thermos, a tackle box.
  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 10), M.olive); rope.rotation.x = Math.PI / 2; rope.position.set(sx - 0.28, 0.58 + 0.04, sz); rope.castShadow = true; g.add(rope);
  g.add(cyl(0.06, 0.07, 0.04, M.steelDark, sx, 0.58 + 0.03, sz, { seg: 8 }), cyl(0.05, 0.05, 0.14, M.paper, sx, 0.58 + 0.12, sz, { seg: 8 }), cyl(0.06, 0.06, 0.04, M.steelDark, sx, 0.58 + 0.21, sz, { seg: 8 }));   // lantern
  g.add(cyl(0.04, 0.04, 0.26, M.fabric, sx + 0.2, 0.58 + 0.14, sz, { seg: 8 }));   // thermos
  g.add(box(0.2, 0.11, 0.14, M.pack, sx + 0.34, 0.58 + 0.07, sz + 0.05, { b: 0.01 }));   // tackle box: the one bit of red gear
  // Shelf 3: a rolled sleeping mat lying along it, a folded tarp, a camera case.
  g.add(cyl(0.08, 0.08, 0.6, M.olive, sx - 0.08, 1.04 + 0.1, sz, { seg: 10, rz: Math.PI / 2 }));
  g.add(box(0.22, 0.12, 0.2, M.fabricDark, sx + 0.3, 1.04 + 0.07, sz, { b: 0.02 }));
  // Top: two labelled boxes, stacked off-true.
  g.add(box(0.38, 0.24, 0.3, M.cardboard, sx - 0.18, 1.5 + 0.135, sz, { b: 0.01, ry: 0.05 }));
  g.add(box(0.12, 0.06, 0.003, M.paper, sx - 0.18, 1.5 + 0.15, sz + 0.152, { b: 0.001 }));
  g.add(box(0.3, 0.2, 0.26, M.cardDark, sx + 0.22, 1.5 + 0.115, sz, { b: 0.01, ry: -0.08 }));
  // The folding packing table: a pale laminate top on splayed steel legs.
  const tx = 0.55, tz = P.d / 2 + 0.05;
  g.add(box(P.w, 0.03, P.d, M.laminate, tx, P.top - 0.015, tz, { b: 0.012 }));
  for (const sxn of [-1, 1]) {
    g.add(box(0.025, P.top - 0.03, 0.025, M.steelDark, tx + sxn * (P.w / 2 - 0.08), (P.top - 0.03) / 2, tz - P.d / 2 + 0.07, { b: 0.005, rz: sxn * 0.08 }));
    g.add(box(0.025, P.top - 0.03, 0.025, M.steelDark, tx + sxn * (P.w / 2 - 0.08), (P.top - 0.03) / 2, tz + P.d / 2 - 0.07, { b: 0.005, rz: sxn * 0.08 }));
  }
  // The open pack, and the kit laid out beside it.
  g.add(box(0.34, 0.5, 0.22, M.pack, tx - 0.2, P.top + 0.25, tz - 0.04, { b: 0.04 }));
  g.add(box(0.3, 0.04, 0.2, M.pack, tx - 0.2, P.top + 0.52, tz + 0.06, { b: 0.015, rx: -0.6 }));   // its lid flap, thrown back
  g.add(box(0.26, 0.14, 0.06, M.pack, tx - 0.2, P.top + 0.16, tz + 0.09, { b: 0.02 }));   // front pocket
  g.add(cyl(0.035, 0.035, 0.2, M.fabric, tx + 0.08, P.top + 0.1, tz - 0.1, { seg: 8 }));   // water bottle
  g.add(cyl(0.02, 0.025, 0.18, M.plastic, tx + 0.2, P.top + 0.015, tz + 0.05, { seg: 8, rz: Math.PI / 2 }));   // flashlight lying down
  g.add(box(0.18, 0.06, 0.14, M.paperDim, tx + 0.3, P.top + 0.03, tz - 0.12, { b: 0.01 }));   // the lunch bag
  g.add(box(0.12, 0.08, 0.07, M.plastic, tx + 0.06, P.top + 0.04, tz + 0.15, { b: 0.012 }));   // the camera
  // A battery lantern at the table's far end: this corner's own small warm practical.
  g.add(box(0.09, 0.025, 0.09, M.plastic, tx + 0.4, P.top + 0.012, tz + 0.12, { b: 0.006 }), box(0.07, 0.11, 0.07, M.bulb, tx + 0.4, P.top + 0.08, tz + 0.12, { b: 0.01 }), box(0.09, 0.02, 0.09, M.plastic, tx + 0.4, P.top + 0.145, tz + 0.12, { b: 0.006 }));
  if (lights) { const l = new THREE.PointLight('#c89a20', 0.5, 1.8, 2); l.name = 'pack:lantern'; l.position.set(tx + 0.4, P.top + 0.2, tz + 0.2); g.add(l); }
  return mergeStatic(g);   // #312 one mesh per material: the paint costs no extra draw calls
}

/** Workbench at 0.9 m with a pegboard of tool shapes, a vise and a clamp lamp. */
export function buildBench({ lights = true } = {}) {
  const S = STATION_SIZES.bench, g = group('bench', 'Bench', [S.w, 1.9, S.d], [0, EYE, S.d + 1.5]);
  const z0 = S.d / 2 + 0.02;
  g.add(box(S.w, 0.05, S.d, M.wood, 0, S.top - 0.025, z0, { b: 0.012 }));
  for (const x of [-S.w / 2 + 0.05, S.w / 2 - 0.05]) for (const z of [-S.d / 2 + 0.05, S.d / 2 - 0.05]) g.add(box(0.06, S.top - 0.05, 0.06, M.woodDark, x, (S.top - 0.05) / 2, z0 + z, { b: 0.008 }));
  g.add(box(S.w - 0.1, 0.025, S.d - 0.1, M.woodDark, 0, 0.2, z0, { b: 0.008 }));   // lower shelf
  g.add(box(0.36, 0.22, 0.28, M.cardDark, -0.4, 0.2 + 0.12, z0, { b: 0.01 }));       // a box under it
  // Pegboard and its tool shapes (hammer, wrench, saw, pliers): flat dark shapes that read as tools.
  g.add(box(1.2, 0.6, 0.015, M.peg, 0, 1.4, 0.0075, { b: 0.004 }));
  for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) if ((i + j) % 3 === 0) g.add(box(0.012, 0.012, 0.004, M.woodDark, -0.55 + i * 0.1, 1.15 + j * 0.1, 0.016, { b: 0.001 }));   // peg holes
  const tool = (w, h, x, y, rz = 0) => g.add(box(w, h, 0.02, M.plastic, x, y, 0.025, { b: 0.004, rz }));
  tool(0.03, 0.28, -0.45, 1.42); tool(0.12, 0.04, -0.45, 1.55);           // hammer
  tool(0.025, 0.24, -0.25, 1.4, 0.1); tool(0.06, 0.05, -0.237, 1.53, 0.1); // wrench
  tool(0.36, 0.1, 0.05, 1.5, -0.04); tool(0.1, 0.06, -0.17, 1.51);       // saw blade and handle
  tool(0.025, 0.18, 0.32, 1.38, 0.18); tool(0.025, 0.18, 0.36, 1.38, -0.18);   // pliers
  for (let i = 0; i < 4; i++) g.add(cyl(0.03, 0.03, 0.08, i % 2 ? M.red : M.lavender, 0.45 + (i % 2) * 0.06, 1.2 + Math.floor(i / 2) * 0.1, 0.05, { seg: 8, rx: Math.PI / 2 }));   // jars of screws
  // The vise on the front corner.
  g.add(box(0.14, 0.1, 0.16, M.steel, S.w / 2 - 0.15, S.top + 0.05, z0 + S.d / 2 - 0.1, { b: 0.012 }), box(0.14, 0.08, 0.04, M.steel, S.w / 2 - 0.15, S.top + 0.1, z0 + S.d / 2 + 0.01, { b: 0.01 }));
  g.add(cyl(0.008, 0.008, 0.2, M.steelDark, S.w / 2 - 0.15, S.top + 0.08, z0 + S.d / 2 + 0.06, { seg: 6, rz: Math.PI / 2 }));
  // On the bench: a half-taken-apart flashlight, a rag, a gas can.
  g.add(cyl(0.022, 0.026, 0.14, M.plastic, -0.15, S.top + 0.025, z0 + 0.05, { seg: 8, rz: Math.PI / 2 }), cyl(0.03, 0.03, 0.05, M.plastic, 0.0, S.top + 0.03, z0 + 0.05, { seg: 8, rz: Math.PI / 2 }));
  g.add(box(0.2, 0.02, 0.15, M.paperDim, 0.18, S.top + 0.01, z0 + 0.1, { b: 0.005, ry: 0.4 }));
  g.add(box(0.2, 0.26, 0.12, M.red, -0.55, S.top + 0.13, z0 - 0.08, { b: 0.02 }), box(0.03, 0.06, 0.03, M.red, -0.6, S.top + 0.28, z0 - 0.08, { b: 0.006 }));   // gas can + spout
  // Clamp lamp on the pegboard's top edge, aimed down at the bench.
  g.add(box(0.05, 0.06, 0.06, M.steelDark, 0.5, 1.72, 0.04, { b: 0.008 }));
  g.add(cyl(0.035, 0.09, 0.12, M.steelDark, 0.45, 1.66, 0.14, { seg: 10, rx: 0.9 }), cyl(0.03, 0.03, 0.01, M.bulb, 0.45, 1.62, 0.18, { seg: 8, rx: 0.9 }));
  if (lights) { const l = new THREE.SpotLight('#f0b040', 2.2, 2.6, 0.9, 0.45, 2); l.name = 'bench:lamp'; l.castShadow = true; l.shadow.mapSize.set(512, 512); l.position.set(0.45, 1.62, 0.26); l.target.position.set(-0.1, 1.05, 0.05); g.add(l, l.target); }
  return mergeStatic(g);   // #312 one mesh per material: the paint costs no extra draw calls
}

/** The apartment door: in its frame, lever, deadbolt, peephole; coat hooks with a jacket, a boot tray, a mat. */
export function buildDoor() {
  const S = STATION_SIZES.door, g = group('door', 'Door · Go back down', [S.w + 0.9, S.h + 0.1, 0.6], [0, EYE, 1.5]);
  const fw = 0.07;
  g.add(box(S.w, S.h, 0.045, M.door, 0, S.h / 2, 0.03, { b: 0.008 }));
  for (const [y, h] of [[0.45, 0.6], [1.35, 0.9]]) g.add(box(S.w - 0.22, h, 0.01, fitted('door', S.w - 0.22, h, '#d0c8d8'), 0, y + h / 2 - 0.1, 0.055, { b: 0.006 }));   // the two panels, raised
  for (const [w, h, x, y] of [[fw, S.h + fw, -S.w / 2 - fw / 2, (S.h + fw) / 2], [fw, S.h + fw, S.w / 2 + fw / 2, (S.h + fw) / 2], [S.w + 2 * fw, fw, 0, S.h + fw / 2]]) g.add(box(w, h, 0.03, M.doorFrame, x, y, 0.04, { b: 0.008 }));
  g.add(box(0.12, 0.022, 0.03, M.pin, S.w / 2 - 0.09, S.handleY, 0.08, { b: 0.006 }), box(0.05, 0.12, 0.012, M.pin, S.w / 2 - 0.07, S.handleY, 0.06, { b: 0.004 }));   // lever + rose
  g.add(cyl(0.022, 0.022, 0.03, M.pin, S.w / 2 - 0.07, S.handleY + 0.25, 0.065, { seg: 10, rx: Math.PI / 2 }));   // deadbolt
  g.add(cyl(0.01, 0.01, 0.02, M.plastic, 0, S.peepY, 0.06, { seg: 8, rx: Math.PI / 2 }));   // peephole
  g.add(box(0.07, 0.11, 0.012, M.beige, S.w / 2 + 0.2, 1.2, 0.006, { b: 0.004 }));   // light switch
  // Coat hooks on the wall beside it, a jacket and a cap hanging.
  const hx = -S.w / 2 - 0.45;
  g.add(box(0.6, 0.08, 0.025, M.woodDark, hx, 1.7, 0.0125, { b: 0.006 }));
  for (const dx of [-0.2, 0, 0.2]) g.add(box(0.02, 0.02, 0.08, M.steelDark, hx + dx, 1.68, 0.05, { b: 0.004, rx: -0.4 }));
  g.add(box(0.42, 0.75, 0.16, M.olive, hx - 0.06, 1.28, 0.1, { b: 0.05 }), box(0.14, 0.5, 0.12, M.olive, hx - 0.26, 1.2, 0.1, { b: 0.04, rz: 0.08 }));   // jacket + sleeve
  g.add(cyl(0.09, 0.1, 0.07, M.fabric, hx + 0.2, 1.6, 0.08, { seg: 10, rx: 1.2 }));   // cap
  // Boot tray and boots, the mat in front of the door.
  g.add(box(0.6, 0.03, 0.34, M.rubber, hx, 0.015, 0.2, { b: 0.008 }));
  for (const dx of [-0.12, 0.08]) { g.add(box(0.11, 0.2, 0.12, M.woodDark, hx + dx, 0.13, 0.15, { b: 0.025 }), box(0.11, 0.08, 0.28, M.woodDark, hx + dx, 0.07, 0.22, { b: 0.025 })); }
  g.add(box(0.75, 0.015, 0.45, M.fabricDark, 0, 0.008, 0.3, { b: 0.005 }));
  return mergeStatic(g);   // #312 one mesh per material: the paint costs no extra draw calls
}

export const STATION_BUILDERS = { board: buildCaseBoard, computer: buildComputerDesk, shelf: buildShelfAndPack, bench: buildBench, door: buildDoor };

/** All five, as a map of key -> Group. */
export function buildStations(opts = {}) {
  return Object.fromEntries(Object.entries(STATION_BUILDERS).map(([k, f]) => [k, f(opts)]));
}

/** Triangles in a station (for budgets: props 100-800, large props 1,500-4,000). */
export function stationTris(g) {
  let t = 0; g.traverse((o) => { if (o.isMesh) { const gg = o.geometry; t += (gg.index ? gg.index.count : gg.attributes.position.count) / 3; } }); return Math.round(t);
}
