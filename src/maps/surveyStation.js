import * as THREE from 'three';
import { pixelTexture, pixelMaterial, barkTexture, plankTexture } from '../art/pixelTex.js';
import { benchTexture } from '../art/oroCampTex.js';

// #476 Why there's a lamp in the meadow: it's a night moth-survey station. The yard light's pole (#368, unchanged:
// the gameplay track owns what its light does to fear) gets a small solar panel on top and a battery box at its foot
// with the cable taped up the pole, so it can burn all night miles from a road. In the edge of its pool stands
// a white collecting sheet on two poles (moths settle on it), and beside the pole is a weathered station sign, a
// plank bench on two stumps, a data box with a tail of red flagging tape, and a trodden dirt patch where people
// stand (the meadow's tall cover is flattened round it).
// All of it is pixel-textured at about 32 texels a metre, with the palette's warm wood and cold man-made greys.

const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
// A 3 x 5 pixel font for the sign (1-texel stroke): only the letters it needs.
const GLYPHS = {
  A: ['010', '101', '111', '101', '101'], D: ['110', '101', '101', '101', '110'], E: ['111', '100', '110', '100', '111'],
  F: ['111', '100', '110', '100', '100'], G: ['011', '100', '101', '101', '011'], H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'], K: ['101', '101', '110', '101', '101'], L: ['100', '100', '100', '100', '111'],
  M: ['101', '111', '111', '101', '101'], N: ['110', '101', '101', '101', '101'], O: ['010', '101', '101', '101', '010'],
  P: ['110', '101', '110', '100', '100'], R: ['110', '101', '110', '101', '101'], S: ['011', '100', '010', '001', '110'],
  T: ['111', '010', '010', '010', '010'], U: ['101', '101', '101', '101', '111'], V: ['101', '101', '101', '101', '010'],
  Y: ['101', '101', '010', '010', '010'], 2: ['110', '001', '010', '100', '111'], 7: ['111', '001', '010', '010', '010'],
  '-': ['000', '000', '111', '000', '000'], ' ': ['000', '000', '000', '000', '000'],
};
function text(px, s, x0, y0, col) {
  [...s].forEach((ch, i) => (GLYPHS[ch] ?? GLYPHS[' ']).forEach((row, y) => [...row].forEach((b, x) => { if (b === '1') px(x0 + i * 4 + x, y0 + y, col); })));
}
const centre = (s, w) => Math.floor((w - (s.length * 4 - 1)) / 2);

/** The station sign, 48 x 28 (1.2 x 0.7 m): a red header band, cream board, dark lettering, weathering. */
function signTexture() {
  return pixelTexture('surveySign', 48, 28, (g, px, r, w, h) => {
    g.fillStyle = '#c8a888'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) { g.fillStyle = '#a89478'; g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1 + Math.floor(r() * 3), 1); }   // grain
    g.fillStyle = '#7a2018'; g.fillRect(0, 0, w, 8);
    g.fillStyle = '#4a0e14'; g.fillRect(0, 7, w, 1);
    text(px, 'FIELD STN 7', centre('FIELD STN 7', w), 1, '#e0dcd0');
    text(px, 'MOTH SURVEY', centre('MOTH SURVEY', w), 10, '#3a2a1a');
    text(px, 'LIGHT ON', centre('LIGHT ON', w), 16, '#3a2a1a');
    text(px, 'DUSK - 2AM', centre('DUSK - 2AM', w), 22, '#5a3a2a');
    // weathering: blocky water stains low and at the edges, a peeled corner, the painted outline round the board
    for (let i = 0; i < 6; i++) { const pw = 2 + Math.floor(r() * 4), y = 20 + Math.floor(r() * 6); g.fillStyle = r() < 0.5 ? '#8a7868' : '#a89478'; g.fillRect(r() < 0.5 ? Math.floor(r() * 6) : w - 6 + Math.floor(r() * 4), y, pw, 2); }
    g.fillStyle = '#6a5a4a'; g.fillRect(w - 5, h - 4, 4, 3);
    g.fillStyle = '#3a2a1a'; g.fillRect(0, h - 1, w, 1); g.fillRect(0, 0, 1, h); g.fillRect(w - 1, 0, 1, h);
    g.fillStyle = '#d0b098'; g.fillRect(1, 8, w - 2, 1);   // the lit lip under the header
    px(2, 3, '#3a2a1a'); px(w - 3, 3, '#3a2a1a'); px(2, h - 3, '#3a2a1a'); px(w - 3, h - 3, '#3a2a1a');   // screws
  }, { seed: 4761, mips: false });
}

/** The collecting sheet, 32 x 32: off-white cotton (never past birch-bark white), sagging folds, moths settled on it. */
function sheetTexture() {
  return pixelTexture('surveySheet', 32, 32, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const fold = Math.sin(x * 0.55 + y * 0.08) > 0.75 ? 1 : 0;   // vertical sag folds
      let c = fold ? '#b0a8a0' : '#e0dcd0';
      if (y > 26) c = (BAYER[y & 3][x & 3] < (y - 26) * 3) ? '#8a8a78' : c;   // grass-stained hem
      px(x, y, c);
    }
    g.fillStyle = '#8a8a78'; g.fillRect(0, 0, w, 1);   // the cord along the top
    for (let i = 0; i < 14; i++) {   // moths: 2 x 1 / 3 x 2 dark-brown flecks, a few with pale wings
      const x = 2 + Math.floor(r() * 28), y = 3 + Math.floor(r() * 20), big = r() < 0.35;
      g.fillStyle = r() < 0.5 ? '#5a3a2a' : '#6a4a28'; g.fillRect(x, y, big ? 3 : 2, big ? 2 : 1);
      if (big) px(x + 1, y, '#3a2814');
    }
  }, { seed: 4762, mips: false });
}

/** Solar panel, 16 x 12: dark ultramarine cells in a lavender frame, one cold glint. */
function panelTexture() {
  return pixelTexture('surveyPanel', 16, 12, (g, px) => {
    g.fillStyle = '#8a88a8'; g.fillRect(0, 0, 16, 12);
    for (let cy = 0; cy < 2; cy++) for (let cx = 0; cx < 3; cx++) { g.fillStyle = '#141a40'; g.fillRect(1 + cx * 5, 1 + cy * 5, 4, 4); g.fillStyle = '#1f3590'; g.fillRect(1 + cx * 5, 1 + cy * 5, 4, 1); }
    px(2, 2, '#8090d0');
    g.fillStyle = '#4a4858'; g.fillRect(0, 11, 16, 1);
  }, { seed: 4763, mips: false });
}

/** Battery box / data box, 16 x 16: grey plastic with a latch, a sticker and scuffs low. */
function boxTexture() {
  return pixelTexture('surveyBox', 16, 16, (g, px, r) => {
    g.fillStyle = '#8a88a8'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#b0a8e0'; g.fillRect(0, 0, 16, 1);
    g.fillStyle = '#4a4858'; g.fillRect(0, 4, 16, 1); g.fillRect(0, 15, 16, 1);   // the lid seam, the base
    g.fillStyle = '#2a2836'; g.fillRect(7, 3, 2, 3);                               // latch
    g.fillStyle = '#c89a20'; g.fillRect(3, 7, 5, 3); g.fillStyle = '#3a2a1a'; g.fillRect(4, 8, 3, 1);   // a warning sticker
    for (let i = 0; i < 5; i++) { g.fillStyle = '#6a6878'; g.fillRect(Math.floor(r() * 13), 11 + Math.floor(r() * 3), 2 + Math.floor(r() * 2), 1); }
  }, { seed: 4764, mips: false });
}

/** The trodden patch, one unique 128 x 128 texture over a disc: packed dirt, flattened stems, a ragged edge (alpha). */
function patchTexture() {
  return pixelTexture('surveyPatch', 128, 128, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const ragged = Array.from({ length: 32 }, () => 0.78 + r() * 0.2);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w * 2 - 1, v = (y + 0.5) / h * 2 - 1, d = Math.hypot(u, v), a = (Math.atan2(v, u) / (2 * Math.PI) + 1) % 1;
      const rim = ragged[Math.floor(a * 32)];
      if (d > rim || (d > rim - 0.12 && BAYER[y & 3][x & 3] < (d - rim + 0.12) / 0.12 * 16)) continue;   // dithered, ragged edge
      const k = r();
      px(x, y, d > rim - 0.2 ? (k < 0.5 ? '#6a4a28' : '#8a8a40') : k < 0.6 ? '#3a2a1a' : k < 0.9 ? '#5a3a2a' : '#6a4a28');
    }
    for (let i = 0; i < 60; i++) { const x = Math.floor(r() * w), y = Math.floor(r() * h), u = x / w * 2 - 1, v = y / h * 2 - 1; if (Math.hypot(u, v) < 0.7) { g.fillStyle = r() < 0.5 ? '#c8a868' : '#8a8a40'; g.fillRect(x, y, 2 + Math.floor(r() * 3), 1); } }   // flattened stems
    for (let i = 0; i < 4; i++) { const x = 40 + Math.floor(r() * 48), y = 40 + Math.floor(r() * 48); g.fillStyle = '#2a2020'; g.fillRect(x, y, 3, 5); g.fillRect(x + 5, y + 3, 3, 5); }   // boot scuffs
  }, { seed: 4765, alpha: true, mips: false });
}

/** A metre-UV box (each face's UVs in metres, so a texture lands at its real density). */
function mBox(w, h, d) {
  const geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0], uv.getY(k) * dims[f][1]); }
  return geo;
}

/**
 * Dresses the yard light at (x, z) (its head leans toward `toward`) as a survey station. `flora` (optional): the
 * meadow cover, flattened round the patch. Returns { group }.
 */
export function addSurveyStation(scene, colliders, heightAt, { x, z, toward, approach = null, height = 5.2, flora = null }) {
  const g = new THREE.Group(); g.name = 'survey-station';
  const H = heightAt, y0 = H(x, z);
  const d = new THREE.Vector2(toward.x - x, toward.z - z).normalize(), s = new THREE.Vector2(-d.y, d.x);   // toward the pool, and across it
  const at = (a, b) => ({ x: x + d.x * a + s.x * b, z: z + d.y * a + s.y * b });
  // the way people walk up to it (the meadow): the sign, the boxes and the bench turn to meet them
  const ap = approach ? new THREE.Vector2(approach.x - x, approach.z - z).normalize() : new THREE.Vector2(-d.x, -d.y);
  const near = (k, side = 0) => ({ x: x + ap.x * k - ap.y * side, z: z + ap.y * k + ap.x * side });
  const yawTo = (vx, vz) => Math.atan2(vx, vz);   // a mesh's +z turned to face (vx, vz)
  const wood = pixelMaterial(plankTexture(1)), bark = pixelMaterial(barkTexture(0)), benchMat = pixelMaterial(benchTexture());
  const grey = pixelMaterial(boxTexture()), dark = new THREE.MeshStandardMaterial({ color: '#2a2836', roughness: 0.9 });
  const put = (mesh, p, y, ry = 0) => { mesh.position.set(p.x, y, p.z); mesh.rotation.y = ry; mesh.castShadow = true; g.add(mesh); return mesh; };

  // the trodden patch between the pole, the bench and the sheet, and the meadow cover flattened round it
  const pc = at(0.9, 0.6), R = 3.2, seg = 24, pos = [], uv = [], idx = [];
  for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
    const u = i / seg * 2 - 1, v = j / seg * 2 - 1, px = pc.x + u * R, pz = pc.z + v * R;
    pos.push(px, H(px, pz) + 0.035, pz); uv.push(i / seg, 1 - j / seg);
  }
  for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); pg.setIndex(idx); pg.computeVertexNormals();
  const patch = new THREE.Mesh(pg, pixelMaterial(patchTexture(), { polygonOffset: true, polygonOffsetFactor: -1 })); patch.receiveShadow = true; patch.name = 'survey-patch'; g.add(patch);
  if (flora?.trample) { flora.trample(pc.x, pc.z, R * 0.85); const sp = at(2.6, 1.7); flora.trample(sp.x, sp.z, 1.4); }

  // solar panel on a short bracket at the pole's top, tilted to the sky, and the cable taped down the pole
  const top = y0 + height;
  const panel = new THREE.Mesh(mBox(0.7, 0.04, 0.5), [grey, grey, pixelMaterial(panelTexture()), grey, grey, grey]);
  panel.position.set(x - d.x * 0.25, top + 0.22, z - d.y * 0.25); panel.rotation.order = 'YXZ'; panel.rotation.y = yawTo(-d.x, -d.y); panel.rotation.x = 0.6; panel.castShadow = true; g.add(panel);
  put(new THREE.Mesh(mBox(0.06, 0.3, 0.06), dark), { x: x - d.x * 0.12, z: z - d.y * 0.12 }, top + 0.05);
  const cable = put(new THREE.Mesh(new THREE.BoxGeometry(0.03, height - 0.4, 0.03), dark), { x: x - d.x * 0.14, z: z - d.y * 0.14 }, y0 + (height - 0.4) / 2 + 0.05);
  cable.castShadow = false;
  // the battery box at the pole's foot (on a pallet of two boards) and the data box strapped to the pole at chest height
  const bp = near(0.5, 0.25);
  put(new THREE.Mesh(mBox(0.62, 0.06, 0.46), wood), bp, H(bp.x, bp.z) + 0.03, yawTo(ap.x, ap.y));
  put(new THREE.Mesh(mBox(0.5, 0.36, 0.34), grey), bp, H(bp.x, bp.z) + 0.24, yawTo(ap.x, ap.y));
  const db = near(0.17);
  put(new THREE.Mesh(mBox(0.26, 0.32, 0.12), grey), db, y0 + 1.45, yawTo(ap.x, ap.y));
  put(new THREE.Mesh(mBox(0.27, 0.04, 0.13), dark), db, y0 + 1.36, yawTo(ap.x, ap.y));   // the strap
  // a tail of red flagging tape tied round the pole under the box (the station's one red accent besides the sign)
  const tape = new THREE.MeshStandardMaterial({ color: '#7a2018', roughness: 0.9, side: THREE.DoubleSide });
  const tp = near(0.12, 0.06);
  const t1 = put(new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.42), tape), tp, y0 + 1.0, yawTo(s.x, s.y)); t1.rotation.z = 0.18;

  // the station sign on two posts, beside the pole, facing back the way you come up to it
  const sg = near(1.6, -1.3), sy = H(sg.x, sg.z);
  const sign = put(new THREE.Mesh(mBox(1.2, 0.7, 0.05), [wood, wood, wood, wood, pixelMaterial(signTexture()), wood]), sg, sy + 1.3, yawTo(ap.x, ap.y) + 0.25);
  sign.rotation.z = 0.03;   // a little out of true
  { const ys = yawTo(ap.x, ap.y) + 0.25, ax = Math.cos(ys), az = -Math.sin(ys); for (const o of [-0.5, 0.5]) { const pp = { x: sg.x + ax * o, z: sg.z + az * o }; put(new THREE.Mesh(mBox(0.09, 1.55, 0.09), wood), pp, H(pp.x, pp.z) + 0.72, ys); } }
  colliders?.push(new THREE.Box3(new THREE.Vector3(sg.x - 0.6, sy, sg.z - 0.6), new THREE.Vector3(sg.x + 0.6, sy + 1.7, sg.z + 0.6)));

  // the collecting sheet at the edge of the light's pool, square on to the lamp head: two poles, a cross pole, the sheet
  // the sheet catches the lamp: lit from above at a grazing angle it would stay dark, so it carries a warm sodium glow of
  // its own once the lamp strikes (setNight), the way a moth sheet under a lamp reads from across a field
  const sheetTex = sheetTexture(), sheetMat = pixelMaterial(sheetTex, { side: THREE.DoubleSide, emissive: '#c89a20', emissiveMap: sheetTex, emissiveIntensity: 0 });
  const sc = at(2.6, 1.7), shy = H(sc.x, sc.z), toHead = yawTo(x - sc.x, z - sc.z), along = new THREE.Vector2(Math.cos(toHead), -Math.sin(toHead));
  const sheet = put(new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), sheetMat), sc, shy + 1.0, toHead);
  sheet.rotation.x = -0.04;
  for (const o of [-0.85, 0.85]) { const pp = { x: sc.x + along.x * o, z: sc.z + along.y * o }; put(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.0, 6), bark), pp, H(pp.x, pp.z) + 1.0); }
  const bar = put(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.8, 6), bark), sc, shy + 1.85, toHead); bar.rotation.z = Math.PI / 2;
  colliders?.push(new THREE.Box3(new THREE.Vector3(sc.x - 0.9, shy, sc.z - 0.9), new THREE.Vector3(sc.x + 0.9, shy + 2, sc.z + 0.9)));

  // the bench: a split-log plank on two stumps, beside the patch, looking at the sheet
  const bc = at(1.6, -1.3), by = H(bc.x, bc.z), benchYaw = yawTo(sc.x - bc.x, sc.z - bc.z), bx = { x: Math.cos(benchYaw), z: -Math.sin(benchYaw) };   // bx: along the seat
  for (const o of [-0.55, 0.55]) { const pp = { x: bc.x + bx.x * o, z: bc.z + bx.z * o }; put(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.42, 7), benchMat), pp, H(pp.x, pp.z) + 0.21); }
  put(new THREE.Mesh(mBox(1.5, 0.08, 0.32), wood), bc, by + 0.46, benchYaw);
  // a coffee tin on the bench (the moth jars' lids live in it) and a folded tarp under it: a reason someone sits here
  put(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 8), grey), { x: bc.x + bx.x * 0.45, z: bc.z + bx.z * 0.45 }, by + 0.57);
  put(new THREE.Mesh(mBox(0.5, 0.06, 0.4), new THREE.MeshStandardMaterial({ color: '#4a4858', roughness: 1 })), bc, by + 0.03, benchYaw);

  scene.add(g);
  /** k: 0 by day .. 1 at night (the yard light's own setNight value). */
  const setNight = (k) => { sheetMat.emissiveIntensity = k > 0.05 ? 0.55 * Math.min(1, k) : 0; };
  return { group: g, sheet: sc, sign: sg, bench: bc, patch: pc, setNight };
}
