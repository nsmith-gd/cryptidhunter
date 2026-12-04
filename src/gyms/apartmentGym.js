import * as THREE from 'three';
import { LOOK, LookPost, lightRig, lookMaterial, emitterLinear } from '../art/look.js';
import { PixelPipeline } from '../render/pixelPipeline.js';
import { APARTMENT, buildSpareRoomCorner } from '../apartment/apartmentLook.js';
import { buildCaseBoard, buildComputerDesk, buildShelfAndPack, buildBench, buildDoor } from '../apartment/stations.js';   // #305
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

// ---- the five stations (#305: src/apartment/stations.js) -----------------------------------------------------------
// Greybox blockouts that read by silhouette at 540 rows from the doorway and from 1.5 m. They replace the look
// board's own desk, corkboard and shelf; its red anglepoise stays (it is the room's key light), so the computer
// desk comes without a lamp of its own.
for (const k of ['desk', 'board', 'shelf']) parts[k].visible = false;
const S5 = { board: buildCaseBoard(), computer: buildComputerDesk({ lamp: false }), shelf: buildShelfAndPack(), bench: buildBench(), door: buildDoor() };
const WALL = 0.06;   // the walls are 12 cm thick, centred on the room's bounds
const put = (g, x, z, ry) => { g.position.set(x, 0, z); g.rotation.y = ry; room.add(g); g.updateMatrixWorld(true); return g; };
put(S5.board, -0.55, B.z1 - WALL, Math.PI);                  // back wall, over the desk, at eye level
put(S5.computer, -0.55, B.z1 - WALL, Math.PI);               // back wall, under the board (the window is to its right)
put(S5.shelf, B.x0 + WALL, -0.55, Math.PI / 2);              // left wall: the shelf unit, then the packing table towards the door
put(S5.bench, B.x1 - WALL, -1.0, -Math.PI / 2);              // right wall
put(S5.door, 0.75, B.z0 + WALL, 0);                          // front wall: out to the hall
const stations = [];
const local = (g, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(g.matrixWorld);
const station = (n, name, sub, key, anchor) => stations.push({ n, name, sub, key, group: S5[key], anchor });
station(1, 'Case board', 'pin evidence, plan the hunt', 'board', local(S5.board, 0, 2.15, 0.1));
station(2, 'Desk + computer', 'research, the map, email', 'computer', local(S5.computer, -0.25, 1.32, 0.45));
station(3, 'Shelf + packing table', 'store finds, pack the kit', 'shelf', local(S5.shelf, 0.05, 2.0, 0.3));
station(4, 'Gear bench', 'charge, swap and load gear', 'bench', local(S5.bench, 0, 2.0, 0.3));
station(5, 'Front door', 'head out: departure', 'door', local(S5.door, 0, 2.35, 0.15));
// The hall light under the door: a warm sliver on the floor (the door's own practical).
const hall = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.02), lookMaterial({ kind: 'emitter', color: P.sodiumDark.hex }));
hall.position.copy(local(S5.door, 0, 0.012, 0.03)); hall.rotation.x = -Math.PI / 2; room.add(hall);
const hallLight = new THREE.PointLight(P.sodiumDark.hex, 1.0, 2.4, 2); hallLight.position.copy(local(S5.door, 0, 0.1, 0.25)); room.add(hallLight);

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
// #305 Close-ups: stand where each station says (1.5 m out, eye 1.6 m) and look at it.
const LOOK_AT = { board: [0, 1.5, 0], computer: [0, 0.95, 0.3], shelf: [0.05, 1.0, 0.25], bench: [0, 1.1, 0.3], door: [-0.35, 1.15, 0] };
const closeups = stations.map((s) => ({ key: s.key, name: s.name }));
function closeup(key) {
  const st = stations.find((s) => s.key === key); if (!st) return null;
  const e = local(st.group, ...st.group.userData.eye), t = local(st.group, ...LOOK_AT[key]);
  pos.set(THREE.MathUtils.clamp(e.x, B.x0 + 0.31, B.x1 - 0.31), APARTMENT.eye, THREE.MathUtils.clamp(e.z, B.z0 + 0.31, B.z1 - 0.31));
  const dx = t.x - pos.x, dz2 = t.z - pos.z;
  yaw = Math.atan2(-dx, -dz2); pitch = Math.atan2(t.y - APARTMENT.eye, Math.hypot(dx, dz2)); state.cam = 0; syncPanel();
  return { key, at: [+pos.x.toFixed(2), +pos.z.toFixed(2)], distance: +Math.hypot(dx, dz2).toFixed(2) };
}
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
panel.innerHTML = `<b>SPARE ROOM GYM</b> (#304 greybox, #305 stations)<br>
Camera <button data-cam="1">1</button><button data-cam="2">2</button><button data-cam="3">3</button><button data-cam="4">4</button><br>
Walk up to (1.5 m) ${stations.map((s) => `<button data-near="${s.key}">${s.n}</button>`).join('')}<br>
<b>Desk lamp</b><br>${slider('ap-k', 'Warmth K', 1800, 4500, 50)}${slider('ap-lamp', 'Intensity', 0, 20, 0.5)}
Window <button data-win="night">night</button><button data-win="dusk">dusk</button><br>
${slider('ap-exp', 'Exposure', 0.5, 6, 0.1)}Pixel rows <button data-rows="360">360</button><button data-rows="540">540</button><button data-rows="720">720</button><br>
<label><input id="ap-pixel" type="checkbox"> pixel filter</label> · <label><input id="ap-labels" type="checkbox"> labels</label><br>
${slider('ap-fog', 'Fog', 0, 0.1, 0.005)}<button id="ap-capture">Capture PNG</button> <a id="ap-dl" style="color:#5aa0ff"></a>`;
const readEl = document.createElement('div'); readEl.id = 'ap-read';
const help = document.createElement('div'); help.id = 'ap-help';
help.textContent = '1-4 cameras · Walk up to 1-5: a close-up of each station · N night/dusk · P pixel filter · L labels · click to look, WASD to walk (Shift: faster)';
if (!clean) {
  document.body.append(panel, readEl, help, backToMenuLink({ href: '../' }));
  addBuildStamp({ corner: { left: '8px', bottom: '22px' } });
}
const $ = (id) => panel.querySelector(`#${id}`);
panel.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cam) { setCam(Number(b.dataset.cam)); return; }
  if (b.dataset.near) { closeup(b.dataset.near); return; }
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
window.__apt = { THREE, scene, camera, renderer, state, apply, setCam, capture, CAMS, stations, labels, closeups, closeup, S5, room, pos, kelvinColor,
  get yaw() { return yaw; }, set yaw(v) { yaw = v; }, get pitch() { return pitch; }, set pitch(v) { pitch = v; }, get info() { return { ...renderer.info.render }; }, ready: true };
