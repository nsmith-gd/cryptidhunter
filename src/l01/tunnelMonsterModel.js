import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pixelMaterial } from '../art/pixelTex.js';
import { tmHideTexture, tmChestTexture, tmFaceTexture, tmManeTexture, tmTuftTexture, tmEyeTexture, TM_TOOTH, TM_GUM, TM_MOUTH, TM_EYE } from '../art/tunnelMonsterTex.js';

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
  const mane = [0, 1].map((v) => pixelMaterial(tmManeTexture(v), { roughness: 1, side: THREE.DoubleSide }));
  const tuft = pixelMaterial(tmTuftTexture(), { roughness: 1, side: THREE.DoubleSide });
  const tooth = new THREE.MeshStandardMaterial({ color: TM_TOOTH, roughness: 0.4, flatShading: true });
  const gum = new THREE.MeshStandardMaterial({ color: TM_GUM, roughness: 0.5, flatShading: true });   // a thin red line only: the teeth carry the grin
  const mouth = new THREE.MeshBasicMaterial({ color: TM_MOUTH });
  const eye = new THREE.MeshBasicMaterial({ map: tmEyeTexture() });
  const halo = new THREE.MeshBasicMaterial({ color: TM_EYE, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending });
  const claw = new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.4, flatShading: true });
  return { hide, hideRep, chest, face, mane, tuft, tooth, gum, mouth, eye, halo, claw };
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
    hip.add(mesh(limb(0.075, 0.05, 0.42, 6), M.hideRep));
    hip.add(mesh(sph(0.06, 6, 4), M.hide, { p: [0, -0.42, 0] }));   // knobbly knee
    const kn = joint(hip, [0, -0.42, 0], `knee${s}`);
    kn.rotation.x = -1.75;                                     // shins folded back under
    kn.add(mesh(limb(0.045, 0.03, 0.46, 6), M.hideRep));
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

  // ---- neck and head ----------------------------------------------------------------------------
  const neck = joint(chest, [0, 0.62, -0.02], 'neck');
  neck.add(mesh(limb(0.06, 0.05, 0.12, 6), M.hide, { p: [0, 0.12, 0], r: [0.2, 0, 0] }));
  const head = joint(neck, [0, 0.14, -0.03], 'head');
  head.rotation.x = 0.55;                                     // face level, looking at you
  const skull = mesh(sph(0.15, 10, 8), M.hide, { p: [0, 0.06, 0.03], s: [1.1, 1.0, 1.05] }); head.add(skull);
  // The face plate: broad at the cheekbones and the grin, painted with the pale wrinkled face.
  const faceGeo = frontUV(sph(0.15, 12, 10));
  const face = mesh(faceGeo, M.face, { p: [0, 0.045, -0.075], s: [1.12, 1.18, 0.62] }); head.add(face); faceParts.push(face);
  // Brow ridge: a heavy faceted shelf over the sockets, pressing down toward the nose.
  for (const s of [-1, 1]) {
    const brow = mesh(new THREE.BoxGeometry(0.1, 0.03, 0.05), M.face, { p: [s * 0.055, 0.112, -0.168], r: [-0.25, s * 0.15, s * -0.3] });
    head.add(brow); faceParts.push(brow);
  }
  // Eyes: big amber eyeshine set deep in the sockets, upper lids hooded down over them into a glare.
  for (const s of [-1, 1]) {
    const e = mesh(sph(0.029, 8, 6), M.eye, { p: [s * 0.058, 0.072, -0.163], r: [0, Math.PI * 1.5 - s * 0.15, 0], s: [1, 0.95, 0.6] });
    e.castShadow = false; head.add(e); eyes.push(e);
    // Upper lid: a flat slab angled down toward the nose, cutting the top of the eye off (a glare).
    const lid = mesh(new THREE.BoxGeometry(0.075, 0.026, 0.03), M.face, { p: [s * 0.06, 0.088, -0.176], r: [-0.35, 0, s * -0.42] });
    head.add(lid); faceParts.push(lid);
    const glow = mesh(sph(0.042, 6, 4), M.halo, { p: [s * 0.058, 0.072, -0.17] }); glow.castShadow = false; glow.receiveShadow = false; head.add(glow);
  }
  // Ears: small, pointed, swept back and out (Toronto Tunnel 1 and 4).
  for (const s of [-1, 1]) {
    const ear = mesh(cone(0.04, 0.12, 4), M.hide, { p: [s * 0.15, 0.13, 0.04], r: [0.6, 0, -s * 1.0], s: [1, 1, 0.4] });
    head.add(ear);
  }
  // The grin: a wide dark gash from cheek to cheek, red gums, two rows of needle teeth.
  const jaw = joint(head, [0, -0.045, -0.07], 'jaw');
  jaw.scale.set(1.18, 1.25, 1.1);                             // the grin breaks past the face outline, cheek to cheek (Tunnel 3)
  const gash = mesh(new THREE.SphereGeometry(0.11, 14, 4, 0, Math.PI * 2, Math.PI * 0.3, Math.PI * 0.4), M.mouth, { p: [0, -0.005, -0.04], s: [1.2, 0.6, 0.66] });
  jaw.add(gash); faceParts.push(gash);
  const N = 15;
  for (let i = 0; i < N; i++) {
    const a = (i / (N - 1) - 0.5) * 2.5;                     // across the grin, following the face curve
    const x = Math.sin(a) * 0.12, z = -Math.cos(a) * 0.08 - 0.035;
    const lift = Math.abs(a) * 0.018;                           // corners of the grin pull up
    const L = 0.04 - Math.abs(a) * 0.009 + (i % 3 === 1 ? 0.01 : 0);
    const up = mesh(cone(0.008, L), M.tooth, { p: [x, 0.02 + lift, z], r: [Math.PI, 0, 0] }); jaw.add(up); teeth.push(up);
    if (i > 0 && i < N - 1) {
      const lo = mesh(cone(0.0065, L * 0.8), M.tooth, { p: [x * 0.97, -0.03 + lift, z + 0.004] }); jaw.add(lo); teeth.push(lo);
    }
  }
  for (const y of [0.022, -0.032]) jaw.add(mesh(new THREE.TorusGeometry(0.11, 0.005, 3, 14, Math.PI), M.gum, { p: [0, y + 0.012, -0.035], r: [Math.PI / 2 - 0.15, 0, Math.PI], s: [1.1, 0.75, 1] }));

  // Mane: wisps of grey hair round the back and sides of the head, standing out in a halo, and
  // falling over the shoulders (the silhouette in all four references).
  // Direction helper: a card hanging from its top edge, aimed outward at angle a round the body
  // (a = 0 is straight ahead) and tipped b radians up from hanging straight down.
  const aim = (c, a, b) => { c.rotation.order = 'YXZ'; c.rotation.set(b, -a, 0); c.castShadow = false; return c; };
  const ring = 22;
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * Math.PI * 2;
    if (Math.cos(a) > 0.62) continue;                           // keep the face clear
    const len = 0.3 + ((i * 7) % 5) * 0.03, b = 1.05 + ((i * 3) % 4) * 0.28;   // some stand out, some fall
    const c = aim(mesh(card(0.2, len), M.mane[i % 2], { p: [Math.sin(a) * 0.12, 0.13 + (i % 3) * 0.025, -Math.cos(a) * 0.1 + 0.03] }), a, b);
    head.add(c); manes.push(c);
  }
  for (let i = 0; i < 7; i++) {                                 // the crown: standing up, swept back
    const a = Math.PI + (i - 3) * 0.35;
    const c = aim(mesh(card(0.16, 0.28 + (i % 2) * 0.06), M.mane[i % 2], { p: [(i - 3) * 0.03, 0.2, 0.02] }), a, 2.3);
    head.add(c); manes.push(c);
  }
  // Shoulder and back mantle: long hair falling from the neck over the shoulders and down the spine.
  for (let i = 0; i < 14; i++) {
    const a = Math.PI + (i / 13 - 0.5) * 3.9;                   // round the back of the neck, out to the collarbones
    const c = aim(mesh(card(0.22, 0.4 + (i % 4) * 0.06), M.mane[(i + 1) % 2], { p: [Math.sin(a) * 0.15, 0.66, -Math.cos(a) * 0.1] }), a, 0.55 + (i % 3) * 0.15);
    chest.add(c); manes.push(c);
  }
  for (let i = 0; i < 5; i++) {                                 // ragged hair down the spine
    const c = aim(mesh(card(0.2, 0.3), M.mane[i % 2], { p: [0, 0.5 - i * 0.1, 0.12] }), Math.PI, 0.9);
    chest.add(c); manes.push(c);
  }

  // ---- arms: thin, long, dangling to the shins; long fingers with dark nails ---------------------
  const hands = [];
  for (const s of [-1, 1]) {
    const sh = joint(chest, [s * 0.2, 0.55, -0.02], `shoulder${s}`);
    sh.rotation.set(0.62, 0, s * 0.12);                       // undo the hunch: arms hang down, a little forward
    sh.add(mesh(sph(0.055, 6, 4), M.hide));
    sh.add(mesh(limb(0.05, 0.035, 0.38, 6), M.hideRep));
    const el = joint(sh, [0, -0.38, 0], `elbow${s}`);
    el.rotation.x = 0.3;
    el.add(mesh(sph(0.035, 5, 4), M.hide));
    el.add(mesh(limb(0.036, 0.026, 0.38, 6), M.hideRep));
    for (let k = 0; k < 2; k++) {                               // tufts along the forearm
      el.add(mesh(card(0.08, 0.14), M.tuft, { p: [0, -0.05 - k * 0.15, 0.03], r: [0.3, k * 0.8, 0] }));
    }
    const wr = joint(el, [0, -0.38, 0], `wrist${s}`);
    wr.rotation.x = 0.1;
    const palm = mesh(new THREE.BoxGeometry(0.07, 0.09, 0.03), M.hide, { p: [0, -0.045, 0] }); wr.add(palm);
    const parts = [palm];
    for (let f = 0; f < 4; f++) {
      const fj = joint(wr, [(f - 1.5) * 0.018, -0.09, 0]);
      fj.rotation.set(0.25 + f * 0.05, 0, (f - 1.5) * -0.06);
      const fg = mesh(limb(0.009, 0.006, 0.16, 4), M.hide); fj.add(fg); parts.push(fg);
      fj.add(mesh(cone(0.007, 0.03), M.claw, { p: [0, -0.16, 0], r: [Math.PI, 0, 0] }));
    }
    const th = mesh(limb(0.01, 0.007, 0.08, 4), M.hide, { p: [s * -0.035, -0.04, -0.015], r: [0.3, 0, s * 0.5] }); wr.add(th); parts.push(th);
    hands.push(...parts);
  }

  return { group: g, body: ribs, head: skull, features: [
    { name: 'ember eyes', parts: eyes },
    { name: 'needle grin', parts: teeth },
    { name: 'pale wrinkled face', parts: faceParts },
    { name: 'grey mane', parts: manes },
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
