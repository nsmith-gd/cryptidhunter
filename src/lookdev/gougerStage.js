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

/** #374 (critic: the plates painted at hero scale read as an argyle quilt) A painted rocky hillside, 128 px = 2 m:
 *  smaller grey granite plates, each in four value bands (a lit top lip, the lit face, the body, a shadowed foot; 1-2
 *  texel Bayer steps between) split by 1-texel #3a2a1a cracks; moss (#8a8a40 lit) only on the tops of some plates;
 *  dry-grass ledges of umber soil between, with 1-texel blades and #c8a868 straw tips, and tufts out of the cracks.
 *  The albedo is a neutral grey: the hill's light pass (greyHill) keeps the cold key from staining it blue. */
function groundTexture() {
  return pixelTexture('gougerHill5', 128, 128, (g, px, r, w, h) => {
    const N = 7, pts = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) pts.push({ x: (i + 0.15 + r() * 0.7) * w / N, y: (j + 0.15 + r() * 0.7) * h / N, k: r() });
    const near = (x, y) => {   // nearest and second-nearest plate centre, wrapping
      let a = null, d1 = 1e9, d2 = 1e9;
      for (const p of pts) for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
        const d = Math.hypot(x - p.x - ox, (y - p.y - oy) * 1.7);
        if (d < d1) { d2 = d1; d1 = d; a = { p, cy: p.y + oy }; } else if (d < d2) d2 = d;
      }
      return { ...a, d1, d2 };
    };
    const rock = ['#9a9690', '#7e7a74', '#605a56', '#423c3a'], moss = ['#8a8a40', '#6a6a30'], soil = ['#3e3020', '#2e2216'];
    const cuts = [-0.3, -0.05, 0.22];   // band edges down a plate (rel -0.5 top .. 0.5 foot)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = near(x + 0.5, y + 0.5), t = n.p.k, rel = (y + 0.5 - n.cy) / (h / N);
      let c;
      if (n.d2 - n.d1 < 1.2) c = '#3a2a1a';                                   // the crack, one texel
      else if (t < 0.22) c = soil[dith(x, y, 0.3) ? 1 : 0];                  // a dry-grass ledge
      else {
        const b = rel + (r() - 0.5) * 0.06;
        let band = 0; while (band < 3 && b > cuts[band]) band++;
        if (n.d2 - n.d1 < 2.4 && band < 3) band++;                          // the plate's edge rolls into shadow
        c = rock[band];
        if (band < 3 && Math.abs(b - cuts[band]) < 0.05 && dith(x, y, 0.5)) c = rock[band + 1];
        if (t > 0.78 && rel < -0.12) c = moss[rel < -0.3 || dith(x, y, 0.4) ? 0 : 1];   // moss on the top face only
      }
      px(x, y, c);
    }
    for (let i = 0; i < 170; i++) {   // grass: on the soil ledges, and tufts out of the cracks
      const x = Math.floor(r() * w), y = Math.floor(r() * h), n = near(x + 0.5, y + 0.5);
      if (!(n.p.k < 0.22 || n.d2 - n.d1 < 2.2)) continue;
      const l = 2 + Math.floor(r() * 3);
      for (let k = 0; k < l; k++) px(x + (k > 1 && r() < 0.4 ? 1 : 0), y - k, k >= l - 1 ? '#c8a868' : k === 0 ? '#4a4a22' : '#6a6a30');
    }
  }, { seed: 3740 });
}
/** #374 The hill's light pass: the cold key and the violet hemisphere tint the neutral rock only lightly (lit granite
 *  lands near #8a88a8, shadow near #141a40) instead of staining it saturated blue; warm light (the lamp pool) is
 *  left as it is. */
function greyHill(m) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{
      const vec3 W = vec3(0.2126, 0.7152, 0.0722);
      float ld = max(dot(diffuseColor.rgb, W), 1e-3), lo = dot(outgoingLight, W);
      vec3 grey = diffuseColor.rgb * (lo / ld) * vec3(0.94, 0.94, 1.12);
      float cold = clamp((outgoingLight.b - outgoingLight.r) / max(outgoingLight.b, 1e-3) * 1.6, 0.0, 1.0);
      outgoingLight = mix(outgoingLight, grey, 0.8 * cold);
    }
    #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'gouger-grey-hill-1';
  return m;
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
  const n = geo.attributes.normal, col = [], top = new THREE.Color('#c4c4d8'), side = new THREE.Color('#ffffff'), dark = new THREE.Color('#8a8070');
  for (let i = 0; i < n.count; i++) { const y = n.getY(i), c = y > 0.55 ? top : y < -0.2 ? dark : side; col.push(c.r, c.g, c.b); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m;
}

/** #368 A planar hillside (no mound): one even slope that runs out of frame on every side, faceted a little. The
 *  tilt group leans it to the slope, so the short legs stand on the uphill side. #372 40 m across (no void below the
 *  hill in any view), the painted rocky ground, and a few granite plates breaking the surface. */
function hillside() {
  const g = new THREE.Group(); g.name = 'gouger-hillside';
  const W = 40, D = 40, geo = new THREE.PlaneGeometry(W, D, 60, 60);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), underFeet = Math.abs(x) < 0.7 && Math.abs(z) < 1.0;
    p.setY(i, underFeet ? -0.004 : (hash(x, z) - 0.5) * 0.08);
  }
  const flat = geo.toNonIndexed(); flat.computeVertexNormals();
  const ground = new THREE.Mesh(flat, greyHill(pixelMaterial(groundTexture(), { repeat: [W / 2, D / 2], roughness: 1, flatShading: true })));
  ground.receiveShadow = true; g.add(ground);
  const rockMat = greyHill(pixelMaterial(rockTexture(), { roughness: 0.95, flatShading: true })); rockMat.vertexColors = true;
  for (const [x, z, s, sy] of [[1.05, -1.0, 0.24, 0.55], [-1.2, 1.0, 0.17, 0.6], [1.35, 1.15, 0.12, 0.65], [-0.95, -1.4, 0.21, 0.5], [2.2, -0.2, 0.3, 0.5],
    [-2.6, -2.2, 0.4, 0.45], [3.4, 2.6, 0.35, 0.45], [-3.8, 3.2, 0.5, 0.4], [4.5, -3.5, 0.45, 0.4]]) {
    const r = rock(s, sy, rockMat); r.position.set(x, s * sy * 0.3, z); r.rotation.y = x * 3 + z; g.add(r);
  }
  return g;
}

/** #372 A treeline round the hill: faceted 6-sided spruce, dark (#141a40 / #2a1a6a) with cold #5a5ab0 moonlit tier
 *  tops, standing upright on the slope (base on groundY), so the sky band sits behind a broken dark edge. */
function treeline(groundY) {
  const g = new THREE.Group(); g.name = 'gouger-treeline';
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });   // silhouettes: exact colours, unlit
  const tier = (r, h) => {
    const c = new THREE.ConeGeometry(r, h, 6, 1).toNonIndexed(); c.computeVertexNormals();
    const n = c.attributes.normal, col = [], lit = exact('#2a1a6a'), side = exact('#121634'), dark = exact('#0c0b1e');
    for (let i = 0; i < n.count; i++) { const y = n.getY(i), q = y > 0 && n.getZ(i) - n.getX(i) > 0.75 ? lit : y > 0 ? side : dark; col.push(q.r, q.g, q.b); }   // moonlit on one side only
    c.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return c;
  };
  let sd = 3721; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + r() * 0.1, d = 6.5 + r() * 7, x = Math.cos(a) * d, z = Math.sin(a) * d, H = 3.5 + r() * 3.5;
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, H * 0.3, 6), new THREE.MeshBasicMaterial({ color: exact('#0c0b1e'), fog: false }));
    trunk.position.y = H * 0.15; tree.add(trunk);
    for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(tier(H * (0.3 - k * 0.055), H * 0.36), mat); m.position.y = H * (0.36 + k * 0.17); m.rotation.y = r() * 3; tree.add(m); }
    tree.position.set(x, groundY(x) - 0.1, z); g.add(tree);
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

/** The gouger on its hillside (or on flat ground), with the staging above as setup / teardown.
 *  #372 slope: 29 degrees (the critic's 25-35, a real sidehill): steeper than its legs, so it stands level with the
 *  uphill (short) legs folded to about 60-70% of the long ones. */
export const GOUGER_HILL = 0.5;
export async function buildGougerStage({ hill = true } = {}) {
  const { buildGougerModel } = await import('../cryptids/gougerModel.js');
  const { PROFILES } = await import('../cryptids/profiles.js');
  const model = buildGougerModel(PROFILES.gouger);
  const stage = new THREE.Group(); stage.name = 'gouger-stage';
  const th = hill ? -GOUGER_HILL : 0, y0 = hill ? 0.4 : 0;   // the ground rises toward its short (left) side
  const groundY = (x) => y0 + x * Math.tan(th);   // stage-local ground height
  const tilt = new THREE.Group(); tilt.add(hillside());
  tilt.rotation.z = th; tilt.position.y = y0;
  model.userData.crossSlope = th;   // the gait reads this slope (#369 / #372)
  model.position.y = y0;
  model.userData.animate?.(0.5, 0, 'observe');   // settle the lean and the folded legs onto the slope, head up
  model.userData.animate?.(0.5, 0, 'observe');
  stage.add(tilt, model, treeline(groundY));
  stage.userData.creature = model;
  stage.userData.setup = ({ scene, set }) => {
    const undo = [];
    const keep = (o, k, v) => { const old = o[k]; o[k] = v; undo.push(() => { o[k] = old; }); };
    const sky = nightSky(); scene.add(sky); undo.push(() => scene.remove(sky));
    keep(set.wall, 'visible', false); keep(set.chart, 'visible', false); keep(set.probes, 'visible', false);
    if (set.shaft) keep(set.shaft, 'visible', false);   // #372 no floating shafts in the sky
    // #372 (critic: the pool had no source) The kit's sodium lamp stands on its pole, planted on the slope to the
    // camera's left and a little behind the beast, the arm reaching over and the head throwing the hard #c89a20 cone
    // down onto the pool at its front-left feet. It stays where it is in the world while the turntable turns the
    // beast, so in every view the cone falls beside the creature (as the Zellers lamp), never over it; the pole's foot
    // is set on the hillside wherever the turntable has put it.
    if (set.lamp && set.lampRig) {
      const [pole, arm, bulb, lamp, cone] = set.lampRig;
      for (const o of [pole, arm, bulb, lamp, cone, lamp.target]) {
        const st = { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), v: o.visible };
        undo.push(() => { o.position.copy(st.p); o.quaternion.copy(st.q); o.scale.copy(st.s); o.visible = st.v; });
        o.visible = true;
      }
      if (!lamp.target.parent) { scene.add(lamp.target); undo.push(() => scene.remove(lamp.target)); }
      keep(lamp, 'intensity', lamp.intensity * 0.1); keep(lamp, 'distance', 8);
      scene.updateMatrixWorld(true);
      const rc = new THREE.Raycaster(), hillMesh = tilt.children[0];
      const groundAtW = (x, z) => { rc.set(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0)); return rc.intersectObject(hillMesh, true)[0]?.point.y ?? 0; };
      // #374 (critic: the head was cropped off-frame) the head hangs lower and further back, so it and its #f0b040
      // bulb sit inside the close camera's frame, and the cone visibly starts at it.
      const px = -1.8, pz = -0.7, base = groundAtW(px, pz) - 0.05, head = new THREE.Vector3(-1.1, 2.05, -0.35);
      const top = head.y + 0.15, len = top - base;
      pole.scale.set(1, len / 3.4, 1); pole.position.set(px, base + len / 2, pz); pole.rotation.set(0, 0, 0);
      const ax = head.x - px, az = head.z - pz, al = Math.hypot(ax, az);
      arm.scale.set(al / 0.7 + 0.1, 1, 1); arm.position.set((px + head.x) / 2, top, (pz + head.z) / 2); arm.rotation.set(0, -Math.atan2(az, ax), 0);
      bulb.position.copy(head);
      lamp.position.copy(head).y -= 0.1;
      const ax2 = -0.95, az2 = -0.1,   // #374 beside the beast, not between it and the camera
        aim = new THREE.Vector3(ax2, groundAtW(ax2, az2), az2); lamp.target.position.copy(aim);
      const dir = aim.clone().sub(head), dl = dir.length(); dir.normalize();
      cone.position.copy(head); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
      // #374 (critic: the pool ran twice past the cone's foot) the spot is narrowed to the cone, so the cone's foot and
      // the pool's outer ring are one ellipse.
      const sy = (dl * 1.5) / 3.2, sr = 0.9;   // run on past the ground, which cuts it (depth-tested), so its foot sits on the hill
      cone.scale.set(sr, sy, sr);
      keep(lamp, 'angle', Math.atan((1.3 * sr) / (3.2 * sy))); keep(lamp, 'penumbra', 0.35);
    }
    keep(set.floor, 'visible', false);   // the slope (or the flat ground) runs out of frame; the floor would only cut it
    // The cold moon rim from behind and low on the far side: it lights the far legs, the belly and the jaw line.
    const rim = new THREE.DirectionalLight(P.moonShaft.hex, 1.6); rim.position.set(3.0, 0.9, -3.8); rim.name = 'gouger-moon-rim';
    scene.add(rim, rim.target); undo.push(() => scene.remove(rim, rim.target));
    return () => { for (const u of undo.reverse()) u(); };
  };
  return stage;
}
