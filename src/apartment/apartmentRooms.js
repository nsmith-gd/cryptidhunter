// #318 The rest of the apartment: the spare room (the workroom: computer, case board) opens onto a hallway, and a
// living room with a kitchenette opens off the hallway. One frame with the spare room (spareRoom.js): x across,
// z from the back wall (the street side, z 1.1) to the front. Plan (metres, wall centre lines, walls 12 cm):
//
//        z 1.1  +-----------------+-----------------------------------+   back wall: the street (#317), a window in each room
//               | desk  spare room|  living room       win            |
//               | bed  (workroom) |  bench    couch   (gap)   kitch-  |   x 1.8: the shared wall (the TV against it)
//               |                 |  TV                       enette  |
//        z -3.7 +------+ +--------+----+      +-----------------------+   doorway x 0.5..1.4; living-room opening x 3.0..4.4
//               | door  hallway: shelf + packing table        bathroom|   #326 the hall ends at the bathroom door
//        z -5.5 +-----------------------------------------------------+
//             x -1.8              x 1.8                             x 7.6
//
//   #326 The east wall moved out 1 m (6.6 -> 7.6): the couch now stands clear of the kitchenette with a walkable
//   gap behind it; the hall's dead end is a bathroom door (it doesn't open: E says "Bathroom"; a cold strip of light
//   under it); the workroom has a single bed along its west wall beside the desk, with a side table in the corner.
//
//   HALL      the storage shelf and packing table on the south wall; coats and boots by the front door at the
//             west end (still the departure station); a ceiling light.
//   LIVING    couch, coffee table and a CRT TV against the shared wall (it flickers cold), the gear bench in the
//             corner by the window, a second window on the same 3D street, the kitchenette on the east wall:
//             fridge (shut), base and wall cabinets, a sink cut into the counter and a two-ring hob.
//
//   buildApartmentRooms(room) -> { bounds, walls (collider boxes), furniture (collider boxes), parts, put }
//   APT_LAYOUT                   the numbers above, for the gym's cameras and the stations' placement
import * as THREE from 'three';
import { pixelTexture } from '../art/pixelTex.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LOOK, lookMaterial } from '../art/look.js';
import { bevelBox } from '../l01/propArt.js';
import { APARTMENT, apartmentTextures } from './apartmentLook.js';
import { tiled, picture, repeated, mergeStatic, fitted } from './stationArt.js';
import { buildCurtain } from './windowView.js';
import { footprint, footprintOf } from './roomColliders.js';

const P = LOOK.palette;
export const APT_LAYOUT = Object.freeze({
  bounds: { x0: -1.8, x1: 7.6, z0: -5.5, z1: 1.1 },   // #326 x1 6.6 -> 7.6: the longer living room (and hall)
  spare: { x0: -1.8, x1: 1.8, z0: -3.7, z1: 1.1 },
  hall: { x0: -1.8, x1: 7.6, z0: -5.5, z1: -3.7 },
  living: { x0: 1.8, x1: 7.6, z0: -3.7, z1: 1.1 },
  spareDoorway: [0.5, 1.4],          // in the spare room's front wall (the old door at layout.doorX 0.95)
  livingOpening: [3.0, 4.4],         // a wide cased opening from the hall
  livingWindow: [4.0, 5.2],          // on the back wall, sill 0.9, head 2.0 (as the spare room's)
  frontDoorZ: -4.95,                 // the front door on the hall's west wall
  shelfX: 1.3,                       // the shelf + packing table on the hall's south wall
  benchX: 2.75,                      // the gear bench in the living room's corner by the window
  tvZ: -1.3, couchX: 4.85,
  kitchenZ: -2.2,                    // the kitchenette run's middle, on the east wall
  bathroomZ: -4.6,                   // #326 the bathroom door, centred on the hall's east end
  bed: { x0: -1.74, x1: -0.84, z0: -2.05, z1: -0.15 },   // #326 a single bed (0.9 x 1.9 m) along the workroom's west wall
  sideTable: { x: -1.55, z: 0.72 },  // #326 in the corner between the bed's wall and the desk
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
  // #325 a narrow kilim runner, its 0.75 m tile repeated along the hall so texels stay square (32 texels/m)
  const runner = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 0.75), repeated('runner', 6.0 / 0.75, 1)); runner.rotation.x = -Math.PI / 2; runner.position.set(2.7, 0.004, -4.6); runner.receiveShadow = true; g.add(runner);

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
    box(2.0, 0.36, 0.84, M.fabricDark, 0, 0.22, 0);   // (#325 base, back and arms no longer share their rear face)
    for (const sx of [-0.48, 0.48]) box(0.94, 0.14, 0.66, M.fabric, sx, 0.47, 0.07, { b: 0.04 });
    box(2.0, 0.5, 0.22, M.fabric, 0, 0.6, -0.315, { b: 0.05 });
    for (const sx of [-1, 1]) box(0.2, 0.6, 0.86, M.fabric, sx * 0.99, 0.32, 0, { b: 0.05 });
    box(0.42, 0.34, 0.12, M.red, -0.6, 0.64, -0.16, { b: 0.05, rz: 0.15 });   // a cushion
    // (#325 the flat lavender slab that read as a stray object on the seat is gone)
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
    // #325 The sink is a real basin cut into the counter: the top and the cabinet body are built round the hole
    // (S: x along the run, z out from the wall), the basin's walls and floor hang below it.
    const S = { x0: 0.52, x1: 0.98, z0: 0.14, z1: 0.5, floor: 0.7 }, sw = S.x1 - S.x0, sd = S.z1 - S.z0, sxc = (S.x0 + S.x1) / 2, szc = (S.z0 + S.z1) / 2;
    const cz0 = 0.005, cz1 = 0.635, tx0 = x0 - 0.02, tx1 = x1 + 0.02;
    // The cabinet body: full height either side, low under the basin, with the front panel carried up across it.
    box(S.x0 - 0.02 - x0, 0.84, 0.58, M.beige, (x0 + S.x0 - 0.02) / 2, 0.44, 0.31, { b: 0.01 });
    box(x1 - S.x1 - 0.02, 0.84, 0.58, M.beige, (S.x1 + 0.02 + x1) / 2, 0.44, 0.31, { b: 0.01 });
    box(sw + 0.04, 0.6, 0.58, M.beige, sxc, 0.32, 0.31, { b: 0.006 });                  // under the basin
    box(sw + 0.04, 0.24, 0.06, M.beige, sxc, 0.74, 0.57, { b: 0.006 });                 // the front panel in front of it
    box(len - 0.03, 0.08, 0.5, M.rubber, cx, 0.04, 0.27, { b: 0.004 });   // the toe kick (#325 its ends tucked inside the end panels: no z-fight)
    // The counter top in four pieces round the hole.
    box(S.x0 - tx0, 0.04, cz1 - cz0, M.trimM, (tx0 + S.x0) / 2, 0.88, (cz0 + cz1) / 2, { b: 0.006 });
    box(tx1 - S.x1, 0.04, cz1 - cz0, M.trimM, (S.x1 + tx1) / 2, 0.88, (cz0 + cz1) / 2, { b: 0.006 });
    box(sw, 0.04, S.z0 - cz0, M.trimM, sxc, 0.88, (cz0 + S.z0) / 2, { b: 0.004 });
    box(sw, 0.04, cz1 - S.z1, M.trimM, sxc, 0.88, (S.z1 + cz1) / 2, { b: 0.004 });
    // The basin: four steel walls and a floor, a drain, and a thin steel lip on the counter round the hole.
    const bh = 0.9 - S.floor, wt = 0.012;
    box(sw - 0.004, bh, wt, M.steel, sxc, S.floor + bh / 2, S.z0 + wt / 2, { b: 0.002 });   // (ends inside the side walls: no coplanar faces)
    box(sw - 0.004, bh, wt, M.steel, sxc, S.floor + bh / 2, S.z1 - wt / 2, { b: 0.002 });
    box(wt, bh, sd, M.steel, S.x0 + wt / 2, S.floor + bh / 2, szc, { b: 0.002 });
    box(wt, bh, sd, M.steel, S.x1 - wt / 2, S.floor + bh / 2, szc, { b: 0.002 });
    box(sw - 2 * wt, 0.012, sd - 2 * wt, M.steel, sxc, S.floor + 0.006, szc, { b: 0.002 });
    box(0.06, 0.008, 0.06, M.rubber, sxc, S.floor + 0.016, szc + 0.04, { b: 0.002 });   // the drain
    for (const [w, d, x, z] of [[sw + 0.04, 0.02, sxc, S.z0 - 0.01], [sw + 0.04, 0.02, sxc, S.z1 + 0.01], [0.02, sd, S.x0 - 0.01, szc], [0.02, sd, S.x1 + 0.01, szc]]) box(w, 0.006, d, M.steel, x, 0.903, z, { b: 0.002 });
    // The tap: a riser on the back strip, a gooseneck spout reaching over the basin, two cross-head valves.
    box(0.05, 0.02, 0.05, M.steel, sxc, 0.91, 0.075, { b: 0.006 });
    box(0.028, 0.26, 0.028, M.steel, sxc, 1.03, 0.075, { b: 0.006 });
    box(0.028, 0.028, 0.2, M.steel, sxc, 1.16, 0.16, { b: 0.006 });
    box(0.024, 0.06, 0.024, M.steel, sxc, 1.13, 0.255, { b: 0.006 });                  // the spout's nose, pointing down
    for (const sx of [-0.12, 0.12]) { box(0.03, 0.05, 0.03, M.steel, sxc + sx, 0.925, 0.075, { b: 0.006 }); box(0.07, 0.012, 0.012, M.steel, sxc + sx, 0.955, 0.075, { b: 0.003 }); box(0.012, 0.012, 0.07, M.steel, sxc + sx, 0.955, 0.075, { b: 0.003 }); }
    for (let x = x0 + 0.26; x < x1; x += 0.52) box(0.008, 0.7, 0.01, M.walnut, x, 0.45, 0.605, { b: 0.002 });   // door seams
    for (let x = x0 + 0.13; x < x1; x += 0.52) box(0.1, 0.02, 0.025, M.steel, x, 0.74, 0.615, { b: 0.004 });   // handles
    box(0.56, 0.03, 0.46, M.rubber, -0.25, 0.915, 0.3, { b: 0.006 });   // the two-ring hob
    for (const sx of [-0.13, 0.13]) box(0.18, 0.012, 0.18, M.steel, -0.25 + sx, 0.935, 0.3, { b: 0.004 });
    // (#327: the kettle and the dish rack are dressing327.js's now, with mugs, a cutting board and plates)
    box(len, 0.62, 0.34, M.beige, cx, 1.88, 0.17, { b: 0.01 });      // wall cabinets
    for (let x = x0 + 0.26; x < x1; x += 0.52) box(0.008, 0.55, 0.01, M.walnut, x, 1.88, 0.345, { b: 0.002 });
    box(len, 0.6, 0.012, M.lav, cx, 1.22, 0.008, { b: 0.002 });      // the backsplash
  });
  // The fridge: an old almond two-door, both doors shut (#325: static, no open state, no glow).
  const fridge = piece('kitchen:fridge-body', kx, L.kitchenZ, -Math.PI / 2, (box) => {
    box(0.74, 1.72, 0.64, M.beige, -1.06, 0.86, 0.33, { b: 0.03 });                 // the cabinet
    box(0.72, 0.4, 0.05, M.beige, -1.06, 1.5, 0.67, { b: 0.015 });                  // the freezer door, shut
    box(0.72, 1.18, 0.05, M.beige, -1.06, 0.68, 0.67, { b: 0.015 });                // the fridge door, shut
    box(0.7, 0.014, 0.02, M.walnut, -1.06, 1.295, 0.69, { b: 0.002 });              // the gap between them
    box(0.03, 0.22, 0.035, M.steel, -0.75, 1.48, 0.712, { b: 0.006 });              // the freezer handle
    box(0.03, 0.4, 0.035, M.steel, -0.75, 1.0, 0.712, { b: 0.006 });                // the fridge handle
    box(0.1, 0.1, 0.006, M.red, -1.2, 1.5, 0.698, { b: 0.001 });                    // a magnet
  });
  const crack = null;   // #325 the fridge is shut: no light strip, no cold glow
  // The hall's ceiling light: a frosted dome over the runner, warm.
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), lookMaterial({ kind: 'emitter', color: P.practicalWarm.hex }));
  dome.rotation.x = Math.PI; dome.position.set(2.2, H - 0.005, -4.6); dome.name = 'hall:dome'; g.add(dome);
  const hallCeil = new THREE.PointLight(P.practicalWarm.hex, 0.55, 4.5, 2); hallCeil.name = 'hall:ceiling'; hallCeil.position.set(2.2, H - 0.3, -4.6); g.add(hallCeil);

  // ---- #326 the bathroom door at the hall's east end: casing, a cream panel door, a lever, light under it ---------
  const bx = L.bounds.x1 - T / 2, bz = L.bathroomZ, DW = 0.76, DH = 2.03;
  const bathroom = piece('hall:bathroom-door', bx, bz, -Math.PI / 2, (box) => {   // local +z into the hall (-x)
    box(DW, DH, 0.04, fitted('door', DW, DH), 0, DH / 2 + 0.008, 0.02, { b: 0.01 });
    for (const [w, h, x, y] of [[0.08, DH + 0.06, -DW / 2 - 0.04, (DH + 0.06) / 2], [0.08, DH + 0.06, DW / 2 + 0.04, (DH + 0.06) / 2], [DW + 0.16, 0.08, 0, DH + 0.06]]) box(w, h, 0.05, M.trimM, x, y, 0.025, { b: 0.008 });
    box(0.1, 0.022, 0.03, M.steel, DW / 2 - 0.09, 1.0, 0.065, { b: 0.006 });   // the lever
    box(0.05, 0.08, 0.012, M.steel, DW / 2 - 0.07, 1.0, 0.046, { b: 0.004 });   // its rose
    box(0.012, 0.03, 0.012, M.steel, DW / 2 - 0.07, 0.93, 0.046, { b: 0.003 });  // the privacy turn's slot
  });
  const spillMat = lookMaterial({ kind: 'emitter', color: P.fluorescentWhite.hex });
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(DW - 0.04, 0.014), spillMat); spill.name = 'hall:bathroom-spill';
  spill.position.set(bx - 0.045, 0.007, bz); spill.rotation.y = -Math.PI / 2; g.add(spill);   // the gap under the door, lit from inside
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.5, DW), (() => { const m = lookMaterial({ kind: 'emitter', color: P.coldFill.hex }); m.transparent = true; m.opacity = 0.18; m.depthWrite = false; return m; })());
  glow.rotation.x = -Math.PI / 2; glow.position.set(bx - 0.3, 0.005, bz); glow.name = 'hall:bathroom-floor-glow'; g.add(glow);   // the fan of light on the floor
  const bathLight = new THREE.PointLight(P.coldFill.hex, 0.9, 2.2, 2); bathLight.name = 'hall:bathroom'; bathLight.position.set(bx - 0.15, 0.06, bz); g.add(bathLight);

  // ---- #326 the workroom's single bed and a side table beside the desk ---------------------------------------------
  const Bd = L.bed, bedW = Bd.x1 - Bd.x0, bedL = Bd.z1 - Bd.z0;
  const bed = piece('spare:bed', (Bd.x0 + Bd.x1) / 2, (Bd.z0 + Bd.z1) / 2, 0, (box) => {   // local z along the bed, +z = the head (towards the desk)
    box(bedW, 0.16, bedL, M.walnut, 0, 0.2, 0, { b: 0.015 });                         // the frame rail
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.06, 0.14, 0.06, M.walnut, sx * (bedW / 2 - 0.04), 0.07, sz * (bedL / 2 - 0.04), { b: 0.008 });
    box(bedW - 0.04, 0.16, bedL - 0.06, tiled('beige', '#e0dcd0'), 0, 0.36, 0, { b: 0.03 });   // the mattress in a pale sheet
    box(bedW + 0.02, 0.06, bedL * 0.68, M.fabric, 0, 0.46, -bedL * 0.16, { b: 0.025 });          // the quilt, folded back
    box(bedW + 0.03, 0.05, 0.22, M.fabricDark, 0, 0.47, bedL * 0.19, { b: 0.02 });   // (#325 5 mm proud of the quilt top)                 // its turned-down edge
    box(bedW - 0.24, 0.12, 0.34, M.lav, 0, 0.5, bedL / 2 - 0.24, { b: 0.05, rx: -0.15 });         // the pillow
    box(bedW, 0.78, 0.05, M.walnut, 0, 0.42, bedL / 2 - 0.02, { b: 0.015 });                       // the headboard
    box(bedW, 0.42, 0.05, M.walnut, 0, 0.24, -bedL / 2 + 0.02, { b: 0.015 });                      // the footboard
    box(0.34, 0.03, 0.26, M.red, 0.12, 0.5, -0.35, { b: 0.01, ry: 0.4 });                          // a field guide left open on the quilt
  });
  const st = L.sideTable;
  const side = piece('spare:side-table', st.x, st.z, 0, (box) => {
    box(0.38, 0.04, 0.4, M.oak, 0, 0.56, 0, { b: 0.008 });
    box(0.34, 0.16, 0.36, M.oak, 0, 0.44, 0, { b: 0.01 });     // the drawer box
    box(0.12, 0.02, 0.02, M.steel, 0, 0.44, -0.185, { b: 0.004 });   // its pull (faces the room)
    for (const sx of [-0.16, 0.16]) for (const sz of [-0.17, 0.17]) box(0.035, 0.36, 0.035, M.walnut, sx, 0.18, sz, { b: 0.005 });
    box(0.12, 0.1, 0.08, M.steel, -0.06, 0.63, 0.05, { b: 0.02 });   // an alarm clock
    box(0.07, 0.12, 0.07, M.red, 0.1, 0.64, -0.06, { b: 0.012 });    // a mug
  });
  buildTrim(g, { runs, windows: [{ x0: w0, x1: w1, sill, head, z: zw }, { x0: APARTMENT.layout.window[0], x1: APARTMENT.layout.window[1], sill: 0.9, head: 2.0, z: L.spare.z1 }], eastX: L.bounds.x1 });

  room.add(g);
  const furniture = [footprintOf(couch, 'couch'), footprintOf(table, 'coffee table'), footprintOf(tv, 'TV + stand'), footprintOf(kitchen, 'kitchenette'), footprintOf(fridge, 'fridge'),
    footprintOf(bed, 'bed'), footprintOf(side, 'side table'), { ...footprintOf(bathroom, 'bathroom door'), x1: L.bounds.x1 }];
  // #326 E at the bathroom door: a world box over the door's face (the gym adds it to the usable targets).
  const bathUse = new THREE.Box3(new THREE.Vector3(bx - 0.12, 0, bz - DW / 2), new THREE.Vector3(bx, DH, bz + DW / 2));
  return { group: g, bounds: { ...L.bounds }, walls, furniture, parts: { glass, screen, crack, couch, tv, kitchen, fridge, bed, side, bathroom, spill, bathUse, window: { x0: w0, x1: w1, sill, head, z: zw } } };
}

function linoTexture() {   // #329 painted 16 px, up-resolved 4x (1:1 at 540 rows), no mipmaps
  return pixelTexture('apt-lino', 16, 16, (x) => {
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { x.fillStyle = (i + j) % 2 ? '#8a88a8' : '#b0a8c0'; x.fillRect(i * 8, j * 8, 8, 8); }
    x.fillStyle = '#5a5470'; x.fillRect(0, 0, 16, 1); x.fillRect(0, 0, 1, 16); x.fillRect(8, 0, 1, 16); x.fillRect(0, 8, 16, 1);
  }, { detail: 4, mips: false });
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
    ['E', 0.3, 0.35, '-x', 'outlet'],      // living room, the east wall by the window (E: the east wall, from the layout)
    [4.6, 0.3, -5.5, '+z', 'outlet'],      // the hall's south wall
    ['K', 1.1, -1.95, '-x', 'outlet'],     // kitchen: on the backsplash between the hob and the sink (K: the backsplash face)
    ['K', 1.1, -0.95, '-x', 'outlet'],     // kitchen: by the dish rack
  ],
};
function buildTrim(g, { runs, windows, eastX }) {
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
  for (const [x0, y, z, f, kind] of TRIM327.plates) {
    const x = x0 === 'E' ? eastX : x0 === 'K' ? eastX - 0.068 : x0;   // the backsplash's face is 6.8 cm off the wall's centre line
    const [nx, nz, ry] = face[f], wallOff = x0 === 'K' ? 0 : T / 2;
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
