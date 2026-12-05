import * as THREE from 'three';
import { pixelTexture, pixelMaterial } from '../art/pixelTex.js';
import { cellToWorld, worldToCell, buildGrid, W, CELL, PLACES } from './tunnelLayout.js';
const GRID = buildGrid();   // #319 to keep the print line out of the water
import { tunnelMaterials } from './tunnelMaterials.js';
import { bevelBox, buildHairHank, buildFurTuft, buildNest } from './propArt.js';   // #229, #289
import { batchStatic } from '../render/batchStatic.js';   // #238

// Level 1 evidence teaching (#125): a guided clue trail from the painted junction to the pump room,
// where the creature shows itself for the first time (#163's guaranteed reveal against the wheel).
//
//   tracks     a clear print in the mud just west of the junction: look closer (E), then sketch it (E).
//              Collected: a track sketch (evidence).
//   prints     a line of foot-and-knuckle prints on the floor between every stop, all the way down.
//   scratches  claw gouges in the brick where the tunnel turns south: look closer (E). Kept in your
//              field notes (Tab); they point the way.
//   hair       coarse black hair snagged on a pipe bracket on the way down: look closer (E), then bag
//              it (E). Collected: a hair sample (evidence).
//   sighting   a tunnel worker's chalk scrawl by the PUMP RM sign: what they saw, and where. Look closer
//              (E): the pump room is just ahead.
//
// #289 Before the trail, on the main route from the stair to the heron junction, three signs teach the
// difference between the target's sign and an ordinary animal's:
//   rats       droppings and a chewed paper rat nest under the RAT BAIT plate in the stair passage: ordinary.
//   nest       a few metres on, a nest of rags and paper with shed black fur, knuckle-scuffed: the target's.
//   fur        a tuft of long black fur snagged on a floor grate by the junction, glinting in your beam: the
//              target's. Look closer (E), then bag it (E). Collected: a fur sample (evidence).
// Each of the three can be photographed as a clue: the first clue photo says which kind of sign it was.
//
// The first time you look closer at a clue, take one, or note one, the E prompt carries a short light
// line that says what that kind of interaction is for (TEACH). Pure data plus the props; main.js wires
// the interactions, and what the two collected kinds pay is in tutorialCareer.js (L01.evidence).

/** The stops, in walking order. `at`: cell; `wall`: which wall the clue is on (null: on the floor);
 *  `along`: metres along the tunnel from the cell centre (+x east or +z south). */
export const CLUES = [
  { id: 'rats', kind: 'rats', sign: 'ordinary', at: { x: 32, y: 8 }, wall: null,
    look: 'E · look closer at the droppings by the bait box',
    inspect: 'Small dark droppings, rice-sized, and a wad of shredded paper chewed into a ball under the RAT BAIT plate. Rats. An ordinary rat, not the target.',
    note: 'Ordinary: an ordinary rat, not the target. Small droppings, shredded paper.',   // #296
    photo: 'an ordinary rat sign (droppings and a chewed paper nest). Not what you\'re after' },
  { id: 'nest', kind: 'nest', sign: 'target', at: { x: 32, y: 9 }, wall: null,
    look: 'E · look closer at the heap of rags',
    inspect: 'A nest, 1.3 m across: rags and newspaper trodden into a hollow, long black hairs matted in it, the floor round it scuffed by knuckles. Nothing a rat could make. This is the target\'s. It is built back in the dark, facing the junction lamp: it watches from where the light ends.',
    note: 'The target\'s sign: its nest. Built in the dark, facing the light: it watches from where light ends.',   // #296
    photo: 'the target\'s sign (its nest)' },
  { id: 'fur', kind: 'fur', sign: 'target', at: { x: 31, y: 10 }, wall: null,
    look: 'E · look closer at the floor grate',
    inspect: 'A tuft of fur snagged on the grate bars: long, black and coarse as a broom, oily to the touch. Not a raccoon. Not a dog. The target\'s.',
    take: 'E · bag the tuft of fur (sample pouch)',
    taken: 'You work the tuft off the bars and seal it in the sample pouch.',
    note: 'The target\'s sign: fur on a grate by the heron junction. Long, black, coarse.',
    photo: 'the target\'s sign (its fur on the grate)' },
  { id: 'tracks', kind: 'track', at: { x: 30, y: 10 }, wall: null, along: -0.6,
    look: 'E · look closer at the tracks in the mud',
    inspect: 'A long, narrow footprint, five splayed toes, pressed deep in the mud. Beside it, four round dents: knuckles. It walks on its hands too. The prints lead west, and where the lamp light starts on the floor they stop, then go round it, keeping to the dark.',
    take: 'E · sketch the track (sketchbook)',
    taken: 'You set your boot beside it for scale and sketch it: 31 cm long. Track sketch in your sketchbook.',
    note: 'The target\'s sign: its prints, 31 cm, knuckles. They stop where the lamp light starts, then go round it.' },   // #296
  { id: 'scratches', kind: 'scratch', at: { x: 15, y: 10 }, wall: 'N', along: 0.4,
    look: 'E · look closer at the marks on the wall',
    inspect: 'Four deep gouges in the brick at shoulder height, brick dust still fresh beneath them. Something big swung round this corner. The prints turn south, toward the pump room.',
    note: 'Claw marks at the west corner, fresh. It turned south to the pump room.' },
  { id: 'hair', kind: 'hair', at: { x: 14, y: 16 }, wall: 'W', along: 0,
    look: 'E · look closer at the rusted bracket',
    inspect: 'Long black hairs snagged on a rusted pipe bracket, coarse as a broom and oily. Not a raccoon. Not a dog.',
    take: 'E · bag the black hairs (sample pouch)',
    taken: 'You tease the hairs off the bracket and seal them in the sample pouch.',
    note: 'Black hair on a pipe bracket, halfway down to the pump room.' },
  { id: 'sighting', kind: 'sighting', at: { x: 14, y: 21 }, wall: 'E', along: 0,
    look: 'E · read the chalk scrawl',
    inspect: 'Chalk, in a shaky hand: "SAW IT AGAIN BY THE PUMP. BLACK. RED EYES. STAY STILL, KEEP YOUR LIGHT OFF IT." The pump room is just ahead. Have your camera ready (hold right mouse).',
    note: 'A worker saw it by the pump: black, red eyes. Stay still, keep the light off it.' },
];

/** The light lines, shown under the E prompt the first time each kind of interaction comes up. */
export const TEACH = {
  inspect: 'Clues show where it went. Walk up to anything odd and look closer.',
  take: 'Some clues can be taken out as evidence. They pay when you get back up.',
  note: 'Not everything can be carried. Your field notes keep it (Tab).',
};

/** The print line: the cells it runs through, in order (straight legs). Junction -> west -> south. */
export const PRINT_PATH = [{ x: 31, y: 10 }, { x: 14, y: 10 }, { x: 14, y: 22 }];

const B4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const dith = (x, y, t, a, b) => ((B4[y & 3][x & 3] + 0.5) / 16 < t ? b : a);

/** A bare foot, 12 x 24 with alpha: long narrow sole, five splayed toe pads, wet-mud dark with a lit rim. */
function footTexture() {
  return pixelTexture('clueFoot1', 12, 24, (g, px) => {
    g.clearRect(0, 0, 12, 24);
    const IN = '#120e18', MID = '#1e1620', RIM = '#4a3a3a';
    for (let y = 6; y < 24; y++) for (let x = 0; x < 12; x++) {
      const cx = 5.5 + (y - 15) * 0.08, hw = y < 10 ? 4.2 : y < 18 ? 3.4 : 3.0 - (y - 18) * 0.25;
      const d = Math.abs(x - cx) / hw;
      if (d < 1 && y < 23) px(x, y, d > 0.75 || y === 22 ? RIM : dith(x, y, 0.4, IN, MID));
    }
    for (const [tx, ty] of [[1, 4], [3, 2], [5, 1], [7, 2], [10, 4]]) { px(tx, ty, IN); px(tx + 1, ty, MID); px(tx, ty + 1, MID); px(tx + 1, ty + 1, RIM); }
  }, { seed: 1251, alpha: true });
}
/** Knuckle dents, 12 x 6 with alpha: four round pits in a short arc. */
function knuckleTexture() {
  return pixelTexture('clueKnuckle1', 12, 6, (g, px) => {
    g.clearRect(0, 0, 12, 6);
    for (const [kx, ky] of [[1, 2], [4, 1], [7, 1], [10, 2]]) { px(kx, ky, '#120e18'); px(kx, ky + 1, '#1e1620'); px(kx - 1, ky + 1, '#4a3a3a'); px(kx, ky + 2, '#4a3a3a'); }
  }, { seed: 1252, alpha: true });
}
/** Claw gouges, 32 x 32 with alpha: four diagonal grooves, dark in the cut, fresh pale brick at the lips. */
function scratchTexture() {
  return pixelTexture('clueScratch1', 32, 32, (g, px) => {
    g.clearRect(0, 0, 32, 32);
    for (let k = 0; k < 4; k++) for (let i = 0; i < 26; i++) {
      const x = 4 + k * 6 + Math.round(i * 0.35), y = 3 + i + (k === 0 || k === 3 ? 2 : 0);
      if (y > 29 - (k === 3 ? 4 : 0)) continue;
      px(x, y, '#140c14'); px(x + 1, y, '#2a1a20'); px(x - 1, y, '#c8a888'); if (i % 3 === 0) px(x + 2, y, '#a08068');
    }
    for (let i = 0; i < 14; i++) px(6 + (i * 7) % 24, 30 + (i % 2), '#a08068');   // brick dust below
  }, { seed: 1253, alpha: true });
}
/** The chalk scrawl, 96 x 48 with alpha: four short lines in a shaky hand (birch-bark chalk). */
function chalkTexture() {
  return pixelTexture('clueChalk1', 96, 48, (g) => {
    g.clearRect(0, 0, 96, 48);
    g.fillStyle = '#e0dcd0'; g.font = 'bold 10px monospace'; g.textBaseline = 'top';
    const lines = ['SAW IT AGAIN', 'BY THE PUMP', 'BLACK. RED EYES', 'STAY STILL'];
    lines.forEach((t, i) => { g.save(); g.translate(3 + (i % 2) * 2, 2 + i * 11); g.rotate(-0.03 + i * 0.015); g.fillText(t, 0, 0); g.restore(); });
    g.fillRect(4, 45, 70, 1);   // underlined, hard
  }, { seed: 1254, alpha: true });
}

/** A wet mud patch, 32 x 20 with alpha: where the clear track was pressed (umber in shadow, a wet glint). */
function mudTexture() {
  return pixelTexture('clueMud1', 32, 20, (g, px, r) => {
    g.clearRect(0, 0, 32, 20);
    for (let y = 0; y < 20; y++) for (let x = 0; x < 32; x++) {
      const d = ((x - 15.5) / 15) ** 2 + ((y - 9.5) / 9) ** 2 + (r() - 0.5) * 0.25;
      if (d < 1) px(x, y, d < 0.5 ? dith(x, y, 0.3, '#2a1c1a', '#3a2a1a') : '#2a1c1a');
    }
    for (let i = 0; i < 6; i++) px(6 + Math.floor(r() * 20), 4 + Math.floor(r() * 12), '#6a5a5a');   // wet glints
  }, { seed: 1255, alpha: true });
}

const WALL = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] };

/**
 * Build the trail's props into `scene`. Returns { group, clues: [{ ...CLUES[i], obj, pos, takenObj }],
 * prints: Mesh[] }. Every clue obj is named `clue:<id>`.
 */
export function buildClueTrail(scene) {
  const glints = [];
  const group = new THREE.Group(); group.name = 'l01-clue-trail'; scene.add(group);
  const foot = pixelMaterial(footTexture(), { roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
  const knuckle = pixelMaterial(knuckleTexture(), { roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
  const prints = [];
  const decal = (mat, w, l, x, z, yaw, name) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mat);
    m.rotation.set(-Math.PI / 2, 0, yaw); m.position.set(x, 0.012, z); m.receiveShadow = true; m.name = name;
    group.add(m); prints.push(m); return m;
  };
  // The print line: a stride every 0.9 m, feet alternating either side of the line, a knuckle pair
  // ahead of every other step (it moves on all fours between stops).
  for (let i = 0; i < PRINT_PATH.length - 1; i++) {
    const a = cellToWorld(PRINT_PATH[i]), b = cellToWorld(PRINT_PATH[i + 1]);
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
    const yaw = Math.atan2(-ux, -uz);   // the print's toes (texture top, -z before the yaw) point along the walk
    for (let s = 0.6, k = 0; s < len; s += 0.9, k++) {
      const side = k % 2 ? 1 : -1, wob = Math.sin(k * 2.3) * 0.08;
      const x = a.x + ux * s - uz * side * 0.22 + uz * wob, z = a.z + uz * s + ux * side * 0.22;
      { const c = worldToCell(x, z); if (GRID[c.y * W + c.x] >= 2) continue; }   // #319 no prints under the flooded stretch: they stop at the water and pick up again past it
      decal(foot, 0.2, 0.4, x, z, yaw + side * 0.12, 'print:foot');
      if (k % 2 === 0) decal(knuckle, 0.22, 0.11, a.x + ux * (s + 0.45) - uz * side * 0.38, a.z + uz * (s + 0.45) + ux * side * 0.38, yaw, 'print:knuckle');
    }
  }
  const clues = CLUES.map((c) => {
    const w = cellToWorld(c.at), along = c.along ?? 0;
    let obj, pos, takenObj = null;
    if (SIGN_PROPS[c.kind]) ({ obj, pos, takenObj } = SIGN_PROPS[c.kind](w, glints));
    else if (!c.wall) {
      // The clear track: one big deep print (larger than the trail's) with its knuckle dents, at the junction end.
      const x = w.x + along, z = w.z + 0.3;
      obj = new THREE.Group();
      const mud = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.9), pixelMaterial(mudTexture(), { roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -1 }));
      mud.rotation.set(-Math.PI / 2, 0, 0.2); mud.position.set(-0.1, 0.011, 0.05);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.6), foot); m.rotation.set(-Math.PI / 2, 0, Math.PI / 2); m.position.set(0, 0.014, 0);
      const k = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.14), knuckle); k.rotation.set(-Math.PI / 2, 0, Math.PI / 2); k.position.set(-0.45, 0.014, 0.28);
      obj.add(mud, m, k); obj.position.set(x, 0, z);
      pos = new THREE.Vector3(x, 0.2, z);
    } else {
      const [nx, nz] = WALL[c.wall], half = CELL / 2 - 0.03;
      const px = w.x + nx * half + (nz ? along : 0), pz = w.z + nz * half + (nx ? along : 0);
      const yaw = Math.atan2(-nx, -nz);   // face into the tunnel
      obj = new THREE.Group(); obj.position.set(px, 0, pz); obj.rotation.y = yaw;
      if (c.kind === 'scratch') {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), pixelMaterial(scratchTexture(), { roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }));
        m.position.set(0, 1.45, 0.01); obj.add(m);
        pos = new THREE.Vector3(px - nx * 0.3, 1.45, pz - nz * 0.3);
      } else if (c.kind === 'hair') {
        // #229: the tunnel's rusted iron on a bolted bracket; the hairs are a hank in the creature's own fur ramp.
        const rust = tunnelMaterials().rust;
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 10), rust); pipe.rotation.z = Math.PI / 2; pipe.position.set(0, 1.1, 0.12);
        const bracket = new THREE.Mesh(bevelBox(0.06, 0.24, 0.16, 0.012), rust); bracket.position.set(0, 1.1, 0.07);
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 4, 10, Math.PI), rust); strap.position.set(0, 1.1, 0.12); strap.rotation.y = Math.PI / 2;
        for (const m of [pipe, bracket, strap]) { m.castShadow = true; m.receiveShadow = true; }
        obj.add(pipe, bracket, strap);
        // The hairs: a hank snagged on the bracket's edge, hanging down.
        takenObj = new THREE.Group();
        const hank = buildHairHank(); hank.position.set(0, 1.03, 0.16); takenObj.add(hank);
        obj.add(takenObj);
        pos = new THREE.Vector3(px - nx * 0.25, 1.05, pz - nz * 0.25);
      } else {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), pixelMaterial(chalkTexture(), { roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
        m.position.set(0, 1.5, 0.01); obj.add(m);
        pos = new THREE.Vector3(px - nx * 0.3, 1.5, pz - nz * 0.3);
      }
    }
    obj.name = `clue:${c.id}`; group.add(obj);
    return { ...c, obj, pos, takenObj };
  });
  // The print line never changes once laid: draw it as two instanced batches (feet, knuckles), #238.
  batchStatic(group, (o) => o.name === 'print:foot' || o.name === 'print:knuckle');
  /** #289 The fur's glint: it catches your beam when the torch is on and pointed near it. */
  const update = (dt, { eye, fwd, torchOn }) => {
    for (const g of glints) {
      const p = g.getWorldPosition(_g), dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z, d = Math.hypot(dx, dy, dz);
      const cos = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / (d || 1);
      const lit = torchOn && d < GLINT.reach && cos > Math.cos(GLINT.cone) && g.parent?.visible !== false;
      g.userData.t = (g.userData.t ?? 0) + dt;
      g.visible = lit;
      if (lit) { const tw = 0.6 + 0.4 * Math.abs(Math.sin(g.userData.t * 7.3) * Math.sin(g.userData.t * 2.1)); g.material.opacity = tw; g.scale.setScalar(0.09 + 0.05 * tw); }
    }
  };
  return { group, clues, prints, glints, update, end: cellToWorld(PLACES.pumpRoom) };
}

const _g = new THREE.Vector3();
/** #289 The fur's glint in the beam: within this distance and this angle (radians) of where the torch points. */
export const GLINT = { reach: 14, cone: 0.32 };

/** A small four-point star, white with alpha, for the glint. */
function glintTexture() {
  return pixelTexture('clueGlint1', 8, 8, (g, px) => {
    g.clearRect(0, 0, 8, 8);
    for (let i = 0; i < 8; i++) { px(i, 3, i === 3 || i === 4 ? '#ffffff' : '#c8d0e0'); px(3, i, i === 3 || i === 4 ? '#ffffff' : '#c8d0e0'); }
    px(4, 4, '#ffffff'); px(2, 2, '#a0a8b8'); px(5, 5, '#a0a8b8'); px(2, 5, '#a0a8b8'); px(5, 2, '#a0a8b8');
  }, { seed: 1289, alpha: true });
}
/** Droppings, 24 x 16 with alpha: a scatter of small dark rice-shaped pellets. */
function droppingsTexture(seed, n) {
  return pixelTexture(`clueDroppings${seed}`, 24, 16, (g, px, r) => {
    g.clearRect(0, 0, 24, 16);
    for (let i = 0; i < n; i++) { const x = 1 + Math.floor(r() * 21), y = 1 + Math.floor(r() * 14); px(x, y, '#140e0c'); px(x + 1, y, '#241a14'); }
  }, { seed, alpha: true });
}

/** #289 The main-route signs' props. Each takes the cell centre and returns { obj, pos, takenObj }. */
const SIGN_PROPS = {
  // Under the RAT BAIT plate on the stair passage's west wall (propArt dressProps): droppings and a chewed paper ball.
  rats(w) {
    const obj = new THREE.Group(), x = w.x - 1.45, z = w.z + 0.95;
    const drop = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.4), pixelMaterial(droppingsTexture(1289, 22), { roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }));
    drop.rotation.set(-Math.PI / 2, 0, 0.4); drop.position.set(0, 0.013, 0);
    const paper = new THREE.MeshStandardMaterial({ color: 0xb8b0a0, roughness: 1, flatShading: true });
    const ball = new THREE.Group();
    for (let i = 0; i < 9; i++) {   // shredded paper, chewed into a loose ball about 20 cm across
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.035), paper); m.material.side = THREE.DoubleSide;
      m.position.set(Math.sin(i * 2.4) * 0.07, 0.03 + (i % 3) * 0.025, Math.cos(i * 2.4) * 0.06); m.rotation.set(i * 0.9, i * 1.7, i * 0.4);
      ball.add(m);
    }
    ball.position.set(-0.25, 0, 0.12);
    obj.add(drop, ball); obj.position.set(x, 0, z);
    return { obj, pos: new THREE.Vector3(x, 0.25, z) };
  },
  // A few metres on, against the passage's east wall: the target's nest (smaller than its den's), shed black fur.
  nest(w) {
    const obj = new THREE.Group(), x = w.x + 1.25, z = w.z - 0.4;
    const nest = buildNest(2891); nest.scale.setScalar(0.85); obj.add(nest);
    const fur = buildFurTuft(2892); fur.position.set(0.15, 0.06, -0.1); fur.rotation.z = Math.PI / 2; obj.add(fur);
    const fur2 = buildFurTuft(2893); fur2.position.set(-0.3, 0.08, 0.2); fur2.rotation.set(0, 1.2, Math.PI / 2); fur2.scale.setScalar(0.7); obj.add(fur2);
    // Knuckle scuffs round it.
    const knuckle = pixelMaterial(knuckleTexture(), { roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const [kx, kz, yaw] of [[-0.95, 0.4, 0.3], [-0.8, -0.55, -0.6], [0.1, 0.85, 1.4]]) {
      const k = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.11), knuckle); k.rotation.set(-Math.PI / 2, 0, yaw); k.position.set(kx, 0.013, kz); obj.add(k);
    }
    obj.position.set(x, 0, z);
    return { obj, pos: new THREE.Vector3(x, 0.3, z) };
  },
  // On the floor by the heron junction: an iron floor grate over black, the tuft snagged on a bar, a glint in your beam.
  fur(w, glints) {
    const obj = new THREE.Group(), x = w.x + 0.2, z = w.z + 1.1;   // the south side: the junction locker is on the north wall
    const iron = tunnelMaterials().rust;
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ color: 0x050407 }));
    hole.rotation.x = -Math.PI / 2; hole.position.y = 0.006; obj.add(hole);
    for (let i = 0; i < 4; i++) {   // the frame
      const b = new THREE.Mesh(bevelBox(i < 2 ? 0.7 : 0.06, 0.03, i < 2 ? 0.06 : 0.7, 0.008), iron);
      b.position.set(i === 2 ? -0.32 : i === 3 ? 0.32 : 0, 0.015, i === 0 ? -0.32 : i === 1 ? 0.32 : 0); obj.add(b);
    }
    for (let i = -2; i <= 2; i++) { const b = new THREE.Mesh(bevelBox(0.035, 0.025, 0.6, 0.006), iron); b.position.set(i * 0.12, 0.016, 0); obj.add(b); }
    for (const m of obj.children) { m.receiveShadow = true; }
    const takenObj = new THREE.Group();
    const fur = buildFurTuft(); fur.rotation.x = -Math.PI / 2 + 0.25; fur.position.set(0.06, 0.05, 0.02); takenObj.add(fur);
    const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTexture(), transparent: true, depthWrite: false, opacity: 0.9 }));
    glint.name = 'glint:fur'; glint.position.set(0.1, 0.09, 0.0); glint.scale.setScalar(0.12); glint.visible = false; takenObj.add(glint);
    glints.push(glint);
    obj.add(takenObj); obj.position.set(x, 0, z);
    return { obj, pos: new THREE.Vector3(x, 0.15, z), takenObj };
  },
};
