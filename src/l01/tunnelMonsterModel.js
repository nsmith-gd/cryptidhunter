import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pixelMaterial } from '../art/pixelTex.js';
import { tmHideTexture, tmChestTexture, tmFaceTexture, tmHairShellTexture, tmBevelTexture, tmTuftTexture, TM_GUM, TM_EYE, TM_FACE_BANDS, TM_CREASE } from '../art/tunnelMonsterTex.js';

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
  const face = pixelMaterial(tmFaceTexture(), { roughness: 0.85, flatShading: true });
  // The pale face is the brightest large shape on it (look bible): a faint self-lit floor from its own
  // paint so the wrinkles and sockets still read under the cold ambient, well below any real light.
  face.emissiveMap = face.map; face.emissive.set(0x2a2420);
  // Hair (#196; #219 grey-white): 5 alpha-cut shells of pale strand clumps: a hood round the face, and a
  // mantle over the shoulders, back and chest.
  const SHELLS = 5;
  const shell = Array.from({ length: SHELLS }, (_, k) => pixelMaterial(tmHairShellTexture(k, SHELLS), { roughness: 1, side: THREE.DoubleSide, repeat: [2, 1] }));
  // #219: a faint self-lit floor from the fur's own grey paint (as the face has), so the side away from the
  // cold key stays grey-white instead of going violet; the key still tints its moon-facing side blue.
  for (const m of shell) { m.emissiveMap = m.map; m.emissive.set(0x403c3c); }
  const tuft = pixelMaterial(tmTuftTexture(), { roughness: 1, side: THREE.DoubleSide });
  // Limbs and fingers (#196 step 5): 8-sided facets, each edge with a 1-texel bevel highlight.
  const bevel = pixelMaterial(tmBevelTexture(), { roughness: 0.8, flatShading: true, repeat: [1, 3] });
  const finger = pixelMaterial(tmBevelTexture(), { roughness: 0.7, flatShading: true });
  // Brow ridge (#219): skin, not a plank. Vertex colours run the face ramp: lit #d0b098 top and front,
  // the crease colour on its underside, so it carves a #5a3a2a shadow into the sockets; flat-shaded so
  // the furrow and planes catch the lamp and the torch separately. Self-lit floor only on the lit side.
  const brow = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0x2a2018, roughness: 0.85, flatShading: true, side: THREE.DoubleSide });
  // Needle fangs: vertex colours from a dirty root up to #e0dcd0 tips.
  const tooth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, flatShading: true });
  const gum = new THREE.MeshStandardMaterial({ color: TM_GUM, roughness: 0.5, flatShading: true });
  const mouth = new THREE.MeshStandardMaterial({ color: TM_GUM, roughness: 0.9, side: THREE.DoubleSide });   // the throat: blood dark, never black
  // Eyes: emissive amber, unaffected by the tone curve, so they stay the brightest point in any light.
  // #219: the look's post multiplies everything by its exposure and runs the ACES curve, which turned a raw
  // #ffb020 lemon-white. EYE_LINEAR is #ffb020 run backwards through that chain at the look's exposure
  // (3.2; within a shade from 2.8 to 3.6), so the eyes land on eyeshine amber on screen.
  const eye = new THREE.MeshBasicMaterial({ toneMapped: false }); eye.color.setRGB(...EYE_LINEAR);
  const eyeCore = new THREE.MeshBasicMaterial({ toneMapped: false }); eyeCore.color.setRGB(1.2, 0.36, 0.05);   // a hotter amber pupil glint, still amber
  const halo = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }); halo.color.setRGB(...EYE_LINEAR);
  const claw = new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.4, flatShading: true });
  return { hide, hideRep, chest, face, shell, tuft, bevel, finger, brow, tooth, gum, mouth, eye, eyeCore, halo, claw };
}

const EYE_LINEAR = [0.786, 0.12, 0.0077];   // TM_EYE #ffb020 through the look post at exposure 3.2 (see mats)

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
const ROOT = new THREE.Color('#6a5a4a'), TIP = new THREE.Color('#d8d0c0');   // #219: off-white, not blue-white
function fang(r, len) {
  const g = new THREE.ConeGeometry(r, len, 4).toNonIndexed(); g.translate(0, len / 2, 0);
  const p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { col.copy(ROOT).lerp(TIP, Math.min(1, p.getY(i) / len * 1.6)); col.toArray(c, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
/** The brow ridge (#219): a modelled shelf of skin across both sockets, following the face's curve.
 *  Three planes deep (sloped top, front, underside), standing `proud` metres off the face (3.5 cm at its
 *  fullest) so its underside throws the sockets into shadow. A furrow runs down its middle: the front
 *  pulls back and down over the glabella in 2-3 polys. Vertex colours: lit pale top/front, crease-dark
 *  underside. */
const BROW_TOP = new THREE.Color(TM_FACE_BANDS[3]), BROW_FRONT = new THREE.Color(TM_FACE_BANDS[2]), BROW_UNDER = new THREE.Color(TM_CREASE);
function browRidge({ half = 0.118, cols = 12, y = 0.108, proud = 0.035, surfZ }) {
  const rows = [];
  for (let i = 0; i <= cols; i++) {
    const x = -half + (i / cols) * 2 * half, z0 = surfZ(x), a = Math.abs(x);
    const furrow = Math.max(0, 1 - a / 0.022);                         // the groove over the glabella
    const mid = Math.min(1, (half - a) / (half * 0.45));               // thins out toward the temples
    const pr = proud * (0.45 + 0.55 * mid) * (1 - furrow * 0.45);
    const arch = -((a / half) ** 2) * 0.014 + Math.max(0, 1 - Math.abs(a - 0.06) / 0.04) * 0.004;   // arches over each socket
    const dy = arch - furrow * 0.007;
    rows.push([
      [x, y + 0.03 + dy, z0 + 0.004, BROW_TOP],                        // root, top (blends into the forehead)
      [x, y + 0.012 + dy, z0 - pr, BROW_TOP],                          // front, top edge
      [x, y - 0.008 + dy, z0 - pr * 0.94, BROW_FRONT],                 // front, bottom edge
      [x, y - 0.02 + dy, z0 + 0.004, BROW_UNDER],                      // root, underside (in the socket)
    ]);
  }
  const pos = [], col = [];
  for (let i = 0; i < cols; i++) for (let f = 0; f < 3; f++) {
    const a = rows[i][f], b = rows[i][f + 1], c = rows[i + 1][f], d = rows[i + 1][f + 1];
    const shade = f === 2 ? BROW_UNDER : f === 0 ? BROW_TOP : BROW_FRONT;   // one colour per plane: hard planes
    for (const v of [a, c, b, b, c, d]) { pos.push(v[0], v[1], v[2]); col.push(shade.r, shade.g, shade.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
/** Planar face UVs (#219) for a part that wears the face texture (the snout): projected with the face
 *  plate's own front box, so its paint lines up with the plate's. */
function faceUV(geo, at, box) {
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + at[0] - box.min.x) / (box.max.x - box.min.x), (p.getY(i) + at[1] - box.min.y) / (box.max.y - box.min.y));
  uv.needsUpdate = true;
  return geo;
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
  // The face plate (#219): one piece from brow to chin. Broad at the cheekbones, its lower half drawn down
  // over the jaw and tapering into the jaw corners, so the grin wraps the skull instead of hanging under a
  // disc. Painted with the wrinkled pale hide (about 130 texels/m), projected from the front.
  const FACE = { c: [0, 0.045, -0.075], r: [0.168, 0.177, 0.093], chin: 1.3, taper: 0.32 };
  const lowY = (y) => (y < 0 ? y * FACE.chin : y);                                  // sphere-local y -> drawn-down y
  const taperX = (yl) => 1 - FACE.taper * Math.max(0, -yl) ** 1.5;                  // yl in -1..1: narrower toward the chin
  const faceGeo = sph(0.15, 14, 12);
  { const p = faceGeo.attributes.position;
    for (let i = 0; i < p.count; i++) { const yl = p.getY(i) / 0.15; p.setXYZ(i, p.getX(i) * taperX(yl), lowY(p.getY(i)), p.getZ(i)); }
    faceGeo.computeVertexNormals(); }
  frontUV(faceGeo);
  const face = mesh(faceGeo, M.face, { p: FACE.c, s: [1.12, 1.18, 0.62] }); head.add(face); faceParts.push(face);
  faceGeo.computeBoundingBox();
  const faceBox = faceGeo.boundingBox.clone(); faceBox.min.multiply(face.scale).add(face.position); faceBox.max.multiply(face.scale).add(face.position);
  const surfZ = (x, y = 0.11) => {
    let yl = (y - FACE.c[1]) / FACE.r[1]; if (yl < 0) yl /= FACE.chin;
    const xl = x / (FACE.r[0] * taperX(yl));
    return FACE.c[2] - FACE.r[2] * Math.sqrt(Math.max(0, 1 - xl * xl - yl * yl));
  };
  // Snout (#219, Toronto Tunnel 3): short, broad and flat, standing 2 cm off the face between the eyes and
  // the grin; it wears the face paint (lit bridge, two dark nostrils) through the plate's own projection.
  { const at = [0, 0.004, surfZ(0, 0.004) - 0.008];
    const g = new THREE.CylinderGeometry(0.018, 0.034, 0.075, 6, 1); g.rotateX(-0.42); g.translate(0, 0.012, -0.004);
    faceUV(g, at, faceBox);
    const nose = mesh(g, M.face, { p: at, s: [1, 1, 0.62], name: 'snout' }); head.add(nose); faceParts.push(nose); }
  // Brow ridge: modelled, three planes deep, 3.6 cm proud of the face; its underside shades the sockets.
  const brow = mesh(browRidge({ surfZ }), M.brow, { name: 'brow-ridge' }); head.add(brow); faceParts.push(brow);
  // Eyes (#219): deep-set under the brow, narrowed almond glows about 60% of round 2's discs, the outer
  // corners lifted a touch; eyeshine amber with a 1 px halo; no dark ring round them (the socket paint
  // only shades to the crease colour).
  for (const s of [-1, 1]) {
    const ex = s * 0.06, ey = 0.066, ez = surfZ(ex, ey) + 0.012, tilt = s * 0.22;
    const e = mesh(sph(0.016, 8, 6), M.eye, { p: [ex, ey, ez], r: [0, 0, tilt], s: [1.55, 0.62, 0.5] });
    e.castShadow = false; head.add(e); eyes.push(e);
    const core = mesh(sph(0.0045, 5, 4), M.eyeCore, { p: [ex - s * 0.003, ey, ez - 0.008] }); core.castShadow = false; head.add(core);
    const glow = mesh(sph(0.02, 6, 4), M.halo, { p: [ex, ey, ez - 0.002], r: [0, 0, tilt], s: [1.55, 0.7, 0.4] }); glow.castShadow = false; glow.receiveShadow = false; head.add(glow);
  }
  // Ears: small, pointed, swept back and out (Toronto Tunnel 1 and 4).
  for (const s of [-1, 1]) head.add(mesh(cone(0.04, 0.12, 4), M.hide, { p: [s * 0.15, 0.13, 0.04], r: [0.6, 0, -s * 1.0], s: [1, 1, 0.4] }));
  // The jaw split: a gash from cheek to cheek, its corners hooked down; blood-dark gums and throat and
  // irregular needle fangs (seeded, so every build is the same creature).
  // #219: the jaw now sits inside the face plate's drawn-down lower half (narrower than the cheeks), so
  // the face wraps the grin to the jaw corners instead of a separate box hanging under a disc.
  const jaw = joint(head, [0, -0.05, -0.066], 'jaw');
  jaw.scale.set(1.04, 1.15, 1.0);
  const HALF = 0.135, HOOK = 0.03;
  const gash = mesh(droop(new THREE.SphereGeometry(0.115, 18, 4, 0, Math.PI * 2, Math.PI * 0.3, Math.PI * 0.4), HALF, HOOK), M.mouth, { p: [0, -0.005, -0.03], s: [1.12, 0.6, 0.6] });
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
  const backShell = (k, r, center, scale, thetaLen, phiHalf = 1.8, hangK = 1) => {
    const g = new THREE.SphereGeometry(r, 18, 8, Math.PI / 2 - phiHalf, 2 * phiHalf, 0, thetaLen);   // centred on the back (+Z), wrapping forward by phiHalf
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const j = 1 + (rnd() - 0.3) * 0.12 * (1 + k * 0.4);
      const hang = Math.max(0, -p.getY(i) / r) * (0.15 + k * 0.12) * r * hangK;   // sbs fix: the mane hangs long
      p.setXYZ(i, p.getX(i) * j, p.getY(i) * j - hang, p.getZ(i) * j);
    }
    g.computeVertexNormals();
    const m = mesh(g, M.shell[k], { p: center, s: scale });
    m.castShadow = k === 0; return m;
  };
  // #219: the scalp shells come forward into a hood that frames the face (Toronto Tunnel 3: the face looks
  // out of a cowl of fur), open only over the face; the mantle wraps round the shoulders and falls down
  // the sides of the chest, leaving the ribs bare down the middle.
  for (let k = 0; k < M.shell.length; k++) {
    const grow = k * 0.035;
    const mantle = backShell(k, 0.2, [0, 0.44, -0.01], [1.24 + grow, 1.35 + grow, 1.0 + grow * 1.3], Math.PI * 0.72, 2.45); chest.add(mantle); manes.push(mantle);
    const hood = backShell(k, 0.155, [0, 0.08, 0.0], [1.32 + grow * 1.6, 1.22 + grow * 1.2, 1.22 + grow * 1.6], Math.PI * 0.7, 2.3, 0.4); head.add(hood); manes.push(hood);
  }
  // Fur sleeves: 3 open, lumpy shells hanging down each upper arm and forearm (added with the arms below).
  const sleeve = (k, r0, r1, len) => {
    const g = new THREE.CylinderGeometry(r0, r1, len, 8, 3, true); g.translate(0, -len / 2, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const j = 1 + (rnd() - 0.3) * 0.25; p.setXYZ(i, p.getX(i) * j, p.getY(i) - (p.getY(i) < -len * 0.9 ? rnd() * 0.04 : 0), p.getZ(i) * j); }
    g.computeVertexNormals();
    const m = mesh(g, M.shell[Math.min(M.shell.length - 1, k + 1)]); m.castShadow = false; return m;
  };

  // ---- arms: thin, long, dangling to the shins; long fingers with dark nails ---------------------
  const hands = [];
  for (const s of [-1, 1]) {
    const sh = joint(chest, [s * 0.2, 0.55, -0.02], `shoulder${s}`);
    sh.rotation.set(0.62, 0, s * 0.12);                       // undo the hunch: arms hang down, a little forward
    sh.add(mesh(knuckle(0.05), M.bevel, { s: [1, 0.85, 1] }));
    sh.add(mesh(lathe([[0, 0.045], [0.25, 0.048], [0.7, 0.034], [1, 0.03]], 0.38, 8), M.bevel));
    for (let k = 0; k < 3; k++) { const f = sleeve(k, 0.07 + k * 0.012, 0.055 + k * 0.014, 0.34 + k * 0.03); sh.add(f); manes.push(f); }
    const el = joint(sh, [0, -0.38, 0], `elbow${s}`);
    el.rotation.x = 0.3;
    el.add(mesh(knuckle(0.036), M.bevel, { s: [1, 0.8, 1.15] }));   // pointed bony elbow
    el.add(mesh(lathe([[0, 0.032], [0.2, 0.036], [0.7, 0.024], [1, 0.022]], 0.38, 8), M.bevel));
    el.add(mesh(knuckle(0.026), M.bevel, { p: [0, -0.38, 0], s: [1.2, 0.7, 1] }));   // knobbed wrist
    for (let k = 0; k < 3; k++) { const f = sleeve(k, 0.048 + k * 0.01, 0.04 + k * 0.012, 0.26 + k * 0.03); el.add(f); manes.push(f); }   // forearm fur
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
