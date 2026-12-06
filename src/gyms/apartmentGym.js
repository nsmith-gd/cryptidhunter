import * as THREE from 'three';
import { LOOK, LookPost, lightRig, lookMaterial, emitterLinear } from '../art/look.js';
import { PixelPipeline } from '../render/pixelPipeline.js';
import { APARTMENT } from '../apartment/apartmentLook.js';
import { buildSpareRoom } from '../apartment/spareRoom.js';   // #305 stations, #306 shared with the home screen
import { setupRoomLighting, ROOM_PRESETS } from '../apartment/roomLights.js';   // #311 the light rig and its presets (shared with the home screen)
import { installCrashGuard } from '../core/crashGuard.js';
import { backToMenuLink } from '../menu.js';
import { addBuildStamp } from '../buildStamp.js';
import { colliderLines, resolveCircle } from '../apartment/roomColliders.js';
import { windowRays, traceCoverage, coverageOverlay, describeCoverage, apartmentWindows } from '../apartment/windowCoverage.js';   // #328 V: what the windows can see
import { APT_LAYOUT } from '../apartment/apartmentRooms.js';
import { demoCareer, useTargets, pickTarget, StationScreens } from '../apartment/stationUse.js';   // #315 E at a station

// Spare room gym (#304): gyms/apartment.html. The Toronto spare room from the #303 board (apartmentLook.js:
// 3.6 x 4.8 m, 2.6 m ceiling, desk lamp + sodium streetlight through the window) as a walkable greybox, posted
// through the same chain as the tunnel look gym (PixelPipeline + LookPost, 540 rows, exposure 3.2).
// Five stations as plain blockouts, each with a floating label: 1 case board (wall), 2 desk + computer,
// 3 storage shelf + packing table, 4 gear bench, 5 front door (departure).
// Panel: lighting (#311: presets night / late night / dawn, warm-cold balance, each light's intensity and colour),
// window night/dusk, exposure, pixel rows, fog, camera presets 1-9 (#318: 5-8 the hall, living room, kitchenette; #326 9 the bed).
// ?clean hides the HUD (labels stay: they are the greybox), ?nolabels hides the labels, ?cam=N picks a camera,
// ?preset=night|late-night|dawn picks a lighting preset (night is the default, as on the home screen).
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

// #306 The room and its five stations are built once in src/apartment/spareRoom.js (shared with the home screen).
const { room, stations, S5, local, colliders, bounds, apt } = buildSpareRoom();   // #318 bounds: the whole apartment
scene.add(room);
const presetQ = (q.get('preset') || 'night').replace(/-/g, ' ');
const lighting = setupRoomLighting(room, { hemi: rig.hemi, preset: ROOM_PRESETS[presetQ] ? presetQ : 'night' });
const parts = room.userData.parts, B = bounds ?? room.userData.bounds;
// #313 Solid furniture: the footprints as wireframes (C toggles them).
const colliderView = colliderLines(colliders); scene.add(colliderView);
if (q.has('colliders')) colliderView.visible = true;
// #328 Window coverage (V or ?coverage): every sight line through both windows from anywhere you can stand, traced
// into the street. Amber: each window's frustum (the extreme lines from its corners); green: where lines land; red:
// lines that leave the built exterior (gaps); orange: lines landing at the end of a long piece; blue boxes: the pieces.
const coverage = { view: null, results: null, lines: [] };
function toggleCoverage(on = !coverage.view?.visible) {
  if (on && !coverage.view) {
    room.updateMatrixWorld(true);
    const v = room.getObjectByName('window-view');
    coverage.results = apartmentWindows(parts.window, apt?.parts?.window, APT_LAYOUT).map((w) => ({ name: w.name, ...traceCoverage(v, windowRays(w.win, w.regions)) }));
    coverage.lines = coverage.results.map((r) => describeCoverage(r.name, r));
    coverage.view = coverageOverlay(coverage.results, { view: v }); scene.add(coverage.view);
    console.log(coverage.lines.join('\n'));
  }
  if (coverage.view) coverage.view.visible = on;
}
if (q.has('coverage')) toggleCoverage(true);

// #315 Using the stations: look at the computer, the case board or the door from within 1.5 m and press E.
// The gym plays a demo career (stationUse.js demoCareer): $250, one Pine Hollow trip behind you, Bigfoot documented.
const career = demoCareer();
const useAt = useTargets(stations, local);
// #326 The bathroom door doesn't open: E says so.
useAt.push({ key: 'bathroom', label: 'E · Bathroom', box: apt.parts.bathUse });
const lineEl = Object.assign(document.createElement('div'), { id: 'ap-line' });
lineEl.style.cssText = 'position:fixed;left:50%;bottom:26%;transform:translateX(-50%);z-index:5;pointer-events:none;font:20px monospace;color:#e0dcd0;background:#0c0b1ecc;border:2px solid #8a6010;padding:6px 16px;display:none';
document.body.append(lineEl);
let lineT = null;
function sayLine(text, secs = 2.2) { lineEl.textContent = text; lineEl.style.display = 'block'; clearTimeout(lineT); lineT = setTimeout(() => { lineEl.style.display = 'none'; }, secs * 1000); }
const screens = new StationScreens({ career, onClose: () => { keys.clear(); } });
let aimed = null;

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
if (q.get('window') === 'dusk') lighting.state.window = 'dusk';
const state = {
  rows: Number(q.get('rows')) || LOOK.render.rows, exposure: Number(q.get('exposure')) || LOOK.render.exposure,
  fog: q.has('fog') ? Number(q.get('fog')) : APARTMENT.fog.density,
  cam: Number(q.get('cam')) || 1, pixel: !q.has('nopixel'),
};
const pixels = new PixelPipeline({ renderer, camera, rows: state.rows });
const look = new LookPost(renderer, { managed: false, exposure: state.exposure });
pixels.onResize((w, h) => look.setSize(w, h));
document.body.style.background = LOOK.render.letterbox;

// Window: night (the board) or dusk (#317: the street's sky turns lavender over an ember band; the glass keeps a
// faint tint so the street shows through either way). The dawn preset uses dusk.
const glassMats = { night: parts.glass.material, dusk: parts.glass.material.clone() };
glassMats.dusk.color.setRGB(...emitterLinear('#4a3a8a'));

function apply() {
  lighting.apply();
  const win = lighting.state.window;
  parts.glass.material = glassMats[win]; parts.view.userData.setMode?.(win);   // #317
  parts.shaft.visible = win === 'night' && lighting.state.lights.street.i > 0.5;
  look.exposure = state.exposure;
  scene.fog.density = state.fog;
  pixels.rows = state.rows; pixels.forcedScale = state.pixel ? null : 1; pixels.snap = state.pixel; pixels.resize();
  syncPanel();
}

// ---- camera presets ---------------------------------------------------------------------------------------------
const CAMS = {
  1: { name: '1 · Doorway: the whole room', at: [0.75, -3.15], look: [-0.45, 1.3, 1.0] },
  2: { name: '2 · Desk + case board', at: [-0.3, -0.65], look: [-0.75, 1.3, 1.05] },
  3: { name: '3 · Shelf + packing table', at: [0.85, -2.2], look: [-1.75, 0.95, -0.6] },
  4: { name: '4 · Spare room from the desk: the doorway', at: [-0.75, -0.35], look: [1.25, 0.9, -2.7] },
  // #318 the rest of the apartment
  5: { name: '5 · Hall: to the front door', at: [3.6, -4.6], look: [-1.8, 1.1, -4.85] },
  6: { name: '6 · Living room: bench, TV, window', at: [6.4, -3.0], look: [2.6, 1.0, 0.3] },   // #326 from the longer room's far side
  7: { name: '7 · Between the couch and the kitchenette', at: [6.1, 0.55], look: [6.0, 0.9, -3.4] },   // #326 the walkable gap
  8: { name: '8 · Hall from the front door: the bathroom door', at: [-1.2, -4.6], look: [7.6, 1.0, -4.6] },   // #326
  9: { name: '9 · Workroom: the bed by the desk', at: [0.9, -2.6], look: [-1.3, 0.6, -0.2] },   // #326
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
  resolveCircle(pos, 0.25, colliders, B);   // #313 never stand inside the furniture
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
#ap-panel { max-height: calc(100vh - 20px); overflow-y: auto; }
#ap-panel .lt { display: grid; grid-template-columns: 96px 1fr 34px 26px; align-items: center; gap: 4px; line-height: 1.3; }
#ap-panel .lt input[type=range] { width: 100%; } #ap-panel .lt input[type=color] { width: 24px; height: 16px; padding: 0; border: 1px solid #5a5ab0; background: none; }
#ap-panel .warm { color: #f0b040; } #ap-panel .cold { color: #8090d0; }
#ap-panel b { color: #f0b040; } #ap-panel input[type=range] { width: 120px; vertical-align: middle; }
#ap-panel button { font: 12px monospace; background: #141a40; color: #e0dcd0; border: 1px solid #5a5ab0; padding: 2px 7px; cursor: pointer; margin: 1px 2px 1px 0; }
#ap-panel button.on { background: #8a6010; border-color: #f0b040; color: #fff2c0; }
#ap-read { position: fixed; left: 10px; top: 10px; color: #e0dcd0; font: 12px monospace; text-shadow: 0 0 3px #0c0b1e; white-space: pre; pointer-events: none; z-index: 3; }
#ap-help { position: fixed; left: 10px; bottom: 40px; color: #8a88a8; font: 11px monospace; pointer-events: none; z-index: 3; }`;
document.head.append(css);
const panel = document.createElement('div'); panel.id = 'ap-panel';
const LIGHT_MAX = { lamp: 30, bench: 20, lantern: 4, crt: 8, street: 40, hall: 8, window: 3, rim: 15, ambient: 2.5, hallCeil: 12, fridge: 5, tv: 8, floorLamp: 20, strip: 10 };
const slider = (id, label, min, max, step) => `${label} <input id="${id}" type="range" min="${min}" max="${max}" step="${step}"> <span id="${id}-v"></span><br>`;
panel.innerHTML = `<b>SPARE ROOM GYM</b> (#304 greybox, #305 stations)<br>
Camera ${Object.keys(CAMS).map((n) => `<button data-cam="${n}">${n}</button>`).join('')}<br>
Walk up to (1.5 m) ${stations.map((s) => `<button data-near="${s.key}">${s.n}</button>`).join('')}<br>
Colliders <button data-colliders="1">show (C)</button> · Window coverage <button data-coverage="1">show (V)</button><br>
<b>Lighting</b> ${Object.keys(ROOM_PRESETS).map((k) => `<button data-preset="${k}">${k}</button>`).join('')}<br>
${slider('ap-bal', 'Cold · Warm', -1, 1, 0.05)}
<div class="lt">${Object.entries(lighting.lights).map(([k, l]) => `<span class="${l.kind}">${l.label}</span><input id="ap-li-${k}" type="range" min="0" max="${LIGHT_MAX[k]}" step="0.05"><span id="ap-li-${k}-v"></span><input id="ap-lc-${k}" type="color">`).join('')}</div>
<button id="ap-copy">Copy light values</button><br>
Window <button data-win="night">night</button><button data-win="dusk">dusk</button><br>
${slider('ap-exp', 'Exposure', 0.5, 6, 0.1)}Pixel rows <button data-rows="360">360</button><button data-rows="540">540</button><button data-rows="720">720</button><br>
<label><input id="ap-pixel" type="checkbox"> pixel filter</label> · <label><input id="ap-labels" type="checkbox"> labels</label><br>
${slider('ap-fog', 'Fog', 0, 0.1, 0.005)}<button id="ap-capture">Capture PNG</button> <a id="ap-dl" style="color:#5aa0ff"></a>`;
const readEl = document.createElement('div'); readEl.id = 'ap-read';
const help = document.createElement('div'); help.id = 'ap-help';
help.textContent = 'E use the station you look at (computer, case board, door, the bathroom door; Esc closes) · 1-9 cameras · Lighting panel: presets, cold/warm balance, each light · Walk up to 1-5: a close-up of each station · N night/dusk · P pixel filter · L labels · C colliders · V window coverage · click to look, WASD to walk (Shift: faster)';
if (!clean) {
  document.body.append(panel, readEl, help, backToMenuLink({ href: '../' }));
  addBuildStamp({ corner: { left: '8px', bottom: '22px' } });
}
const $ = (id) => panel.querySelector(`#${id}`);
panel.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cam) { setCam(Number(b.dataset.cam)); return; }
  if (b.dataset.near) { closeup(b.dataset.near); return; }
  if (b.dataset.colliders) { colliderView.visible = !colliderView.visible; syncPanel(); return; }
  if (b.dataset.coverage) { toggleCoverage(); syncPanel(); return; }
  if (b.dataset.preset) { lighting.preset(b.dataset.preset); apply(); return; }
  if (b.id === 'ap-copy') { const t = JSON.stringify({ balance: lighting.state.balance, window: lighting.state.window, lights: lighting.state.lights }); navigator.clipboard?.writeText(t).catch(() => {}); console.log('lights', t); b.textContent = 'Copied (also in the console)'; return; }
  if (b.dataset.win) lighting.state.window = b.dataset.win;
  if (b.dataset.rows) state.rows = Number(b.dataset.rows);
  if (b.id === 'ap-capture') { capture(); return; }
  apply();
});
const bindRange = (id, key) => $(id).addEventListener('input', (e) => { state[key] = Number(e.target.value); apply(); });
bindRange('ap-exp', 'exposure');
$('ap-bal').addEventListener('input', (e) => { lighting.state.balance = Number(e.target.value); apply(); });
for (const k of Object.keys(lighting.lights)) {
  $(`ap-li-${k}`).addEventListener('input', (e) => { lighting.state.lights[k].i = Number(e.target.value); apply(); });
  $(`ap-lc-${k}`).addEventListener('input', (e) => { lighting.state.lights[k].c = e.target.value; apply(); });
} bindRange('ap-fog', 'fog');
$('ap-pixel').addEventListener('change', (e) => { state.pixel = e.target.checked; apply(); });
$('ap-labels').addEventListener('change', (e) => { labels.visible = e.target.checked; });
function syncPanel() {
  for (const b of panel.querySelectorAll('button')) b.classList.toggle('on', Number(b.dataset.cam) === state.cam || b.dataset.win === lighting.state.window || b.dataset.preset === lighting.state.preset || Number(b.dataset.rows) === state.rows || (!!b.dataset.colliders && colliderView.visible) || (!!b.dataset.coverage && !!coverage.view?.visible));
  $('ap-pixel').checked = state.pixel; $('ap-labels').checked = labels.visible;
  $('ap-bal').value = lighting.state.balance; $('ap-bal-v').textContent = lighting.state.balance.toFixed(2);
  for (const [k, s] of Object.entries(lighting.state.lights)) { $(`ap-li-${k}`).value = s.i; $(`ap-li-${k}-v`).textContent = s.i.toFixed(1); $(`ap-lc-${k}`).value = s.c; }
  for (const [id, key, f] of [['ap-exp', 'exposure', 1], ['ap-fog', 'fog', 3]]) { $(id).value = state[key]; $(`${id}-v`).textContent = Number(state[key]).toFixed(f); }
}
function capture() {
  const url = renderer.domElement.toDataURL('image/png');
  const a = $('ap-dl'); a.href = url; a.download = `apartment-cam${state.cam}-${lighting.state.preset.replace(/ /g, '-')}.png`; a.textContent = 'saved'; a.click();
  return url;
}
const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') return;
  const k = e.code;
  if (screens.key(k)) { e.preventDefault(); return; }   // #315 a station's screen is open: Esc closes it, the room waits
  if (k === 'KeyE' && aimed) { if (aimed.key === 'bathroom') sayLine('Bathroom'); else use(aimed.key); return; }   // #326
  if (/^Digit[1-9]$/.test(k)) { setCam(Number(k.slice(-1))); return; }
  if (k === 'KeyN') lighting.state.window = lighting.state.window === 'night' ? 'dusk' : 'night';
  else if (k === 'KeyP') state.pixel = !state.pixel;
  else if (k === 'KeyL') labels.visible = !labels.visible;
  else if (k === 'KeyC') colliderView.visible = !colliderView.visible;
  else if (k === 'KeyV') toggleCoverage();
  else { keys.add(k); return; }
  apply();
});
addEventListener('keyup', (e) => keys.delete(e.code));
renderer.domElement.addEventListener('click', () => { if (!screens.open) renderer.domElement.requestPointerLock?.(); });
/** Open a station's screen: the mouse comes back for the desktop, the board and the door's prep panel. */
function use(key) {
  if (document.pointerLockElement) document.exitPointerLock?.();
  keys.clear(); screens.show(key);
}
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== renderer.domElement) return;
  yaw -= e.movementX * 0.0022; pitch = Math.max(-1.3, Math.min(1.3, pitch - e.movementY * 0.0022));
});

// ---- loop ----------------------------------------------------------------------------------------------------------
const clock = new THREE.Clock();
let fps = 60;
const aimDir = new THREE.Vector3();
const R = 0.25;   // body radius: the walls stop you this far off
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  fps += ((dt > 0 ? 1 / dt : 60) - fps) * 0.08;
  const fwd = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), side = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  const walk = keys.has('ShiftLeft') ? 2.6 : 1.4;   // indoor pace
  if (fwd || side) {
    pos.x += (-Math.sin(yaw) * fwd + Math.cos(yaw) * side) * walk * dt; pos.z += (-Math.cos(yaw) * fwd - Math.sin(yaw) * side) * walk * dt;
    resolveCircle(pos, R, colliders, B);   // #313 slide along the furniture and the walls
  }
  parts.view.userData.update?.(clock.elapsedTime); lighting.tick?.(clock.elapsedTime);   // #318 the TV flickers   // #317 the street's life: the sign, the TV, a passing car
  camera.position.copy(pos); camera.rotation.set(pitch, yaw, 0, 'YXZ');
  camera.updateMatrixWorld();
  aimed = screens.open ? null : pickTarget(useAt, camera.position, camera.getWorldDirection(aimDir), pos);   // #315
  screens.showPrompt(aimed);
  renderer.info.reset();
  pixels.frame(() => look.render(scene, camera));
  if (!clean) {
    const i = renderer.info.render;
    readEl.textContent = `${CAMS[state.cam]?.name ?? 'free camera'}\n${Math.round(fps)} FPS · ${i.calls} draw calls · ${i.triangles.toLocaleString()} triangles\n` +
      `${pixels.width}×${pixels.height} · exposure ${state.exposure.toFixed(1)} · light ${lighting.state.preset} (balance ${lighting.state.balance.toFixed(2)}) · window ${lighting.state.window} · fog ${state.fog.toFixed(3)}\n` + (coverage.view?.visible ? coverage.lines.join('\n') + '\n' : '') +
      `eye ${APARTMENT.eye} m · FOV ${APARTMENT.fov}° · room ${APARTMENT.room.width} × ${APARTMENT.room.depth} m · at (${pos.x.toFixed(2)}, ${pos.z.toFixed(2)})`;
  }
}
setCam(state.cam);
apply();
renderer.setAnimationLoop(frame);
window.__apt = { look, apt, sayLine, THREE, scene, camera, renderer, state, apply, setCam, capture, CAMS, stations, labels, closeups, closeup, S5, room, pos, lighting, colliders, colliderView, career, coverage, toggleCoverage, screens, useAt, use, get aimed() { return aimed?.key ?? null; },
  get yaw() { return yaw; }, set yaw(v) { yaw = v; }, get pitch() { return pitch; }, set pitch(v) { pitch = v; }, get info() { return { ...renderer.info.render }; }, ready: true };
