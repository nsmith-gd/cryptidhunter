import * as THREE from 'three';
import { pixelTexture, pixelMaterial } from '../art/pixelTex.js';
import { cellToWorld, CELL, PLACES } from './tunnelLayout.js';
import { tunnelMaterials } from './tunnelMaterials.js';
import { bevelBox, buildHairHank } from './propArt.js';   // #229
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
// The first time you look closer at a clue, take one, or note one, the E prompt carries a short light
// line that says what that kind of interaction is for (TEACH). Pure data plus the props; main.js wires
// the interactions, and what the two collected kinds pay is in tutorialCareer.js (L01.evidence).

/** The stops, in walking order. `at`: cell; `wall`: which wall the clue is on (null: on the floor);
 *  `along`: metres along the tunnel from the cell centre (+x east or +z south). */
export const CLUES = [
  { id: 'tracks', kind: 'track', at: { x: 30, y: 10 }, wall: null, along: -0.6,
    look: 'E · look closer at the tracks in the mud',
    inspect: 'A long, narrow footprint, five splayed toes, pressed deep in the mud. Beside it, four round dents: knuckles. It walks on its hands too. The prints lead west.',
    take: 'E · sketch the track (sketchbook)',
    taken: 'You set your boot beside it for scale and sketch it: 31 cm long. Track sketch in your sketchbook.',
    note: 'Tracks west of the junction: 31 cm foot, knuckle prints. Heading west.' },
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
      decal(foot, 0.2, 0.4, x, z, yaw + side * 0.12, 'print:foot');
      if (k % 2 === 0) decal(knuckle, 0.22, 0.11, a.x + ux * (s + 0.45) - uz * side * 0.38, a.z + uz * (s + 0.45) + ux * side * 0.38, yaw, 'print:knuckle');
    }
  }
  const clues = CLUES.map((c) => {
    const w = cellToWorld(c.at), along = c.along ?? 0;
    let obj, pos, takenObj = null;
    if (!c.wall) {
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
  return { group, clues, prints, end: cellToWorld(PLACES.pumpRoom) };
}
