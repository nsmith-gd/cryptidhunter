import { requestLockSafely, installCrashGuard } from '../core/crashGuard.js';   // #112
import * as THREE from 'three';
import { pixelMaterial, pixelTexture, metalTexture } from '../art/pixelTex.js';
import { Flashlight } from '../flashlight.js';
import { PixelPipeline } from '../render/pixelPipeline.js';
import { floorTexture, vaultTexture } from '../l01/tunnelMap.js';
import { CANDIDATES, buildCandidate } from '../l01/creatureCandidates.js';
import { LOOK, LookPost } from '../art/look.js';
import { throughPost } from '../l01/tunnelMonsterRim.js';
import { bandSpotFalloff, fadingBandedVolume } from '../art/bandedLights.js';
import { lightVolume } from '../art/look.js';
bandSpotFalloff(4);   // #196: lamp pools and the torch in hard posterised rings

// Creature lookdev gym (#173): gyms/creature.html. A short straight slice of the Level 1 tunnel with
// the three lighting setups from the L01 beats, for judging the tunnel-creature candidates (#172) the
// way the player will see them:
//   pump   the creature in front of the rusted pump wheel, the work lamp behind it: a silhouette
//   grate  amber streetlight falling from the grate shaft above onto it (ambient from above)
//   dark   nothing but the player's torch (F toggles it, as in the game)
// Controls: 1/2/3 candidate A/B/C, Y turn the creature 45°, P pose idle/flee, L cycle lighting, F torch, X pixel filter,
// click the view for mouse-look (Esc to release); the panel has the same plus distance (3-25 m) and
// fog density. The readout: candidate, distance, triangles, and whether each diagnostic feature is
// visible from the camera (in view, not hidden behind the body or a wall) and how big it is on screen.
// URL: ?c=a|b|c &light=pump|grate|dark &pose=idle|flee|warn|charge|swipe|duck &d=8 &fog=0.035 &nopixel &torch=0|1
// Window hook for captures: __gym.set({ c, light, pose, d, fog, torch, pixel }), __gym.readout().

const q = new URLSearchParams(location.search);
// #201 body language: warn (the rear-up before a charge), charge, swipe, duck (ducking away). They play
// their motion here (the hiss shiver, the arm sweeping across); clicking a pose again replays it.
const POSES = ['idle', 'skulk', 'flee', 'warn', 'charge', 'swipe', 'duck'];
const MOVING = new Set(['skulk', 'warn', 'charge', 'swipe', 'duck']);
// #237 face expressions (the Knuckler): auto follows the pose; the others hold one face (hiss: the mouth wide open).
const FACES = ['auto', 'calm', 'wary', 'snarl', 'hiss'];
const POSE_SPEED = { skulk: 0.8 };   // the gym's creature walks on the spot at this speed
const CEIL = 3.2, HALF = 2, LEN = 40;          // tunnel width 4 m, as in Level 1
const EYE = 1.6;
const HAZE = 0x1a1f28;                         // the L01 beat fog colour

// ---- renderer, scene, camera ------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(HAZE);
scene.fog = new THREE.FogExp2(HAZE, Number(q.get('fog') ?? 0.035));
const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 120);
camera.rotation.order = 'YXZ';
camera.position.set(0, EYE, 0);
scene.add(camera);
const baseAmbient = new THREE.HemisphereLight(0x46506a, 0x120c08, 0.22); scene.add(baseAmbient);   // the tunnel's base ambient (L01; off under the sheet rig)
const pixels = new PixelPipeline({ renderer, camera });
// The look's picture chain (#196 grade): the sheet rig renders through it, as Level 1 does (#216).
const look = new LookPost(renderer, { managed: false, exposure: 3.6 });
pixels.onResize((w, h) => look.setSize(w, h));

// ---- the capture wall (#196 step 2): the bible's old brick, desaturated and darkened (#6a2a1a lit,
// umber and ultramarine in the breaks), floor-to-vault in one tile so the grime sits low on the wall:
// blocky 2-6 texel damp and soot clumps, thickest at the floor. 16 texels/m like the Level 1 brick.
// Local to the creature scene: the shared tunnel material set (#206) owns the Level 1 brick.
function captureBrickTexture() {
  // Round 3 (#219): brick and rust, not pink: #6a2a1a bodies with rust-brown variants, lit edges up to
  // #8a4a2a, 1-texel #141a40 mortar; grime only in the bottom 30% and at the corners.
  return pixelTexture('cg-brick-r3', 32, 52, (g, px, r, w, h) => {
    g.fillStyle = '#141a40'; g.fillRect(0, 0, w, h);                       // 1-texel ultramarine mortar
    const pal = ['#6a2a1a', '#6a2a1a', '#5a2a18', '#6a3a22', '#4a2a1a'];
    const accent = '#7a3a22';                                              // a rusty brick now and then
    for (let row = 0; row < 13; row++) {
      const off = row % 2 ? 4 : 0;
      for (let b = -1; b < 4; b++) {
        const x0 = b * 8 + off, y0 = row * 4, c = r() < 0.05 ? accent : pal[Math.floor(r() * pal.length)];
        for (let y = 0; y < 3; y++) for (let x = 0; x < 7; x++) px(x0 + x, y0 + y, c);
        for (let x = 0; x < 6; x++) px(x0 + x, y0, '#8a4a2a');             // 1-texel lit top edge (rust)
        for (let x = 1; x < 7; x++) px(x0 + x, y0 + 2, '#3a2a1a');         // umber underside
        if (r() < 0.3) px(x0 + 1 + Math.floor(r() * 5), y0 + 1, '#3a2a1a'); // chips
      }
    }
    // Grime: blocky clumps low on the wall (bottom 0.9 m), thicker toward the floor.
    const grime = ['#2a2018', '#1e1a2a', '#3a2a1a', '#241c30'];
    for (let i = 0; i < 34; i++) {
      const bw = 2 + Math.floor(r() * 5), bh = 2 + Math.floor(r() * 3);
      const y = h - 1 - Math.floor(Math.pow(r(), 1.8) * 15), x = Math.floor(r() * w), c = grime[Math.floor(r() * grime.length)];   // bottom 30% (15 of 52 rows)
      for (let yy = 0; yy < bh; yy++) for (let xx = 0; xx < bw; xx++) if (y - yy >= 0) px(x + xx, y - yy, c);
    }
    for (let x = 0; x < w; x++) { px(x, h - 1, '#1e1a2a'); if (r() < 0.6) px(x, h - 2, '#2a2018'); }   // the wet tide line at the floor
    // Edges: a blocky soot band along the vault corner (the top row of bricks), thin and broken.
    for (let x = 0; x < w; x++) if (r() < 0.45) { px(x, 1, '#241c30'); if (r() < 0.4) px(x, 2, '#241c30'); }
  }, { seed: 196 });
}

// ---- the tunnel slice: brick walls, concrete floor and vault, running ahead (-Z) -----------------
{
  const brick = pixelMaterial(captureBrickTexture(), { repeat: [LEN / 2, 1] });
  const floor = pixelMaterial(floorTexture(), { repeat: [2, LEN / 2] });
  const vault = pixelMaterial(vaultTexture(), { repeat: [2, LEN / 2] });
  const add = (geo, mat, p, r) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.rotation.set(...r); m.receiveShadow = true; scene.add(m); return m; };
  add(new THREE.PlaneGeometry(2 * HALF, LEN), floor, [0, 0, -LEN / 2 + 4], [-Math.PI / 2, 0, 0]);
  add(new THREE.PlaneGeometry(2 * HALF, LEN), vault, [0, CEIL, -LEN / 2 + 4], [Math.PI / 2, 0, 0]);
  add(new THREE.PlaneGeometry(LEN, CEIL), brick, [-HALF, CEIL / 2, -LEN / 2 + 4], [0, Math.PI / 2, 0]);
  add(new THREE.PlaneGeometry(LEN, CEIL), brick, [HALF, CEIL / 2, -LEN / 2 + 4], [0, -Math.PI / 2, 0]);
  add(new THREE.PlaneGeometry(2 * HALF, CEIL), pixelMaterial(captureBrickTexture(), { repeat: [2, 1] }), [0, CEIL / 2, -LEN + 4], [0, 0, 0]);
  add(new THREE.PlaneGeometry(2 * HALF, CEIL), pixelMaterial(captureBrickTexture(), { repeat: [2, 1] }), [0, CEIL / 2, 4], [0, Math.PI, 0]);
}
const walls = scene.children.filter((o) => o.isMesh);

// ---- the creature ---------------------------------------------------------------------------------
const models = {};
for (const id of Object.keys(CANDIDATES)) { const m = buildCandidate(id); m.visible = false; m.rotation.y = Math.PI; scene.add(m); models[id] = m; }
const state = { turn: THREE.MathUtils.degToRad(Number(q.get('turn') ?? 0)), c: q.get('c') ?? 'a', light: q.get('light') ?? 'pump', pose: q.get('pose') ?? 'idle', face: q.get('face') ?? 'auto', d: Number(q.get('d') ?? 8), fog: scene.fog.density, pixel: !q.has('nopixel') };
const creature = () => models[state.c];

// ---- the three lighting setups ----------------------------------------------------------------------
const rust = pixelMaterial(metalTexture(), { color: 0x8a5a3a, roughness: 0.8 });
const rigs = { pump: new THREE.Group(), grate: new THREE.Group(), dark: new THREE.Group(), sheet: new THREE.Group() };
for (const r of Object.values(rigs)) scene.add(r);
// Pump room: the great rusted wheel on the far side of the creature, the caged work lamp behind it.
{
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.12, 6, 14), rust);
  for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.3, 0.08), rust); s.rotation.z = i * Math.PI / 4; wheel.add(s); }
  wheel.position.set(0, 1.6, 0); wheel.name = 'pump-wheel';
  const lamp = new THREE.PointLight(0xffa24a, 48, 10, 1.5); lamp.position.set(0.3, 2.2, -0.35); lamp.name = 'work-lamp';
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd890 })); bulb.position.copy(lamp.position);
  rigs.pump.add(wheel, lamp, bulb);
  rigs.pump.userData.place = (z) => rigs.pump.position.set(0, 0, z - 1.4);     // the wheel stands 1.4 m behind it
}
// Grate: the streetlight shaft straight down onto the creature.
{
  const lamp = new THREE.SpotLight(0xffb066, 140, 30, 0.42, 0.6, 1.2); lamp.position.set(0, CEIL + 8, 0); lamp.castShadow = true;
  lamp.target.position.set(0, 0, 0);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(1.5, CEIL + 8, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb066, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beam.position.set(0, (CEIL + 8) / 2, 0);
  const bars = new THREE.Group();
  for (let i = -4; i <= 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 3.6), rust); b.position.set(i * 0.4, CEIL - 0.04, 0); bars.add(b); }
  rigs.grate.add(lamp, lamp.target, beam, bars);
  rigs.grate.userData.place = (z) => rigs.grate.position.set(0, 0, z);
}
rigs.dark.userData.place = () => {};
// Sheet (#190, night grade #196): the fixed look-bible rig for the turnaround captures, the same every
// art round so rounds compare side by side. Night rig: violet-over-ultramarine ambient, a cold
// fluorescent key from the front left that puts most of the frame in the blues, ultramarine haze and
// walls. The sodium work lamp behind and right of the creature is the only warm pool: a shaded spot
// with its hard additive cone. Rendered through the look's post chain (bloom on emitters, 5-bit Bayer).
{
  const P = LOOK.palette;
  const hemi = new THREE.HemisphereLight(P.violetAmbient.hex, P.ultramarineShadow.hex, 1.4);
  const key = new THREE.DirectionalLight(P.coldFill.hex, 1.6); key.position.set(-3, 1.6, 3); key.castShadow = true;
  // #232 (look critic): the key is what throws the creature onto the lit right-hand wall; hard PCF at 2048 over a
  // tight frustum (~2.5 mm a texel), so the hunched silhouette lands crisp and stair-stepped, not a soft blob.
  key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 1; key.shadow.bias = -0.0004; Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.8, bottom: -0.6, near: 0.5, far: 12 });
  const wash = new THREE.DirectionalLight(P.coldFill.hex, 0.35); wash.position.set(2.5, 3, 6);   // cold key raking the left wall down the tunnel (#219: halved; the tubes carry the far end)
  const sodium = new THREE.SpotLight(P.practicalWarm.hex, 30, 9, THREE.MathUtils.degToRad(30), 1, 2);   // penumbra 1: four even rings
  sodium.position.set(1.0, 2.7, -1.0); sodium.target.position.set(1.0, 0, -1.0); sodium.castShadow = true;
  // #232 (look critic): hard PCF at 2048 so the creature's hunched shadow lands on the lit wall as a crisp,
  // stair-stepped shape (bible: one shadow key, hard PCF at 1024-2048).
  sodium.shadow.mapSize.set(2048, 2048); sodium.shadow.radius = 1; sodium.shadow.bias = -0.0005; sodium.shadow.camera.near = 0.3; sodium.shadow.camera.far = 9;
  // #219: the bulb core lands on #fff2c0 after the post's exposure and ACES (set in linear, pre-compensated
  // like the creature's eyes), never #ffffff.
  const bulbMat = new THREE.MeshBasicMaterial({ toneMapped: false }); bulbMat.color.setRGB(1.2, 0.62, 0.17);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), bulbMat); bulb.position.set(1.0, 2.62, -1.0);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.14, 8, 1, true), new THREE.MeshStandardMaterial({ color: P.umberShadow.hex, roughness: 0.9, side: THREE.DoubleSide }));
  shade.position.set(1.0, 2.68, -1.0);
  // #219: the lamp cone as the Zellers lamp: #c89a20 in the throat stepping to #8a6010, 0.075 at the source (about 0.25 on screen after the post's exposure)
  // and fading to nothing before the floor, in hard bands the dither breaks up.
  const cone = fadingBandedVolume({ color: P.sodiumMid.hex, colorEnd: P.sodiumDark.hex, length: 2.62, radiusTop: 0.14, radiusBottom: 1.4, opacity: 0.075, sides: 10 }, 5);
  cone.position.set(1.0, 2.66, -1.0);
  // #219: a real cold source down the tunnel instead of a soft blue glow: two hard-edged fluorescent tubes
  // on the vault (#d8e4ff emitters) each with a cold light and a straight-sided additive shaft, at 5 m and
  // 11 m behind the creature, so the corridor steps back through the #141a40 haze in value planes.
  const tubes = new THREE.Group(); tubes.name = 'fluorescents';
  for (const [dz, power] of [[-5, 6], [-11, 5]]) {
    const tubeMat = new THREE.MeshBasicMaterial({ toneMapped: false }); tubeMat.color.setRGB(...throughPost('#d8e4ff', 3.6));   // #248 (look critic: the tube clipped near-white): lands on #d8e4ff after the post
    const tube = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 1.2), tubeMat); tube.position.set(-0.9, CEIL - 0.06, dz);
    const fix = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 1.3), new THREE.MeshStandardMaterial({ color: P.lavenderAppliance.hex, roughness: 0.9 })); fix.position.set(-0.9, CEIL - 0.02, dz);
    // #271 (look critic: the tube read as a 40-60 px soft blob): the light hangs 0.9 m under the tube at half the power,
    // so it lights the floor and walls below, not a bright patch of vault round the tube; the tube stays a hard bar.
    const light = new THREE.PointLight(P.coldFill.hex, power * 0.5, 7, 2); light.position.set(-0.9, CEIL - 0.9, dz);
    const shaft = lightVolume({ color: P.moonShaft.hex, length: CEIL - 0.08, radiusTop: 0.42, radiusBottom: 0.48, opacity: 0.12, sides: 4 });
    shaft.rotation.y = Math.PI / 4; shaft.scale.set(0.35, 1, 1.6); shaft.position.set(-0.9, CEIL - 0.08, dz);
    tubes.add(tube, fix, light, shaft);
  }
  rigs.sheet.add(hemi, key, key.target, wash, wash.target, sodium, sodium.target, bulb, shade, cone, tubes);
  rigs.sheet.userData.place = (z) => { rigs.sheet.position.set(0, 0, z); key.target.position.set(0, 1, 0); wash.target.position.set(0, 0, -6); };
}

// ---- the torch (the game's own flashlight, set up as in Level 1) ----------------------------------
const lockState = { locked: true };              // F always works here (not only under pointer lock)
const flashlight = new Flashlight(camera, lockState);
flashlight.batteryLife = Infinity; flashlight.baseIntensity = 18;   // under the post chain's exposure: the eyes stay the brightest point
// #196: the bible torch: a #fff2c0 hotspot in a hard 22 deg cone with a 12 deg core (banded by bandSpotFalloff).
flashlight.light.color.set(LOOK.palette.warmHot.hex);
flashlight.light.angle = THREE.MathUtils.degToRad(LOOK.light.flashlight.outerDeg);
flashlight.light.penumbra = 1 - LOOK.light.flashlight.innerDeg / LOOK.light.flashlight.outerDeg;

// ---- apply state ------------------------------------------------------------------------------------
function apply() {
  for (const [id, m] of Object.entries(models)) m.visible = id === state.c;
  const m = creature();
  state.d = Math.max(1.2, Math.min(25, state.d));   // #190: down to 1.2 m for turnaround and face close-ups
  m.position.set(0, 0, -state.d);
  m.userData.setPose(state.pose);
  m.userData.motion?.express(state.face === 'auto' ? null : state.face);
  for (const [k, r] of Object.entries(rigs)) { r.visible = k === state.light; r.userData.place(-state.d); }
  scene.fog.density = state.fog;
  const haze = state.light === 'sheet' ? LOOK.palette.ultramarineShadow.hex : HAZE;       // bible ultramarine haze for the sheet rig
  scene.fog.color.set(haze); scene.background.set(haze); baseAmbient.visible = state.light !== 'sheet';
  m.rotation.y = Math.PI + (state.turn ?? 0);                    // turnaround: 0 front, 45 three-quarter, 90 side (degrees in ?turn=)
  pixels.forcedScale = state.pixel ? null : 1; pixels.snap = state.pixel; pixels.resize();
  syncPanel();
}

// ---- diagnostic-feature visibility ------------------------------------------------------------------
const ray = new THREE.Raycaster();
const frustum = new THREE.Frustum(), pv = new THREE.Matrix4();
function featureVisibility() {
  camera.updateMatrixWorld(true);
  pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
  const m = creature(); m.updateMatrixWorld(true);
  const blockers = [...walls]; m.traverse((o) => { if (o.isMesh) blockers.push(o); });
  const eye = camera.getWorldPosition(new THREE.Vector3());
  const H = pixels.height;
  return m.userData.features.map((f) => {
    let seen = 0;
    const box = new THREE.Box3();
    for (const part of f.parts) {
      const c = new THREE.Box3().setFromObject(part).getCenter(new THREE.Vector3());
      box.expandByObject(part);
      if (!frustum.containsPoint(c)) continue;
      const dir = c.clone().sub(eye), dist = dir.length();
      ray.set(eye, dir.normalize()); ray.far = dist + 0.05;
      const hit = ray.intersectObjects(blockers, false)[0];
      if (hit && (hit.object === part || hit.distance >= dist - 0.03)) seen++;
    }
    // How tall the feature is on screen, in render pixels (what the pixel filter leaves of it).
    const a = box.min.clone().project(camera), b = box.max.clone().project(camera);
    const px = Math.round(Math.max(Math.abs(a.y - b.y), Math.abs(a.x - b.x) * camera.aspect) * H / 2);
    return { name: f.name, visible: seen > 0, partsSeen: `${seen}/${f.parts.length}`, px };
  });
}
function readout() {
  const m = creature();
  return { candidate: m.userData.label, distance: state.d, tris: m.userData.tris, light: state.light, pose: state.pose, face: m.userData.motion?.expression ?? null, torch: flashlight.on, pixel: state.pixel, fog: +state.fog.toFixed(3), features: featureVisibility() };
}

// ---- panel ------------------------------------------------------------------------------------------
const css = document.createElement('style');
css.textContent = `
#cg-panel { position: fixed; right: 10px; top: 10px; width: 270px; background: #000c; color: #ddd; font: 12px monospace; padding: 10px 12px; border: 1px solid #fff2; line-height: 1.7; z-index: 2; }
#cg-panel button { font: 12px monospace; background: #222; color: #ddd; border: 1px solid #555; padding: 2px 7px; cursor: pointer; margin-right: 3px; }
#cg-panel button.on { background: #6a4a1a; color: #fff; border-color: #d9a24a; }
#cg-panel input[type=range] { width: 150px; vertical-align: middle; }
#cg-read { position: fixed; left: 10px; top: 10px; color: #e8e0d0; font: 13px monospace; text-shadow: 0 0 3px #000; line-height: 1.6; pointer-events: none; white-space: pre; }
#cg-read .y { color: #8fd18f; } #cg-read .n { color: #e07a5a; }
#cg-help { position: fixed; left: 10px; bottom: 10px; color: #aaa; font: 11px monospace; text-shadow: 0 0 3px #000; pointer-events: none; }
#cg-cross { position: fixed; left: 50%; top: 50%; width: 3px; height: 3px; margin: -1px; background: #fff7; pointer-events: none; }
`;
document.head.append(css);
const panel = document.createElement('div'); panel.id = 'cg-panel';
panel.innerHTML = `<b>CREATURE LOOKDEV GYM</b><br>
Candidate <span id="cg-c">${Object.keys(CANDIDATES).map((id) => `<button data-c="${id}">${id.toUpperCase()}</button>`).join('')}</span><br>
Lighting <span id="cg-l"><button data-l="pump">pump</button><button data-l="grate">grate</button><button data-l="dark">dark</button><button data-l="sheet">sheet</button></span><br>
Pose <span id="cg-p">${POSES.map((p) => `<button data-p="${p}">${p}</button>`).join('')}</span><br>
Face <span id="cg-fc">${FACES.map((f) => `<button data-fc="${f}">${f}</button>`).join('')}</span><br>
Distance <input id="cg-d" type="range" min="3" max="25" step="0.5"> <span id="cg-dv"></span><br>
Fog <input id="cg-f" type="range" min="0" max="0.12" step="0.005"> <span id="cg-fv"></span><br>
<label><input id="cg-x" type="checkbox"> pixel-art filter</label> · <label><input id="cg-t" type="checkbox"> flashlight (F)</label>`;
document.body.append(panel);
const readEl = document.createElement('div'); readEl.id = 'cg-read'; document.body.append(readEl);
const help = document.createElement('div'); help.id = 'cg-help';
help.textContent = '1/2/3 candidate · P pose · L lighting · F flashlight · X pixel filter · click the view to look around (Esc releases) · [ ] distance';
document.body.append(help);
const cross = document.createElement('div'); cross.id = 'cg-cross'; document.body.append(cross);
const $ = (id) => document.getElementById(id);
panel.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.c) state.c = b.dataset.c;
  if (b.dataset.l) state.light = b.dataset.l;
  if (b.dataset.p) { state.pose = b.dataset.p; creature().userData.setPose('idle'); }   // (re)start its motion
  if (b.dataset.fc) state.face = b.dataset.fc;
  apply();
});
$('cg-d').addEventListener('input', (e) => { state.d = Number(e.target.value); apply(); });
$('cg-f').addEventListener('input', (e) => { state.fog = Number(e.target.value); apply(); });
$('cg-x').addEventListener('change', (e) => { state.pixel = e.target.checked; apply(); });
$('cg-t').addEventListener('change', (e) => { if (e.target.checked !== flashlight.on) flashlight.toggle(); });
function syncPanel() {
  for (const b of panel.querySelectorAll('button')) b.classList.toggle('on', b.dataset.c === state.c || b.dataset.l === state.light || b.dataset.p === state.pose || b.dataset.fc === state.face);
  $('cg-d').value = state.d; $('cg-dv').textContent = `${state.d} m`;
  $('cg-f').value = state.fog; $('cg-fv').textContent = state.fog.toFixed(3);
  $('cg-x').checked = state.pixel; $('cg-t').checked = flashlight.on;
}
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') return;
  const k = e.code;
  if (k === 'Digit1' || k === 'Digit2' || k === 'Digit3') state.c = 'abc'[Number(k.slice(-1)) - 1];
  else if (k === 'KeyY') state.turn += Math.PI / 4;
  else if (k === 'KeyP') state.pose = POSES[(POSES.indexOf(state.pose) + 1) % POSES.length];
  else if (k === 'KeyL') state.light = { pump: 'grate', grate: 'dark', dark: 'sheet', sheet: 'pump' }[state.light];
  else if (k === 'KeyX') state.pixel = !state.pixel;
  else if (k === 'BracketLeft') state.d -= 1;
  else if (k === 'BracketRight') state.d += 1;
  else { if (k === 'KeyF') setTimeout(syncPanel, 0); return; }
  apply();
});

// ---- mouse-look at eye height -------------------------------------------------------------------------
let yaw = 0, pitch = -0.04;
installCrashGuard();
renderer.domElement.addEventListener('click', () => requestLockSafely(renderer.domElement));   // never throws when refused (#112)
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== renderer.domElement) return;
  yaw -= e.movementX * 0.0022; pitch = Math.max(-1.2, Math.min(1.2, pitch - e.movementY * 0.0022));
});

// ---- loop -------------------------------------------------------------------------------------------
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  flashlight.update(dt);
  // #201; #237 a creature with its own motion (the Knuckler) always animates: the walk, the face, the blink.
  if (MOVING.has(state.pose) || creature().userData.motion) creature().userData.animate(dt, POSE_SPEED[state.pose] ?? 0, state.pose);
  pixels.frame(() => (state.light === 'sheet' ? look.render(scene, camera) : renderer.render(scene, camera)));
  const r = readout();
  readEl.innerHTML = `${r.candidate}\ndistance ${r.distance} m · ${r.tris} triangles · ${r.light} light · ${r.pose}${r.face ? ` · face ${r.face}` : ''}${r.torch ? ' · flashlight on' : ''}\n` +
    r.features.map((f) => `<span class="${f.visible ? 'y' : 'n'}">${f.visible ? '✔' : '✘'} ${f.name}</span>  ${f.visible ? `${f.partsSeen} parts · ${f.px} px` : 'not visible'}`).join('\n');
}
if (state.light !== 'dark' && state.light !== 'sheet' && !q.has('torch')) flashlight.toggle();     // judge the lit setups by their own light
if (q.get('torch') === '0' && flashlight.on) flashlight.toggle();
if (q.get('torch') === '1' && !flashlight.on) flashlight.toggle();
apply();
renderer.setAnimationLoop(frame);

window.__gym = {
  THREE, scene, camera, renderer, flashlight, models, state, readout,
  set(o = {}) {
    Object.assign(state, Object.fromEntries(Object.entries(o).filter(([k]) => k in state)));
    if (o.torch != null && o.torch !== flashlight.on) flashlight.toggle();
    if (o.yaw != null) yaw = o.yaw; if (o.pitch != null) pitch = o.pitch;
    apply(); frame(); return readout();
  },
  /** #201 run the current pose's motion for secs (fixed steps), e.g. to catch the swipe mid-sweep. */
  animate(secs, restart = true) { const m = creature(); if (restart) { m.userData.setPose('idle'); m.userData.setPose(state.pose); } for (let t = 0; t < secs; t += 1 / 60) m.userData.animate(1 / 60, POSE_SPEED[state.pose] ?? 0, state.pose); pixels.frame(() => (state.light === 'sheet' ? look.render(scene, camera) : renderer.render(scene, camera))); return readout(); },
};
