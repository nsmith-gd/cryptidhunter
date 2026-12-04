import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LOOK, LookPost, lightRig, lookMaterial, emitterLinear } from '../art/look.js';
import { PixelPipeline } from '../render/pixelPipeline.js';
import { APARTMENT, buildSpareRoomCorner } from '../apartment/apartmentLook.js';
import { installCrashGuard } from '../core/crashGuard.js';
import { backToMenuLink } from '../menu.js';
import { addBuildStamp } from '../buildStamp.js';

// Spare room gym (#304): gyms/apartment.html. The Toronto spare room from the #303 board (apartmentLook.js:
// 3 x 4 m, 2.45 m ceiling, desk lamp + sodium streetlight through the window) as a walkable greybox, posted
// through the same chain as the tunnel look gym (PixelPipeline + LookPost, 540 rows, exposure 3.2).
// Five stations as plain blockouts, each with a floating label: 1 case board (wall), 2 desk + computer,
// 3 storage shelf + packing table, 4 gear bench, 5 front door (departure).
// Panel: lamp warmth (K) and intensity, window night/dusk, exposure, pixel rows, fog, camera presets 1-4.
// ?clean hides the HUD (labels stay: they are the greybox), ?nolabels hides the labels, ?cam=N picks a preset.
// Click to look, WASD to walk (Shift: faster); the room's walls stop you.
installCrashGuard();
const q = new URLSearchParams(location.search);
const P = LOOK.palette;

// ---- renderer, scene, camera ----------------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(APARTMENT.fov, 1, LOOK.render.near, 60);
camera.rotation.order = 'YXZ';
scene.add(camera);
const rig = lightRig(scene);
rig.key.intensity = 0; rig.key.castShadow = false;   // indoors: the moon key stays outside; the room's own lights do the work
scene.fog = new THREE.FogExp2(APARTMENT.fog.color, APARTMENT.fog.density);
scene.background = new THREE.Color(APARTMENT.fog.color);

const room = buildSpareRoomCorner();
scene.add(room);
const { lamp: lampLight, street, spill, sky } = room.userData.lights;
const parts = room.userData.parts, B = room.userData.bounds;

// ---- station blockouts (greybox: flat look materials, chamfered boxes) -------------------------------------
const grey = (hex) => lookMaterial({ color: hex });
const box = (w, h, d, mat, x, y, z, parent = room) => {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 1, Math.min(0.01, w / 4, h / 4, d / 4)), mat);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
};
const G = { light: grey('#8a8898'), mid: grey('#66646e'), dark: grey('#46444e'), warm: grey('#8e6c40'), wood: grey('#74502e') };
const stations = [];
const station = (n, name, sub, anchor) => stations.push({ n, name, sub, anchor: new THREE.Vector3(...anchor) });

// 1 · Case board: the corkboard over the desk (from #303); the label sits above it.
const bp = parts.board.position;
station(1, 'Case board', 'pin evidence, plan the hunt', [bp.x, bp.y + 0.55, bp.z - 0.1]);

// 2 · Desk + computer: monitor on a stand, keyboard, tower under the desk, a chair.
const dp = parts.desk.position;
const screen = box(0.52, 0.32, 0.035, G.dark, dp.x + 0.25, 1.03, dp.z + 0.18);
const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.47, 0.27), lookMaterial({ kind: 'emitter', color: '#2a3a8a' }));
glow.position.set(screen.position.x, screen.position.y, screen.position.z - 0.019); glow.rotation.y = Math.PI; room.add(glow);
box(0.05, 0.14, 0.05, G.dark, dp.x + 0.25, 0.82, dp.z + 0.2); box(0.2, 0.015, 0.14, G.dark, dp.x + 0.25, 0.762, dp.z + 0.2);
box(0.42, 0.02, 0.14, G.mid, dp.x + 0.2, 0.765, dp.z - 0.1);
box(0.19, 0.42, 0.42, G.dark, dp.x + 0.45, 0.21, dp.z + 0.05);
const chair = new THREE.Group(); chair.position.set(dp.x + 0.15, 0, dp.z - 0.6); chair.rotation.y = 0.25; room.add(chair);
box(0.45, 0.06, 0.45, G.mid, 0, 0.47, 0, chair); box(0.45, 0.5, 0.05, G.mid, 0, 0.78, -0.2, chair); box(0.05, 0.44, 0.05, G.dark, 0, 0.22, 0, chair);
const screenLight = new THREE.PointLight('#5a5ab0', 0.25, 1.3, 2); screenLight.position.set(screen.position.x, 1.0, screen.position.z - 0.3); room.add(screenLight);
station(2, 'Desk + computer', 'research, the map, email', [dp.x + 0.25, 1.32, dp.z - 0.05]);

// 3 · Storage shelf (from #303) + packing table along the left wall.
const sp = parts.shelf.position;
const pack = new THREE.Group(); pack.position.set(B.x0 + 0.42, 0, sp.z - 1.25); room.add(pack);
box(0.7, 0.04, 1.2, G.wood, 0, 0.88, 0, pack);
for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.05, 0.86, 0.05, G.dark, sx * 0.3, 0.43, sz * 0.55, pack);
box(0.66, 0.03, 1.1, G.dark, 0, 0.25, 0, pack);
box(0.4, 0.26, 0.34, G.warm, 0.02, 1.03, 0.2, pack);                       // an open box being packed
box(0.08, 0.05, 0.08, G.light, -0.05, 0.925, -0.3, pack);                   // tape roll
box(0.3, 0.2, 0.3, G.warm, 0, 0.38, -0.25, pack);                           // flat-packed boxes underneath
// A battery lantern on the packing table: the station's own small warm practical (the room's front half has no other light).
const lantern = box(0.1, 0.16, 0.1, lookMaterial({ kind: 'emitter', color: P.sodiumMid.hex }), 0.1, 0.98, -0.35, pack);
const lanternLight = new THREE.PointLight(P.sodiumMid.hex, 0.4, 1.6, 2); lanternLight.position.set(0.15, 1.15, -0.35); pack.add(lanternLight);
station(3, 'Shelf + packing table', 'store finds, pack the kit', [B.x0 + 0.45, 1.75, sp.z - 0.55]);

// 4 · Gear bench on the right wall: a low bench, a pegboard, gear blocks (camera, flashlight, pack, boots).
const bench = new THREE.Group(); bench.position.set(B.x1 - 0.3, 0, -1.0); room.add(bench);
box(0.42, 0.04, 1.4, G.wood, 0, 0.45, 0, bench);
for (const sz of [-1, 1]) box(0.38, 0.43, 0.04, G.dark, 0, 0.215, sz * 0.66, bench);
box(0.02, 0.7, 1.2, G.mid, 0.2, 1.35, 0, bench);                             // pegboard
box(0.16, 0.11, 0.1, G.dark, -0.02, 0.53, -0.4, bench);                       // camera
const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.22, 8), G.light); fl.rotation.x = Math.PI / 2; fl.position.set(-0.05, 0.5, -0.1); bench.add(fl);
box(0.3, 0.42, 0.22, G.warm, 0, 0.68, 0.35, bench);                           // backpack
box(0.12, 0.14, 0.28, G.dark, -0.08, 0.07, 0.25, bench); box(0.12, 0.14, 0.28, G.dark, -0.08, 0.07, 0.42, bench);   // boots
for (const z of [-0.4, -0.15, 0.1]) box(0.05, 0.03, 0.03, G.light, 0.17, 1.5, z, bench);   // pegs
// A clamp work light on the pegboard, aimed down at the bench: the gear bench's practical.
box(0.08, 0.1, 0.1, G.dark, 0.12, 1.75, -0.55, bench);
const clamp = new THREE.SpotLight(P.practicalWarm.hex, 2.2, 2.2, THREE.MathUtils.degToRad(45), 0.5, 2); clamp.position.set(B.x1 - 0.2, 1.7, -1.55); clamp.target.position.set(B.x1 - 0.4, 0.45, -0.95); clamp.castShadow = true; room.add(clamp, clamp.target);
station(4, 'Gear bench', 'charge, swap and load gear', [B.x1 - 0.35, 1.9, -1.0]);

// 5 · Front door (departure) on the front wall.
const doorX = 0.75, dz = B.z0 + 0.065;
const doorMat = grey('#6a5048');
box(0.82, 2.03, 0.045, doorMat, doorX, 1.015, dz);
for (const [w, h, x, y] of [[0.07, 2.1, doorX - 0.45, 1.05], [0.07, 2.1, doorX + 0.45, 1.05], [0.97, 0.07, doorX, 2.1]]) box(w, h, 0.03, grey(P.beigePainted.hex), x, y, dz + 0.01);
const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), lookMaterial({ kind: 'metal', color: '#b0aac0' })); knob.position.set(doorX - 0.32, 1.0, dz + 0.05); room.add(knob);
box(0.6, 0.02, 0.4, grey('#46444e'), doorX, 0.01, dz + 0.3);                // mat
const hall = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.02), lookMaterial({ kind: 'emitter', color: P.sodiumDark.hex }));   // hall light under the door
hall.position.set(doorX, 0.012, dz + 0.03); room.add(hall);
const hallLight = new THREE.PointLight(P.sodiumDark.hex, 1.0, 2.4, 2); hallLight.position.set(doorX, 0.1, dz + 0.25); room.add(hallLight);   // the hall light under the door, on the floor
station(5, 'Front door', 'head out: departure', [doorX, 2.35, dz + 0.15]);

// ---- floating labels: canvas sprites, emitter-matched so they land on their hex through the post ---------------
const labels = new THREE.Group(); labels.name = 'station-labels'; scene.add(labels);
for (const s of stations) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#0c0b1e'; g.fillRect(0, 0, 384, 64); g.strokeStyle = '#f0b040'; g.lineWidth = 3; g.strokeRect(2, 2, 380, 60);
  g.fillStyle = '#f0b040'; g.font = 'bold 26px monospace'; g.fillText(`${s.n}`, 12, 30);
  g.fillStyle = '#e0dcd0'; g.fillText(s.name.toUpperCase(), 40, 30);
  g.fillStyle = '#8a88a8'; g.font = '17px monospace'; g.fillText(s.sub, 12, 53);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, fog: false, toneMapped: false, depthTest: false, sizeAttenuation: false });   // constant screen size: legible from across the room at 540 rows
  mat.color.setRGB(...emitterLinear('#ffffff'));
  const sp = new THREE.Sprite(mat); sp.scale.set(0.3, 0.05, 1); sp.position.copy(s.anchor); sp.renderOrder = 10;
  labels.add(sp);
}
labels.visible = !q.has('nolabels');

// ---- picture chain (as the tunnel look gym) ---------------------------------------------------------------------
const NIGHT = { glass: APARTMENT.sky.glass, sky: APARTMENT.skyFill.color, skyI: APARTMENT.skyFill.intensity, street: APARTMENT.street.intensity, hemi: rig.hemi.intensity };
const state = {
  rows: Number(q.get('rows')) || LOOK.render.rows, exposure: Number(q.get('exposure')) || LOOK.render.exposure,
  kelvin: Number(q.get('kelvin')) || 2700, lamp: q.has('lamp') ? Number(q.get('lamp')) : APARTMENT.lamp.intensity,
  window: q.get('window') === 'dusk' ? 'dusk' : 'night', fog: q.has('fog') ? Number(q.get('fog')) : APARTMENT.fog.density,
  cam: Number(q.get('cam')) || 1, pixel: !q.has('nopixel'),
};
const pixels = new PixelPipeline({ renderer, camera, rows: state.rows });
const look = new LookPost(renderer, { managed: false, exposure: state.exposure });
pixels.onResize((w, h) => look.setSize(w, h));
document.body.style.background = LOOK.render.letterbox;

// Lamp warmth: a blackbody-ish ramp through the palette's warm hexes (2700 K is the board's #f0b040).
const KELVIN = [[1800, '#e07030'], [2700, P.practicalWarm.hex], [3500, '#f8d890'], [4500, '#fff2e0']];
function kelvinColor(k) {
  const c = new THREE.Color();
  for (let i = 1; i < KELVIN.length; i++) if (k <= KELVIN[i][0] || i === KELVIN.length - 1) {
    const [k0, a] = KELVIN[i - 1], [k1, b] = KELVIN[i];
    return c.set(a).lerp(new THREE.Color(b), THREE.MathUtils.clamp((k - k0) / (k1 - k0), 0, 1));
  }
  return c;
}
// Window: night (the board) or dusk (a lavender sky, an ember band low in the glass, the street lamp warming up).
const dusk = { glass: '#4a3a8a', sky: '#8a6aa0', skyI: 1.4, street: 6, hemi: rig.hemi.intensity * 1.6 };
const w = parts.window;
const ember = new THREE.Mesh(new THREE.PlaneGeometry(w.x1 - w.x0, 0.16), lookMaterial({ kind: 'emitter', color: P.duskEmber.hex }));
ember.position.set((w.x0 + w.x1) / 2, w.sill + 0.12, w.z + 0.035); ember.rotation.y = Math.PI; room.add(ember);
const glassMats = { night: parts.glass.material, dusk: lookMaterial({ kind: 'emitter', color: dusk.glass }) };

function apply() {
  const warm = kelvinColor(state.kelvin);
  lampLight.color.copy(warm); lampLight.intensity = state.lamp;
  spill.color.copy(warm).lerp(new THREE.Color(APARTMENT.spill.color), 0.5); spill.intensity = APARTMENT.spill.intensity * (state.lamp / APARTMENT.lamp.intensity);
  parts.cone.visible = state.lamp > 0.05;
  const W8 = state.window === 'dusk' ? dusk : NIGHT;
  parts.glass.material = glassMats[state.window]; ember.visible = state.window === 'dusk';
  sky.color.set(W8.sky); sky.intensity = W8.skyI; street.intensity = W8.street; rig.hemi.intensity = W8.hemi;
  parts.shaft.visible = state.window === 'night';
  look.exposure = state.exposure;
  scene.fog.density = state.fog;
  pixels.rows = state.rows; pixels.forcedScale = state.pixel ? null : 1; pixels.snap = state.pixel; pixels.resize();
  syncPanel();
}

// ---- camera presets ---------------------------------------------------------------------------------------------
const CAMS = {
  1: { name: '1 · Doorway: the whole room', at: [0.55, -2.45], look: [-0.35, 1.25, 1.0] },
  2: { name: '2 · Desk + case board', at: [-0.15, -0.35], look: [-0.55, 1.3, 1.05] },
  3: { name: '3 · Shelf + packing table', at: [0.65, -1.75], look: [-1.25, 0.95, -0.2] },
  4: { name: '4 · Gear bench + front door', at: [-0.55, -0.1], look: [0.95, 0.9, -2.2] },
};
let yaw = 0, pitch = 0;
const pos = new THREE.Vector3();
function setCam(n) {
  const c = CAMS[n]; if (!c) return;
  state.cam = n;
  pos.set(c.at[0], APARTMENT.eye, c.at[1]);
  const [tx, ty, tz] = c.look, dx = tx - pos.x, dz2 = tz - pos.z;
  yaw = Math.atan2(-dx, -dz2); pitch = Math.atan2(ty - APARTMENT.eye, Math.hypot(dx, dz2));
  syncPanel();
}

// ---- HUD ----------------------------------------------------------------------------------------------------------
const clean = q.has('clean');
const css = document.createElement('style');
css.textContent = `
#ap-panel { position: fixed; right: 10px; top: 10px; width: 290px; background: #0c0b1ee6; color: #e0dcd0; font: 12px monospace; padding: 10px 12px; border: 1px solid #2a1a6a; line-height: 1.8; z-index: 3; }
#ap-panel b { color: #f0b040; } #ap-panel input[type=range] { width: 120px; vertical-align: middle; }
#ap-panel button { font: 12px monospace; background: #141a40; color: #e0dcd0; border: 1px solid #5a5ab0; padding: 2px 7px; cursor: pointer; margin: 1px 2px 1px 0; }
#ap-panel button.on { background: #8a6010; border-color: #f0b040; color: #fff2c0; }
#ap-read { position: fixed; left: 10px; top: 10px; color: #e0dcd0; font: 12px monospace; text-shadow: 0 0 3px #0c0b1e; white-space: pre; pointer-events: none; z-index: 3; }
#ap-help { position: fixed; left: 10px; bottom: 40px; color: #8a88a8; font: 11px monospace; pointer-events: none; z-index: 3; }`;
document.head.append(css);
const panel = document.createElement('div'); panel.id = 'ap-panel';
const slider = (id, label, min, max, step) => `${label} <input id="${id}" type="range" min="${min}" max="${max}" step="${step}"> <span id="${id}-v"></span><br>`;
panel.innerHTML = `<b>SPARE ROOM GYM</b> (#304 greybox)<br>
Camera <button data-cam="1">1</button><button data-cam="2">2</button><button data-cam="3">3</button><button data-cam="4">4</button><br>
<b>Desk lamp</b><br>${slider('ap-k', 'Warmth K', 1800, 4500, 50)}${slider('ap-lamp', 'Intensity', 0, 20, 0.5)}
Window <button data-win="night">night</button><button data-win="dusk">dusk</button><br>
${slider('ap-exp', 'Exposure', 0.5, 6, 0.1)}Pixel rows <button data-rows="360">360</button><button data-rows="540">540</button><button data-rows="720">720</button><br>
<label><input id="ap-pixel" type="checkbox"> pixel filter</label> · <label><input id="ap-labels" type="checkbox"> labels</label><br>
${slider('ap-fog', 'Fog', 0, 0.1, 0.005)}<button id="ap-capture">Capture PNG</button> <a id="ap-dl" style="color:#5aa0ff"></a>`;
const readEl = document.createElement('div'); readEl.id = 'ap-read';
const help = document.createElement('div'); help.id = 'ap-help';
help.textContent = '1-4 cameras · N night/dusk · P pixel filter · L labels · click to look, WASD to walk (Shift: faster)';
if (!clean) {
  document.body.append(panel, readEl, help, backToMenuLink({ href: '../' }));
  addBuildStamp({ corner: { left: '8px', bottom: '22px' } });
}
const $ = (id) => panel.querySelector(`#${id}`);
panel.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cam) { setCam(Number(b.dataset.cam)); return; }
  if (b.dataset.win) state.window = b.dataset.win;
  if (b.dataset.rows) state.rows = Number(b.dataset.rows);
  if (b.id === 'ap-capture') { capture(); return; }
  apply();
});
const bindRange = (id, key) => $(id).addEventListener('input', (e) => { state[key] = Number(e.target.value); apply(); });
bindRange('ap-k', 'kelvin'); bindRange('ap-lamp', 'lamp'); bindRange('ap-exp', 'exposure'); bindRange('ap-fog', 'fog');
$('ap-pixel').addEventListener('change', (e) => { state.pixel = e.target.checked; apply(); });
$('ap-labels').addEventListener('change', (e) => { labels.visible = e.target.checked; });
function syncPanel() {
  for (const b of panel.querySelectorAll('button')) b.classList.toggle('on', Number(b.dataset.cam) === state.cam || b.dataset.win === state.window || Number(b.dataset.rows) === state.rows);
  $('ap-pixel').checked = state.pixel; $('ap-labels').checked = labels.visible;
  for (const [id, key, f] of [['ap-k', 'kelvin', 0], ['ap-lamp', 'lamp', 1], ['ap-exp', 'exposure', 1], ['ap-fog', 'fog', 3]]) { $(id).value = state[key]; $(`${id}-v`).textContent = Number(state[key]).toFixed(f); }
}
function capture() {
  const url = renderer.domElement.toDataURL('image/png');
  const a = $('ap-dl'); a.href = url; a.download = `apartment-cam${state.cam}-${state.window}.png`; a.textContent = 'saved'; a.click();
  return url;
}
const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') return;
  const k = e.code;
  if (/^Digit[1-4]$/.test(k)) { setCam(Number(k.slice(-1))); return; }
  if (k === 'KeyN') state.window = state.window === 'night' ? 'dusk' : 'night';
  else if (k === 'KeyP') state.pixel = !state.pixel;
  else if (k === 'KeyL') labels.visible = !labels.visible;
  else { keys.add(k); return; }
  apply();
});
addEventListener('keyup', (e) => keys.delete(e.code));
renderer.domElement.addEventListener('click', () => renderer.domElement.requestPointerLock?.());
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== renderer.domElement) return;
  yaw -= e.movementX * 0.0022; pitch = Math.max(-1.3, Math.min(1.3, pitch - e.movementY * 0.0022));
});

// ---- loop ----------------------------------------------------------------------------------------------------------
const clock = new THREE.Clock();
let fps = 60;
const R = 0.25;   // body radius: the walls stop you this far off
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  fps += ((dt > 0 ? 1 / dt : 60) - fps) * 0.08;
  const fwd = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), side = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  const walk = keys.has('ShiftLeft') ? 2.6 : 1.4;   // indoor pace
  if (fwd || side) {
    pos.x += (-Math.sin(yaw) * fwd + Math.cos(yaw) * side) * walk * dt; pos.z += (-Math.cos(yaw) * fwd - Math.sin(yaw) * side) * walk * dt;
    pos.x = THREE.MathUtils.clamp(pos.x, B.x0 + 0.06 + R, B.x1 - 0.06 - R); pos.z = THREE.MathUtils.clamp(pos.z, B.z0 + 0.06 + R, B.z1 - 0.06 - R);
  }
  camera.position.copy(pos); camera.rotation.set(pitch, yaw, 0, 'YXZ');
  renderer.info.reset();
  pixels.frame(() => look.render(scene, camera));
  if (!clean) {
    const i = renderer.info.render;
    readEl.textContent = `${CAMS[state.cam]?.name ?? 'free camera'}\n${Math.round(fps)} FPS · ${i.calls} draw calls · ${i.triangles.toLocaleString()} triangles\n` +
      `${pixels.width}×${pixels.height} · exposure ${state.exposure.toFixed(1)} · lamp ${state.kelvin} K × ${state.lamp} · window ${state.window} · fog ${state.fog.toFixed(3)}\n` +
      `eye ${APARTMENT.eye} m · FOV ${APARTMENT.fov}° · room ${APARTMENT.room.width} × ${APARTMENT.room.depth} m · at (${pos.x.toFixed(2)}, ${pos.z.toFixed(2)})`;
  }
}
setCam(state.cam);
apply();
renderer.setAnimationLoop(frame);
window.__apt = { THREE, scene, camera, renderer, state, apply, setCam, capture, CAMS, stations, labels, room, pos, kelvinColor,
  get yaw() { return yaw; }, set yaw(v) { yaw = v; }, get pitch() { return pitch; }, set pitch(v) { pitch = v; }, get info() { return { ...renderer.info.render }; }, ready: true };
