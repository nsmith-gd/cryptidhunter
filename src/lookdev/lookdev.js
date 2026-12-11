import * as THREE from 'three';
import { LOOK, PALETTE_LIST, lookMaterial, lightRig, lightVolume, LookPost } from '../art/look.js';
import { bandLights, fadingBandedVolume } from '../art/bandedLights.js';
// #232 (look critic): the turntable judged under the final look, as Level 1 and the creature gym are: lamp
// pools and the cone in hard posterised rings (then the post's 5-bit Bayer quantise), not smooth gradients.
bandLights({ spot: 4, point: 1 });

// Look-development scene (#180): every art round renders here, so rounds compare.
//   lookdev.html                      grey ball, chrome ball and the palette chart under the bible's rig
//   ?subject=<name>                   load an asset: dweller, knuckler, gnawer, delver, bigfoot, tunnel-monster, tunnel-materials, apartment
//   ?cam=<preset>                     close, mid, play, chart, slurpee, zellers, room   (keys 1-7 too)
//   ?angle=<deg>                      fix the turntable angle (default: it turns; T toggles)
//   ?clean                            no HUD (for captures)
//   ?night                            (#245) the set graded to night values: wall ~#141a40, floor ~#0c0b1e-#141a40,
//                                     no smooth probe balls, so a dark creature is judged on value
// window.__lookdev = { THREE, turntable, setCam, setSubject, setAngle, presets, subjects, ready }

const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;            // hard PCF (bible: crisp edges at render resolution)
document.body.prepend(renderer.domElement);
const post = new LookPost(renderer);

const scene = new THREE.Scene();
const rig = lightRig(scene);
const P = LOOK.palette;
const NIGHT = q.has('night');

// ---- set: concrete floor, an old brick wall, a sodium lamp with its pool and cone, a moon shaft ----
const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), lookMaterial({ color: NIGHT ? '#3a3c38' : '#80807a' }));   // neutral asphalt: a sodium pool on it reads amber
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const wall = new THREE.Mesh(new THREE.BoxGeometry(16, 5, 0.4), lookMaterial({ color: NIGHT ? '#30303e' : P.concreteCold.hex }));
wall.position.set(0, 2.5, -4.2); wall.receiveShadow = true; scene.add(wall);
let lamp = null, cone = null, lampRig = null, shaft = null;   // #367 the lamp's parts, so a subject can move the lamp over itself
const setPieces = [];   // #303 hidden for subjects that bring their own set
{
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.4, 8), lookMaterial({ kind: 'metal', color: P.umberShadow.hex }));
  pole.position.set(-2.6, 1.7, -1.6); pole.castShadow = true; scene.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.08), pole.material); arm.position.set(-2.3, 3.35, -1.6); scene.add(arm);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), lookMaterial({ kind: 'emitter', color: P.warmHot.hex }));
  bulb.position.set(-2.0, 3.25, -1.6); scene.add(bulb);
  lamp = rig.addPractical(new THREE.Vector3(-2.0, 3.1, -1.6), { castShadow: true, intensity: 45, distance: 12, spot: { angleDeg: 34, penumbra: 0.3 } });
  lamp.shadow.mapSize.set(2048, 2048);   // #232: hard, stair-stepped creature shadow
  // #234 (look critic: the cone read pink-white): colour-matched to the sodium light, #c89a20 at 0.16 at the
  // throat stepping to #8a6010 and out to nothing in hard bands.
  cone = fadingBandedVolume({ color: P.sodiumMid.hex, colorEnd: P.sodiumDark.hex, opacity: 0.16, length: 3.2, radiusTop: 0.12, radiusBottom: 1.3 }, 5);
  cone.position.set(-2.0, 3.2, -1.6); scene.add(cone);
  shaft = lightVolume({ color: P.moonShaft.hex, length: 7, radiusTop: 0.5, radiusBottom: 0.5, opacity: 0.12, sides: 4 });
  shaft.position.set(3.2, 6.2, -2.2); shaft.rotation.z = 0.45; scene.add(shaft);
  setPieces.push(pole, arm, bulb, lamp, cone, shaft, wall);
  lampRig = [pole, arm, bulb, lamp, cone];
}

// ---- probes: grey ball (18% grey, rough) and chrome ball ----
const probes = new THREE.Group(); scene.add(probes);
const grey = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 16), new THREE.MeshStandardMaterial({ color: '#777777', roughness: 0.9, metalness: 0 }));
const chrome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 16), lookMaterial({ kind: 'probe-chrome' }));
grey.position.set(-0.45, 0.32, 0.6); chrome.position.set(0.45, 0.32, 0.6);
for (const m of [grey, chrome]) { m.castShadow = true; probes.add(m); }
probes.visible = !NIGHT;

// ---- palette chart: row 1 exact (unlit, pre-compensated so each lands on its hex after the post
// chain), row 2 the same colours as rough lit surfaces under the rig ----
const acesInv = (y) => { let lo = 0, hi = 16; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, a = (m * (2.51 * m + 0.03)) / (m * (2.43 * m + 0.59) + 0.14); if (a < y) lo = m; else hi = m; } return (lo + hi) / 2; };
const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function exactColor(hex) {
  const c = new THREE.Color(hex);   // three stores linear; we need the sRGB values
  const s = c.clone().convertLinearToSRGB();
  const e = LOOK.render.exposure;   // the post pass multiplies by exposure before the tone curve
  return new THREE.Color(acesInv(srgbToLin(s.r)) / e, acesInv(srgbToLin(s.g)) / e, acesInv(srgbToLin(s.b)) / e);   // linear input that maps to hex
}
const chart = new THREE.Group(); chart.name = 'palette-chart'; scene.add(chart);
{
  const cols = 16, sw = 0.22, gap = 0.03;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(cols * (sw + gap) + 0.1, 2 * (sw + gap) + 0.1, 0.04), lookMaterial({ color: P.nightFloor.hex }));
  chart.add(frame);
  PALETTE_LIST.forEach((p, i) => {
    const x = (i % cols - (cols - 1) / 2) * (sw + gap), row = Math.floor(i / cols);
    const exact = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw * 0.45), new THREE.MeshBasicMaterial({ color: exactColor(p.hex) }));
    exact.position.set(x, (0.5 - row) * (sw + gap) + sw * 0.25, 0.021); exact.name = `swatch-exact:${p.key}`;
    const lit = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw * 0.45), lookMaterial({ color: p.hex }));
    lit.position.set(x, (0.5 - row) * (sw + gap) - sw * 0.25, 0.021); lit.name = `swatch-lit:${p.key}`;
    chart.add(exact, lit);
  });
  chart.position.set(0, 1.35, -2.9);
}

// ---- subjects ----
const SUBJECTS = {
  balls: async () => null,
  dweller: async () => (await import('../art/tunnelMonsterSheet.js')).buildDweller(),
  knuckler: async () => (await import('../l01/creatureCandidates.js')).buildCandidate('a'),
  gnawer: async () => (await import('../l01/creatureCandidates.js')).buildCandidate('b'),
  delver: async () => (await import('../l01/creatureCandidates.js')).buildCandidate('c'),
  // #230: the Tunnel Monster as it ships in Level 1 (candidate A, the Knuckler); the old sphere proxy stays as tunnel-monster-proxy.
  'tunnel-monster': async () => (await import('../l01/creatureCandidates.js')).buildCandidate('a'),
  'tunnel-monster-proxy': async () => (await import('../l01/tunnelMonster.js')).buildTunnelMonsterModel(),
  // #207 hero props
  'prop-collapse': async () => (await import('../l01/heroProps.js')).buildCollapse(),
  'prop-lunch': async () => (await import('../l01/heroProps.js')).buildLunch(),
  'prop-bottle': async () => (await import('../l01/heroProps.js')).buildBottle(),
  'prop-exit-grate': async () => { const H = await import('../l01/heroProps.js'); const g = H.buildExitGrate({ top: 1.2, floor: 0 }); g.position.z = -1; return g; },
  'prop-sign': async () => { const T = await import('../l01/tunnelMaterials.js'); const s = T.signSize('SHAFT 4 ↓ LADDER'); const m = new (await import('three')).Mesh(new (await import('three')).PlaneGeometry(s.w, s.h), T.tunnelMaterials().sign('SHAFT 4 ↓ LADDER')); m.position.y = 1.2; m.rotation.y = Math.PI; return m; },
  'tunnel-materials': async () => (await import('../art/tunnelMaterialSheet.js')).buildTunnelSection(),   // #206
  apartment: async () => (await import('../apartment/apartmentLook.js')).buildSpareRoomCorner(),   // #303 the spare room's swatches, lit
  'oro-kit': async () => (await import('./oroKitSet.js')).buildOroKitSet(),   // #349 the Saguenay rock-and-woods kit for Oro-Medonte
  'oro-trees': async () => (await import('./oroTreeSet.js')).buildOroTreeSet(),   // #363 the Oro-Medonte tree set
  'oro-tree-one': async () => (await import('./oroTreeSet.js')).buildOroTreeOne(q.get('tree') ?? 'maple:0'),   // #392 one tree, for turnarounds
  'oro-wildlife': async () => (await import('./oroWildlifeSet.js')).buildOroWildlifeOne(q.get('critter') ?? 'squirrel'),   // #404 one creature, for stills and clips
  'oro-flora': async () => (await import('./oroFloraSet.js')).buildOroFloraSet(),   // #364 the meadow and ground cover
  'oro-terrain': async () => (await import('./oroTerrainSet.js')).buildOroTerrainSet(),   // #362 the ground textures, a swatch each
  // #360 the Sidehill Gouger: on its hillside (tilted so the short-legged side is uphill and it stands level), and on flat ground
  // #367 on a faceted moss / dry-grass / granite slope at 32 texels/m, under a starry night backdrop, the sodium lamp aimed at it
  gouger: async () => (await import('./gougerStage.js')).buildGougerStage({ hill: true }),
  'gouger-flat': async () => (await import('./gougerStage.js')).buildGougerStage({ hill: false }),
  bigfoot: async () => { const { buildBigfootModel } = await import('../cryptids/bigfootModel.js'); const { PROFILES } = await import('../cryptids/profiles.js'); return buildBigfootModel(PROFILES.bigfoot); },
};
const turntable = new THREE.Group(); scene.add(turntable);
let subjectName = 'balls', subject = null, teardown = null;
async function setSubject(name) {
  if (!SUBJECTS[name]) throw new Error(`unknown subject ${name}: ${Object.keys(SUBJECTS).join(', ')}`);
  if (subject) turntable.remove(subject);
  teardown?.(); teardown = null;
  subject = await SUBJECTS[name]();
  subjectName = name;
  if (subject) {
    // #349 a still set (a whole area laid out in world space) neither turns nor spins; it may bring its own lighting
    if (subject.userData.still) { turntable.rotation.y = 0; spin = false; } else subject.rotation.y += Math.PI;   // models face -Z; turn them to face the cameras at angle 0
    subject.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); turntable.add(subject);
  }
  // #303 A subject that brings its own lights (a room) hides the set's lamp, cone, moon shaft, wall and probes.
  const own = !!subject?.userData?.ownSet;
  for (const o of setPieces) o.visible = !own;
  floor.visible = !own; chart.visible = !own;   // #349 an outdoor set hides the palette chart too
  rig.key.intensity = own ? 0 : LOOK.light.key.intensity;   // a room is lit by its own practicals and the sky's violet fill
  if (own) probes.visible = false; else probes.visible = !NIGHT;
  probes.position.x = subject ? 1.6 : 0;   // probes step aside when a subject is on the turntable
  // #367 setup runs after the set is shown, so a subject can restage it (hide the wall, aim the lamp) and undo that in its teardown
  if (subject) teardown = subject.userData.setup?.({ scene, rig, post, set: { wall, floor, chart, probes, lamp, cone, lampRig, shaft, NIGHT } }) ?? null;
  hud();
}

// ---- camera presets (vertical FOV 70, eye 1.65 m, per the bible) ----
const camera = new THREE.PerspectiveCamera(LOOK.render.fov, 16 / 9, LOOK.render.near, 100);
const PRESETS = {
  close: { pos: [0, 1.1, 2.4], look: [0, 0.8, 0] },
  mid: { pos: [0, 1.65, 4.6], look: [0, 0.9, 0] },
  play: { pos: [0, LOOK.render.eye, 8], look: [0, 1.0, 0] },
  chart: { pos: [0, 1.35, -0.6], look: [0, 1.35, -2.9], fov: 70 },
  slurpee: { pos: [3.2, 0.9, 6.5], look: [-0.8, 1.4, -1] },   // low, wide, horizon on the lower third, lit pool off-centre
  zellers: { pos: [2.8, 1.65, 7.5], look: [-1.2, 1.6, -1.5] }, // lamp cone left, subject right of centre
  room: { pos: [0.3, 1.6, 2.1], look: [-0.1, 1.15, -1.0] },   // #303 inside a 3 x 4 m room: the doorway's view, eye 1.6 m
  oro: { pos: [0, 3.2, 10.5], look: [0, 1.0, -3] },                  // #349 the Saguenay kit lineup
  'oro-boulder': { pos: [-20.5, 1.65, 1.6], look: [-24, 2.6, -4] }, // #349 the boulder with roots, at eye height
  'oro-stairs': { pos: [23.4, 1.65, 11], look: [24.4, 1.9, -2] },   // #349 the stone stairway from its foot
  'oro-cliff': { pos: [-3, 2.2, -16], look: [-1, 4.6, -34], far: 160 },   // #366 the granite cliff band and loose rocks
  'oro-trees': { pos: [0, 7.5, 58], look: [0, 8, 0], far: 200 },                       // #363 the tree lineup, a hiker for scale
  'oro-trees-sky': { pos: [-6, 1.65, 26], look: [-6, 11, 0], far: 200 },             // #363 the lineup's silhouettes against the sky
  'oro-trees-variants': { pos: [0, 26, -26], look: [0, 6, -88], far: 220 },          // #363 every variant, a column per species
  'oro-tree-one': { pos: [0, 6, 23], look: [0, 8.5, 0], far: 160 },
  'wild-small': { pos: [2.5, 0.8, 2.3], look: [1.0, 0.35, 0.2], fov: 40 },      // #404 the chipmunk on its log, birds on the ground
  'wild-meadow': { pos: [3.6, 1.3, 3.8], look: [0.4, 0.8, 0.1], fov: 50 },       // butterflies
  'wild-tree': { pos: [1.2, 1.5, 0.9], look: [-1.0, 1.5, -2.3], fov: 62 },       // the squirrel and its trunk
  'wild-heron': { pos: [4.5, 1.4, 0.5], look: [0, 0.8, -6], fov: 45 },           // the heron in the shallows
  'oro-flora': { pos: [0, 1.5, 9.5], look: [0, 0.8, -1.5], fov: 55 },                      // #364 every plant, a hiker for scale
  'oro-terrain': { pos: [0, 12.5, 4.2], look: [0, 0, -4.4], fov: 60 },                    // #362 the ground swatches from above (#384: three rows)
  'oro-flora-meadow': { pos: [-2.5, 1.65, -6.5], look: [-3, 0.4, -20] },              // #364 into the meadow along the print line
};
let camName = 'mid';
function setCam(name) {
  const p = PRESETS[name]; if (!p) throw new Error(`unknown camera ${name}`);
  camName = name; camera.fov = p.fov ?? LOOK.render.fov; camera.far = p.far ?? 100;
  camera.position.set(...p.pos); camera.lookAt(...p.look); camera.updateProjectionMatrix();
  hud();
}
let angle = q.has('angle') ? Number(q.get('angle')) : null, spin = angle === null;
function setAngle(deg) { angle = deg; spin = false; turntable.rotation.y = THREE.MathUtils.degToRad(deg); }

const hudEl = document.getElementById('ld-hud');
function hud() {
  if (q.has('clean')) { hudEl.textContent = ''; return; }
  hudEl.textContent = `LOOK-DEV · subject ${subjectName} · camera ${camName} · ${post.width}x${post.height} x${post.scale}\n` +
    `keys 1-6 cameras (${Object.keys(PRESETS).join(', ')}) · T turntable · ?subject=${Object.keys(SUBJECTS).join('|')}`;
}
addEventListener('keydown', (e) => {
  const i = Number(e.key) - 1; const names = Object.keys(PRESETS);
  if (i >= 0 && i < names.length) setCam(names[i]);
  if (e.code === 'KeyT') spin = !spin;
});
addEventListener('resize', () => { post.resize(camera); hud(); });

post.resize(camera);
setCam(q.get('cam') ?? 'mid');
if (angle !== null) setAngle(angle);
const ready = setSubject(q.get('subject') ?? 'balls');
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  if (spin) turntable.rotation.y += dt * THREE.MathUtils.degToRad(20);
  if (!q.has('manual')) subject?.userData.tick?.(dt);   // #404 animated subjects (?manual: the capture steps them)
  post.render(scene, camera);
});
window.__lookdev = { tick: (dt) => subject?.userData.tick?.(dt), get subject() { return subject; }, THREE, turntable, setCam, setSubject, setAngle, presets: Object.keys(PRESETS), subjects: Object.keys(SUBJECTS), ready, post, scene, camera, rig, get lamp() { return lamp; } };
