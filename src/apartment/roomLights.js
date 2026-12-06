// #311 The spare room's light rig, lit like the Diner, Subway and Laundry wallpapers: tight warm practical pools
// (the post bands each into two or three hard steps), cold fill everywhere else so nothing falls to the floor colour,
// and one cold kicker that picks the case board off the wall. Shared by the gym (gyms/apartment.html, live controls)
// and the home screen's room backdrop, which both start on the 'night' preset.
//
//   setupRoomLighting(room, { hemi, preset }) -> controller
//     controller.lights       { key: { label, kind: 'warm'|'cold', objects: [THREE.Light...] } }
//     controller.state        { preset, balance, window, lights: { key: { i, c } } }   (what the gym's panel edits)
//     controller.preset(name) loads ROOM_PRESETS[name] into state and applies it
//     controller.apply()      pushes state to the lights (call after editing state)
//   ROOM_PRESETS              night (the default), late night, dawn
//
// Balance (-1 cold .. +1 warm) scales the two families against each other, so a director can tip the whole room
// warmer or colder without touching each light.
import * as THREE from 'three';
import { LOOK } from '../art/look.js';
import { APARTMENT } from './apartmentLook.js';
import { hazeVolume } from '../art/bandedLights.js';

const P = LOOK.palette;

// Each light: intensity (i) and colour (c). Colours are palette hexes so the post lands them on the palette.
export const ROOM_PRESETS = Object.freeze({
  night: {
    label: 'night', window: 'night', balance: 0,
    lights: {
      lamp: { i: 11, c: P.practicalWarm.hex },      // red anglepoise on the desk: the key, a tight pool on the desk top
      bench: { i: 3.5, c: P.practicalWarm.hex },    // the pegboard clamp lamp: a tight pool on the bench
      lantern: { i: 0.8, c: P.sodiumMid.hex },      // battery lantern on the packing table: a small glow, not a wall wash
      crt: { i: 2.2, c: P.coldFill.hex },           // the monitor: cold on the keyboard, the desk and the wall round it
      street: { i: 16, c: P.sodiumMid.hex },        // sodium through the window
      hall: { i: 2.4, c: P.sodiumMid.hex },         // the hall light under the door
      window: { i: 1.5, c: P.moonShaft.hex },       // cold sky fill through the glass, reaching the door half
      rim: { i: 2, c: P.coldFill.hex },             // cold kicker grazing the case board from the window side
      ambient: { i: 1.0, c: LOOK.light.hemisphere.sky },
      hallCeil: { i: 0.55, c: P.practicalWarm.hex }, // #318 the hall's ceiling dome (close walls: keep it low)
      fridge: { i: 1.6, c: P.coldFill.hex },        // #318 the fridge door left ajar
      tv: { i: 2.2, c: P.coldFill.hex },            // #318 the TV, flickering (tick)
      floorLamp: { i: 4.5, c: P.practicalWarm.hex },  // #327 the living room's floor lamp by the window: its warm pool
      strip: { i: 3, c: P.practicalWarm.hex },      // #327 under the kitchen's wall cabinets: a pool on the counter
    },
  },
  'late night': {
    label: 'late night', window: 'night', balance: -0.25,
    lights: {
      lamp: { i: 0, c: P.practicalWarm.hex },       // the desk lamp is off: the screen is the only thing awake
      bench: { i: 3, c: P.sodiumMid.hex },
      lantern: { i: 0.5, c: P.sodiumDark.hex },
      crt: { i: 3.4, c: P.coldFill.hex },
      street: { i: 14, c: P.sodiumMid.hex },
      hall: { i: 0, c: P.sodiumMid.hex },            // the house is asleep
      window: { i: 1.5, c: P.moonShaft.hex },
      rim: { i: 2.5, c: P.moonShaft.hex },
      ambient: { i: 1.0, c: LOOK.light.hemisphere.sky },
      hallCeil: { i: 0, c: P.practicalWarm.hex },   // off: the TV and the fridge are all that's awake
      fridge: { i: 1.4, c: P.coldFill.hex },
      tv: { i: 3.0, c: P.coldFill.hex },
      floorLamp: { i: 0, c: P.practicalWarm.hex },  // #327 off: gone to bed
      strip: { i: 1.5, c: P.sodiumMid.hex },        // #327 left on over the counter
    },
  },
  dawn: {
    label: 'dawn', window: 'dusk', balance: -0.1,
    lights: {
      lamp: { i: 6, c: P.sodiumMid.hex },           // left on all night, losing to the sky
      bench: { i: 0, c: P.practicalWarm.hex },
      lantern: { i: 0, c: P.sodiumMid.hex },
      crt: { i: 1.2, c: P.coldFill.hex },
      street: { i: 4, c: P.sodiumDark.hex },        // the sodium is going out
      hall: { i: 1.2, c: P.sodiumMid.hex },
      window: { i: 1.2, c: P.lavenderAppliance.hex },
      rim: { i: 3, c: P.duskEmber.hex },            // first light catches the board from the window
      ambient: { i: 0.85, c: '#8a6aa0' },
      hallCeil: { i: 0.35, c: P.sodiumMid.hex },
      fridge: { i: 0.8, c: P.coldFill.hex },
      tv: { i: 0, c: P.coldFill.hex },               // finally switched off
      floorLamp: { i: 2.5, c: P.sodiumMid.hex },    // #327 left on all night
      strip: { i: 0, c: P.practicalWarm.hex },
    },
  },
});

const LABELS = {
  lamp: ['Desk lamp', 'warm'], bench: ['Pegboard lamp', 'warm'], lantern: ['Pack lantern', 'warm'], crt: ['CRT glow', 'cold'],
  street: ['Streetlight', 'warm'], hall: ['Hall (under door)', 'warm'], window: ['Window fill', 'cold'], rim: ['Board kicker', 'cold'],
  ambient: ['Ambient', 'cold'],
  hallCeil: ['Hall ceiling', 'warm'], fridge: ['Fridge glow', 'cold'], tv: ['TV flicker', 'cold'],   // #318
  floorLamp: ['Living floor lamp', 'warm'], strip: ['Kitchen strip', 'warm'],   // #327
};

// #327 The glowing parts of each fixture (fixtures327.js), shown only while their light is on.
const GLOWS = { floorLamp: ['fixture:floor-lamp-shade', 'fixture:floor-lamp-diffuser', 'fixture:floor-lamp-cone'], strip: ['fixture:under-cabinet'], hall: ['fixture:night-light'], rim: ['fixture:kicker-lens'] };
const byName = (room, name) => { let o = null; room.traverse((c) => { if (!o && c.name === name) o = c; }); return o; };
const spot = (color, distance, angleDeg, penumbra) => new THREE.SpotLight(color, 1, distance, THREE.MathUtils.degToRad(angleDeg), penumbra, 2);

export function setupRoomLighting(room, { hemi = null, preset = 'night' } = {}) {
  const L = room.userData.lights, B = room.userData.bounds, w = room.userData.parts.window;
  // ---- reshape the practicals into tight pools ------------------------------------------------------------------
  const lamp = L.lamp;
  lamp.angle = THREE.MathUtils.degToRad(24); lamp.penumbra = 0.12; lamp.distance = 1.35;   // was 40 deg / 2.6 m: a pool, not a room wash
  const spill = L.spill; spill.distance = 0.8;                                                // the shade's bounce: a halo on the wall behind it only
  const bench = byName(room, 'bench:lamp');
  if (bench) { bench.angle = 0.42; bench.penumbra = 0.12; bench.distance = 1.3; }
  const lantern = byName(room, 'pack:lantern');
  if (lantern) lantern.distance = 0.55;
  // ---- the CRT: a soft cold square on the keys and the chair, and a short halo on the wall round the set ----------
  const glow = byName(room, 'desk:crt-glow');
  const crtSpot = spot(P.coldFill.hex, 1.6, 55, 0.3); crtSpot.name = 'desk:crt-spot';
  if (glow) {
    glow.distance = 0.75;
    const at = glow.getWorldPosition(new THREE.Vector3());
    crtSpot.position.copy(at).add(new THREE.Vector3(0, 0.02, -0.12));
    crtSpot.target.position.copy(at).add(new THREE.Vector3(0.1, -0.55, -0.8));
    room.add(crtSpot, crtSpot.target);
  }
  // ---- the hall light: a wedge on the floor from under the door ---------------------------------------------------
  const hallPt = byName(room, 'door:hall');
  const hallSpot = spot(P.sodiumMid.hex, 1.3, 50, 0.2); hallSpot.name = 'door:hall-spot';
  if (hallPt) {
    hallPt.distance = 0.55;   // #327 the night-light's own small glow on the wall round it
    hallSpot.position.set(APARTMENT.layout.doorX, 0.04, B.z0 - 0.02);   // #327 the night-light's spill, through the doorway
    hallSpot.target.position.set(APARTMENT.layout.doorX, 0, B.z0 + 0.9);
    room.add(hallSpot, hallSpot.target);
  }
  // ---- cold window fill: one even directional wash from the glass towards the door (no falloff, so no rings) ------
  const fill = new THREE.DirectionalLight(P.moonShaft.hex, 0.5); fill.name = 'window:fill';
  fill.position.set((w.x0 + w.x1) / 2, w.head + 0.6, w.z + 1.5); fill.target.position.set(0, 0.4, B.z0);
  room.add(fill, fill.target);
  // ---- the kicker: a cold picture light raking down the case board from the ceiling, so the frame's top edge, the
  // pins and the notes catch it and throw short shadows down the cork -----------------------------------------------
  const rim = spot(P.coldFill.hex, 1.7, 24, 0.1); rim.name = 'board:kicker';
  rim.position.set(APARTMENT.layout.deskX, APARTMENT.room.height - 0.06, w.z - 0.32);
  rim.target.position.set(APARTMENT.layout.deskX, 1.35, w.z - 0.02);
  room.add(rim, rim.target);
  // ---- #327 the living room gets the office's treatment: the same sodium streetlight through its window (a spot from
  // the pole and its hard-edged shaft in the room's air), the same cold sky fill on the window wall, and its warm
  // practicals (the floor lamp, the kitchen strip) reshaped into tight pools against that cold --------------------------
  const lw = room.userData.apartmentParts?.window;
  let livingStreet = null, livingSky = null;
  if (lw) {
    const S = APARTMENT.street, cx = (lw.x0 + lw.x1) / 2;
    livingStreet = new THREE.SpotLight(S.color, 1, S.distance, THREE.MathUtils.degToRad(S.angleDeg), 0.1, 2); livingStreet.name = 'living:street';
    livingStreet.position.set(cx + 0.05, 6.2, lw.z + 2.2); livingStreet.target.position.set(cx - 0.05, 0, lw.z - 1.0);
    livingStreet.castShadow = true; livingStreet.shadow.mapSize.set(1024, 1024); livingStreet.shadow.camera.near = 0.5; livingStreet.shadow.camera.far = 10;
    room.add(livingStreet, livingStreet.target);
    const dir = new THREE.Vector3().subVectors(livingStreet.target.position, livingStreet.position).normalize();
    const shaft = hazeVolume({ color: P.sodiumMid.hex, alpha: 0.14, length: 1.7, radiusTop: 0.5, radiusBottom: 0.56, sides: 4, exposure: LOOK.render.exposure }, 4);
    shaft.position.set(cx, (lw.sill + lw.head) / 2, lw.z - 0.02); shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir); shaft.rotateY(Math.PI / 4);
    shaft.name = 'living:street-shaft'; room.add(shaft);
    livingSky = new THREE.PointLight(APARTMENT.skyFill.color, 1, APARTMENT.skyFill.distance, 2); livingSky.name = 'living:sky';
    livingSky.position.set(cx, 1.5, lw.z - 0.35); room.add(livingSky);
  }
  const floorLamp = byName(room, 'living:floor-lamp'), floorGlow = byName(room, 'living:floor-lamp-glow');
  if (floorLamp) { floorLamp.angle = THREE.MathUtils.degToRad(40); floorLamp.penumbra = 0.12; floorLamp.distance = 2.4; }   // a pool by the couch, not a room wash
  if (floorGlow) floorGlow.distance = 0.9;                                                                                     // the shade's halo on the corner walls only
  const strip = byName(room, 'kitchen:under-cabinet');
  if (strip) { strip.penumbra = 0.1; strip.distance = 1.1; }

  const lights = {};
  const def = (key, objects) => { const [label, kind] = LABELS[key]; lights[key] = { label, kind, objects: objects.filter(Boolean) }; };
  def('lamp', [lamp, spill]); def('bench', [bench]); def('lantern', [lantern]); def('crt', [crtSpot, glow]);
  def('street', [L.street, livingStreet]); def('hall', [hallSpot, hallPt]); def('window', [fill, L.sky, livingSky]); def('rim', [rim]); def('ambient', [hemi]);
  def('hallCeil', [byName(room, 'hall:ceiling')]); def('fridge', [byName(room, 'kitchen:fridge')]); def('tv', [byName(room, 'living:tv')]);   // #318
  def('floorLamp', [byName(room, 'living:floor-lamp'), byName(room, 'living:floor-lamp-glow')]); def('strip', [byName(room, 'kitchen:under-cabinet'), byName(room, 'kitchen:under-cabinet-fill')]);   // #327
  const tvScreen = byName(room, 'living:tv-screen'), tvScreenOn = tvScreen?.material.color.clone();
  // Secondary lights follow their family's slider at a fixed share.
  const share = new Map([[spill, 0.06], [glow, 0.35], [hallPt, 0.12], [L.sky, 0.4], [hemi, 1],
    [byName(room, 'living:floor-lamp-glow'), 0.12], [livingSky, 0.4], [byName(room, 'kitchen:under-cabinet-fill'), 0.15]]);   // #327

  const glows = new Map(Object.values(GLOWS).flat().map((n) => [n, byName(room, n)]));   // #327
  const state = { preset, balance: 0, window: 'night', lights: {} };
  const ctl = {
    lights, state, presets: ROOM_PRESETS,
    preset(name) {
      const p = ROOM_PRESETS[name]; if (!p) return ctl;
      state.preset = name; state.balance = p.balance; state.window = p.window;
      for (const [k, v] of Object.entries(p.lights)) state.lights[k] = { ...v };
      return ctl.apply();
    },
    apply() {
      const b = THREE.MathUtils.clamp(state.balance, -1, 1);
      const fam = { warm: 1 + 0.75 * b, cold: 1 - 0.75 * b };
      for (const [k, { kind, objects }] of Object.entries(lights)) {
        const s = state.lights[k]; if (!s) continue;
        for (const o of objects) {
          const i = s.i * fam[kind] * (share.get(o) ?? 1);
          if (o === hemi) { o.color.set(s.c); o.intensity = i; continue; }
          o.color.set(s.c); o.intensity = i;   // stays visible at 0: toggling would change the light count and recompile every shader
        }
      }
      if (room.userData.parts.cone) room.userData.parts.cone.visible = state.lights.lamp?.i > 0.05;
      for (const [k, names] of Object.entries(GLOWS)) for (const n of names) { const m = glows.get(n); if (m) m.visible = (state.lights[k]?.i ?? 0) > 0.05; }   // #327 a fixture is lit only while its light is
      return ctl;
    },
    /** #318 The TV's flicker: a cold light and its screen stepping between brightnesses a few times a second. */
    tick(t) {
      const tvl = lights.tv?.objects[0]; if (!tvl) return;
      const base = (state.lights.tv?.i ?? 0) * (1 - 0.75 * THREE.MathUtils.clamp(state.balance, -1, 1));
      const s = Math.sin(Math.floor(t * 5) * 12.9898) * 43758.5453, n = s - Math.floor(s);
      tvl.intensity = base * (0.45 + 0.55 * n);
      if (tvScreen) { tvScreen.visible = base > 0.05; tvScreen.material.color.copy(tvScreenOn).multiplyScalar(0.6 + 0.4 * n); }
    },
  };
  return ctl.preset(preset);
}
