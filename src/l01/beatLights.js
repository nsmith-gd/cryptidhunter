import * as THREE from 'three';
import { GUARANTEE } from './tunnelMonster.js';   // #288 the grate's streetlight strength is tuned with the guaranteed windows
import { PLACES, FLOOD, cellToWorld, CEILING } from './tunnelLayout.js';
import { buildWorkLamp } from './propArt.js';   // #229 the caged lamp model
import { preExposure } from '../art/bandedLights.js';

// L01 beat lighting (#165): one strong, motivated light source per story beat, judged against the
// reference shots in docs/art/l01-reference-shots/. The scene's lights use physical units (the torch is
// ~46); the beat lights from the first greybox were at 3–9 and read as black in every reference frame.
// Each beat gets one key light that leads the eye, and the fog is lifted off pure black to a cold haze
// so tunnel depth reads as murk rather than void.
//
//   descent        amber street light spilling down the entrance stair (only while the stair is open)
//   heron mural    a dying caged service bulb over the mural (the first signs)
//   the flood      a caged lamp at the water's edge in the passage to the pump room (#319): it reads as water first
//   the cold       a cold blue shaft from a storm drain in the culvert roof, onto the black water
//   pump room      a work lamp on the wall behind the great wheel: whatever stands before it is a silhouette
//   grate          the amber streetlight through the iron grate, strong enough to light the floor beneath
//   exit           cold blue night air down the ladder shaft from the street hatch

export const BEAT_FOG = { color: 0x1a1f28, near: 2, far: 34 };

export function addBeatLights(scene, map) {
  const root = new THREE.Group(); root.name = 'l01:beat-lights';
  scene.add(root);
  const find = (name) => scene.getObjectByName(name);
  const W = (c) => cellToWorld(c);
  const bulb = (color, size = 0.12) => new THREE.Mesh(new THREE.SphereGeometry(size, 6, 4), new THREE.MeshBasicMaterial({ color }));
  const lights = {};

  // Fog: a cold haze, not a void.
  if (scene.fog) { scene.fog.color.set(BEAT_FOG.color); scene.fog.near = BEAT_FOG.near; scene.fog.far = BEAT_FOG.far; }
  if (scene.background?.isColor) scene.background.set(BEAT_FOG.color);

  // Descent: the street light down the stair (the stair's own light, made strong and amber).
  const day = map.props.entrance?.daylight;
  if (day) {
    day.color.set(0xffc27a); day.distance = 16; day.decay = 1.3;
    day.userData.open = 38;                           // the collapse turns it off (map.collapse sets 0)
    if (day.intensity > 0) day.intensity = day.userData.open;
    lights.descent = day;
  }

  // Heron mural: a caged service bulb over the painting.
  const mural = find('landmark:mural');
  if (mural) {
    const p = mural.getWorldPosition(new THREE.Vector3()), n = new THREE.Vector3(0, 0, 1).applyQuaternion(mural.getWorldQuaternion(new THREE.Quaternion()));
    const l = new THREE.PointLight(0xffc887, 26, 9, 1.6);
    l.position.copy(p).addScaledVector(n, 0.9); l.position.y = CEILING - 0.35;
    const b = bulb(0xfff0c0, 0.05);   // #229: inside its cage; #236: a small hot core (6-10 render px), not a blown disc
    b.position.copy(l.position);
    const cage = buildWorkLamp({ conduit: 0.12, reach: 0.88 }); cage.position.copy(l.position); cage.rotation.y = Math.atan2(n.x, n.z);   // #229: its cage and bracket
    root.add(l, b, cage); lights.mural = l;
  }

  // #319 The flood: a caged work lamp on the west wall at the water's edge, hung just before the first wet cell, so its
  // sodium ellipse lands on the water and the dark surface reads as water before you step in.
  {
    const e = W(FLOOD.edge), f = W(FLOOD.first), dz = Math.sign(f.z - e.z);
    const l = new THREE.PointLight(0xffc887, 24, 9, 1.6); l.name = 'flood:lamp';
    l.position.set(e.x - 1.15, CEILING - 0.75, e.z + dz * 2.2);   // just over the waterline
    const b = bulb(0xfff0c0, 0.05); b.position.copy(l.position);
    const cage = buildWorkLamp({ conduit: 0.3, reach: 0.7 }); cage.position.copy(l.position); cage.rotation.y = Math.PI / 2;   // bracket on the west wall
    root.add(l, b, cage); lights.flood = l;
  }

  // The cold: a storm-drain shaft in the culvert roof over the deep stretch.
  {
    const c = W({ x: 23, y: 36 });
    const l = new THREE.SpotLight(0x9cb8e0, 160, 14, 0.55, 0.5, 1.3);
    l.position.set(c.x, CEILING - 0.05, c.z); l.target.position.set(c.x - 1, 0, c.z);
    const drain = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x3a4a66 }));
    drain.rotation.x = Math.PI / 2; drain.position.set(c.x, CEILING - 0.02, c.z); drain.name = 'culvert:storm-drain';
    // A faint shaft of cold air-light under the drain (additive, like the grate's), so it reads at a glance.
    const shaft = new THREE.Mesh(new THREE.ConeGeometry(0.9, CEILING, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x9cb8e0, transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    shaft.position.set(c.x, CEILING / 2, c.z); shaft.name = 'culvert:drain-shaft';
    root.add(l, l.target, drain, shaft); lights.cold = l;
  }

  // Pump room: a work lamp on the wall behind the wheel (it backlights the wheel and anything before it).
  const wheel = find('landmark:pump-wheel');
  if (wheel) {
    const p = wheel.getWorldPosition(new THREE.Vector3()), room = W(PLACES.pumpRoom);
    const toWall = new THREE.Vector3(p.x - room.x, 0, p.z - room.z).normalize();   // from the room's middle out to the wheel's wall
    const l = new THREE.PointLight(0xffa24a, 48, 10, 1.5);
    l.position.copy(p).addScaledVector(toWall, 0.35); l.position.y = 2.2;
    const b = bulb(0xffd890, 0.075); b.position.copy(l.position);
    const cage = buildWorkLamp({ conduit: CEILING - l.position.y - 0.15, reach: 0 }); cage.position.copy(l.position);   // #229: bracket, shade and wire cage
    cage.rotation.y = Math.atan2(-toWall.x, -toWall.z);   // its bracket on the wall behind (local -z points at the wall)
    root.add(l, b, cage); lights.pump = l;
    // #290 The reveal reads before your torch gets there: a cold rim light tucked in behind the wheel, close to the
    // wall, lights the brick behind it in a hard banded ellipse (#5a5ab0 -> #8090d0, the bible's cold fill), and
    // catches only the back edges of whatever stands in front. From the doorway at 8-10 m, torch off, the creature's
    // hunched back, long arms and head stand black against it. It lights nothing on the doorway side.
    const rim = new THREE.PointLight(0x8090d0, 26, 3.2, 2);
    rim.position.copy(p).addScaledVector(toWall, 0.22); rim.position.y = 1.45; rim.name = 'pump:rim';
    const wash = new THREE.Group(); wash.name = 'pump:rim-wash';
    const RINGS = [[0.7, '#8090d0', 0.62], [1.25, '#6a70c0', 0.5], [1.75, '#5a5ab0', 0.4], [2.2, '#2a1a6a', 0.45]];
    let inner = 0;
    for (const [rad, hex, a] of RINGS) {
      const n = parseInt(hex.slice(1), 16), c = '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * a).toString(16).padStart(2, '0')).join('');
      const geo = inner ? new THREE.RingGeometry(inner, rad, 14, 1) : new THREE.CircleGeometry(rad, 14);
      wash.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: preExposure(c), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false })));
      inner = rad;
    }
    wash.scale.set(0.9, 0.62, 1);   // an ellipse, wider than tall, centred on the hub
    wash.position.copy(p).addScaledVector(toWall, 0.33); wash.position.y = 1.35;
    wash.lookAt(wash.position.x - toWall.x, wash.position.y, wash.position.z - toWall.z);
    root.add(rim, wash); lights.pumpRim = rim;
  }

  // Grate: the streetlight shaft, strong enough to make a lit stage on the floor.
  const spots = []; scene.traverse((o) => { if (o.isSpotLight) spots.push(o); });
  const grateLamp = spots.find((o) => o.color.getHex() === 0xffb066);
  if (grateLamp) { grateLamp.intensity = GUARANTEE.grateLight; grateLamp.distance = 30; grateLamp.decay = 1.2; lights.grate = grateLamp; }
  const beam = find('landmark:grate-beam');
  if (beam?.material) { beam.material.opacity = Math.max(beam.material.opacity ?? 0, 0.16); beam.material.transparent = true; }

  // Exit: night air down the shaft.
  const sky = spots.find((o) => o.color.getHex() === 0x9fb8ff);
  if (sky) { sky.intensity = 90; sky.distance = 24; sky.decay = 1.2; lights.exit = sky; }

  return lights;
}
