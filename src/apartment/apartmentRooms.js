// #318 The rest of the apartment: the spare room (the workroom: computer, case board) opens onto a hallway, and a
// living room with a kitchenette opens off the hallway. One frame with the spare room (spareRoom.js): x across,
// z from the back wall (the street side, z 1.1) to the front. Plan (metres, wall centre lines, walls 12 cm):
//
//        z 1.1  +-----------------+------------------------+   back wall: the street (#317), a window in each room
//               |   spare room    |  living room       win |
//               |   (workroom)    |  bench    couch  kitch-|   x 1.8: the shared wall (the TV against it)
//               |                 |  TV              enette|
//        z -3.7 +------+ +--------+----+      +------------+   doorway x 0.5..1.4; living-room opening x 3.0..4.4
//               | door  hallway: shelf + packing table     |
//        z -5.5 +------------------------------------------+
//             x -1.8              x 1.8                  x 6.6
//
//   HALL      the storage shelf and packing table on the south wall; coats and boots by the front door at the
//             west end (still the departure station); a ceiling light.
//   LIVING    couch, coffee table and a CRT TV against the shared wall (it flickers cold), the gear bench in the
//             corner by the window, a second window on the same 3D street, the kitchenette on the east wall:
//             fridge (its door ajar, a cold glow), base and wall cabinets, a sink and a two-ring hob.
//
//   buildApartmentRooms(room) -> { bounds, walls (collider boxes), furniture (collider boxes), parts, put }
//   APT_LAYOUT                   the numbers above, for the gym's cameras and the stations' placement
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LOOK, lookMaterial } from '../art/look.js';
import { bevelBox } from '../l01/propArt.js';
import { APARTMENT, apartmentTextures } from './apartmentLook.js';
import { tiled, picture, mergeStatic } from './stationArt.js';
import { buildCurtain } from './windowView.js';
import { footprint, footprintOf } from './roomColliders.js';

const P = LOOK.palette;
export const APT_LAYOUT = Object.freeze({
  bounds: { x0: -1.8, x1: 6.6, z0: -5.5, z1: 1.1 },
  spare: { x0: -1.8, x1: 1.8, z0: -3.7, z1: 1.1 },
  hall: { x0: -1.8, x1: 6.6, z0: -5.5, z1: -3.7 },
  living: { x0: 1.8, x1: 6.6, z0: -3.7, z1: 1.1 },
  spareDoorway: [0.5, 1.4],          // in the spare room's front wall (the old door at layout.doorX 0.95)
  livingOpening: [3.0, 4.4],         // a wide cased opening from the hall
  livingWindow: [4.0, 5.2],          // on the back wall, sill 0.9, head 2.0 (as the spare room's)
  frontDoorZ: -4.95,                 // the front door on the hall's west wall
  shelfX: 1.3,                       // the shelf + packing table on the hall's south wall
  benchX: 2.75,                      // the gear bench in the living room's corner by the window
  tvZ: -1.3, couchX: 4.85,
  kitchenZ: -2.2,                    // the kitchenette run's middle, on the east wall
});
const T = 0.12, H = APARTMENT.room.height;

export function buildApartmentRooms(room) {
  const L = APT_LAYOUT, g = new THREE.Group(); g.name = 'apartment-rooms';
  const tx = apartmentTextures();
  const rep = (t, rx, ry) => { const c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c; };
  // #327 painted plaster (2 x 3 m a tile; y0 lines the paint up from the floor so the grime stays low)
  const wallMat = (rx, ry, y0 = 0) => { const t = rep(tx.plaster, rx / 2, ry / 3); t.offset.y = y0 / 3; return lookMaterial({ color: '#ffffff', map: t }); };
  const walls = [], runs = [];   // runs: #327 the floor-level wall slabs, for the skirting
  // A wall slab from (a, b) along one axis at a fixed other coordinate, y0..y1. Full-height ones are solid.
  const wall = (axis, at, a, b, y0 = 0, y1 = H, { solid = y0 < 0.5 } = {}) => {
    const len = b - a, h = y1 - y0;
    const m = new THREE.Mesh(new RoundedBoxGeometry(axis === 'x' ? len : T, h, axis === 'x' ? T : len, 1, 0.004), wallMat(len, h, y0));
    m.position.set(axis === 'x' ? (a + b) / 2 : at, (y0 + y1) / 2, axis === 'x' ? at : (a + b) / 2);
    m.castShadow = true; m.receiveShadow = true; g.add(m);
    if (y0 === 0) runs.push({ axis, at, a, b });
    if (solid) walls.push(axis === 'x' ? footprint('wall', a, b, at - T / 2, at + T / 2, y1) : footprint('wall', at - T / 2, at + T / 2, a, b, y1));
    return m;
  };
  const [d0, d1] = L.spareDoorway, [o0, o1] = L.livingOpening, [w0, w1] = L.livingWindow;
  // Spare room front wall (it replaces the look board's solid one) with its doorway, and the shared wall's collider.
  wall('x', L.spare.z0, L.spare.x0, d0); wall('x', L.spare.z0, d1, L.spare.x1); wall('x', L.spare.z0, d0, d1, 2.1, H);
  walls.push(footprint('wall', L.spare.x1 - T / 2, L.spare.x1 + T / 2, L.spare.z0, L.spare.z1, H));   // the shared wall (the look board builds it)
  // Living room: front wall with the opening, east wall (down the hall too), back wall round the window.
  wall('x', L.living.z0, L.living.x0, o0); wall('x', L.living.z0, o1, L.living.x1); wall('x', L.living.z0, o0, o1, 2.2, H);
  wall('z', L.bounds.x1, L.bounds.z0, L.bounds.z1);
  wall('x', L.living.z1, L.living.x0, w0); wall('x', L.living.z1, w1, L.living.x1); wall('x', L.living.z1, w0, w1, 0, 0.9); wall('x', L.living.z1, w0, w1, 2.0, H);
  // Hall: south wall, west wall (the front door's).
  wall('x', L.hall.z0, L.hall.x0, L.hall.x1); wall('z', L.hall.x0, L.hall.z0, L.hall.z1);
  // Casings round the two openings (painted trim), so they read as doorways from across the room.
  const trim = lookMaterial({ color: P.beigePainted.hex });
  const casing = (x0, x1, top, z) => {
    for (const [w, h, x, y] of [[0.07, top, x0 + 0.035, top / 2], [0.07, top, x1 - 0.035, top / 2], [x1 - x0, 0.07, (x0 + x1) / 2, top - 0.035]]) {
      const m = new THREE.Mesh(bevelBox(w, h, T + 0.03, 0.008), trim); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m);
    }
  };
  casing(d0, d1, 2.1, L.spare.z0); casing(o0, o1, 2.2, L.living.z0);

  // ---- floors, ceilings, skirting ------------------------------------------------------------------------------
  const floorMat = (w, d) => lookMaterial({ color: '#8a7a78', map: rep(tx.laminate, w, d) });
  const ceilMat = (w, d) => lookMaterial({ color: '#ffffff', map: rep(tx.drywall, w, d) });
  const plane = (r, mat, y, name) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0), mat);
    m.rotation.x = y > 1 ? Math.PI / 2 : -Math.PI / 2; m.position.set((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2); m.receiveShadow = true; m.name = name; g.add(m); return m;
  };
  for (const r of [L.hall, L.living]) {
    plane(r, floorMat(r.x1 - r.x0, r.z1 - r.z0), 0.001, 'floor');
    plane(r, ceilMat(r.x1 - r.x0, r.z1 - r.z0), H, 'ceiling');
  }
  // The kitchenette's lino: a checker in two lavender greys, the tile seams.
  const lino = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.9), lookMaterial({ color: '#ffffff', map: rep(linoTexture(), 1.3 / 0.6, 2.9 / 0.6) }));
  lino.rotation.x = -Math.PI / 2; lino.position.set(L.bounds.x1 - 0.06 - 0.65, 0.003, L.kitchenZ); lino.receiveShadow = true; lino.name = 'floor:lino'; g.add(lino);
  // A long runner down the hall.
  const runner = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.7), picture('rug')); runner.rotation.x = -Math.PI / 2; runner.position.set(2.2, 0.004, -4.6); runner.receiveShadow = true; g.add(runner);

  // ---- the living room's window: frame, glass, curtain (the street is the same #317 view: it spans both) -----------
  const frameMat = lookMaterial({ color: P.beigePainted.hex }), sill = 0.9, head = 2.0, zw = L.living.z1;
  for (const [w, h, x, y] of [[w1 - w0 + 0.1, 0.07, (w0 + w1) / 2, sill], [w1 - w0 + 0.1, 0.07, (w0 + w1) / 2, head], [0.07, 1.17, w0, (sill + head) / 2], [0.07, 1.17, w1, (sill + head) / 2], [w1 - w0, 0.05, (w0 + w1) / 2, 1.45]]) {
    const f = new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.16, 1, 0.012), frameMat); f.position.set(x, y, zw); f.castShadow = true; f.receiveShadow = true; g.add(f);
  }
  const sb = new THREE.Mesh(new RoundedBoxGeometry(w1 - w0 + 0.16, 0.035, 0.22, 1, 0.01), frameMat); sb.position.set((w0 + w1) / 2, sill - 0.02, zw - 0.06); g.add(sb);
  const glassMat = lookMaterial({ kind: 'emitter', color: P.nightSkyHorizon.hex }); glassMat.transparent = true; glassMat.opacity = 0.04; glassMat.depthWrite = false;
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w1 - w0, head - sill), glassMat); glass.position.set((w0 + w1) / 2, (sill + head) / 2, zw + 0.04); glass.rotation.y = Math.PI; g.add(glass);
  g.add(buildCurtain({ x0: w0, x1: w1, sill, head, z: zw }));

  // ---- furniture ------------------------------------------------------------------------------------------------
  const M = { fabric: tiled('navy'), fabricDark: tiled('navy', '#8a88a8'), oak: tiled('oak'), walnut: tiled('walnut'), beige: tiled('beige'), steel: tiled('steel'),
    trimM: tiled('trim', '#c8c0d0'), rubber: tiled('rubber'), lav: tiled('beige', '#b0a8e0'), red: tiled('redCanvas') };
  const piece = (name, x, z, ry, build) => {
    const p = new THREE.Group(); p.name = name;
    const box = (w, h, d, mat, bx, by, bz, { b = 0.012, rx = 0, ry: r = 0, rz = 0 } = {}) => { const m = new THREE.Mesh(bevelBox(w, h, d, b), mat); m.position.set(bx, by, bz); m.rotation.set(rx, r, rz); m.castShadow = true; m.receiveShadow = true; p.add(m); return m; };
    build(box, p);
    const merged = mergeStatic(p); merged.name = name; merged.position.set(x, 0, z); merged.rotation.y = ry; g.add(merged); merged.updateMatrixWorld(true); return merged;
  };
  // Couch: facing the TV across the room (local +z turned to -x).
  const couch = piece('living:couch', L.couchX, L.tvZ, -Math.PI / 2, (box) => {
    box(2.0, 0.36, 0.86, M.fabricDark, 0, 0.22, 0);
    for (const sx of [-0.48, 0.48]) box(0.94, 0.14, 0.66, M.fabric, sx, 0.47, 0.07, { b: 0.04 });
    box(2.0, 0.5, 0.22, M.fabric, 0, 0.6, -0.32, { b: 0.05 });
    for (const sx of [-1, 1]) box(0.2, 0.6, 0.86, M.fabric, sx * 0.99, 0.32, 0, { b: 0.05 });
    box(0.42, 0.34, 0.12, M.red, -0.6, 0.64, -0.16, { b: 0.05, rz: 0.15 });   // a cushion
    box(0.7, 0.04, 0.5, M.lav, 0.45, 0.555, 0.0, { b: 0.02, ry: 0.2 });       // a folded blanket
  });
  const table = piece('living:coffee-table', 3.6, L.tvZ, -Math.PI / 2, (box) => {
    box(1.0, 0.05, 0.5, M.oak, 0, 0.42, 0);
    for (const sx of [-0.44, 0.44]) for (const sz of [-0.2, 0.2]) box(0.05, 0.4, 0.05, M.walnut, sx, 0.2, sz, { b: 0.006 });
    box(0.22, 0.03, 0.3, M.beige, -0.2, 0.46, 0.05, { b: 0.006, ry: 0.3 });   // a TV guide
    box(0.08, 0.1, 0.08, M.red, 0.3, 0.495, -0.05, { b: 0.01 });              // a mug
  });
  // The TV: a big beige CRT on a low stand against the shared wall (local +z turned to +x).
  const tv = piece('living:tv-set', L.living.x0 + T / 2, L.tvZ, Math.PI / 2, (box) => {
    box(1.2, 0.46, 0.42, M.walnut, 0, 0.23, 0.21);
    box(1.1, 0.02, 0.36, M.oak, 0, 0.3, 0.23);   // the shelf, a VCR on it
    box(0.42, 0.08, 0.28, M.steel, -0.25, 0.35, 0.24);
    box(0.66, 0.54, 0.5, M.beige, 0.05, 0.73, 0.22, { b: 0.04 });
    box(0.5, 0.4, 0.3, M.beige, 0.05, 0.73, 0.04, { b: 0.05 });   // the tube's back
    for (const s of [-1, 1]) box(0.012, 0.3, 0.012, M.steel, 0.05 + s * 0.08, 1.12, 0.2, { b: 0.003, rz: s * 0.5 });   // rabbit ears
  });
  const screenMat = lookMaterial({ kind: 'emitter', color: P.coldFill.hex });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.38), screenMat); screen.name = 'living:tv-screen';
  screen.position.set(L.living.x0 + T / 2 + 0.475, 0.74, L.tvZ - 0.05); screen.rotation.y = Math.PI / 2; g.add(screen);
  const tvLight = new THREE.PointLight(P.coldFill.hex, 2, 3.4, 2); tvLight.name = 'living:tv'; tvLight.position.set(L.living.x0 + 0.9, 0.85, L.tvZ - 0.05); g.add(tvLight);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.4), picture('rug')); rug.rotation.set(-Math.PI / 2, 0, Math.PI / 2 + 0.04); rug.position.set(3.7, 0.004, L.tvZ); rug.receiveShadow = true; g.add(rug);
  // The kitchenette on the east wall (local +z turned to -x; local x runs along the wall, south to north).
  const kx = L.bounds.x1 - T / 2;
  const kitchen = piece('kitchen:counter', kx, L.kitchenZ, -Math.PI / 2, (box) => {
    const x0 = -0.66, x1 = 1.45, cx = (x0 + x1) / 2, len = x1 - x0;
    box(len, 0.84, 0.58, M.beige, cx, 0.44, 0.31, { b: 0.01 });
    box(len, 0.08, 0.5, M.rubber, cx, 0.04, 0.27, { b: 0.004 });   // the toe kick
    box(len + 0.04, 0.04, 0.63, M.trimM, cx, 0.88, 0.32, { b: 0.008 });   // the counter top
    for (let x = x0 + 0.26; x < x1; x += 0.52) box(0.008, 0.7, 0.01, M.walnut, x, 0.45, 0.605, { b: 0.002 });   // door seams
    for (let x = x0 + 0.13; x < x1; x += 0.52) box(0.1, 0.02, 0.025, M.steel, x, 0.74, 0.615, { b: 0.004 });   // handles
    box(0.5, 0.02, 0.38, M.steel, 0.75, 0.905, 0.3, { b: 0.006 });   // the sink
    box(0.03, 0.26, 0.03, M.steel, 0.75, 1.03, 0.08, { b: 0.006 }); box(0.03, 0.03, 0.16, M.steel, 0.75, 1.15, 0.15, { b: 0.006 });   // the tap
    box(0.56, 0.03, 0.46, M.rubber, -0.25, 0.915, 0.3, { b: 0.006 });   // the two-ring hob
    for (const sx of [-0.13, 0.13]) box(0.18, 0.012, 0.18, M.steel, -0.25 + sx, 0.935, 0.3, { b: 0.004 });
    box(0.16, 0.2, 0.16, M.steel, -0.38, 1.04, 0.28, { b: 0.03 });   // the kettle
    box(0.3, 0.12, 0.22, M.lav, 1.2, 0.96, 0.25, { b: 0.01 });       // a dish rack
    box(len, 0.62, 0.34, M.beige, cx, 1.88, 0.17, { b: 0.01 });      // wall cabinets
    for (let x = x0 + 0.26; x < x1; x += 0.52) box(0.008, 0.55, 0.01, M.walnut, x, 1.88, 0.345, { b: 0.002 });
    box(len, 0.6, 0.012, M.lav, cx, 1.22, 0.008, { b: 0.002 });      // the backsplash
  });
  // The fridge: an old almond two-door, its door ajar on a cold strip of light.
  const fridge = piece('kitchen:fridge-body', kx, L.kitchenZ, -Math.PI / 2, (box) => {
    box(0.74, 1.72, 0.66, M.beige, -1.06, 0.86, 0.34, { b: 0.03 });
    box(0.72, 0.012, 0.02, M.walnut, -1.06, 1.3, 0.675, { b: 0.002 });   // between freezer and fridge
    box(0.72, 1.24, 0.05, M.beige, -1.04, 0.66, 0.72, { b: 0.02, ry: -0.16 });   // the fridge door, ajar
    box(0.03, 0.4, 0.04, M.steel, -0.72, 0.95, 0.77, { b: 0.006, ry: -0.16 });   // its handle
    box(0.1, 0.1, 0.004, M.red, -1.2, 1.5, 0.676, { b: 0.001 });   // a magnet
  });
  const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 1.2), lookMaterial({ kind: 'emitter', color: P.lavenderAppliance.hex }));
  crack.position.copy(new THREE.Vector3(-1.42, 0.66, 0.7).applyMatrix4(fridge.matrixWorld)); crack.rotation.y = -Math.PI / 2; crack.name = 'kitchen:fridge-crack'; g.add(crack);
  const fridgeLight = new THREE.PointLight(P.coldFill.hex, 1.2, 2.0, 2); fridgeLight.name = 'kitchen:fridge';
  fridgeLight.position.copy(new THREE.Vector3(-1.3, 0.8, 0.95).applyMatrix4(fridge.matrixWorld)); g.add(fridgeLight);
  // The hall's ceiling light: a frosted dome over the runner, warm.
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), lookMaterial({ kind: 'emitter', color: P.practicalWarm.hex }));
  dome.rotation.x = Math.PI; dome.position.set(2.2, H - 0.005, -4.6); dome.name = 'hall:dome'; g.add(dome);
  const hallCeil = new THREE.PointLight(P.practicalWarm.hex, 0.55, 4.5, 2); hallCeil.name = 'hall:ceiling'; hallCeil.position.set(2.2, H - 0.3, -4.6); g.add(hallCeil);

  buildTrim(g, { runs, windows: [{ x0: w0, x1: w1, sill, head, z: zw }, { x0: APARTMENT.layout.window[0], x1: APARTMENT.layout.window[1], sill: 0.9, head: 2.0, z: L.spare.z1 }] });

  room.add(g);
  const furniture = [footprintOf(couch, 'couch'), footprintOf(table, 'coffee table'), footprintOf(tv, 'TV + stand'), footprintOf(kitchen, 'kitchenette'), footprintOf(fridge, 'fridge')];
  return { group: g, bounds: { ...L.bounds }, walls, furniture, parts: { glass, screen, crack, couch, tv, kitchen, fridge, window: { x0: w0, x1: w1, sill, head, z: zw } } };
}

function linoTexture() {
  const c = document.createElement('canvas'); c.width = 16; c.height = 16;
  const x = c.getContext('2d');
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { x.fillStyle = (i + j) % 2 ? '#8a88a8' : '#b0a8c0'; x.fillRect(i * 8, j * 8, 8, 8); }
  x.fillStyle = '#5a5470'; x.fillRect(0, 0, 16, 1); x.fillRect(0, 0, 1, 16); x.fillRect(8, 0, 1, 16); x.fillRect(0, 8, 16, 1);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapNearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- #327 trim: skirting boards, window architraves, light switches and outlets ------------------------------------
// Painted softwood skirting (9 cm, 1.8 cm proud) along both faces of every floor-level wall run, a flat casing round
// each window's room face with an apron under the sill, and small switch and outlet plates where a person would
// put them: beside each opening at 1.2 m, low on the long walls, over the kitchen counter. Merged into three meshes.
export const TRIM327 = {
  skirting: { h: 0.09, d: 0.018 },
  casing: { w: 0.075, d: 0.016 },
  // [x, y, z, facing ('+x' | '-x' | '+z' | '-z'), kind]: the room face each plate sits on
  plates: [
    [2.85, 1.2, -3.7, '-z', 'switch'],     // hall side of the living-room opening
    [4.55, 1.2, -3.7, '+z', 'switch'],     // living side of it
    [1.55, 1.2, -3.7, '-z', 'switch'],     // hall side of the spare-room doorway
    [-1.8, 1.2, -4.3, '+x', 'switch'],     // by the front door
    [1.8, 0.3, -2.6, '+x', 'outlet'],      // living room, the shared wall (past the TV)
    [6.6, 0.3, 0.35, '-x', 'outlet'],      // living room, the east wall by the window
    [4.6, 0.3, -5.5, '+z', 'outlet'],      // the hall's south wall
    [6.532, 1.1, -1.95, '-x', 'outlet'],    // kitchen: on the backsplash between the hob and the sink
    [6.532, 1.1, -0.95, '-x', 'outlet'],    // kitchen: by the dish rack
  ],
};
function buildTrim(g, { runs, windows }) {
  const T = 0.12, S = TRIM327.skirting, C = TRIM327.casing;
  const paint = [], plate = [], dark = [];
  const put = (list, w, h, d, x, y, z, ry = 0, b = 0.006) => { const geo = bevelBox(w, h, d, b); geo.rotateY(ry); geo.translate(x, y, z); list.push(geo); };
  for (const r of runs) for (const side of [-1, 1]) {
    const len = r.b - r.a, off = side * (T / 2 + S.d / 2);
    if (r.axis === 'x') put(paint, len, S.h, S.d, (r.a + r.b) / 2, S.h / 2, r.at + off);
    else put(paint, S.d, S.h, len, r.at + off, S.h / 2, (r.a + r.b) / 2);
  }
  for (const w of windows) {   // the room side of the back wall is -z
    const z = w.z - T / 2 - C.d / 2, cx = (w.x0 + w.x1) / 2, W = w.x1 - w.x0;
    put(paint, C.w, w.head - w.sill + C.w, C.d, w.x0 - C.w / 2, (w.sill + w.head) / 2, z);
    put(paint, C.w, w.head - w.sill + C.w, C.d, w.x1 + C.w / 2, (w.sill + w.head) / 2, z);
    put(paint, W + 2 * C.w, C.w, C.d, cx, w.head + C.w / 2, z);
    put(paint, W + 0.1, 0.06, C.d, cx, w.sill - 0.075, z);   // the apron under the sill
  }
  const face = { '+x': [1, 0, Math.PI / 2], '-x': [-1, 0, -Math.PI / 2], '+z': [0, 1, 0], '-z': [0, -1, Math.PI] };
  for (const [x, y, z, f, kind] of TRIM327.plates) {
    const [nx, nz, ry] = face[f], wallOff = /x/.test(f) ? (x > 6.5 && x < 6.6 ? 0 : T / 2) : T / 2;
    const px = x + nx * (wallOff + 0.006), pz = z + nz * (wallOff + 0.006);
    put(plate, 0.075, 0.12, 0.012, px, y, pz, ry, 0.003);
    const fx = px + nx * 0.008, fz = pz + nz * 0.008;
    if (kind === 'switch') put(plate, 0.016, 0.03, 0.014, fx, y, fz, ry, 0.003);   // the rocker
    else for (const dy of [-0.025, 0.025]) for (const dx of [-0.009, 0.009]) put(dark, 0.004, 0.014, 0.004, fx + (nz ? dx : 0), y + dy, fz + (nx ? dx : 0), ry, 0.001);   // the slots
  }
  const mesh = (list, mat, name) => { if (!list.length) return; const m = new THREE.Mesh(mergeGeometries(list.map((x) => x.toNonIndexed ? (x.index ? x.toNonIndexed() : x) : x)), mat); m.name = name; m.castShadow = true; m.receiveShadow = true; g.add(m); };
  mesh(paint, tiled('trim', '#c8bcb0'), 'trim:skirting-casing');
  mesh(plate, lookMaterial({ color: '#c8c0b4' }), 'trim:switch-outlet-plates');
  mesh(dark, lookMaterial({ color: P.nightFloor.hex }), 'trim:outlet-slots');
}
