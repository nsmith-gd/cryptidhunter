import * as THREE from 'three';
import { LOOK } from '../art/look.js';
import { pixelTexture, pixelMaterial } from '../art/pixelTex.js';
import { hazeVolume } from '../art/bandedLights.js';

// #367 The Sidehill Gouger's look-development staging (look critic, round 2), inside the kit's own scene, lights
// and post: the beast standing level on a faceted hillside (32 texels/m: swamp moss, dry grass, granite, umber
// cracks, a few half-buried rocks) tilted so its short legs are uphill; the night set taken down to bible values
// (the wall swapped for a #0d1a4a -> #1f3590 sky with 1-2 px stars, the floor darkened, the chart and probes away);
// the kit's sodium lamp re-aimed so its pool and cone land on the creature and rim its back from behind; and a cold
// #5a5ab0 moon rim on the far side so the silhouette lifts off the dark. All of it is undone when the subject changes.

const P = LOOK.palette;
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const dith = (x, y, t) => BAYER[((y % 4) + 4) % 4][((x % 4) + 4) % 4] < t * 16;

// The post multiplies by exposure and runs ACES; run an unlit colour backwards through that so it lands on its hex.
const acesInv = (y) => { let lo = 0, hi = 16; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, a = (m * (2.51 * m + 0.03)) / (m * (2.43 * m + 0.59) + 0.14); if (a < y) lo = m; else hi = m; } return (lo + hi) / 2; };
const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function exact(hex) {
  const s = new THREE.Color(hex).convertLinearToSRGB(), e = LOOK.render.exposure;
  return new THREE.Color(acesInv(srgbToLin(s.r)) / e, acesInv(srgbToLin(s.g)) / e, acesInv(srgbToLin(s.b)) / e);
}

/** #368 Hillside ground at 32 texels/m: a ramp of umber earth, moss, granite and straw grass tips in 4 bands,
 *  each band edge a 1-2 texel Bayer step (no camo blobs), short grass blades with lit straw tips on top. */
function groundTexture() {
  return pixelTexture('gougerHill3', 32, 32, (g, px, r, w, h) => {
    // Small clumps, not blobs: a 2-octave field at 3 and 7 cycles per tile banded into the ramp, each band edge one
    // Bayer texel wide, so moss reads as tufts 2-4 texels across over umber with granite showing on the high spots.
    const ramp = [P.umberShadow.hex, '#5a5028', P.swampMoss.hex, '#8a88a8'], T = 2 * Math.PI / w;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = 1.35 + 0.55 * Math.sin(3 * T * x + 0.7) * Math.cos(2 * T * y + 1.1) + 0.45 * Math.sin(T * (7 * x + 3 * y))
        + 0.4 * Math.cos(T * (2 * x - 7 * y) + 0.4) + (r() - 0.5) * 0.35;
      const b = Math.max(0, Math.min(3.99, v)), i = Math.floor(b), f = b - i;
      px(x, y, ramp[Math.min(3, i + (f > 0.75 && dith(x, y, (f - 0.75) * 4) ? 1 : 0))]);
    }
    for (let k = 0; k < 2; k++) {   // umber cracks through the granite, 1 texel
      let x = Math.floor(r() * w), y = Math.floor(r() * h);
      for (let n = 0; n < 7; n++) { px(x, y, '#3a2a1a'); x += r() < 0.5 ? 1 : 0; y += 1; }
    }
    for (let i = 0; i < 22; i++) {   // grass: 1-texel blades 2-4 tall, moss at the root, straw #c8a868 tips
      const x = Math.floor(r() * w), y = Math.floor(r() * h), l = 2 + Math.floor(r() * 3);
      for (let k = 0; k < l; k++) px(x + (k > 1 && r() < 0.4 ? 1 : 0), y - k, k >= l - 1 ? P.dryReed.hex : k === 0 ? P.swampMoss.hex : '#a08848');
    }
  }, { seed: 3680 });
}
/** Granite: cracks outlined in umber, a lichen fleck or two; the moonlit top is a vertex colour (see rock()). */
function rockTexture() {
  return pixelTexture('gougerRock3', 16, 16, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, dith(x, y, 0.25) ? '#5a5450' : '#7a7470');
    for (let i = 0; i < 2; i++) { let x = Math.floor(r() * w); for (let y = 0; y < h; y++) { px(x, y, '#3a2a1a'); px(x + 1, y, '#8a88a8'); if (r() < 0.3) x++; } }
    for (let i = 0; i < 4; i++) px(Math.floor(r() * w), Math.floor(r() * h), P.swampMoss.hex);
  }, { seed: 3681 });
}
/** A chamfered boulder (a squashed dodecahedron, flat shaded): faces looking up carry the cold #5a5ab0 moon. */
function rock(s, sy, mat) {
  const geo = new THREE.DodecahedronGeometry(s, 0).toNonIndexed(); geo.scale(1.25, sy, 1); geo.computeVertexNormals();
  const n = geo.attributes.normal, col = [], top = new THREE.Color('#9a9ad8'), side = new THREE.Color('#ffffff'), dark = new THREE.Color('#8a8070');
  for (let i = 0; i < n.count; i++) { const y = n.getY(i), c = y > 0.55 ? top : y < -0.2 ? dark : side; col.push(c.r, c.g, c.b); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m;
}

/** #368 A planar hillside (no mound): one even slope that runs out of frame on every side, faceted a little. The
 *  tilt group leans it to the beast's lean, so the short legs stand on the uphill side. */
function hillside() {
  const g = new THREE.Group(); g.name = 'gouger-hillside';
  const W = 12, D = 12, geo = new THREE.PlaneGeometry(W, D, 24, 24);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), underFeet = Math.abs(x) < 0.6 && Math.abs(z) < 0.9;
    p.setY(i, underFeet ? -0.004 : (hash(x, z) - 0.5) * 0.06);
  }
  const flat = geo.toNonIndexed(); flat.computeVertexNormals();
  const ground = new THREE.Mesh(flat, pixelMaterial(groundTexture(), { repeat: [W, D], roughness: 1, flatShading: true }));
  ground.receiveShadow = true; g.add(ground);
  const rockMat = pixelMaterial(rockTexture(), { roughness: 0.95, flatShading: true }); rockMat.vertexColors = true;
  for (const [x, z, s, sy] of [[1.05, -1.0, 0.24, 0.55], [-1.2, 1.0, 0.17, 0.6], [1.35, 1.15, 0.12, 0.65], [-0.95, -1.4, 0.21, 0.5], [2.2, -0.2, 0.3, 0.5]]) {
    const r = rock(s, sy, rockMat); r.position.set(x, s * sy * 0.3, z); r.rotation.y = x * 3 + z; g.add(r);
  }
  return g;
}

function nightSky() {
  const g = new THREE.Group(); g.name = 'gouger-night-sky';
  const W = 40, H = 14, geo = new THREE.PlaneGeometry(W, H, 1, 14);
  const top = exact(P.nightSkyLow.hex), low = exact(P.nightSkyHorizon.hex), col = [];
  for (let i = 0; i < geo.attributes.position.count; i++) {   // horizon blue only in the first metre, #0d1a4a from 2.5 m up
    const wy = geo.attributes.position.getY(i) + H / 2 - 0.2, c = low.clone().lerp(top, Math.min(1, Math.max(0, (wy - 0.6) / 1.9)));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const sky = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  sky.position.set(0, H / 2 - 0.2, -7); g.add(sky);
  // Pixel stars: 1 px star-blue, a few 2 px fluorescent-white cores (fixed screen size, never sub-pixel).
  let s = 3682; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (const [n, size, hex] of [[260, 1, P.starBlue.hex], [24, 2, P.fluorescentWhite.hex]]) {
    const pos = [];
    for (let i = 0; i < n; i++) pos.push((r() - 0.5) * W, 1.2 + r() ** 0.7 * (H - 1.6), -6.95);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.add(new THREE.Points(pg, new THREE.PointsMaterial({ size, sizeAttenuation: false, color: exact(hex), fog: false })));
  }
  return g;
}

/** The gouger on its hillside (or on the bare floor), with the staging above as setup / teardown. */
export async function buildGougerStage({ hill = true } = {}) {
  const { buildGougerModel } = await import('../cryptids/gougerModel.js');
  const { PROFILES } = await import('../cryptids/profiles.js');
  const model = buildGougerModel(PROFILES.gouger);
  const stage = new THREE.Group(); stage.name = 'gouger-stage';
  if (hill) {
    // #369 the beast stands upright on the slope: its gait reads the slope (crossSlope = its own roll: the hillside
    // its legs were made for), so it stands level with its short legs reaching the uphill ground
    const tilt = new THREE.Group(); tilt.add(hillside());
    tilt.rotation.z = model.userData.roll ?? 0;   // the ground rises toward its short (left) side
    tilt.position.y = 0.4;   // the hill stands up off the floor: its downhill side shows too
    model.userData.crossSlope = model.userData.roll ?? 0;
    model.position.y = 0.4;
    model.userData.animate?.(0.5, 0, 'observe');   // settle the lean onto the slope, head up
    stage.add(tilt, model);
  } else stage.add(model);
  stage.userData.creature = model;
  stage.userData.setup = ({ scene, set }) => {
    const undo = [];
    const keep = (o, k, v) => { const old = o[k]; o[k] = v; undo.push(() => { o[k] = old; }); };
    const sky = nightSky(); scene.add(sky); undo.push(() => scene.remove(sky));
    keep(set.wall, 'visible', false); keep(set.chart, 'visible', false); keep(set.probes, 'visible', false);
    // #368 The kit's sodium lamp moved to the front-left of the creature, above it: the pool lands on the beast and
    // the slope round it in hard rings, the face and snout take the warm light and the mane gets a #a07a48 rim.
    // The kit's cone swapped for one set by its on-screen look: #c89a20 at 0.2 in the throat, fading in 4 bands.
    if (set.lamp && set.lampRig) {
      keep(set.lamp, 'intensity', set.lamp.intensity * 0.16); keep(set.lamp, 'distance', 7);
      for (const o of set.lampRig.slice(0, 2)) keep(o, 'visible', false);   // pole and arm: they would stand in the camera's way
      const d = new THREE.Vector3(0.45, -0.25, 1.35);
      for (const o of set.lampRig) { o.position.add(d); undo.push(() => o.position.sub(d)); }
      const t0 = set.lamp.target.position.clone(); set.lamp.target.position.set(0.15, 0.4, 0.25); set.lamp.target.updateMatrixWorld();
      undo.push(() => { set.lamp.target.position.copy(t0); set.lamp.target.updateMatrixWorld(); });
      if (set.cone) {
        keep(set.cone, 'visible', false);
        const cone = hazeVolume({ color: P.sodiumMid.hex, alpha: 0.2, exposure: LOOK.render.exposure, length: 2.2, radiusTop: 0.08, radiusBottom: 0.9 }, 4);
        cone.position.copy(set.cone.position); cone.name = 'gouger-cone'; scene.add(cone); undo.push(() => scene.remove(cone));
      }
    }
    keep(set.floor, 'visible', false);   // the slope runs out of frame; the floor would only cut it
    // The cold moon rim from behind and low on the far side: it lights the far legs, the belly and the jaw line.
    const rim = new THREE.DirectionalLight(P.moonShaft.hex, 2.2); rim.position.set(3.0, 0.9, -3.8); rim.name = 'gouger-moon-rim';
    scene.add(rim, rim.target); undo.push(() => scene.remove(rim, rim.target));
    return () => { for (const u of undo.reverse()) u(); };
  };
  return stage;
}
