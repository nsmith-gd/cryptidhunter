import * as THREE from 'three';
import { torchDrawLook } from './torchLook.js';   // #258 the one torch look
import { LOOK, lightVolume } from '../art/look.js';
import { hazeVolume, preExposure } from '../art/bandedLights.js';
import { cellToWorld, CEILING, PLACES } from './tunnelLayout.js';

// L01 tunnel lighting and atmosphere (#208, GDD cinematic presentation; look bible v1).
//
//   torch          the main key light: warm #fff2c0 with a hard cone (22° outer, 12° inner)
//   entrance       daylight through the collapse: a thin cold shaft through the gaps in the rubble
//   junction       a dying work lamp in the dead-end passage straight behind the heron-mural junction
//                  (as you arrive from the stair), so anything standing in the junction is a silhouette
//                  against it; it stutters now and then
//   exit shaft     cold daylight down the ladder shaft from the street hatch
//   fog            the far end of every run dissolves to a cold grey-green haze (#226, TUNNEL_GRADE)
//
// LOOK ONLY: none of this may change the creature's senses or how a photo is exposed. Every light here
// is switched on only while the frame is drawn (show() / hide() around the render), and the torch takes
// its look cone only for the draw too. The light pools (fear, "in light", the lure), the photo light
// meter and the creature's beam check only ever see the gameplay lights, exactly as before.

export const ATMOSPHERE = {
  exposure: 2.8,                                                     // #220: back to #216's 2.8 (darker is scarier)
  // #250 (director r6: "better lighting"; bible: 60-75% of a night frame under a quarter brightness, round 6 sat at
  // 87-98%): the look-only fill is lifted (x40 of the 0.12 gameplay ambient, slate sky/ground below) so the brick between pools reads in low mid-tones instead of a void.
  // Look only: fear, the photo meter and the creature still see the gameplay ambient.
  fill: Number(new URLSearchParams(globalThis.location?.search ?? '').get('fill')) || 40,
  // #258: the torch's look lives in torchLook.js (TORCH_LOOK.beam), shared with the tunnel look gym.
  fog: { color: '#1a1f22', density: 0.045 },                        // #226: far ends dissolve to a cold grey-green haze (was #141a40 ultramarine)
  collapse: { color: '#b8c8f0', intensity: 30, distance: 11, angleDeg: 14, shaft: 0.16 },   // cold daylight through the rubble
  junctionLamp: { cell: { x: 32, y: 12 }, color: '#f0b040', intensity: 12, distance: 10, decay: 1.8 },   // the dying work lamp behind the junction
  exit: { color: '#c8d8ff' },                                        // the exit shaft's sky light, recoloured to cold daylight
};

// #226 The tunnel grade without the purple (director: the darks should read as wet brick and concrete). The
// look bible's night is ultramarine-violet; down here it reads as purple murk, so the tunnels get their own
// grade, in line with the beat lights' cold haze (BEAT_FOG #1a1f28): a cold grey-green haze, ambient from a
// grey-green vault down to a brick-brown floor, a cold white key (not lavender), and the picture's darkest
// value and vignette a cold slate (#101820: blue above green above red, so it can't read violet). Key lights
// stay warm sodium or cold white. Look only: colours of look-only lights, fog and the post; nothing the
// creature or the photo meter reads.
export const TUNNEL_GRADE = {
  haze: '#141a40',                      // #244 (critic r5): darks ultramarine, not teal-grey (blue, not #226's violet)
  ambient: { sky: '#343a58', ground: '#2a2a48' },   // #244: fill leans ultramarine. #250: a cold blue sky side (look-only fill x ATMOSPHERE.fill) so the brick between pools reads in low mid-tones
  coldKey: { sky: '#aab6b8', ground: '#2a1e18' },
  coldWhite: '#c8d4d8',                 // cold practicals (vents, drains) that were the bible's lavender fill
  floorRGB: [16, 16, 40],               // #244: the darkest pixel leans blue (B well above R and G)               // the darkest pixel, on the 5-bit grid
  vignette: '#0c0b1e',
  shadowTint: { color: '#141a40', strength: 0.6 },
  dither: 0.3,                          // #244 (critic r5): a checker covered whole dim brick faces; dither only near band edges   // #244: shadows grade toward #141a40 (post, look only)
  saturation: 1.0,                      // #236 (critic): brick read too saturated at the bible's 1.15
  // #236 (critic): the vault read as a dead void. A cold fill from below lights only the down-facing vault
  // (walls are edge-on to it, floors face away), so its bricks and planks read a step above the haze
  // without lifting the walls. Cold slate, inside this grade: the critic asked for #1a1840-#2a1a6a, which
  // is the violet the director took out in #226; same value, no purple.
  ceilingFill: { color: '#6a78b0', intensity: 1.1 },   // #244: cold blue (no violet)
};

/** The vault's cold fill (#236): a directional light aimed straight up. Returns it; the caller makes it
 *  look-only (atmosphere.lights), so pools, the photo meter and the creature never see it. */
export function addCeilingFill(scene, { color = TUNNEL_GRADE.ceilingFill.color, intensity = TUNNEL_GRADE.ceilingFill.intensity } = {}) {
  const l = new THREE.DirectionalLight(color, intensity);
  l.name = 'tunnel:ceiling-fill'; l.position.set(0, -1, 0); l.target.position.set(0, 0, 0); l.castShadow = false;
  scene.add(l, l.target);
  return l;
}

/** Apply TUNNEL_GRADE: fog and background, the hemisphere ambient and cold key, cold lights, and the post's
 *  darkest value and vignette tint. Any argument may be null. */
export function applyTunnelGrade({ scene = null, ambient = null, coldKey = null, coldLights = [], post = null } = {}) {
  const G = TUNNEL_GRADE;
  // #244: the haze is set by how it reads on screen (#141a40 after the exposure and tone curve); set raw, the
  // fog colour was multiplied by the exposure and the far end of every tunnel glowed bright blue.
  const haze = preExposure(G.haze, post?.material?.uniforms?.uExposure?.value ?? 2.8);
  if (scene?.fog) scene.fog.color.copy(haze);
  if (scene?.background?.isColor) scene.background.copy(haze);
  if (ambient) { ambient.color.set(G.ambient.sky); ambient.groundColor.set(G.ambient.ground); }
  if (coldKey) { coldKey.color.set(G.coldKey.sky); coldKey.groundColor.set(G.coldKey.ground); }
  for (const l of coldLights) if (l) l.color.set(G.coldWhite);
  const u = post?.material?.uniforms;
  if (u?.uFloor) u.uFloor.value.set(...G.floorRGB.map((v) => v / 255));
  if (u?.uVigTint) u.uVigTint.value.set(G.vignette);
  if (u?.uSat) u.uSat.value = G.saturation;
  if (u?.uDither && G.dither != null) u.uDither.value = G.dither;
  if (u?.uShadow && G.shadowTint) { const t = new THREE.Color(G.shadowTint.color); u.uShadow.value.set(t.r, t.g, t.b, G.shadowTint.strength); }
}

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
  // #236: haze set by its on-screen look (0.16 of sodium #c89a20 at the bulb, to nothing at the floor), not a solid.
  const lampCone = hazeVolume({ color: '#c89a20', alpha: 0.16, length: 2.3, radiusTop: 0.1, radiusBottom: 1.3, sides: 10 }, 4);
  lampCone.position.copy(jl.position); lampCone.visible = false; root.add(lampCone);

  // Exit: cold daylight down the shaft (the existing sky light, recoloured; colour doesn't touch gameplay).
  if (beatLights?.exit) beatLights.exit.color.set(A.exit.color);

  // The torch's look: warm, hard cone. Applied only for the draw.
  const torch = flashlight?.light, saved = {};

  let collapsed = false, warming = false, t = 0, flick = 0, nextFlick = 4;
  const dims = [];                         // [light, k]: gameplay lights drawn dimmer (look only, #220)
  return {
    root, lights, shaft, lampCone, junctionLamp: jl,
    /** #257: draw the collapse shaft (and light) during load so its shader and geometry are ready before the cave-in. */
    set warming(v) { warming = !!v; },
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
      // #257: the collapse light is always in the scene (intensity 0 until the stair falls). Showing it only after
      // the collapse changed the scene's light count, and three.js recompiled every material's shader that frame.
      collapseLight.intensity = collapsed || warming ? A.collapse.intensity : 0; shaft.visible = collapsed || warming;
      lampCone.visible = jl.intensity > A.junctionLamp.intensity * 0.5;
      if (torch) {
        saved.angle = torch.angle; saved.penumbra = torch.penumbra; saved.color = torch.color.getHex(); saved.intensity = torch.intensity;
        // #258: the shared torch look (torchLook.js TORCH_LOOK.beam), the same call the tunnel look gym makes. (The old
        // colour and boost here had slipped into the end-of-line comment above and never ran.)
        saved.distance = torch.distance; saved.decay = torch.decay;
        torchDrawLook(torch);
      }
    },
    /** Straight after the draw: back to the gameplay lights only. */
    hide() {
      for (const d of dims) d[0].intensity = d[2];
      if (ambient && saved.fill != null) { ambient.intensity = saved.fill; saved.fill = null; }
      for (const l of lights) l.visible = false;
      shaft.visible = false; lampCone.visible = false;
      if (torch && saved.angle != null) { torch.angle = saved.angle; torch.penumbra = saved.penumbra; torch.color.setHex(saved.color); torch.intensity = saved.intensity; torch.distance = saved.distance; torch.decay = saved.decay; }
    },
  };
}
