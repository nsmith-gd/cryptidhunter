import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pixelMaterial } from '../art/pixelTex.js';
import { tmHideTexture, tmChestTexture, tmFaceTexture, tmHairShellTexture, tmBevelTexture, tmTuftTexture, TM_GUM, TM_EYE } from '../art/tunnelMonsterTex.js';

// The Cabbagetown Tunnel Monster, art round 1 (#190): candidate A, "the Knuckler", redrawn after
// the director's four Toronto Tunnel references.
//
// What it takes from each reference:
//   Tunnel 4  the gaunt near-human body: a starved ribcage under stretched hide, thin limbs, a halo
//             of wispy grey hair round the head and shoulders, the ember eyes and the grin
//   Tunnel 3  the face: pale and wrinkled, huge deep sockets, a lipless grin of needle teeth from
//             cheek to cheek. Its round "cartoon" eyes are hooded here (look bible: no big round
//             eyes): the heavy brow and upper lids cut them to a glare
//   Tunnel 2  the pose and the way you meet it: crouched low in the dark, only the eyes and the
//             grin catching your light
//   Tunnel 1  the silhouette: lemur-like head with small pointed ears, long dangling arms, deep
//             crouch on thin bent legs
// Shy, not a hunter (GDD 5.4): the grin is its resting face, not a threat display.
//
// Same interface as the other candidates (creatureCandidates.js): joints named hips / chest /
// neck / head / shoulder±1 / elbow±1 / wrist±1 / hip±1 / knee±1 / ankle±1, userData.features,
// animate(), setPose('idle' | 'flee'). Forward is -Z. Idle head height about 1.35 m (crouched;
// it would stand about 1.75 m).

function mats() {
  const hide = pixelMaterial(tmHideTexture(), { roughness: 0.85, flatShading: true });
  const hideRep = pixelMaterial(tmHideTexture(), { roughness: 0.85, flatShading: true, repeat: [1, 2] });
  const chest = pixelMaterial(tmChestTexture(), { roughness: 0.8, flatShading: true });
  const face = pixelMaterial(tmFaceTexture(), { roughness: 0.75, flatShading: true });
  // The pale face is the brightest large shape on it (look bible): a faint self-lit floor from its own
  // paint so the wrinkles and sockets still read under the cold ambient, well below any real light.
  face.emissiveMap = face.map; face.emissive.set(0x3a3028);
  // Hair (#196): 5 alpha-cut shells of pale strand clumps over the shoulders, back and scalp.
  const SHELLS = 5;
  const shell = Array.from({ length: SHELLS }, (_, k) => pixelMaterial(tmHairShellTexture(k, SHELLS), { roughness: 1, side: THREE.DoubleSide, repeat: [2, 1] }));
  const tuft = pixelMaterial(tmTuftTexture(), { roughness: 1, side: THREE.DoubleSide });
  // Limbs and fingers (#196 step 5): 8-sided facets, each edge with a 1-texel bevel highlight.
  const bevel = pixelMaterial(tmBevelTexture(), { roughness: 0.8, flatShading: true, repeat: [1, 3] });
  const finger = pixelMaterial(tmBevelTexture(), { roughness: 0.7, flatShading: true });
  // Brow ridge: the face's lit pale, flat-shaded so its top, front and underside read as three planes.
  const brow = new THREE.MeshStandardMaterial({ color: 0xc8a888, emissive: 0x3a3028, roughness: 0.8, flatShading: true, side: THREE.DoubleSide });   // same flesh and self-lit floor as the face
  // Needle fangs: vertex colours from a dirty root up to #e0dcd0 tips.
  const tooth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, flatShading: true });
  const gum = new THREE.MeshStandardMaterial({ color: TM_GUM, roughness: 0.5, flatShading: true });
  const mouth = new THREE.MeshStandardMaterial({ color: TM_GUM, roughness: 0.9, side: THREE.DoubleSide });   // the throat: blood dark, never black
  // Eyes: emissive amber, unaffected by the tone curve, so they stay the brightest point in any light.
  const eye = new THREE.MeshBasicMaterial({ color: TM_EYE, toneMapped: false });
  const eyeCore = new THREE.MeshBasicMaterial({ color: 0xfff2c0, toneMapped: false });
  const halo = new THREE.MeshBasicMaterial({ color: TM_EYE, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const claw = new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.4, flatShading: true });
  return { hide, hideRep, chest, face, shell, tuft, bevel, finger, brow, tooth, gum, mouth, eye, eyeCore, halo, claw };
}

function mesh(geo, mat, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], name = '' } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...p); m.rotation.set(...r); m.scale.set(...s); m.name = name;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function joint(parent, p = [0, 0, 0], name = '') { const g = new THREE.Group(); g.position.set(...p); g.name = name; parent.add(g); return g; }
const sph = (r, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);
const limb = (r0, r1, len, seg = 6) => { const g = new THREE.CylinderGeometry(r1, r0, len, seg, 2); g.translate(0, -len / 2, 0); return g; };
/** A faceted limb segment hanging down from its joint: `sides`-sided lathe through (t, r) profile points
 *  (t 0 at the joint .. 1 at the far end), so thighs and calves can bulge and taper. */
const lathe = (profile, len, sides = 8) => new THREE.LatheGeometry(profile.map(([t, r]) => new THREE.Vector2(r, -t * len)).reverse(), sides);
/** A knuckled, bevelled joint: a faceted knob (dodecahedron), squashed along the limb. */
const knuckle = (r) => new THREE.DodecahedronGeometry(r, 0);
const cone = (r, len, seg = 4) => { const g = new THREE.ConeGeometry(r, len, seg); g.translate(0, len / 2, 0); return g; };
/** Planar UVs from the front (x -> u, y -> v) so a painted face or chest lands where it's drawn. */
function frontUV(geo) {
  geo.computeBoundingBox();
  const b = geo.boundingBox, p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x), (p.getY(i) - b.min.y) / (b.max.y - b.min.y));
  uv.needsUpdate = true;
  return geo;
}
/** A hair card hanging from its top edge (local -Y), w x len metres. */
function card(w, len) {
  // Two planes crossed at 90° along the strand, so a card is never seen edge-on as a hard line.
  const a = new THREE.PlaneGeometry(w, len), b = new THREE.PlaneGeometry(w * 0.7, len);
  b.rotateY(Math.PI / 2);
  const g = mergeGeometries([a, b]); g.translate(0, -len / 2, 0); return g;
}

/** Bend a geometry so its outer ends hook down (the corners of the jaw split): y -= k * (x / half)^2. */
function droop(geo, half, k) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - k * Math.min(1, (p.getX(i) / half) ** 2));
  p.needsUpdate = true; geo.computeVertexNormals();
  return geo;
}
/** A needle fang, base at y = 0 and tip at y = len: 4-sided, coloured root -> tip. */
const ROOT = new THREE.Color('#8a7a6a'), TIP = new THREE.Color('#e0dcd0');
function fang(r, len) {
  const g = new THREE.ConeGeometry(r, len, 4).toNonIndexed(); g.translate(0, len / 2, 0);
  const p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { col.copy(ROOT).lerp(TIP, Math.min(1, p.getY(i) / len * 1.6)); col.toArray(c, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
/** The brow ridge: a shelf across both sockets following the face's curve, three planes deep (sloped
 *  top, front face, underside), standing `proud` metres off the face so it shades the sockets. */
function browRidge({ half = 0.115, cols = 8, y = 0.112, proud = 0.036, surfZ }) {
  const pos = [], idx = [];
  for (let i = 0; i <= cols; i++) {
    const x = -half + (i / cols) * 2 * half, z0 = surfZ(x), mid = 1 - Math.abs(x) / half;
    const dip = Math.exp(-((x / 0.025) ** 2)) * 0.008;               // it sags a little over the nose bridge
    const pr = proud * (0.55 + 0.45 * Math.min(1, mid * 2.2));        // thins out toward the temples
    pos.push(x, y + 0.026 - dip, z0 + 0.004);                          // root, top
    pos.push(x, y + 0.012 - dip, z0 - pr);                             // front, top edge
    pos.push(x, y - 0.010 - dip, z0 - pr * 0.92);                      // front, bottom edge
    pos.push(x, y - 0.016 - dip, z0 + 0.006);                          // root, underside
  }
  for (let i = 0; i < cols; i++) for (let f = 0; f < 3; f++) {
    const a = i * 4 + f, b = a + 1, c = a + 4, d = a + 5;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const flat = g.toNonIndexed(); flat.computeVertexNormals();
  return flat;
}

export function buildTunnelMonsterKnuckler() {
  const M = mats();
  const g = new THREE.Group();
  const manes = [], faceParts = [], teeth = [], eyes = [];

  // ---- hips and crouched legs ------------------------------------------------------------------
  const hips = joint(g, [0, 0.66, 0.08], 'hips');
  hips.add(mesh(sph(0.12, 8, 6), M.hide, { s: [1.15, 0.75, 0.9] }));   // bony pelvis, narrower than the ribs
  for (const s of [-1, 1]) {
    const hip = joint(hips, [s * 0.13, -0.03, 0], `hip${s}`);
    hip.rotation.set(1.05, 0, s * 0.18);                       // thighs forward and splayed
    // Thigh: full at the hip, a lean muscle bulge, tapering hard into the knee.
    hip.add(mesh(lathe([[0, 0.068], [0.2, 0.074], [0.45, 0.062], [0.8, 0.045], [1, 0.038]], 0.42, 8), M.bevel));
    hip.add(mesh(knuckle(0.055), M.bevel, { p: [0, -0.42, 0], s: [1, 0.8, 1.1] }));   // knuckled knee
    const kn = joint(hip, [0, -0.42, 0], `knee${s}`);
    kn.rotation.x = -1.75;                                     // shins folded back under
    // Calf: a bulge under the knee, then a long thin shin into a knobbed ankle.
    kn.add(mesh(lathe([[0, 0.036], [0.18, 0.048], [0.4, 0.04], [0.75, 0.026], [1, 0.022]], 0.46, 8), M.bevel));
    kn.add(mesh(knuckle(0.03), M.bevel, { p: [0, -0.46, 0], s: [1, 0.8, 1] }));
    kn.add(mesh(card(0.08, 0.16), M.tuft, { p: [0, -0.02, 0.04], r: [0.25, 0, 0] }));
    const an = joint(kn, [0, -0.46, 0], `ankle${s}`);
    an.rotation.x = 0.75;
    // Long bony foot, three toes with dark nails.
    an.add(mesh(new THREE.BoxGeometry(0.08, 0.035, 0.2, 1, 1, 2), M.hide, { p: [0, -0.02, -0.08] }));
    for (let t = 0; t < 3; t++) an.add(mesh(cone(0.012, 0.05), M.claw, { p: [(t - 1) * 0.026, -0.03, -0.19], r: [-1.5, 0, 0] }));
  }

  // ---- torso: a starved, narrow-waisted body hunched forward ------------------------------------
  const chest = joint(hips, [0, 0.08, 0], 'chest');
  chest.rotation.x = -0.5;
  chest.add(mesh(limb(0.1, 0.12, 0.24, 7), M.hide, { p: [0, 0.24, 0.0] }));          // pinched waist
  const ribGeo = frontUV(sph(0.2, 10, 8));
  const ribs = mesh(ribGeo, M.chest, { p: [0, 0.4, -0.01], s: [1.0, 1.2, 0.72] }); chest.add(ribs);
  // Spine: a row of knuckled vertebrae down the back, with a tuft at each.
  for (let i = 0; i < 6; i++) {
    chest.add(mesh(sph(0.03, 5, 3), M.hide, { p: [0, 0.58 - i * 0.08, 0.14 - Math.abs(i - 2) * 0.006] }));
  }
  // Collarbones and shoulder knobs.
  for (const s of [-1, 1]) chest.add(mesh(limb(0.022, 0.018, 0.2, 5), M.hide, { p: [s * 0.02, 0.6, -0.06], r: [0, 0, s * 1.35] }));

  // ---- neck and head (round 2, #196) -------------------------------------------------------------
  const neck = joint(chest, [0, 0.62, -0.02], 'neck');
  neck.add(mesh(limb(0.06, 0.05, 0.12, 6), M.hide, { p: [0, 0.12, 0], r: [0.2, 0, 0] }));
  const head = joint(neck, [0, 0.14, -0.03], 'head');
  head.rotation.x = 0.55;                                     // face level, looking at you
  const skull = mesh(sph(0.15, 10, 8), M.hide, { p: [0, 0.06, 0.03], s: [1.1, 1.0, 1.05] }); head.add(skull);
  // The face plate: broad at the cheekbones and the jaw, painted with the wrinkled pale hide (128 texels/m).
  const FACE = { c: [0, 0.045, -0.075], r: [0.168, 0.177, 0.093] };
  const faceGeo = frontUV(sph(0.15, 12, 10));
  const face = mesh(faceGeo, M.face, { p: FACE.c, s: [1.12, 1.18, 0.62] }); head.add(face); faceParts.push(face);
  const surfZ = (x, y = 0.11) => FACE.c[2] - FACE.r[2] * Math.sqrt(Math.max(0, 1 - (x / FACE.r[0]) ** 2 - ((y - FACE.c[1]) / FACE.r[1]) ** 2));
  // Brow ridge: modelled, three planes deep, 3.6 cm proud of the face; its underside shades the sockets.
  const brow = mesh(browRidge({ surfZ }), M.brow, { name: 'brow-ridge' }); head.add(brow); faceParts.push(brow);
  // Eyes: deep-set under the brow, level (no droop), emissive amber with a 1 px halo.
  for (const s of [-1, 1]) {
    const ex = s * 0.06, ey = 0.062;
    const e = mesh(sph(0.026, 8, 6), M.eye, { p: [ex, ey, surfZ(ex, ey) + 0.016], r: [0, Math.PI * 1.5, 0], s: [1, 1, 0.6] });
    e.castShadow = false; head.add(e); eyes.push(e);
    const core = mesh(sph(0.009, 5, 4), M.eyeCore, { p: [ex, ey, surfZ(ex, ey) + 0.0005] }); core.castShadow = false; head.add(core);
    const glow = mesh(sph(0.032, 6, 4), M.halo, { p: [ex, ey, surfZ(ex, ey) + 0.012], s: [1, 1, 0.5] }); glow.castShadow = false; glow.receiveShadow = false; head.add(glow);
  }
  // Ears: small, pointed, swept back and out (Toronto Tunnel 1 and 4).
  for (const s of [-1, 1]) head.add(mesh(cone(0.04, 0.12, 4), M.hide, { p: [s * 0.15, 0.13, 0.04], r: [0.6, 0, -s * 1.0], s: [1, 1, 0.4] }));
  // The jaw split: a gash from cheek to cheek, its corners hooked down; blood-dark gums and throat and
  // irregular needle fangs (seeded, so every build is the same creature).
  const jaw = joint(head, [0, -0.045, -0.07], 'jaw');
  jaw.scale.set(1.2, 1.25, 1.1);
  const HALF = 0.135, HOOK = 0.03;
  const gash = mesh(droop(new THREE.SphereGeometry(0.115, 18, 4, 0, Math.PI * 2, Math.PI * 0.3, Math.PI * 0.4), HALF, HOOK), M.mouth, { p: [0, -0.005, -0.04], s: [1.25, 0.62, 0.66] });
  jaw.add(gash); faceParts.push(gash);
  let seed = 1961; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const N = 17;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1) - 0.5, a = t * 2.6;                 // across the split, following the face curve
    const x = Math.sin(a) * 0.125, z = -Math.cos(a) * 0.08 - 0.035;
    const hook = -HOOK * Math.min(1, (x / HALF) ** 2);          // corners hook down
    const big = i % 4 === 2 ? 1.5 : 1;                           // every few teeth a longer fang
    const L = (0.042 + rnd() * 0.03) * big * (1 - Math.abs(t) * 0.5);   // sbs fix: fangs long enough to read at 10 m
    const tilt = (rnd() - 0.5) * 0.35, lean = (rnd() - 0.5) * 0.25;
    const up = mesh(fang(0.009, L), M.tooth, { p: [x, 0.022 + hook, z], r: [Math.PI + lean, 0, tilt] }); jaw.add(up); teeth.push(up);
    jaw.add(mesh(new THREE.BoxGeometry(0.022, 0.01, 0.012), M.gum, { p: [x, 0.026 + hook, z + 0.004], r: [0, -a, 0] }));
    if (i > 0 && i < N - 1 && rnd() > 0.15) {                   // the odd gap in the lower row
      const Ll = (0.03 + rnd() * 0.024) * (1 - Math.abs(t) * 0.5);
      const lo = mesh(fang(0.0065, Ll), M.tooth, { p: [x * 0.97, -0.032 + hook, z + 0.004], r: [(rnd() - 0.5) * 0.3, 0, (rnd() - 0.5) * 0.35] }); jaw.add(lo); teeth.push(lo);
      jaw.add(mesh(new THREE.BoxGeometry(0.02, 0.009, 0.012), M.gum, { p: [x * 0.97, -0.036 + hook, z + 0.006], r: [0, -a, 0] }));
    }
  }

  // Hair: 5 alpha-cut shells over the shoulders and back (and the back of the scalp), inner shells dense
  // and darker, outer shells sparse and pale, strand clumps hanging down. No radial burst round the head.
  // Each shell is lumpy (seeded radial jitter) and its lower edge hangs lower the further out it sits,
  // so the outline breaks into clumps instead of a smooth vest.
  const backShell = (k, r, center, scale, thetaLen) => {
    const g = new THREE.SphereGeometry(r, 16, 8, Math.PI / 2 - 1.8, 3.6, 0, thetaLen);   // the back half and the shoulders (+Z is the back)
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const j = 1 + (rnd() - 0.3) * 0.12 * (1 + k * 0.4);
      const hang = Math.max(0, -p.getY(i) / r) * (0.15 + k * 0.12) * r;   // sbs fix: the mane hangs long
      p.setXYZ(i, p.getX(i) * j, p.getY(i) * j - hang, p.getZ(i) * j);
    }
    g.computeVertexNormals();
    const m = mesh(g, M.shell[k], { p: center, s: scale });
    m.castShadow = k === 0; return m;
  };
  for (let k = 0; k < M.shell.length; k++) {
    const grow = k * 0.035;
    const mantle = backShell(k, 0.2, [0, 0.42, 0.0], [1.22 + grow, 1.3 + grow, 0.95 + grow * 1.3], Math.PI * 0.66); chest.add(mantle); manes.push(mantle);
    const scalp = backShell(k, 0.15, [0, 0.07, 0.03], [1.25 + grow * 1.8, 1.15 + grow * 1.2, 1.2 + grow * 1.8], Math.PI * 0.8); head.add(scalp); manes.push(scalp);
  }

  // ---- arms: thin, long, dangling to the shins; long fingers with dark nails ---------------------
  const hands = [];
  for (const s of [-1, 1]) {
    const sh = joint(chest, [s * 0.2, 0.55, -0.02], `shoulder${s}`);
    sh.rotation.set(0.62, 0, s * 0.12);                       // undo the hunch: arms hang down, a little forward
    sh.add(mesh(knuckle(0.05), M.bevel, { s: [1, 0.85, 1] }));
    sh.add(mesh(lathe([[0, 0.045], [0.25, 0.048], [0.7, 0.034], [1, 0.03]], 0.38, 8), M.bevel));
    const el = joint(sh, [0, -0.38, 0], `elbow${s}`);
    el.rotation.x = 0.3;
    el.add(mesh(knuckle(0.036), M.bevel, { s: [1, 0.8, 1.15] }));   // pointed bony elbow
    el.add(mesh(lathe([[0, 0.032], [0.2, 0.036], [0.7, 0.024], [1, 0.022]], 0.38, 8), M.bevel));
    el.add(mesh(knuckle(0.026), M.bevel, { p: [0, -0.38, 0], s: [1.2, 0.7, 1] }));   // knobbed wrist
    for (let k = 0; k < 2; k++) {                               // tufts along the forearm
      el.add(mesh(card(0.08, 0.14), M.tuft, { p: [0, -0.05 - k * 0.15, 0.03], r: [0.3, k * 0.8, 0] }));
    }
    const wr = joint(el, [0, -0.38, 0], `wrist${s}`);
    wr.rotation.x = 0.1;
    const palm = mesh(new THREE.BoxGeometry(0.07, 0.09, 0.03), M.finger, { p: [0, -0.045, 0] }); wr.add(palm);
    const parts = [palm];
    // Long fingers: three faceted phalanges each, a knuckle at every joint, curling a little more at
    // each one; the middle two longest; dark hooked nails.
    const FL = [0.15, 0.19, 0.18, 0.13];
    for (let f = 0; f < 4; f++) {
      let fj = joint(wr, [(f - 1.5) * 0.019, -0.09, 0]);
      fj.rotation.set(0.2 + f * 0.04, 0, (f - 1.5) * -0.07);
      const seg = [0.42, 0.33, 0.25].map((k) => k * FL[f]);
      seg.forEach((L, j) => {
        const r0 = 0.0095 - j * 0.0018;
        const kn = mesh(knuckle(r0 * 1.25), M.finger, { s: [1, 0.8, 1] }); fj.add(kn); parts.push(kn);
        const ph = mesh(lathe([[0, r0], [0.5, r0 * 0.85], [1, r0 * 0.8]], L, 6), M.finger); fj.add(ph); parts.push(ph);
        const next = joint(fj, [0, -L, 0]); next.rotation.x = 0.22 + j * 0.08; fj = next;
      });
      fj.add(mesh(cone(0.006, 0.03), M.claw, { r: [Math.PI - 0.4, 0, 0] }));
    }
    const thj = joint(wr, [s * -0.035, -0.04, -0.012]); thj.rotation.set(0.3, 0, s * 0.55);
    for (let j = 0, tj = thj; j < 2; j++) {
      const L = j ? 0.04 : 0.06, r0 = 0.01 - j * 0.002;
      const kn = mesh(knuckle(r0 * 1.2), M.finger); tj.add(kn); parts.push(kn);
      const ph = mesh(lathe([[0, r0], [1, r0 * 0.8]], L, 6), M.finger); tj.add(ph); parts.push(ph);
      const next = joint(tj, [0, -L, 0]); next.rotation.x = 0.25; tj = next;
    }
    hands.push(...parts);
  }

  return { group: g, body: ribs, head: skull, features: [
    { name: 'ember eyes', parts: eyes },
    { name: 'needle grin', parts: teeth },
    { name: 'pale wrinkled face', parts: faceParts },
    { name: 'pale hair shells', parts: manes },
    { name: 'long-fingered hands', parts: hands },
  ], poses: {
    idle: { head: { r: [0.05, 0.2, 0.08] } },
    // Flee: drops lower, body pitched forward, arms reaching ahead to scramble on its knuckles.
    flee: { hips: { p: [0, -0.1, 0] }, chest: { r: [-0.5, 0, 0] }, head: { r: [0.45, 0, 0] },
      'shoulder-1': { r: [0.6, 0, 0] }, shoulder1: { r: [-0.1, 0, 0] }, 'hip-1': { r: [-0.35, 0, 0] }, hip1: { r: [0.3, 0, 0] } },
    // #201 body language for the bluff charge (#200) and the stalk (#198).
    // Warn: it rears up tall out of the crouch, the head drops into a glare under the brow, jaw open
    // (the hiss), arms flung wide with the fingers spread: a big X of a silhouette that reads at 8 m
    // even when only its blazing eyes light it.
    warn: { hips: { p: [0, 0.26, 0] }, chest: { r: [0.5, 0, 0] }, neck: { r: [-0.25, 0, 0] }, head: { r: [-0.45, 0, 0] }, jaw: { r: [-0.4, 0, 0] },
      'shoulder-1': { r: [-0.35, 0, -1.25] }, shoulder1: { r: [-0.35, 0, 1.25] }, 'elbow-1': { r: [-0.3, 0, -0.35] }, elbow1: { r: [-0.3, 0, 0.35] },
      'hip-1': { r: [0.25, 0, -0.12] }, hip1: { r: [0.25, 0, 0.12] }, 'knee-1': { r: [-0.35, 0, 0] }, knee1: { r: [-0.35, 0, 0] } },
    // Charge: flattened low and long, head thrust out level, arms reaching ahead to pull it along.
    charge: { hips: { p: [0, -0.2, 0] }, chest: { r: [-0.95, 0, 0] }, head: { r: [0.85, 0, 0] }, jaw: { r: [-0.25, 0, 0] },
      'shoulder-1': { r: [1.1, 0, -0.15] }, shoulder1: { r: [0.7, 0, 0.15] }, 'hip-1': { r: [-0.6, 0, 0] }, hip1: { r: [0.5, 0, 0] } },
    // Swipe: up on its legs, torso wound up, the right arm cocked out wide (animate sweeps it across).
    swipe: { hips: { p: [0, 0.12, 0] }, chest: { r: [0.15, 0.45, 0] }, head: { r: [-0.25, -0.3, 0] }, jaw: { r: [-0.35, 0, 0] },
      shoulder1: { r: [-0.62, -0.45, 2.45] }, elbow1: { r: [-0.15, 0, 0] }, 'shoulder-1': { r: [-0.2, 0, -0.5] } },
    // Duck-away: dropped right down and twisting off to its side, head turning away last.
    duck: { hips: { p: [0, -0.3, 0], r: [0, 1.1, 0] }, chest: { r: [-0.9, 0.5, 0] }, head: { r: [0.5, 0.7, 0] },
      'shoulder-1': { r: [0.9, 0, 0] }, shoulder1: { r: [0.5, 0, 0] }, 'hip-1': { r: [-0.6, 0, 0] }, hip1: { r: [0.2, 0, 0] } },
  } };
}
