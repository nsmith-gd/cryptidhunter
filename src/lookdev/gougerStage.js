import * as THREE from 'three';
import { LOOK } from '../art/look.js';
import { pixelTexture, pixelMaterial } from '../art/pixelTex.js';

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

/** Hillside ground at 32 texels/m: moss in two bands, dry-grass tufts, granite slabs outlined in umber. */
function groundTexture() {
  return pixelTexture('gougerHill', 32, 32, (g, px, r, w, h) => {
    // Quiet moss in two bands (big soft patches, Bayer only on their edges), a little umber earth showing through.
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = Math.sin(x * 0.39 + 1.3) + Math.sin(y * 0.33 + x * 0.12) + Math.sin((x + y) * 0.21);
      const moss = '#4a4a22';   // a dry, stony hillside: umber earth, moss in the hollows, the lit #8a8a40 only on raised patches
      px(x, y, v > 1.6 ? (v < 1.8 && dith(x, y, 0.5) ? moss : P.swampMoss.hex) : v > 0.5 ? (v < 0.7 && dith(x, y, 0.5) ? P.umberShadow.hex : moss) : P.umberShadow.hex);
    }
    {   // one granite slab breaking through (the focal detail), a 1-texel umber crack round it, a lit top edge
      const x0 = 18, y0 = 5, rw = 8, rh = 4;
      for (let y = -1; y <= rh; y++) for (let x = -1; x <= rw; x++) px(x0 + x, y0 + y, y < 0 || x < 0 || y === rh || x === rw ? P.umberShadow.hex : y === 0 ? '#b0a8c0' : P.concreteCold.hex);
    }
    for (let i = 0; i < 16; i++) {   // dry-grass tufts: 1-texel blades 2-4 tall, lit tips
      const x = Math.floor(r() * w), y = Math.floor(r() * h), l = 2 + Math.floor(r() * 3);
      for (let k = 0; k < l; k++) { px(x, y - k, k === l - 1 ? P.dryReed.hex : '#a08848'); if (k < l - 1 && r() < 0.5) px(x + 1, y - k - 1, P.dryReed.hex); }
    }
  }, { seed: 3680 });
}
function rockTexture() {
  return pixelTexture('gougerRock', 16, 16, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, y < 3 ? '#b0a8c0' : dith(x, y, 0.3) ? '#6a6888' : P.concreteCold.hex);
    for (let i = 0; i < 2; i++) { let x = Math.floor(r() * w); for (let y = 2; y < h; y++) { px(x, y, P.umberShadow.hex); if (r() < 0.3) x++; } }   // cracks
    for (let i = 0; i < 5; i++) px(Math.floor(r() * w), Math.floor(r() * 3), P.swampMoss.hex);   // lichen on top
  }, { seed: 3681 });
}

function hillside() {
  const g = new THREE.Group(); g.name = 'gouger-hillside';
  const W = 4.8, D = 4.4, geo = new THREE.PlaneGeometry(W, D, 12, 11);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const underFeet = Math.abs(x) < 0.55 && Math.abs(z) < 0.85;
    const rim = Math.max(0, Math.max(Math.abs(x) / (W / 2), Math.abs(z) / (D / 2)) - 0.7) / 0.3;   // the edges roll away
    p.setY(i, underFeet ? -0.004 : (hash(x, z) - 0.5) * 0.09 - rim * rim * 0.45);
  }
  const flat = geo.toNonIndexed(); flat.computeVertexNormals();
  const ground = new THREE.Mesh(flat, pixelMaterial(groundTexture(), { repeat: [W, D], roughness: 1, flatShading: true }));
  ground.receiveShadow = true; g.add(ground);
  const rockMat = pixelMaterial(rockTexture(), { roughness: 0.95, flatShading: true });
  for (const [x, z, s, sy] of [[1.05, -1.0, 0.24, 0.5], [-1.15, 1.05, 0.18, 0.55], [1.25, 1.2, 0.12, 0.6], [-0.95, -1.35, 0.2, 0.45]]) {
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), rockMat);
    rock.scale.set(1.2, sy, 1); rock.position.set(x, s * sy * 0.35, z); rock.rotation.y = x * 3 + z;
    rock.castShadow = rock.receiveShadow = true; g.add(rock);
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
    const tilt = new THREE.Group(); tilt.add(model, hillside());
    tilt.rotation.z = model.userData.roll ?? 0;   // undo the lean: the ground tilts instead of the beast
    tilt.position.y = 0.4;   // the hill stands up off the floor: its downhill side shows too
    stage.add(tilt);
  } else stage.add(model);
  stage.userData.creature = model;
  stage.userData.setup = ({ scene, set }) => {
    const undo = [];
    const keep = (o, k, v) => { const old = o[k]; o[k] = v; undo.push(() => { o[k] = old; }); };
    const sky = nightSky(); scene.add(sky); undo.push(() => scene.remove(sky));
    keep(set.wall, 'visible', false); keep(set.chart, 'visible', false); keep(set.probes, 'visible', false);
    const fc = set.floor.material.color.clone(); set.floor.material.color.set('#16182a'); undo.push(() => set.floor.material.color.copy(fc));
    // The kit's sodium lamp moved up behind the creature, its head over the beast's back: the pool lands on it, the
    // cone stays a straight-sided shaft beside it, and the lamp rims the back and mane from behind.
    if (set.lamp && set.lampRig) {
      keep(set.lamp, 'intensity', set.lamp.intensity * 0.55);   // nearer the raised ground: keep the pool the focal value, not a glare
      const d = new THREE.Vector3(2.0, 0.1, 0.75);
      for (const o of set.lampRig) { o.position.add(d); undo.push(() => o.position.sub(d)); }
      const t0 = set.lamp.target.position.clone(); set.lamp.target.position.set(0.05, 0.3, 0.05); set.lamp.target.updateMatrixWorld();
      undo.push(() => { set.lamp.target.position.copy(t0); set.lamp.target.updateMatrixWorld(); });
    }
    // The cold moon rim on the far side.
    const rim = new THREE.DirectionalLight(P.moonShaft.hex, 1.8); rim.position.set(3.5, 2.4, -3.8); rim.name = 'gouger-moon-rim';
    scene.add(rim, rim.target); undo.push(() => scene.remove(rim, rim.target));
    return () => { for (const u of undo.reverse()) u(); };
  };
  return stage;
}
