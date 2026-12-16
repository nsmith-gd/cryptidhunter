import * as THREE from 'three';
import { buildWildlife } from '../art/oroWildlife.js';
import { Deer } from '../wildlife/woodsLife.js';
import { dayGrade, eveningKeys } from '../maps/oroMedonte.js';

// #439 Oro wildlife turntable: gyms/oro-wildlife.html. One creature at a time, at its in-game size next to a 1.8 m
// post, on a slowly turning stage, in the meadow's day light or its 7:30 PM sunset light, playing its real clips
// (the game's own behaviour code, driven by a stand-in player who walks up or stays away):
//   squirrel hop / climb · chipmunk hop / dash · chickadee, robin hop / fly-off · deer graze / walk / bound · heron wade / fly-off
// URL: ?a=squirrel|chipmunk|chickadee|robin|deer|heron &clip=hop &light=day|dusk &yaw=0 (deg, stops the turn) &spin=0
// Window hook for captures: __wild.set({ a, clip, light, yaw, spin }), __wild.ready.

const q = new URLSearchParams(location.search);
const ANIMALS = {
  squirrel: { clips: ['idle', 'hop', 'climb'], dist: 0.75, h: 0.11, home: { trunk: { x: 0.9, z: 0, r: 0.25, h: 12 } } },
  chipmunk: { clips: ['idle', 'hop', 'dash'], dist: 0.55, h: 0.07, home: { y: 0, burrow: { x: 1.5, z: 0 } } },
  chickadee: { clips: ['idle', 'hop', 'fly-off'], dist: 0.42, h: 0.07, home: { perch: { x: 1.2, y: 2.2, z: 0 } } },
  robin: { clips: ['idle', 'hop', 'fly-off'], dist: 0.62, h: 0.1, home: { perch: { x: 1.2, y: 2.2, z: 0 } } },
  deer: { clips: ['idle', 'graze', 'walk', 'bound'], dist: 3.6, h: 0.85 },
  heron: { clips: ['idle', 'wade', 'fly-off'], dist: 2.8, h: 0.7, home: { spots: [{ x: 0, z: 0 }, { x: 0, z: 6 }] } },
};
const st = { a: ANIMALS[q.get('a')] ? q.get('a') : 'deer', clip: q.get('clip') ?? 'idle', light: q.get('light') === 'dusk' ? 'dusk' : 'day', yaw: q.has('yaw') ? Number(q.get('yaw')) : null, spin: q.get('spin') !== '0' };

// ---- renderer: chunky pixels, about 360 rows as in the game ----
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.05, 200);
const size = () => { const h = 360, w = Math.round(h * innerWidth / innerHeight); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
size(); addEventListener('resize', size);

const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 40 });
scene.add(hemi, sun, sun.target);
scene.fog = new THREE.FogExp2(0, 0.01);
const ground = new THREE.Mesh(new THREE.CircleGeometry(14, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5a6a38, roughness: 1, flatShading: true }));
ground.receiveShadow = true; scene.add(ground);
const water = new THREE.Mesh(new THREE.CircleGeometry(3.5, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a3a6a, roughness: 0.2, transparent: true, opacity: 0.75 }));
water.position.set(0, 0.25, 2); scene.add(water);
const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.8, 0.06).translate(0, 0.9, 0), new THREE.MeshStandardMaterial({ color: 0xe0dcd0 }));
post.castShadow = true; scene.add(post);   // a 1.8 m person, for scale
const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 12, 8).translate(0, 6, 0), new THREE.MeshStandardMaterial({ color: 0x4a3a2a, flatShading: true }));
trunk.castShadow = true; scene.add(trunk);

function light(which) {
  const g = which === 'dusk' ? eveningKeys().find(([u]) => u === 0.88)[1] : dayGrade();
  hemi.color.set(g.ambientSky); hemi.groundColor.set(g.ambientGround); hemi.intensity = g.ambientIntensity * 0.25;
  sun.color.set(g.moonColor); sun.intensity = g.moonIntensity;
  sun.position.set(...g.moonDir).normalize().multiplyScalar(20); sun.target.position.set(0, 0, 0);
  scene.background = new THREE.Color(g.skyHorizon); scene.fog.color.set(g.fogColor);
}

// ---- the creature, run by its game code ----
const flat = { heightAt: () => 0, waterY: 0.25 };
let cur = null;
const player = { position: new THREE.Vector3(60, 0, 0), velocity: new THREE.Vector3(), sprinting: false, crouching: false };
function build() {
  if (cur) scene.remove(cur.root);
  const A = ANIMALS[st.a], rand = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const root = new THREE.Group(); scene.add(root);
  trunk.visible = st.a === 'squirrel'; trunk.position.set(A.home?.trunk?.x ?? 0, 0, 0);
  water.visible = st.a === 'heron';
  post.position.set(-(A.dist * 0.45 + 0.2), 0, -0.4);
  if (st.a === 'deer') {
    const d = new Deer({ x: 0, z: 0 }, { heightAt: () => 0, walkable: (x, z) => Math.hypot(x, z) < 12, clues: null, rand });
    root.add(d.o); cur = { root, deer: d, A };
  } else {
    const w = buildWildlife(root, [{ kind: st.a, x: 0, z: 0, ...(A.home ?? {}) }], flat, rand);
    cur = { root, w, c: w.critters[0], A };
  }
  clip(st.clip);
}
// a clip: put the creature in the state that plays it, and the stand-in player where it keeps it there
function clip(name) {
  st.clip = cur.A.clips.includes(name) ? name : 'idle';
  const c = cur.c, d = cur.deer;
  player.position.set(60, 0, 0); player.sprinting = false; player.velocity.set(0, 0, 0);
  if (d) {
    d.pos.set(0, 0, 0); d.yaw = 0;
    d.state = { idle: 'alert', graze: 'graze', walk: 'walk', bound: 'bound' }[st.clip]; d.t = 0; d.wait = 1e9;
    d.target = st.clip === 'walk' || st.clip === 'bound' ? { x: 0, z: 1e6 } : null;
    return;
  }
  c.pos.set(0, 0, 0); c.yaw = 0; c.t = 0; c.o.visible = true; c.o.scale.setScalar(1);
  if (st.clip === 'idle') { c.state = 'idle'; c.wait = 1e9; }
  if (st.clip === 'hop') { c.state = 'hop'; c.wait = 1e9; }
  if (st.clip === 'wade') { c.state = 'walk'; c.goal = cur.A.home.spots[1]; }
  if (st.clip === 'climb' || st.clip === 'dash' || st.clip === 'fly-off') player.position.set(1.5, 0, 0);   // walk up: it flees
}
// keep the clip looping: put it back when it has played out
function keepLooping(dt) {
  const c = cur.c, d = cur.deer;
  if (d) {
    d.update(dt, player);
    if (st.clip === 'graze') { d.state = 'graze'; d.wait = 1e9; }
    if (st.clip === 'idle') { d.state = 'alert'; d.t = 0; }
    if ((st.clip === 'walk' || st.clip === 'bound') && Math.hypot(d.pos.x, d.pos.z) > 3) { d.pos.set(0, 0, -3); d.state = st.clip; d.target = { x: 0, z: 1e6 }; }
    if (st.clip === 'bound') { d.state = 'bound'; d.t %= 6; }
    return;
  }
  cur.w.update(dt, player);
  if (st.clip === 'idle' || st.clip === 'hop') { if (c.state !== st.clip && !(st.clip === 'hop' && c.state === 'peck')) { c.state = st.clip; c.t = 0; } c.wait = 1e9; if (Math.hypot(c.pos.x, c.pos.z) > 0.6) c.pos.set(0, 0, 0); }
  if (st.clip === 'wade') { if (c.state !== 'walk' || Math.hypot(c.pos.x, c.pos.z) > 2.5) { c.pos.set(0, 0, 0); c.state = 'walk'; c.t = 0; c.goal = cur.A.home.spots[1]; } }
  cur.t = (cur.t ?? 0) + dt;
  if ((st.clip === 'climb' || st.clip === 'dash' || st.clip === 'fly-off') && cur.t > 5) { cur.t = 0; build(); }
}

// ---- panel ----
const panel = document.createElement('div');
Object.assign(panel.style, { position: 'fixed', left: '8px', top: '8px', zIndex: 50, padding: '6px 8px', background: '#0c0b1ee0', color: '#d8e4ff', font: '12px/1.6 monospace', maxWidth: '320px' });
document.body.append(panel);
const btn = (k, v, on) => `<button data-${k}="${v}" style="margin:1px;font:12px monospace;${on ? 'background:#e07050;color:#0c0b1e' : ''}">${v}</button>`;
const readout = () => {
  let tris = 0, meshes = 0; cur.root.traverse((o) => { if (o.isMesh) { meshes++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
  return `${meshes} meshes · ${tris} tris`;
};
function drawPanel() {
  panel.innerHTML = `<b>ORO WILDLIFE (#439)</b><br>${Object.keys(ANIMALS).map((a) => btn('a', a, a === st.a)).join('')}<br>`
    + `clip ${cur.A.clips.map((c) => btn('clip', c, c === st.clip)).join('')}<br>light ${['day', 'dusk'].map((l) => btn('light', l, l === st.light)).join('')} ${btn('spin', st.spin ? 'turning' : 'still', st.spin)}<br>`
    + `<span id="ow-ro">${readout()}</span><br><span style="color:#8a88a8">white post: 1.8 m. Drag to turn by hand.</span>`;
}
panel.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.a) { st.a = b.dataset.a; st.clip = 'idle'; build(); }
  if (b.dataset.clip) clip(b.dataset.clip);
  if (b.dataset.light) { st.light = b.dataset.light; light(st.light); }
  if (b.dataset.spin) st.spin = !st.spin;
  drawPanel();
});
let drag = null, view = st.yaw != null ? st.yaw * Math.PI / 180 : 0.6;
renderer.domElement.addEventListener('pointerdown', (e) => { drag = e.clientX; st.spin = false; drawPanel(); });
addEventListener('pointerup', () => { drag = null; });
addEventListener('pointermove', (e) => { if (drag != null) { view -= (e.clientX - drag) * 0.01; drag = e.clientX; } });
if (st.yaw != null) st.spin = false;

light(st.light); build(); drawPanel();
let last = performance.now(); const cam = new THREE.Vector3();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  keepLooping(dt);
  if (st.spin) view += dt * 0.35;
  // the camera follows the creature (eased), its height too (up the trunk, into the air), and widens for a flight
  const A = cur.A, f = (cur.deer ? cur.deer.o : cur.c.o).position, far = st.clip === 'fly-off' || st.clip === 'climb' ? 2.2 : 1;
  cam.x += (f.x - cam.x) * Math.min(1, dt * 4); cam.y += (f.y - cam.y) * Math.min(1, dt * 4); cam.z += (f.z - cam.z) * Math.min(1, dt * 4);
  camera.position.set(cam.x + Math.sin(view) * A.dist * far, cam.y + A.h + A.dist * far * 0.28, cam.z + Math.cos(view) * A.dist * far);
  camera.lookAt(cam.x, cam.y + A.h, cam.z);
  renderer.render(scene, camera);
});
window.__wild = {
  ANIMALS, st, ready: true, readout,
  set(o) { Object.assign(st, o); if (o.yaw != null) { view = o.yaw * Math.PI / 180; st.spin = false; } if (o.light) light(st.light); if (o.a) build(); else if (o.clip) clip(o.clip); drawPanel(); },
};
