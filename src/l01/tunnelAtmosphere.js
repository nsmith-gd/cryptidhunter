import * as THREE from 'three';
import { LOOK, lightVolume } from '../art/look.js';
import { cellToWorld, CEILING, PLACES } from './tunnelLayout.js';

// L01 tunnel lighting and atmosphere (#208, GDD cinematic presentation; look bible v1).
//
//   torch          the main key light: warm #fff2c0 with a hard cone (22° outer, 12° inner)
//   entrance       daylight through the collapse: a thin cold shaft through the gaps in the rubble
//   junction       a dying work lamp in the dead-end passage straight behind the heron-mural junction
//                  (as you arrive from the stair), so anything standing in the junction is a silhouette
//                  against it; it stutters now and then
//   exit shaft     cold daylight down the ladder shaft from the street hatch
//   fog            the far end of every run dissolves to the night floor (#0c0b1e, the darkest colour)
//
// LOOK ONLY: none of this may change the creature's senses or how a photo is exposed. Every light here
// is switched on only while the frame is drawn (show() / hide() around the render), and the torch takes
// its look cone only for the draw too. The light pools (fear, "in light", the lure), the photo light
// meter and the creature's beam check only ever see the gameplay lights, exactly as before.

export const ATMOSPHERE = {
  exposure: 2.8,                                                     // #220: back to #216's 2.8 (darker is scarier)
  fill: 1,                                                           // #220: no extra fill; the lamps and practicals light the walls, the rest falls to #141a40
  torch: { boost: 0.45,  // #220: the hotspot on a pale wall tops out near #c8a888 (was 1.7)
    color: LOOK.light.flashlight.color, outerDeg: LOOK.light.flashlight.outerDeg, innerDeg: LOOK.light.flashlight.innerDeg },
  fog: { color: '#141a40', density: 0.045 },                        // far ends dissolve to the ultramarine shadow (#220: bible haze)
  collapse: { color: '#b8c8f0', intensity: 30, distance: 11, angleDeg: 14, shaft: 0.16 },   // cold daylight through the rubble
  junctionLamp: { cell: { x: 32, y: 12 }, color: '#f0b040', intensity: 12, distance: 10, decay: 1.8 },   // the dying work lamp behind the junction
  exit: { color: '#c8d8ff' },                                        // the exit shaft's sky light, recoloured to cold daylight
};

// Framed reference cameras (#208): the four stills, the same every round. cell + eye height + where to look.
export const TUNNEL_LOOK_CAMERAS = [
  { key: 1, name: 'entrance collapse', at: { x: 32, y: 4, dx: 0, dz: 1.2 }, look: { x: 32, y: 1, dz: 1.2, h: 2.0 }, note: 'back up the stair at the rubble, daylight through the gaps' },
  { key: 2, name: 'brick run', at: { x: 36, y: 10, dx: 0, dz: 0.3 }, look: { x: 14, y: 10, dz: 0.3, h: 1.5 }, note: 'down the west gallery from the junction, the far end in fog' },
  { key: 3, name: 'junction', at: { x: 32, y: 6, dz: 0 }, look: { x: 32, y: 11, h: 1.2 }, note: 'the heron junction from the stair passage, backlit by the dying lamp' },
  { key: 4, name: 'exit shaft', at: { x: 58, y: 41, dx: 0, dz: -1.5 }, look: { x: 58, y: 43, h: 3.2 }, note: 'the ladder shaft, cold daylight from the hatch' },
];

/** Put a camera (and the player, if given) on a framed reference camera. */
export function placeLookCamera(n, { camera, player = null, eye = 1.65 }) {
  const c = TUNNEL_LOOK_CAMERAS.find((x) => x.key === n); if (!c) return null;
  const a = cellToWorld(c.at), b = cellToWorld(c.look);
  const p = { x: a.x + (c.at.dx ?? 0), z: a.z + (c.at.dz ?? 0) }, t = { x: b.x + (c.look.dx ?? 0), z: b.z + (c.look.dz ?? 0) };
  const yaw = Math.atan2(-(t.x - p.x), -(t.z - p.z)), pitch = Math.atan2((c.look.h ?? eye) - eye, Math.hypot(t.x - p.x, t.z - p.z));
  if (player) { player.position.set(p.x, 0, p.z); player.yaw = yaw; player.pitch = pitch; }
  camera.position.set(p.x, eye, p.z); camera.rotation.set(pitch, yaw, 0, 'YXZ'); camera.updateMatrixWorld(true);
  return c;
}

export function buildTunnelAtmosphere(scene, { map, beatLights = null, flashlight = null, ambient = null, post = null, exposure = null, rand = Math.random } = {}) {
  const A = ATMOSPHERE, root = new THREE.Group(); root.name = 'l01:atmosphere';
  scene.add(root);
  const lights = [];                       // look-only lights: visible only during the draw
  const add = (l) => { l.userData.lookOnly = true; l.visible = false; lights.push(l); root.add(l); if (l.target) root.add(l.target); return l; };

  // Grade: the post's exposure (look only; nothing in the sim reads it).
  if (post?.material?.uniforms?.uExposure) post.material.uniforms.uExposure.value = exposure ?? A.exposure;

  // Fog: the far end of each run dissolves to the night floor.
  if (scene.fog) { scene.fog.color.set(A.fog.color); if ('density' in scene.fog) scene.fog.density = A.fog.density; }
  if (scene.background?.isColor) scene.background.set(A.fog.color);

  // Entrance: cold daylight through the gaps in the rubble, once the stair has collapsed.
  const e = cellToWorld(PLACES.entrance);
  const collapseLight = add(new THREE.SpotLight(A.collapse.color, A.collapse.intensity, A.collapse.distance, THREE.MathUtils.degToRad(A.collapse.angleDeg), 0.2, 1.3));
  collapseLight.position.set(e.x + 0.3, CEILING + 1.5, e.z + 0.6);
  collapseLight.target.position.set(e.x + 0.2, 0, e.z + 3.2);
  const shaft = lightVolume({ color: A.collapse.color, length: 3.6, radiusTop: 0.12, radiusBottom: 0.55, opacity: A.collapse.shaft, sides: 8 });
  shaft.position.set(e.x + 0.3, CEILING + 0.2, e.z + 0.9); shaft.rotation.x = -0.45; shaft.name = 'atmosphere:collapse-shaft';
  shaft.visible = false; root.add(shaft);

  // Junction: a dying caged work lamp on the wall of the dead-end passage straight behind the junction.
  const jc = cellToWorld(A.junctionLamp.cell);
  const jl = add(new THREE.PointLight(A.junctionLamp.color, A.junctionLamp.intensity, A.junctionLamp.distance, A.junctionLamp.decay));
  jl.position.set(jc.x + 1.3, 2.3, jc.z + 0.6); jl.name = 'atmosphere:junction-lamp';
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff2c0 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), bulbMat); bulb.position.copy(jl.position);
  const cage = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.24), new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.8, wireframe: true })); cage.position.copy(jl.position);
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.5), new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.9 })); bracket.position.set(jl.position.x + 0.22, jl.position.y + 0.12, jl.position.z); bracket.rotation.y = Math.PI / 2;
  root.add(bulb, cage, bracket);
  const lampCone = lightVolume({ color: A.junctionLamp.color, length: 2.3, radiusTop: 0.1, radiusBottom: 1.3, opacity: 0.12, sides: 10 });
  lampCone.position.copy(jl.position); lampCone.visible = false; root.add(lampCone);

  // Exit: cold daylight down the shaft (the existing sky light, recoloured; colour doesn't touch gameplay).
  if (beatLights?.exit) beatLights.exit.color.set(A.exit.color);

  // The torch's look: warm, hard cone. Applied only for the draw.
  const torch = flashlight?.light, saved = {};

  let collapsed = false, t = 0, flick = 0, nextFlick = 4;
  const dims = [];                         // [light, k]: gameplay lights drawn dimmer (look only, #220)
  return {
    root, lights, shaft, lampCone, junctionLamp: jl,
    /** Draw a gameplay light at k x its intensity (only while the frame draws; the sim keeps its real value). */
    dim(light, k) { if (light) dims.push([light, k, 0]); },
    /** Per frame: the dying lamp's stutter; the collapse shaft once the stair has fallen in. */
    update(dt, { collapsed: c = collapsed } = {}) {
      collapsed = c; t += dt;
      if ((nextFlick -= dt) <= 0) { flick = 0.35 + rand() * 0.5; nextFlick = 3 + rand() * 6; }
      let k = 1;
      if (flick > 0) { flick -= dt; k = Math.sin(t * 61) * Math.sin(t * 23) > 0 ? 0.15 : 0.8; }
      jl.intensity = A.junctionLamp.intensity * k;
      bulbMat.color.setHex(k > 0.5 ? 0xfff2c0 : 0x5a4030);
    },
    /** Just before the draw: switch on the look-only lights and the torch's look cone. */
    show() {
      for (const d of dims) { d[2] = d[0].intensity; d[0].intensity *= d[1]; }
      if (ambient) { saved.fill = ambient.intensity; ambient.intensity *= A.fill; }
      for (const l of lights) l.visible = true;
      collapseLight.visible = collapsed; shaft.visible = collapsed;
      lampCone.visible = jl.intensity > A.junctionLamp.intensity * 0.5;
      if (torch) {
        saved.angle = torch.angle; saved.penumbra = torch.penumbra; saved.color = torch.color.getHex(); saved.intensity = torch.intensity;
        torch.angle = THREE.MathUtils.degToRad(A.torch.outerDeg); torch.penumbra = 1 - A.torch.innerDeg / A.torch.outerDeg; torch.color.set(A.torch.color); torch.intensity *= A.torch.boost;
      }
    },
    /** Straight after the draw: back to the gameplay lights only. */
    hide() {
      for (const d of dims) d[0].intensity = d[2];
      if (ambient && saved.fill != null) { ambient.intensity = saved.fill; saved.fill = null; }
      for (const l of lights) l.visible = false;
      shaft.visible = false; lampCone.visible = false;
      if (torch && saved.angle != null) { torch.angle = saved.angle; torch.penumbra = saved.penumbra; torch.color.setHex(saved.color); torch.intensity = saved.intensity; }
    },
  };
}
