import * as THREE from 'three';
import { LOOK, lookMaterial } from '../art/look.js';
import { pixelTexture } from '../art/pixelTex.js';
import { fadingBandedVolume } from '../art/bandedLights.js';

// #310 The view out of the spare-room window: a Toronto night over the back lane, built as real layers outside
// the glass so it shifts with parallax as you move. Near to far:
//   the back fence and the laneway, a sodium streetlight on a wooden pole with its banded cone and pool
//   hydro wires strung across the lane
//   the rooflines of the neighbouring semis across the lane (about 20 m out), a few windows lit (warm lamps, one cold TV)
//   the far skyline over a dithered night sky with pixel stars, and the CN Tower with its light
// Everything out here is painted and unlit (the room's lights don't reach it): the night is baked into the
// textures, in the look bible's palette. The room is on the second floor (the lane sits 3 m below its floor).
//
// buildWindowView({ x0, x1, sill, head, z }) returns a Group in the room's own coordinates (+Z is outside).

const P = LOOK.palette;
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const LANE = -3.0;   // m: the lane, below the room's floor

/** Unlit, painted: the texel colours are what you see (no fog for the far layers). */
const painted = (map, { fog = true, alpha = false } = {}) => {
  const m = lookMaterial({ kind: 'emitter', color: '#e0dcd0', map });
  m.fog = fog;
  if (alpha) { m.transparent = false; m.alphaTest = 0.5; }
  return m;
};
const plane = (w, h, mat) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
// Planes face +Z by default; out here they must face the room (-Z).
const facingIn = (m) => { m.rotation.y = Math.PI; return m; };

/** A vertical gradient in posterised bands with a Bayer-dithered edge between each pair of bands. */
function bands(g, colors, y0, y1, w) {
  const n = colors.length, span = (y1 - y0) / n;
  for (let y = y0; y < y1; y++) {
    const f = (y - y0) / span, i = Math.min(n - 1, Math.floor(f)), frac = f - i;
    for (let x = 0; x < w; x++) {
      const next = i + 1 < n && frac > 0.6 && (frac - 0.6) / 0.4 * 16 > BAYER[y & 3][x & 3];
      g.fillStyle = next ? colors[i + 1] : colors[i]; g.fillRect(x, y, 1, 1);
    }
  }
}

function skyTexture() {
  return pixelTexture('apt-view-sky', 128, 64, (g, px, r, w, h) => {
    bands(g, [P.nightSkyLow.hex, '#122050', '#172a6c', P.nightSkyHorizon.hex], 0, 52, w);   // zenith down to the horizon glow
    for (let i = 0; i < 70; i++) { const x = Math.floor(r() * w), y = Math.floor(r() * 34); px(x, y, r() < 0.8 ? P.starBlue.hex : P.fluorescentWhite.hex); }
    for (const [x, y] of [[20, 8], [77, 14], [109, 5]]) { px(x, y, P.fluorescentWhite.hex); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) px(x + dx, y + dy, P.starBlue.hex); }   // a few 3 px crosses
    // The far skyline: towers in two value planes, the nearer darker, a sprinkle of lit floors.
    let x = 0;
    while (x < w) { const bw = 3 + Math.floor(r() * 6), bh = 6 + Math.floor(r() * 12); g.fillStyle = '#18225a'; g.fillRect(x, h - 12 - bh, bw, bh + 12); x += bw + Math.floor(r() * 3); }
    x = 0;
    while (x < w) {
      const bw = 4 + Math.floor(r() * 8), bh = 3 + Math.floor(r() * 9); g.fillStyle = P.ultramarineShadow.hex; g.fillRect(x, h - 10 - bh, bw, bh + 10);
      for (let k = 0; k < bw * bh / 9; k++) px(x + Math.floor(r() * bw), h - 10 - Math.floor(r() * bh), r() < 0.75 ? P.sodiumMid.hex : P.coldFill.hex);
      x += bw;
    }
    g.fillStyle = P.nightFloor.hex; g.fillRect(0, h - 10, w, 10);
  }, { seed: 3101 });
}

function towerTexture() {
  // 16 x 128: the CN Tower's shaft, the pod two thirds up, the antenna and its light (alpha cut).
  return pixelTexture('apt-view-cntower', 16, 128, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const dark = '#141a48', lit = '#1c2a64';
    g.fillStyle = dark; g.fillRect(6, 44, 4, h - 44);                     // the concrete shaft, tapering at the base
    g.fillRect(5, 100, 6, h - 100); g.fillRect(4, 118, 8, h - 118);
    g.fillStyle = lit; g.fillRect(9, 44, 1, h - 44);                      // the city glow on one edge
    g.fillStyle = dark; g.fillRect(3, 58, 10, 6); g.fillRect(4, 56, 8, 2); g.fillRect(4, 64, 8, 2);   // the main pod
    g.fillStyle = P.sodiumMid.hex; for (let x = 4; x < 12; x += 2) g.fillRect(x, 60, 1, 1);           // its lit windows
    g.fillStyle = dark; g.fillRect(6, 36, 4, 3);                          // the SkyPod
    g.fillStyle = dark; g.fillRect(7, 4, 2, 32);                          // the antenna
    px(7, 2, P.signalRed.hex); px(8, 2, P.duskEmber.hex); px(7, 3, P.signalRed.hex); px(8, 3, P.signalRed.hex);   // the beacon
    for (let y = 70; y < 118; y += 8) px(9, y, P.signalRed.hex);         // the aircraft lights down the shaft
  }, { seed: 3102, alpha: true });
}

function semiTexture(seed, lit) {
  // A semi's back: dark brick, a gable, windows (most dark, `lit` of them lamplit or TV-cold), a downpipe.
  return pixelTexture(`apt-view-semi-${seed}`, 32, 32, (g, px, r, w, h) => {
    g.fillStyle = '#20183a'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) for (let x = (y & 2) ? 0 : 2; x < w; x += 4) px(x, y, '#2a1e44');   // brick courses, barely there
    g.fillStyle = P.nightFloor.hex; g.fillRect(29, 4, 1, h - 4);                                          // downpipe
    const wins = [[5, 7], [18, 7], [5, 20], [18, 20]];
    wins.forEach(([x, y], i) => {
      const on = lit[i];
      g.fillStyle = on === 'warm' ? P.practicalWarm.hex : on === 'tv' ? P.coldFill.hex : '#0f1438'; g.fillRect(x, y, 7, 8);
      if (on === 'warm') { g.fillStyle = P.sodiumMid.hex; g.fillRect(x, y + 6, 7, 2); g.fillStyle = P.sodiumDark.hex; g.fillRect(x + 1, y, 1, 8); }   // a blind half down, a curtain edge
      if (on === 'tv') { g.fillStyle = P.moonShaft.hex; g.fillRect(x + 4, y + 2, 3, 6); }
      g.fillStyle = '#3a3050'; g.fillRect(x - 1, y + 8, 9, 1);                                            // the sill
    });
  }, { seed });
}

function fenceTexture() {
  return pixelTexture('apt-view-fence', 32, 16, (g, px, r, w, h) => {
    for (let x = 0; x < w; x += 4) {
      const c = r() < 0.5 ? '#2a2034' : '#30263a'; g.fillStyle = c; g.fillRect(x, 0, 4, h);
      g.fillStyle = P.nightFloor.hex; g.fillRect(x, 0, 1, h);                    // the gap between boards
      g.fillStyle = '#3a2a1a'; g.fillRect(x + 1, 0, 3, 1);                       // the sodium catching the tops
    }
    g.fillStyle = '#1a1430'; g.fillRect(0, 5, w, 1); g.fillRect(0, 12, w, 1);    // the rails behind
  }, { seed: 3104 });
}

function laneTexture() {
  // The lane under the far streetlight: asphalt in the night shadow, the sodium pool in 4 posterised rings.
  return pixelTexture('apt-view-lane', 64, 32, (g, px, r, w, h) => {
    g.fillStyle = P.ultramarineShadow.hex; g.fillRect(0, 0, w, h);
    const rings = [[P.umberShadow.hex, 1.0], [P.sodiumDark.hex, 0.72], ['#a07818', 0.46], [P.sodiumMid.hex, 0.24]];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot((x - 40) / 22, (y - 16) / 11);
      let c = null;
      for (const [col, rr] of rings) if (d < rr + (BAYER[y & 3][x & 3] / 16 - 0.5) * 0.06) c = col;
      if (c) px(x, y, c);
    }
    for (let i = 0; i < 40; i++) px(Math.floor(r() * w), Math.floor(r() * h), '#1a1e4a');   // grit
    g.fillStyle = '#20244e'; g.fillRect(0, 2, w, 1);                                          // the gutter
  }, { seed: 3105 });
}

/** A sagging hydro wire from a to b (world points), as a few short dark boxes. */
function wire(a, b, sag, mat) {
  const g = new THREE.Group(), n = 8, pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push(new THREE.Vector3().lerpVectors(a, b, t).add(new THREE.Vector3(0, -sag * 4 * t * (1 - t), 0))); }
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[i + 1], len = p.distanceTo(q);
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, len), mat);
    s.position.copy(p).add(q).multiplyScalar(0.5); s.lookAt(q); g.add(s);
  }
  return g;
}

export function buildWindowView({ x0, x1, sill, head, z }) {
  const g = new THREE.Group(); g.name = 'window-view';
  const cx = (x0 + x1) / 2;
  // Far: the sky and skyline, scaled down to sit 36 m out (inside the cameras' far plane: 40 m on the home screen)
  // and wide enough to fill the window from anywhere in the room.
  const skyTex = skyTexture().clone(); skyTex.repeat.set(3, 1); skyTex.needsUpdate = true;
  const sky = facingIn(plane(170, 30, painted(skyTex, { fog: false }))); sky.position.set(cx, 12.5, z + 36); sky.name = 'view:sky'; g.add(sky);
  const tower = facingIn(plane(2.2, 17.6, painted(towerTexture(), { fog: false, alpha: true }))); tower.position.set(cx + 3.6, 8.2, z + 34); tower.name = 'view:cn-tower'; g.add(tower);
  // Mid: the semis across the lane, 13-16 m out, their gables against the sky band.
  const roofMat = painted(null); roofMat.color.setRGB(0.012, 0.012, 0.03);
  const semis = [[-12, 21, 'tv', null, null, 'warm'], [-5.5, 20, null, 'warm', null, null], [1, 21.5, null, null, 'warm', 'tv'], [7.5, 20.5, 'warm', null, null, null], [14, 22, null, 'warm', null, null], [20.5, 21, null, null, 'tv', null]];
  semis.forEach(([x, dz, ...lit], i) => {
    const house = new THREE.Group(); house.position.set(cx + x, LANE, z + dz); house.name = 'view:semi';
    const face = facingIn(plane(6, 5.2, painted(semiTexture(3110 + i, lit))));
    face.position.y = 2.6; house.add(face);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.3, 2.6, 4, 1), roofMat);   // a 4-sided pyramid squashed into a gable
    roof.scale.set(1, 1, 0.55); roof.rotation.y = Math.PI / 4; roof.position.y = 5.2 + 1.3; house.add(roof);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.4, 0.6), roofMat); chimney.position.set(1.6, 6.8, 0.4); house.add(chimney);
    g.add(house);
  });
  // Near: the back fence (1.8 m) at 5 m, the lane beyond it, the yard below the window.
  const fenceTex = fenceTexture().clone(); fenceTex.repeat.set(6, 1); fenceTex.needsUpdate = true;
  const fence = facingIn(plane(24, 1.8, painted(fenceTex))); fence.position.set(cx, LANE + 0.9, z + 5); fence.name = 'view:fence'; g.add(fence);
  const yard = plane(24, 5, painted(null)); yard.material.color.setRGB(0.006, 0.006, 0.02);
  yard.rotation.x = -Math.PI / 2; yard.position.set(cx, LANE, z + 2.5); g.add(yard);
  const lane = plane(32, 8, painted(laneTexture())); lane.rotation.x = -Math.PI / 2; lane.position.set(cx - 2, LANE - 0.02, z + 9); lane.name = 'view:lane'; g.add(lane);
  const yards = plane(48, 12, painted(null)); yards.material.color.setRGB(0.008, 0.008, 0.026);   // the far yards up to the houses
  yards.rotation.x = -Math.PI / 2; yards.position.set(cx, LANE - 0.03, z + 18); g.add(yards);
  // The lane's streetlight: a wooden hydro pole, a cobra head, its hot lamp and a banded sodium cone.
  const pole = new THREE.Group(); pole.position.set(cx - 0.6, LANE, z + 8.6); pole.name = 'view:streetlight';
  const woodMat = painted(null); woodMat.color.setRGB(0.02, 0.016, 0.03);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 8.5, 8), woodMat); post.position.y = 4.25; pole.add(post);
  const cross = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.12), woodMat); cross.position.y = 7.9; pole.add(cross);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.4), woodMat); arm.position.set(0, 6.4, -0.7); pole.add(arm);
  const cobra = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.6), woodMat); cobra.position.set(0, 6.36, -1.4); pole.add(cobra);
  const lampHot = plane(0.22, 0.4, lookMaterial({ kind: 'emitter', color: P.warmHot.hex })); lampHot.rotation.x = Math.PI / 2; lampHot.position.set(0, 6.29, -1.4); pole.add(lampHot);
  const cone = fadingBandedVolume({ color: P.sodiumMid.hex, colorEnd: P.sodiumDark.hex, opacity: 0.1, length: 6.2, radiusTop: 0.15, radiusBottom: 2.4, sides: 10 }, 4);
  cone.position.set(0, 6.25, -1.4); pole.add(cone);   // pointing down (the volume runs along -Y from its top)
  g.add(pole);
  // Hydro wires across the lane, pole to pole, and down to the house: dark against the sky band.
  const wireMat = painted(null); wireMat.color.setRGB(0.004, 0.004, 0.012);
  const pTop = new THREE.Vector3(cx - 0.6, LANE + 7.9, z + 8.6);
  for (const [dy, sag] of [[0, 0.5], [0.25, 0.6], [-0.35, 0.45]]) {
    g.add(wire(new THREE.Vector3(cx - 30, pTop.y + dy, z + 8.6), pTop.clone().add(new THREE.Vector3(-0.8, dy, 0)), sag, wireMat));
    g.add(wire(pTop.clone().add(new THREE.Vector3(0.8, dy, 0)), new THREE.Vector3(cx + 30, pTop.y + dy, z + 8.6), sag, wireMat));
  }
  g.add(wire(pTop.clone(), new THREE.Vector3(cx + 2.2, head + 0.6, z + 0.3), 0.7, wireMat));   // the drop to this house
  return g;
}

/** #310 A curtain on the left of the window and its rod: a pleated panel (faceted folds), drawn back. */
export function buildCurtain({ x0, x1, sill, head, z }) {
  const g = new THREE.Group(); g.name = 'window-curtain';
  const rodMat = lookMaterial({ kind: 'metal', color: P.concreteCold.hex });
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, x1 - x0 + 0.5, 8), rodMat);
  rod.rotation.z = Math.PI / 2; rod.position.set((x0 + x1) / 2, head + 0.12, z - 0.12); g.add(rod);
  const w = 0.42, h = head + 0.1 - (sill - 0.12), folds = 8;
  const geo = new THREE.PlaneGeometry(w, h, folds, 1), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const k = Math.round((pos.getX(i) + w / 2) / w * folds); pos.setZ(i, k % 2 ? 0.035 : -0.035); }
  geo.computeVertexNormals();
  const cloth = new THREE.Mesh(geo, lookMaterial({ color: '#6a3a3a' }));   // an old rust-red cotton, faded
  cloth.material.side = THREE.DoubleSide; cloth.material.flatShading = true;
  cloth.position.set(x0 - 0.02, sill - 0.12 + h / 2, z - 0.14); cloth.castShadow = true; cloth.receiveShadow = true; cloth.name = 'curtain';
  g.add(cloth);
  return g;
}
