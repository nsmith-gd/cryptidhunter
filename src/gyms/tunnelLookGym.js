import * as THREE from 'three';
import { LOOK, LookPost, lightVolume } from '../art/look.js';
import { TUNNEL_GRADE, applyTunnelGrade } from '../l01/tunnelAtmosphere.js';
import { pixelMaterial } from '../art/pixelTex.js';
import { PixelPipeline } from '../render/pixelPipeline.js';
import { PerfReadout } from '../render/perfReadout.js';   // #238 ?perf
import { Flashlight } from '../flashlight.js';
import { buildTunnelMap, brickTexture, floorTexture, vaultTexture } from '../l01/tunnelMap.js';
import { sewerBrickTexture, sewerFloorTexture, sewerVaultTexture } from '../l01/sewerArt.js';
import { addBeatLights } from '../l01/beatLights.js';
import { addSewerVolumes } from '../l01/sewerVolumes.js';
import { layoutFor, cellToWorld, CEILING } from '../l01/tunnelLayout.js';
import { stream, setSeed } from '../core/rng.js';
import { installCrashGuard } from '../core/crashGuard.js';
import { backToMenuLink } from '../menu.js';
import { buildTorchViewmodel, VIEWMODEL_FILL } from '../l01/handGear.js';
import { TORCH_LOOK, applyTorchBeam, holdTorch, createHeadBob, torchDrawLook } from '../l01/torchLook.js';
import { buildAirDust, dustSourcesFromLights, sceneDustLights } from '../l01/airDust.js';   // #298
import { addBuildStamp } from '../buildStamp.js';   // #258
import { Fauna, FAUNA } from '../l01/fauna.js';
import { buildLevelPuddles, PUDDLES } from '../l01/puddles.js';   // #241

// Tunnel look gym (#205): gyms/tunnel-look.html. One segment of Level 1 (the collapsed entrance stair,
// the straight brick run and the painted junction) built by the game's own tunnel code, lit and posted
// through the look kit (#180) exactly as Level 1 does (#216): violet-over-ultramarine ambient, the beat
// lights with their visible cones, ultramarine haze, the 540-row LookPost chain. On top of that the
// segment gets the board's two missing lights: a caged work lamp in the run (toggle) and a cold
// storm-drain shaft, so warm and cold can both be judged.
// Live controls: pixel filter, render scale (rows), texel density (32 vs 64 px/m), palette quantise,
// fog density and colour, torch intensity and cone, work lamp, exposure, and BEFORE/AFTER (the #216
// sewer textures vs the #206 tunnel material set with arch ribs, kerb and waterline band). Readout: FPS, draw calls, triangles.
// Keys 1-4: the four framed reference cameras that match the shots on the #204 reference board.
// #243 Rats and bats: Spawn rats (a group at the wall ahead), Trigger bats (the junction roost), sliders for
// rats per group and how close you can get before they flee; with sound once you've clicked the page.
// Capture saves a PNG of the current view. Mouse-look on click, WASD to walk (no collisions).
installCrashGuard();
const q = new URLSearchParams(location.search);

// ---- renderer, scene, camera: as Level 1 -----------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(LOOK.render.fov, 1, LOOK.render.near, 120);
camera.rotation.order = 'YXZ';
scene.add(camera);
const gymAmbient = new THREE.HemisphereLight(LOOK.light.hemisphere.sky, LOOK.light.hemisphere.ground, 1.6); scene.add(gymAmbient);
setSeed(101);
const layout = layoutFor(stream('l01-layout'));
const map = buildTunnelMap(scene, layout, { collapsed: true });
map.collapse();                                       // the entrance stair has caved in (the first-attempt state)
const beat = addBeatLights(scene, map);
scene.fog = new THREE.FogExp2(LOOK.light.fog.color, 0.045);
scene.background = new THREE.Color(LOOK.palette.ultramarineShadow.hex);

// ---- the segment's extra lights: a caged work lamp in the run and a cold storm-drain shaft --------------
const W = (x, y) => cellToWorld({ x, y });
const lampAt = W(32, 5.6);
const workLamp = new THREE.Group(); workLamp.name = 'work-lamp';
{
  const p = new THREE.Vector3(lampAt.x - 1.3, CEILING - 0.35, lampAt.z);   // hung on the west wall
  const light = new THREE.PointLight(LOOK.light.practical.color, LOOK.light.practical.intensity, LOOK.light.practical.distance, LOOK.light.practical.decay);
  light.position.copy(p);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: LOOK.palette.warmHot.hex, toneMapped: false }));
  bulb.position.copy(p);
  const cage = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.24), new THREE.MeshStandardMaterial({ color: '#3a2a1a', roughness: 0.9, wireframe: true }));
  cage.position.copy(p);
  const cone = lightVolume({ color: LOOK.palette.practicalWarm.hex, length: p.y, radiusTop: 0.12, radiusBottom: 1.5, opacity: 0.16 });
  cone.position.copy(p);
  workLamp.add(light, bulb, cage, cone);
  scene.add(workLamp);
}
const drainAt = W(32, 7.7);
{
  const p = new THREE.Vector3(drainAt.x + 0.9, CEILING - 0.02, drainAt.z);   // a grate off-centre, east side of the run
  const cold = q.has('violet') ? LOOK.palette.coldFill.hex : TUNNEL_GRADE.coldWhite;   // #226: cold white, not lavender
  const spot = new THREE.SpotLight(cold, 60, 10, 0.5, 0.35, 1.3);
  spot.position.copy(p); spot.target.position.set(p.x, 0, p.z); spot.name = 'storm-drain';
  const grate = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ color: '#141a40' }));
  grate.rotation.x = Math.PI / 2; grate.position.copy(p).add(new THREE.Vector3(0, -0.01, 0));
  const shaft = lightVolume({ color: q.has('violet') ? LOOK.palette.moonShaft.hex : TUNNEL_GRADE.coldWhite, length: p.y, radiusTop: 0.45, radiusBottom: 0.55, opacity: 0.14, sides: 8 });
  shaft.position.copy(p);
  scene.add(spot, spot.target, grate, shaft);
}
addSewerVolumes(scene, beat);
// #241 the puddles, as Level 1 (sunk, wet-ringed, mirroring the beat lights and the torch); tuned from the panel.
const puddles = buildLevelPuddles(scene, { lights: Object.values(beat ?? {}).filter((l) => l?.isLight && !l.isAmbientLight && !l.isHemisphereLight), exposure: Number(q.get('exposure')) || 2.8 });

// ---- #243 rats and bats (Level 1's fauna, same code); its own audio once the page is clicked --------------------
let faunaCtx = null, faunaOut = null;
function faunaAudio() {
  if (faunaCtx) { if (faunaCtx.state !== 'running') faunaCtx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  faunaCtx = new AC(); faunaOut = faunaCtx.createGain(); faunaOut.gain.value = 0.9; faunaOut.connect(faunaCtx.destination);
}
addEventListener('pointerdown', faunaAudio);
const fauna = new Fauna({ scene, grid: layout.grid, rand: stream('l01-fauna'), audio: { ctx: () => faunaCtx, dest: () => faunaOut },
  route: [W(32, 4), W(32, 8)], avoid: [W(32, 2.9)], onEvent: (type, d) => { faunaLog = `${type.replace('fauna-', '')}: ${d.why}${d.distance != null ? ` at ${d.distance} m` : ''}`; } });
let faunaLog = 'none yet';

// ---- the torch (the game's flashlight, set up as in Level 1) --------------------------------------------
const flashlight = new Flashlight(camera, { locked: false })   // the gym owns F (torch on/off via the Flashlight slider state);
flashlight.batteryLife = Infinity; flashlight.baseIntensity = TORCH_LOOK.beam.intensity;
torchDrawLook(flashlight.light);   // #258 the same torch look as Level 1's draw (torchLook.js)
// #298 No torch-only lens dust: the air's own dust hangs in the lamp pools and the storm-drain shaft, the same torch on or off.
const airDust = buildAirDust({ scene, sources: dustSourcesFromLights(sceneDustLights(scene)) });
// #239 the held torch (lower right, unlit like Level 1's) and the head bob, both live below.
const torchModel = holdTorch(buildTorchViewmodel({ on: true }));
torchModel.traverse((o) => { if (o.isMesh && o.material?.isMeshStandardMaterial) o.material = new THREE.MeshBasicMaterial({ map: o.material.map, color: VIEWMODEL_FILL, fog: false }); });
camera.add(torchModel);
const headBob = createHeadBob({ camera, model: torchModel });

// ---- materials: BEFORE (#216 sewer textures) vs AFTER (#206 material set), via map.setMaterials ----------------
const meshes = { walls: scene.getObjectByName('l01-walls'), floor: scene.getObjectByName('l01-floor'), vault: scene.getObjectByName('l01-vault') };
const dressing = scene.getObjectByName('sewer-dressing');
const after = { walls: meshes.walls.material, floor: meshes.floor.material, vault: meshes.vault.material };
// The old wall UVs ran v = height / 2 m; the new ones run 0..1 floor to vault, so the old brick repeats CEILING / 2 times up the wall.
const before = { walls: pixelMaterial(brickTexture(), { repeat: [1, CEILING / 2] }), floor: pixelMaterial(floorTexture()), vault: pixelMaterial(vaultTexture()) };
before.walls.side = THREE.DoubleSide;
const baseRepeat = new Map();
for (const set of [after, before]) for (const m of Object.values(set)) if (m.map) baseRepeat.set(m, m.map.repeat.clone());

// ---- the picture chain: pixel pipeline + LookPost, as Level 1 ----------------------------------------------
const state = {
  pixel: !q.has('nopixel'), rows: Number(q.get('rows')) || LOOK.render.rows, texel: 32, quantise: true, fogDensity: 0.045, fogColor: q.has('violet') ? LOOK.light.fog.color : TUNNEL_GRADE.haze,
  torch: q.get('torch') === '0' ? 0 : TORCH_LOOK.beam.intensity, torchCone: TORCH_LOOK.beam.outerDeg, fov: Number(q.get('fov')) || TORCH_LOOK.fov, bob: q.has('bob') ? Number(q.get('bob')) : 1, cookie: q.get('cookie') ?? TORCH_LOOK.beam.cookie, workLamp: q.get('lamp') !== '0', exposure: Number(q.get('exposure')) || 2.8, mode: q.get('mode') === 'before' ? 'before' : 'after', cam: Number(q.get('cam')) || 1,
  ratCount: FAUNA.rats.perGroup, fleeDist: FAUNA.rats.fleeDist, airDust: q.has('air') ? Number(q.get('air')) : 1,
  wetness: PUDDLES.wetness, reflect: PUDDLES.reflect, ripple: PUDDLES.ripple,
};
const pixels = new PixelPipeline({ renderer, camera, rows: state.rows });
const look = new LookPost(renderer, { managed: false, exposure: state.exposure });
pixels.onResize((w, h) => look.setSize(w, h));
document.body.style.background = LOOK.render.letterbox;
// #226 Level 1's tunnel grade (no purple): the same ambient, haze and post darks as the game (?violet: the old grade).
if (!q.has('violet')) applyTunnelGrade({ ambient: gymAmbient, post: look });

function apply() {
  // Materials.
  // #206: BEFORE is the #216 sewer set, AFTER the #206 tunnel material set with its trim (the map's own switch).
  const set = after;
  map.setMaterials(state.mode);
  if (dressing) dressing.visible = true;
  // Texel density (BEFORE set only; the #206 set is authored at 64 px/m): 64 tiles the #216 textures twice as often.
  const k = state.texel / 32;
  for (const m of Object.values(set)) if (m.map) { const r = baseRepeat.get(m); m.map.repeat.set(r.x * k, r.y * k); m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; m.map.needsUpdate = true; }
  // Pixel filter and render scale.
  pixels.rows = state.rows; pixels.forcedScale = state.pixel ? null : 1; pixels.snap = state.pixel; pixels.resize();
  // Palette quantise.
  look.quantise = state.quantise;
  // Fog, torch, lamp, exposure.
  scene.fog.density = state.fogDensity; scene.fog.color.set(state.fogColor); scene.background.set(state.fogColor);
  flashlight.baseIntensity = state.torch; if ((state.torch > 0) !== flashlight.on) flashlight.toggle();
  torchDrawLook(flashlight.light, { outerDeg: state.torchCone });   // #258 shared look; the slider only overrides the cone
  // #239 Camera and beam: field of view, head bob (x the 2.5 cm default), the beam's pixel cookie.
  if (camera.fov !== state.fov) { camera.fov = state.fov; camera.updateProjectionMatrix(); }
  headBob.amp = TORCH_LOOK.bob.amp * state.bob;
  if ((flashlight.light.userData.cookie ?? '') !== state.cookie) { applyTorchBeam(flashlight.light, { cookie: state.cookie }); flashlight.light.userData.cookie = state.cookie; torchDrawLook(flashlight.light, { outerDeg: state.torchCone }); }
  torchModel.userData.setOn?.(state.torch > 0);
  workLamp.visible = state.workLamp;
  look.exposure = state.exposure;
  syncPanel();
}

// ---- the four framed reference cameras (#204 board) ---------------------------------------------------------
const CAMS = {
  1: { name: '1 · Brick run (board A: warm torch-on-brick)', at: W(32, 3.35), look: [W(32, 10), 1.25] },
  2: { name: '2 · Junction sign (board A: the gap shot at the heron mural)', at: W(32, 8.1), look: [W(32, 10.45), 1.6] },
  3: { name: '3 · Storm drain (board B: cold shaft and wet concrete)', at: W(31.85, 6.15), look: [W(32.22, 7.7), 1.2] },
  4: { name: '4 · Collapse in one key light (board C: near-black, one hard key)', at: W(32, 2.9), look: [W(32, 1.0), 0.8] },
};
let yaw = 0, pitch = 0;
const pos = new THREE.Vector3();
function setCam(n) {
  const c = CAMS[n]; if (!c) return;
  state.cam = n;
  pos.set(c.at.x, LOOK.render.eye, c.at.z);
  const [t, ty] = c.look, dx = t.x - pos.x, dz = t.z - pos.z;
  yaw = Math.atan2(-dx, -dz); pitch = Math.atan2(ty - LOOK.render.eye, Math.hypot(dx, dz));
  syncPanel();
}

// ---- panel ---------------------------------------------------------------------------------------------------
const css = document.createElement('style');
css.textContent = `
#tl-panel { position: fixed; right: 10px; top: 10px; width: 300px; background: #0c0b1ee6; color: #e0dcd0; font: 12px monospace; padding: 10px 12px; border: 1px solid #2a1a6a; line-height: 1.75; z-index: 3; }
#tl-panel b { color: #f0b040; } #tl-panel input[type=range] { width: 130px; vertical-align: middle; }
#tl-panel button { font: 12px monospace; background: #141a40; color: #e0dcd0; border: 1px solid #5a5ab0; padding: 2px 7px; cursor: pointer; margin: 1px 2px 1px 0; }
#tl-panel button.on { background: #8a6010; border-color: #f0b040; color: #fff2c0; }
#tl-read { position: fixed; left: 10px; top: 10px; color: #e0dcd0; font: 12px monospace; text-shadow: 0 0 3px #0c0b1e; white-space: pre; pointer-events: none; z-index: 3; }
#tl-help { position: fixed; left: 10px; bottom: 40px; color: #8a88a8; font: 11px monospace; pointer-events: none; z-index: 3; }`;
document.head.append(css);
const panel = document.createElement('div'); panel.id = 'tl-panel';
const slider = (id, label, min, max, step) => `${label} <input id="${id}" type="range" min="${min}" max="${max}" step="${step}"> <span id="${id}-v"></span><br>`;
panel.innerHTML = `<b>TUNNEL LOOK GYM</b><br>
Materials <button data-mode="before">BEFORE</button><button data-mode="after">AFTER</button><br>
Camera <button data-cam="1">1</button><button data-cam="2">2</button><button data-cam="3">3</button><button data-cam="4">4</button><br>
<label><input id="tl-pixel" type="checkbox"> pixel filter</label> · <label><input id="tl-quant" type="checkbox"> palette quantise</label><br>
Render scale <button data-rows="360">360</button><button data-rows="540">540</button><button data-rows="720">720</button><br>
Texel density <button data-texel="32">32 px/m</button><button data-texel="64">64 px/m</button><br>
${slider('tl-fog', 'Fog density', 0, 0.12, 0.005)}Fog colour <input id="tl-fogc" type="color"><br>
<button id="tl-torchbtn">Flashlight on/off</button> ${slider('tl-air', 'Air dust ×', 0, 2, 0.1)}${slider('tl-torch', 'Flashlight', 0, 120, 1)}${slider('tl-cone', 'Flashlight cone°', 10, 45, 1)}<b>Camera</b> (#239)<br>${slider('tl-fov', 'Field of view°', 60, 90, 1)}${slider('tl-bob', 'Head bob ×', 0, 2, 0.1)}Beam cookie <button data-cookie="oldtorch">old flashlight</button><button data-cookie="reflector">reflector</button><button data-cookie="plain">plain</button><br>
<label><input id="tl-lamp" type="checkbox"> work lamp</label><br>
${slider('tl-exp', 'Exposure', 0.5, 6, 0.1)}<b>Rats &amp; bats</b> (#243)<br>
<button id="tl-rats">Spawn rats</button><button id="tl-bats">Trigger bats</button><button id="tl-fauna-reset">Reset</button><br>
${slider('tl-ratn', 'Rats per group', 1, 8, 1)}${slider('tl-flee', 'Flee distance m', 1, 10, 0.5)}<b>Puddles</b> (#241)<br>
${slider('tl-wet', 'Wetness', 0, 2, 0.05)}${slider('tl-refl', 'Reflection', 0, 2, 0.05)}${slider('tl-rip', 'Ripple', 0, 2, 0.05)}<button id="tl-splash">Splash nearest</button><br>
<button id="tl-capture" style="margin-top:6px">Capture PNG</button> <a id="tl-dl" style="color:#5aa0ff"></a>`;
document.body.append(panel);
const readEl = document.createElement('div'); readEl.id = 'tl-read'; document.body.append(readEl);
const help = document.createElement('div'); help.id = 'tl-help';
help.textContent = '1-4 reference cameras · B before/after · P pixel filter · Q quantise · L work lamp · F flashlight · click to look, WASD to walk (Shift: sprint)';
document.body.append(help);
document.body.append(backToMenuLink({ href: '../' }));
addBuildStamp({ corner: { left: '8px', bottom: '22px' } });   // #258 clear of the help line
const $ = (id) => document.getElementById(id);
panel.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.mode) state.mode = b.dataset.mode;
  if (b.dataset.cam) { setCam(Number(b.dataset.cam)); return; }
  if (b.dataset.rows) state.rows = Number(b.dataset.rows);
  if (b.dataset.texel) state.texel = Number(b.dataset.texel);
  if (b.dataset.cookie) state.cookie = b.dataset.cookie;
  if (b.id === 'tl-torchbtn') { state.torch = state.torch > 0 ? 0 : TORCH_LOOK.beam.intensity; apply(); return; }   // #298
  if (b.id === 'tl-capture') { capture(); return; }
  if (b.id === 'tl-rats') { spawnRats(); return; }
  if (b.id === 'tl-bats') { triggerBats(); return; }
  if (b.id === 'tl-splash') { splashNearest(); return; }
  if (b.id === 'tl-fauna-reset') { fauna.reset(); faunaLog = 'reset'; return; }
  apply();
});
const bindRange = (id, key) => $(id).addEventListener('input', (e) => { state[key] = Number(e.target.value); apply(); });
bindRange('tl-fog', 'fogDensity'); bindRange('tl-torch', 'torch'); bindRange('tl-cone', 'torchCone'); bindRange('tl-exp', 'exposure'); bindRange('tl-fov', 'fov'); bindRange('tl-bob', 'bob'); bindRange('tl-ratn', 'ratCount'); bindRange('tl-flee', 'fleeDist'); bindRange('tl-wet', 'wetness'); bindRange('tl-refl', 'reflect'); bindRange('tl-rip', 'ripple'); bindRange('tl-air', 'airDust');
$('tl-fogc').addEventListener('input', (e) => { state.fogColor = e.target.value; apply(); });
$('tl-pixel').addEventListener('change', (e) => { state.pixel = e.target.checked; apply(); });
$('tl-quant').addEventListener('change', (e) => { state.quantise = e.target.checked; apply(); });
$('tl-lamp').addEventListener('change', (e) => { state.workLamp = e.target.checked; apply(); });
function syncPanel() {
  for (const b of panel.querySelectorAll('button')) b.classList.toggle('on', b.dataset.mode === state.mode || Number(b.dataset.cam) === state.cam || Number(b.dataset.rows) === state.rows || Number(b.dataset.texel) === state.texel || b.dataset.cookie === state.cookie || (b.id === 'tl-torchbtn' && state.torch > 0));
  $('tl-pixel').checked = state.pixel; $('tl-quant').checked = state.quantise; $('tl-lamp').checked = state.workLamp;
  for (const [id, key, f] of [['tl-fog', 'fogDensity', 3], ['tl-torch', 'torch', 0], ['tl-cone', 'torchCone', 0], ['tl-exp', 'exposure', 1], ['tl-fov', 'fov', 0], ['tl-bob', 'bob', 1], ['tl-ratn', 'ratCount', 0], ['tl-flee', 'fleeDist', 1], ['tl-wet', 'wetness', 2], ['tl-refl', 'reflect', 2], ['tl-rip', 'ripple', 2], ['tl-air', 'airDust', 1]]) { $(id).value = state[key]; $(`${id}-v`).textContent = Number(state[key]).toFixed(f); }
  $('tl-fogc').value = new THREE.Color(state.fogColor).getHexString().replace(/^/, '#');
}
function spawnRats() {
  faunaAudio();
  const g = fauna.spawnRatsNear(pos, state.ratCount, { x: -Math.sin(yaw), z: -Math.cos(yaw) });
  faunaLog = g ? `${state.ratCount} rats at the wall ${Math.hypot(g.spot.x - pos.x, g.spot.z - pos.z).toFixed(1)} m off` : 'no wall spot near';
  return g;
}
function splashNearest() {
  const near = puddles.spots.map((p, i) => [i, Math.hypot(p.x - pos.x, p.z - pos.z)]).sort((a, b) => a[1] - b[1])[0];
  if (near) { const p = puddles.spots[near[0]]; puddles.splash(p.x, p.z, 1); }
  return near?.[0] ?? -1;
}
function triggerBats() { faunaAudio(); return fauna.burstBats('gym button', pos, { force: true }); }
function capture() {
  const url = renderer.domElement.toDataURL('image/png');
  const a = $('tl-dl'); a.href = url; a.download = `tunnel-look-cam${state.cam}-${state.mode}.png`; a.textContent = 'saved';
  a.click();
  return url;
}
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') return;
  const k = e.code;
  if (/^Digit[1-4]$/.test(k)) { setCam(Number(k.slice(-1))); return; }
  if (k === 'KeyB') state.mode = state.mode === 'before' ? 'after' : 'before';
  else if (k === 'KeyP') state.pixel = !state.pixel;
  else if (k === 'KeyQ') state.quantise = !state.quantise;
  else if (k === 'KeyL') state.workLamp = !state.workLamp;
  else if (k === 'KeyF') { state.torch = state.torch > 0 ? 0 : TORCH_LOOK.beam.intensity; }
  else { keys.add(k); return; }
  apply();
});
const keys = new Set();
addEventListener('keyup', (e) => keys.delete(e.code));
renderer.domElement.addEventListener('click', () => renderer.domElement.requestPointerLock?.());
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== renderer.domElement) return;
  yaw -= e.movementX * 0.0022; pitch = Math.max(-1.3, Math.min(1.3, pitch - e.movementY * 0.0022));
});

// ---- loop + readout -------------------------------------------------------------------------------------------
const clock = new THREE.Clock();
let fps = 60;
const perf = PerfReadout.fromQuery(renderer, scene, undefined, { corner: { left: '8px', bottom: '58px' } });   // clear of the gym's panel (top right) and help line
function frame() {
  perf?.frameStart();
  const dt = Math.min(0.05, clock.getDelta());
  fps += ((dt > 0 ? 1 / dt : 60) - fps) * 0.08;
  const fwd = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), side = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  const walk = keys.has('ShiftLeft') ? 6.0 : 3.2;   // #239: Level 1's walk / sprint, so the bob reads at game pace
  if (fwd || side) { pos.x += (-Math.sin(yaw) * fwd + Math.cos(yaw) * side) * walk * dt; pos.z += (-Math.cos(yaw) * fwd - Math.sin(yaw) * side) * walk * dt; }
  camera.position.copy(pos); camera.rotation.set(pitch, yaw, 0, 'YXZ');
  headBob.update(dt, { speed: fwd || side ? walk : 0 });
  flashlight.update(dt);
  airDust.scale = state.airDust; airDust.update(dt, pos);   // #298: never reads the torch
  fauna.update(dt, { pos, cam: camera, torchOn: state.torch > 0, noise: fwd || side ? (keys.has('ShiftLeft') ? 1 : 0.45) : 0, fleeDist: state.fleeDist });
  if (faunaCtx) { const L = faunaCtx.listener, f = camera.getWorldDirection(new THREE.Vector3());
    if (L.positionX) { L.positionX.value = pos.x; L.positionY.value = pos.y; L.positionZ.value = pos.z; L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    else { L.setPosition(pos.x, pos.y, pos.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0); } }
  puddles.set({ wetness: state.wetness, reflect: state.reflect, ripple: state.ripple });
  puddles.step(dt, { camera, flashlight: { light: flashlight.light, on: state.torch > 0 }, player: { position: pos, velocity: { x: fwd || side ? walk : 0, z: 0 } } });
  renderer.info.reset();
  pixels.frame(() => look.render(scene, camera));
  const i = renderer.info.render;
  readEl.textContent = `${CAMS[state.cam]?.name ?? 'free camera'}\n${state.mode.toUpperCase()} · ${Math.round(fps)} FPS · ${i.calls} draw calls · ${i.triangles.toLocaleString()} triangles\n` +
    `${pixels.width}×${pixels.height} render${state.pixel ? '' : ' (pixel filter off)'} · ${state.texel} px/m · quantise ${state.quantise ? 'on' : 'off'} · exposure ${state.exposure}\nfauna: ${fauna.rats.filter((r) => r.state === 'idle').length} rats sitting · bats ${fauna.batsDone ? 'out' : 'roosting'} · last ${faunaLog}`;
  perf?.frameEnd();
}
setCam(state.cam);
apply();
renderer.setAnimationLoop(frame);
window.__look = { airDust, puddles, splashNearest, perf, fauna, spawnRats, triggerBats, pos, get yaw() { return yaw; }, set yaw(v) { yaw = v; }, get pitch() { return pitch; }, set pitch(v) { pitch = v; }, THREE, scene, camera, renderer, state, apply, setCam, capture, CAMS, headBob, torchModel, get info() { return { ...renderer.info.render }; }, get readout() { return readEl.textContent; }, frame };
