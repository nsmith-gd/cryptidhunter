// #327 A visible fixture for every light in the apartment, each lit in its own light's colour:
//   board kicker   a small cold ceiling can over the case board (the cold picture light raking down the cork)
//   hall glow      a plug-in night-light low on the hall side of the spare room's front wall (the warm wedge
//                  that reaches through the doorway onto the workroom floor comes from it)
//   floor lamp     a drum-shade floor lamp in the living room's corner by the window, behind the couch: the
//                  room's warm practical (a pool on the floor and the couch arm, the shade glowing)
//   under-cabinet  a warm strip under the kitchenette's wall cabinets: a hard pool on the counter only
// The desk lamp, the clamp lamp, the pack lantern, the hall dome, the TV, the fridge's ajar door and the CRT
// already show their source. Lights are added to the room by name; roomLights.js drives their intensities.
//
//   buildFixtures(room, { layout, height }) -> { lights: { name: THREE.Light } }
import * as THREE from 'three';
import { LOOK, lookMaterial } from '../art/look.js';
import { bevelBox } from '../l01/propArt.js';
import { fadingBandedVolume } from '../art/bandedLights.js';
import { tiled } from './stationArt.js';

const P = LOOK.palette;
export const FIXTURES327 = {
  kicker: { color: P.coldFill.hex },
  nightLight: { at: [0.3, 0.3], color: P.sodiumMid.hex },          // x along the spare room's front wall, height
  floorLamp: { fromEast: 0.55, z: 0.55, h: 1.52, color: P.practicalWarm.hex },   // 55 cm off the east wall, by the window
  strip: { color: P.practicalWarm.hex },
};

export function buildFixtures(room, { layout: L, height: H, deskX }) {
  const g = new THREE.Group(); g.name = 'fixtures327';
  const metal = lookMaterial({ kind: 'metal', color: '#4c4c68' });
  const brass = tiled('brass');
  const mesh = (geo, mat, x, y, z, name) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = false; m.receiveShadow = true; if (name) m.name = name; g.add(m); return m; };
  const lights = {};

  // ---- the board kicker's ceiling can: a short faceted can on a round canopy, its cold lens facing down ------------
  {
    const x = deskX, z = L.spare.z1 - 0.32, c = FIXTURES327.kicker.color;
    mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.015, 10), metal, x, H - 0.008, z);                  // canopy
    const can = mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.11, 10), metal, x, H - 0.07, z + 0.02);   // the can, tipped to the board
    can.rotation.x = 0.35;
    const lens = mesh(new THREE.CircleGeometry(0.038, 10), lookMaterial({ kind: 'emitter', color: c }), x, H - 0.128, z + 0.04, 'fixture:kicker-lens');
    lens.rotation.x = Math.PI / 2 + 0.35;
  }

  // ---- the night-light: a small plug-in shell on a wall outlet, its frosted face warm -------------------------------
  {
    const [x, y] = FIXTURES327.nightLight.at, z = L.spare.z0 - 0.06, c = FIXTURES327.nightLight.color;
    mesh(bevelBox(0.075, 0.12, 0.012, 0.003), lookMaterial({ color: '#c8c0b4' }), x, y, z - 0.006);     // the outlet plate
    mesh(bevelBox(0.06, 0.07, 0.03, 0.008), lookMaterial({ color: '#b0a8a0' }), x, y + 0.01, z - 0.026); // its plug-in shell
    mesh(bevelBox(0.05, 0.045, 0.006, 0.002), lookMaterial({ kind: 'emitter', color: c }), x, y + 0.015, z - 0.043, 'fixture:night-light');
    const l = new THREE.PointLight(c, 0.7, 0.9, 2); l.name = 'door:hall'; l.position.set(x, y + 0.02, z - 0.12); g.add(l);   // replaces the old glow at the doorway's foot
    lights.nightLight = l;
  }

  // ---- the floor lamp: weighted base, a thin pole, a fabric drum shade lit from inside -----------------------------
  {
    const x = L.bounds.x1 - FIXTURES327.floorLamp.fromEast, z = FIXTURES327.floorLamp.z, top = FIXTURES327.floorLamp.h, c = FIXTURES327.floorLamp.color;
    mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.035, 10), metal, x, 0.018, z);
    mesh(new THREE.CylinderGeometry(0.012, 0.012, top - 0.05, 8), brass, x, (top - 0.05) / 2 + 0.03, z);
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8), brass, x, 0.9, z);                            // the switch collar
    const shadeMat = lookMaterial({ kind: 'emitter', color: P.sodiumMid.hex }); shadeMat.side = THREE.DoubleSide;
    mesh(new THREE.CylinderGeometry(0.19, 0.23, 0.3, 10, 1, true), shadeMat, x, top + 0.1, z, 'fixture:floor-lamp-shade');
    mesh(new THREE.CircleGeometry(0.19, 10).rotateX(Math.PI / 2), lookMaterial({ kind: 'emitter', color: P.warmHot.hex }), x, top + 0.02, z, 'fixture:floor-lamp-diffuser');   // seen from below: the hot disc
    // The light: a downward spot for the pool (hard shadows off the couch arm) and a short glow round the shade.
    const s = new THREE.SpotLight(c, 1, 3.2, THREE.MathUtils.degToRad(48), 0.25, 2); s.name = 'living:floor-lamp';
    s.position.set(x, top, z); s.target.position.set(x - 0.6, 0, z - 0.6); s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.camera.near = 0.1;
    g.add(s, s.target); lights.floorLamp = s;
    const glow = new THREE.PointLight(c, 1, 1.4, 2); glow.name = 'living:floor-lamp-glow'; glow.position.set(x, top + 0.25, z); g.add(glow); lights.floorLampGlow = glow;
    const cone = fadingBandedVolume({ color: P.sodiumMid.hex, colorEnd: P.sodiumDark.hex, opacity: 0.05, length: 0.75, radiusTop: 0.2, radiusBottom: 0.46, sides: 10 }, 4);
    cone.position.set(x, top - 0.02, z); cone.name = 'fixture:floor-lamp-cone'; g.add(cone);
  }

  // ---- the under-cabinet strip: a slim housing at the wall cabinets' front edge, the diffuser warm ------------------
  {
    const x = L.bounds.x1 - 0.06 - 0.3, z0 = L.kitchenZ - 0.62, z1 = L.kitchenZ + 1.4, y = 1.555, c = FIXTURES327.strip.color;
    const len = z1 - z0, zc = (z0 + z1) / 2;
    mesh(bevelBox(0.04, 0.022, len, 0.004), metal, x, y, zc);
    mesh(new THREE.PlaneGeometry(0.026, len - 0.04).rotateX(Math.PI / 2), lookMaterial({ kind: 'emitter', color: c }), x, y - 0.012, zc, 'fixture:under-cabinet');
    const s = new THREE.SpotLight(c, 1, 1.3, THREE.MathUtils.degToRad(70), 0.15, 2); s.name = 'kitchen:under-cabinet';
    s.position.set(x, y - 0.03, zc); s.target.position.set(x + 0.02, 0.9, zc); g.add(s, s.target); lights.strip = s;
    const s2 = new THREE.PointLight(c, 1, 0.9, 2); s2.name = 'kitchen:under-cabinet-fill'; s2.position.set(x + 0.08, 1.2, zc - 0.5); g.add(s2); lights.stripFill = s2;
  }
  room.add(g);
  return { group: g, lights };
}
