import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pixelTexture } from './pixelTex.js';

// #404 Small harmless wildlife for Oro-Medonte: a red squirrel that runs up a trunk, a chipmunk on a log, songbirds
// hopping on the ground that fly up to a branch, a great blue heron wading the shallows, and butterflies over the
// meadows. Low-poly, chunky and flat-shaded in the look's palette (one vertex-coloured material; the butterflies' wings
// are small nearest-filtered pixel cards), animated in code. They are scenery: not clues, not evidence, nothing the
// Gouger or the tracking reads. Each keeps to its habitat round a home spot and flees when you come close or run:
//   squirrel  forages by its tree; flees up the trunk and sits there, comes down once you've gone
//   chipmunk  sits up on its log; dashes off and ducks into its burrow, pops back up later
//   songbird  hops and pecks; flies up to a branch on its tree, drops back down once it's quiet
//   heron     wades and stalks the shallows, strikes now and then; flies off low along the shore and lands again
//   butterfly flutters over the flowers; drifts away from you
// Only the ones within RANGE of you are animated (the rest are hidden), so it costs next to nothing.

export const WILD = {
  range: 90,                  // m: beyond this a creature is hidden and not updated
  scare: { squirrel: 6, chipmunk: 5, bird: 6, heron: 16, butterfly: 2.2 },   // m: flees inside this (twice it if you run)
  calm: { squirrel: 22, chipmunk: 14, bird: 16, heron: 0, butterfly: 0 },     // m: comes back once you're this far off
  pin: false,                 // #435 (gym) climbers hold still where they are on the bark, to look at them close up
  grip: 0.03,                 // #435 m: a climber's splayed feet sink this far into the bark, so its belly lies on it
};
const C = {
  rust: '#6a2a1a', rustTip: '#a07a48', cream: '#e0dcd0', dark: '#3a2814', night: '#0c0b1e', umber: '#3a2a1a', fur: '#6a4a28',
  grey: '#8a88a8', buff: '#c8a868', amber: '#c89a20', ember: '#e07050', slate: '#5a5ab0', brown: '#5a3a2a',
};

// ---- models (forward +z, up +y, feet at y 0) ----
// #439 Model pass: faceted low-poly shapes (ellipsoids of 20 faces, tapered limbs) instead of stacked boxes, in true
// proportions: the squirrel's tail an S-curl over its back, tufted ears; the chipmunk's stripes running onto its face;
// round songbirds with a proper tail and legs; the heron's S-neck, dagger bill and long legs bending back at the ankle;
// the deer (#410's capsule greybox until now) with a deep chest, a long neck, big ears, a white flag and two-jointed legs.
// Still one vertex-coloured material, now multiplied by a 16 px grain texture laid on box-projected at a few
// centimetres a texel (WILD_TEXEL), so the fur and feathers read as pixel art up close. Nearest-filtered, no mips.
export const WILD_TEXEL = { squirrel: 0.006, chipmunk: 0.005, bird: 0.004, heron: 0.012, deer: 0.025 };
const tint = (geo, hex) => {
  const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
};
const B = (w, h, d, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => tint(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z), hex);
const K = (r, h, n, hex, x, y, z, rx = 0, rz = 0) => tint(new THREE.ConeGeometry(r, h, n).rotateX(rx).rotateZ(rz).translate(x, y, z), hex);
/** A faceted ellipsoid (an icosahedron, 20 faces), radii rx ry rz, pitched by rx0 (radians, nose down +). */
const E = (rx, ry, rz, hex, x, y, z, pitch = 0, roll = 0) => tint(new THREE.IcosahedronGeometry(1, 0).scale(rx, ry, rz).rotateX(pitch).rotateZ(roll).translate(x, y, z), hex);
const _up = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _d = new THREE.Vector3();
/** A tapered limb from a to b ([x, y, z]), radius r0 at a and r1 at b, n sides (5: faceted). */
const T = (a, b, r0, r1, hex, n = 5) => {
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, n).translate(0, len / 2, 0);
  g.applyQuaternion(_q.setFromUnitVectors(_up, _d.normalize())).translate(...a);
  return tint(g, hex);
};
/** Box-projected UVs in texels of `texel` m (16 to the texture), from each face's main axis. */
function grainUV(g, texel) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), k = 1 / (texel * 16);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ax >= ay && ax >= az ? [p.getZ(i), p.getY(i)] : ay >= az ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u * k; uv[i * 2 + 1] = v * k;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
const merged = (parts, texel) => { const g = mergeGeometries(parts, false); g.computeVertexNormals(); return grainUV(g, texel); };
let MAT = null;
const grain = () => pixelTexture('wild439-grain', 16, 16, (g, px, r) => {   // pale greys: fur and feather grain, a few dark flecks
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = 218 + Math.floor(r() * 3) * 16 - ((x + y * 3) % 7 === 0 ? 20 : 0); px(x, y, `rgb(${v},${v},${v})`); }
  for (let i = 0; i < 6; i++) px(Math.floor(r() * 16), Math.floor(r() * 16), '#a8a8a8');
}, { seed: 439, mips: false });
const mat = () => (MAT ??= new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, map: typeof document === 'undefined' ? null : grain() }));   // (no canvas in the headless tests)
const mesh = (parts, name, texel = WILD_TEXEL.squirrel) => { const m = new THREE.Mesh(merged(parts, texel), mat()); m.name = name; m.castShadow = true; return m; };
const pivot = (x, y, z, child) => { const p = new THREE.Group(); p.position.set(x, y, z); if (child) p.add(child); return p; };
const both = (f) => [...f(-1), ...f(1)];

function squirrelModel() {   // a red squirrel: about 19 cm of body, the tail as long again, ear tufts
  const g = new THREE.Group(); g.name = 'wild-squirrel'; const tx = WILD_TEXEL.squirrel;
  g.add(mesh([
    E(0.042, 0.048, 0.075, C.rust, 0, 0.078, 0.005, -0.3), E(0.03, 0.03, 0.055, C.cream, 0, 0.064, 0.02, -0.3),   // body (chest up), belly
    E(0.044, 0.044, 0.045, C.rust, 0, 0.062, -0.05),                                                              // haunches
    E(0.034, 0.032, 0.04, C.rust, 0, 0.128, 0.085, 0.15), E(0.018, 0.016, 0.022, C.rustTip, 0, 0.118, 0.118, 0.3),   // head, muzzle
    B(0.01, 0.008, 0.006, C.night, 0, 0.12, 0.14),                                                               // nose
    ...both((s) => [
      B(0.014, 0.014, 0.01, C.cream, s * 0.026, 0.136, 0.1), B(0.01, 0.01, 0.008, C.night, s * 0.03, 0.137, 0.103),   // eye-ring, eye
      K(0.011, 0.038, 4, C.rust, s * 0.019, 0.168, 0.07, -0.15, -s * 0.2), K(0.006, 0.022, 4, C.dark, s * 0.024, 0.192, 0.066, -0.15, -s * 0.2),   // ear, its tuft
      T([s * 0.022, 0.08, 0.055], [s * 0.02, 0.008, 0.07], 0.011, 0.007, C.rust), B(0.014, 0.008, 0.02, C.umber, s * 0.02, 0.004, 0.075),   // foreleg, paw
      E(0.016, 0.034, 0.034, C.rust, s * 0.032, 0.052, -0.045), B(0.016, 0.01, 0.046, C.umber, s * 0.03, 0.005, -0.03),   // thigh, long hind foot
    ]),
  ], 'squirrel-body', tx));
  // the tail: bushy and S-curled up over the back, darker at the core, pale-tipped
  const P = [[0, 0, 0], [0, 0.03, -0.045], [0, 0.085, -0.07], [0, 0.145, -0.06], [0, 0.19, -0.025], [0, 0.205, 0.015]], R = [0.022, 0.032, 0.038, 0.036, 0.03, 0.02];
  const tail = mesh(P.map(([x, y, z], i) => E(R[i] * 1.0, R[i] * 1.2, R[i] * 1.2, i % 2 ? C.rust : C.rustTip, x, y, z, -0.6 + i * 0.5)), 'squirrel-tail', tx);
  const tp = pivot(0, 0.075, -0.08, tail); tp.name = 'tail'; g.add(tp);
  return g;
}
function chipmunkModel() {   // an eastern chipmunk: small, the stripes down its back and across its face, a thin tail
  const g = new THREE.Group(); g.name = 'wild-chipmunk'; const tx = WILD_TEXEL.chipmunk;
  const parts = [
    E(0.032, 0.034, 0.06, C.rustTip, 0, 0.052, 0.005, -0.2), E(0.033, 0.032, 0.032, '#8a4a28', 0, 0.048, -0.04),   // body, the rufous rump
    E(0.024, 0.022, 0.045, C.cream, 0, 0.04, 0.015, -0.2),
    E(0.026, 0.025, 0.032, C.rustTip, 0, 0.088, 0.06, 0.1), E(0.014, 0.013, 0.016, C.buff, 0, 0.082, 0.088, 0.3),   // head, muzzle
    B(0.008, 0.006, 0.005, C.night, 0, 0.084, 0.104),
  ];
  for (const [x, hex] of [[0, C.dark], [-0.014, C.cream], [0.014, C.cream], [-0.022, C.dark], [0.022, C.dark]]) {   // the back stripes, in two arcs
    const y = (z) => 0.052 + Math.sqrt(Math.max(0, 1 - (z / 0.062) ** 2)) * 0.035 - Math.abs(x) * 0.5;
    parts.push(B(0.006, 0.006, 0.05, hex, x, y(0.02) + 0.001, 0.022, 0.25), B(0.006, 0.006, 0.05, hex, x, y(-0.03) + 0.001, -0.025, -0.3));
  }
  parts.push(...both((s) => [
    B(0.004, 0.006, 0.036, C.dark, s * 0.022, 0.092, 0.07, 0.1), B(0.004, 0.005, 0.03, C.cream, s * 0.024, 0.085, 0.07, 0.1),   // face stripes
    B(0.009, 0.009, 0.007, C.night, s * 0.023, 0.094, 0.076),                                                             // eye
    B(0.012, 0.014, 0.005, C.rustTip, s * 0.016, 0.112, 0.05, 0, 0, -s * 0.3),                                            // round ear
    T([s * 0.016, 0.05, 0.04], [s * 0.016, 0.004, 0.05], 0.008, 0.005, C.rustTip), E(0.012, 0.024, 0.024, '#8a4a28', s * 0.024, 0.036, -0.04),
    B(0.011, 0.007, 0.03, C.umber, s * 0.022, 0.004, -0.025),
  ]));
  g.add(mesh(parts, 'chipmunk-body', tx));
  const tail = mesh([T([0, 0, 0], [0, 0.025, -0.045], 0.01, 0.011, C.fur), T([0, 0.025, -0.045], [0, 0.07, -0.07], 0.011, 0.007, C.fur), K(0.008, 0.02, 4, C.dark, 0, 0.08, -0.075, 0.5)], 'chipmunk-tail', tx);
  const tp = pivot(0, 0.05, -0.07, tail); tp.name = 'tail'; g.add(tp);
  return g;
}
const BIRDS = {   // a black-capped chickadee (13 cm) and an American robin (25 cm)
  chickadee: { size: 0.85, back: C.grey, belly: C.buff, head: C.night, cheek: C.cream, wing: C.slate, bib: C.night, tail: 1 },
  robin: { size: 1.25, back: C.brown, belly: C.ember, head: C.dark, cheek: C.dark, wing: C.umber, bib: C.ember, tail: 1.25 },
};
function birdModel(kind) {
  const P = BIRDS[kind], g = new THREE.Group(); g.name = `wild-${kind}`; const tx = WILD_TEXEL.bird / P.size;
  const body = new THREE.Group(); body.scale.setScalar(P.size); g.add(body);
  body.add(mesh([
    E(0.032, 0.03, 0.05, P.back, 0, 0.06, -0.002, -0.35), E(0.028, 0.026, 0.038, P.belly, 0, 0.052, 0.014, -0.35),   // body (breast up), belly
    E(0.024, 0.024, 0.026, P.head, 0, 0.1, 0.042), E(0.016, 0.014, 0.012, P.cheek, 0, 0.096, 0.054),               // round head, cheeks
    ...both((s) => [B(0.004, 0.014, 0.02, P.cheek, s * 0.022, 0.096, 0.046)]),
    B(0.03, 0.016, 0.01, P.bib, 0, 0.078, 0.06, 0.3),                                                               // the bib / the breast
    K(0.008, 0.024, 4, C.amber, 0, 0.097, 0.075, Math.PI / 2),                                                        // beak
    ...both((s) => [B(0.007, 0.007, 0.006, C.night, s * 0.021, 0.106, 0.054)]),
    B(0.026 * P.tail, 0.006, 0.05 * P.tail, P.wing, 0, 0.052, -0.07, -0.35), B(0.018, 0.005, 0.02, P.wing, 0, 0.042, -0.098 * P.tail, -0.35),   // the tail, cocked down
    ...both((s) => [T([s * 0.01, 0.034, 0.004], [s * 0.012, 0.002, 0.01], 0.003, 0.002, C.umber, 4), B(0.004, 0.002, 0.02, C.umber, s * 0.012, 0.001, 0.014)]),   // legs, toes
  ], `${kind}-body`, tx));
  for (const s of [-1, 1]) {   // wings: hinged at the shoulder, folded down along the flank at rest (#412), spread to fly
    const w = mesh([B(0.07, 0.008, 0.042, P.wing, s * 0.035, 0, -0.006), B(0.05, 0.009, 0.01, P.cheek === C.cream ? C.cream : P.back, s * 0.03, 0.001, 0.022)], `${kind}-wing`, tx);
    const p = pivot(s * 0.03, 0.075, 0.0, w); p.name = s < 0 ? 'wingL' : 'wingR'; p.userData.side = s; body.add(p);
  }
  return g;
}
function heronModel() {   // a great blue heron: about 1.1 m tall standing, legs half of that, the neck an S
  const g = new THREE.Group(); g.name = 'wild-heron'; const tx = WILD_TEXEL.heron, leg = '#8a6a40';
  g.add(mesh([
    E(0.1, 0.11, 0.24, C.grey, 0, 0.84, -0.03, 0.35), E(0.08, 0.07, 0.17, C.slate, 0, 0.79, -0.02, 0.35),        // body (tail low), belly
    K(0.07, 0.18, 5, C.cream, 0, 0.78, 0.14, 0.25), K(0.05, 0.14, 5, C.slate, 0, 0.72, 0.16, 0.2),                 // the shaggy breast plumes
    B(0.12, 0.03, 0.14, C.slate, 0, 0.75, -0.27, 0.55),                                                         // tail
    ...both((s) => [
      T([s * 0.05, 0.8, -0.02], [s * 0.05, 0.5, -0.07], 0.03, 0.014, C.grey),                                    // feathered thigh down to the ankle
      T([s * 0.05, 0.5, -0.07], [s * 0.05, 0.02, 0.0], 0.012, 0.01, leg),                                       // the long bare shank
      ...[-0.5, 0, 0.5].map((a) => B(0.01, 0.008, 0.09, leg, s * 0.05 + Math.sin(a) * 0.04, 0.005, 0.035 + Math.cos(a) * 0.01, 0, a)), B(0.008, 0.008, 0.05, leg, s * 0.05, 0.005, -0.03),
    ]),
  ], 'heron-body', tx));
  const neck = new THREE.Group(); neck.name = 'neck';   // the S: up and forward, a kink back, then up to the head and the dagger bill
  const N = [[0, 0, 0], [0, 0.13, 0.09], [0, 0.25, 0.02], [0, 0.37, 0.07]];
  neck.add(mesh([
    T(N[0], N[1], 0.05, 0.035, C.grey, 6), T(N[1], N[2], 0.035, 0.03, C.cream, 6), T(N[2], N[3], 0.03, 0.028, C.cream, 6),
    E(0.033, 0.032, 0.05, C.cream, 0, 0.39, 0.09), B(0.05, 0.016, 0.07, C.night, 0, 0.415, 0.08),                   // head, the black crown stripe
    B(0.012, 0.01, 0.12, C.night, 0, 0.41, 0.0, -0.35),                                                             // the plume
    K(0.014, 0.17, 4, C.amber, 0, 0.384, 0.215, Math.PI / 2),                                                       // dagger bill
    ...both((s) => [B(0.01, 0.01, 0.01, C.amber, s * 0.03, 0.398, 0.11)]),
  ], 'heron-neck', tx));
  const np = pivot(0, 0.9, 0.16, neck); np.name = 'neckPivot'; g.add(np);
  for (const s of [-1, 1]) {   // broad wings: folded back along the body when wading (heronFold), out and flapping in flight
    const w = mesh([B(0.5, 0.02, 0.34, C.grey, s * 0.25, 0, 0), B(0.32, 0.022, 0.22, C.night, s * 0.62, 0, -0.04), B(0.3, 0.024, 0.06, C.slate, s * 0.2, 0.004, 0.15)], 'heron-wing', tx);
    const p = pivot(s * 0.08, 0.9, 0.08, w); p.name = s < 0 ? 'wingL' : 'wingR'; p.userData.side = s; g.add(p);
  }
  return g;
}
/**
 * #439 A white-tailed deer (#410 drew it as capsules): 0.95 m at the shoulder, a deep chest and a slim waist, the neck
 * long and raised, big ears, a white throat, belly and tail flag. Legs in two joints: the forelegs straight to the knee,
 * the hind legs angled back from the hip to the hock and forward to the foot. Named: neck (the pivot at the withers,
 * rotation.x tips it down to graze) with the head on it, tail, and userData.legs: the four hip/shoulder pivots, each
 * with userData.lower (the knee/hock pivot). Faces +z, feet at y 0.
 */
export const DEER_LEG = { front: { hip: [0.13, 0.86, 0.42], upper: 0.4, lower: 0.44, rest: [0, 0] }, hind: { hip: [0.12, 0.88, -0.42], upper: 0.44, lower: 0.5, rest: [0.35, -0.6] } };
/** #439 the deer's neck (rotation.x at the withers) by state: up, ears forward on the alert, down to crop the grass. */
export const DEER_POSE = { up: 0.12, alert: -0.12, bound: 0.35, graze: 2.5, headFollow: -0.35 };
export function deerModel() {
  const g = new THREE.Group(); g.name = 'wild-deer'; const tx = WILD_TEXEL.deer;
  const coat = '#8a6440', dark = '#3a2a1a', pale = '#e8e0d0', muzzle = '#2a1e16';
  g.add(mesh([
    E(0.21, 0.27, 0.34, coat, 0, 1.0, 0.28, -0.1), E(0.18, 0.2, 0.32, coat, 0, 1.02, -0.12), E(0.2, 0.25, 0.27, coat, 0, 1.0, -0.4, 0.15),   // chest, waist, haunches
    E(0.12, 0.08, 0.42, pale, 0, 0.8, 0.0),                                                                       // white belly
    ...both((s) => [E(0.09, 0.2, 0.17, coat, s * 0.12, 0.92, 0.34, 0.1), E(0.1, 0.24, 0.2, coat, s * 0.11, 0.92, -0.45, -0.1)]),   // shoulders, thighs
  ], 'deer-body', tx));
  const neck = new THREE.Group(); neck.name = 'neck';
  neck.add(mesh([
    T([0, -0.05, -0.02], [0, 0.36, 0.2], 0.15, 0.09, coat, 6), T([0, -0.04, 0.05], [0, 0.3, 0.24], 0.07, 0.05, pale, 5),   // neck, the white throat
  ], 'deer-neck', tx));
  const head = new THREE.Group(); head.name = 'head';
  head.add(mesh([
    E(0.085, 0.09, 0.12, coat, 0, 0, 0), T([0, -0.02, 0.06], [0, -0.06, 0.24], 0.065, 0.04, coat, 5),            // skull, the long face
    E(0.04, 0.035, 0.035, muzzle, 0, -0.065, 0.255), B(0.06, 0.02, 0.05, pale, 0, -0.085, 0.22),                     // nose, white chin
    ...both((s) => [
      B(0.022, 0.022, 0.018, C.night, s * 0.07, 0.005, 0.07), B(0.03, 0.012, 0.02, pale, s * 0.065, 0.03, 0.07),     // eyes, pale brows
      E(0.035, 0.09, 0.018, coat, s * 0.1, 0.12, -0.04, 0.2, -s * 0.55), E(0.022, 0.065, 0.008, pale, s * 0.104, 0.115, -0.03, 0.2, -s * 0.55),   // big ears, pale inside
    ]),
  ], 'deer-head', tx));
  head.position.set(0, 0.42, 0.24); neck.add(head);
  const np = pivot(0, 1.04, 0.52, neck); np.name = 'neckPivot'; g.add(np);
  const tail = mesh([E(0.06, 0.13, 0.04, coat, 0, -0.1, -0.01), E(0.05, 0.11, 0.03, pale, 0, -0.1, -0.035)], 'deer-tail', tx);
  const tp = pivot(0, 1.12, -0.64, tail); tp.name = 'tail'; g.add(tp);
  const legs = [];
  for (const [end, L] of [['front', DEER_LEG.front], ['hind', DEER_LEG.hind]]) for (const s of [-1, 1]) {
    const up = mesh([T([0, 0, 0], [0, -L.upper, 0], end === 'front' ? 0.06 : 0.08, 0.035, coat, 5)], 'deer-leg', tx);
    const low = mesh([T([0, 0, 0], [0, -L.lower + 0.04, 0], 0.03, 0.022, coat, 5), K(0.03, 0.05, 4, dark, 0, -L.lower + 0.025, 0.01, 0)], 'deer-shank', tx);
    const lp = pivot(0, -L.upper, 0, low); lp.rotation.x = L.rest[1];
    const hp = pivot(s * L.hip[0], L.hip[1], L.hip[2], up); hp.add(lp); hp.rotation.x = L.rest[0];
    up.castShadow = false; low.castShadow = false;   // (thin legs: their shadows aren't worth 8 more shadow draws a deer, #428 budget)
    hp.userData.lower = lp; hp.userData.end = end; g.add(hp); legs.push(hp);
  }
  g.userData.legs = legs;
  return g;
}
let WING = null;
function butterflyModel() {
  WING ??= new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, alphaTest: 0.5,
    map: pixelTexture('wild404-monarch', 8, 8, (g, px) => {   // a monarch: orange cells, black veins and border, white dots
      g.clearRect(0, 0, 8, 8);
      g.fillStyle = '#0c0b1e'; g.fillRect(0, 0, 8, 7); g.fillRect(0, 7, 5, 1);
      g.fillStyle = '#f0b040'; g.fillRect(1, 1, 3, 2); g.fillRect(5, 1, 2, 2); g.fillRect(1, 4, 2, 2); g.fillRect(4, 4, 3, 2);
      g.fillStyle = '#c89a20'; g.fillRect(1, 2, 1, 1); g.fillRect(4, 5, 1, 1);
      for (const [x, y] of [[7, 0], [7, 6], [0, 6]]) px(x, y, '#e0dcd0');
    }, { seed: 404, alpha: true, mips: false }) });
  const g = new THREE.Group(); g.name = 'wild-butterfly';
  g.add(mesh([B(0.008, 0.008, 0.045, C.night, 0, 0, 0)], 'butterfly-body', 0.004));
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.06).rotateX(-Math.PI / 2).translate(s * 0.026, 0, 0), WING);
    w.name = 'butterfly-wing';
    const p = pivot(0, 0, 0, w); p.name = s < 0 ? 'wingL' : 'wingR'; p.userData.side = s; g.add(p);
  }
  return g;
}
export const WILD_MODELS = { squirrel: squirrelModel, chipmunk: chipmunkModel, chickadee: () => birdModel('chickadee'), robin: () => birdModel('robin'), heron: heronModel, butterfly: butterflyModel };

// ---- behaviour ----
const lerpAngle = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
/** Point the model: forward f, up u (both unit). */
function orient(o, f, u) { _x.crossVectors(u, f).normalize(); _y.crossVectors(f, _x).normalize(); o.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z.copy(f))); }
const flap = (o, a) => { for (const n of ['wingL', 'wingR']) { const w = o.getObjectByName(n); if (w) w.rotation.z = w.userData.side * a; } };
// #412 a songbird's wings folded down along its flanks (on the ground and perched); they open only to fly
// (#439: x is +90°, so the folded wing's trailing edge hangs down the flank instead of standing up off the back)
//   folded: stood on edge against the flank (its flat face outward) and swung back so the tips lie over the tail;
//   spread: flat out from the shoulder, flapping (flap()).
export const BIRD_FOLD = { x: Math.PI / 2, y: Math.PI / 2, droop: 0.12, out: 0.038 };
const fold = (o) => { for (const n of ['wingL', 'wingR']) { const w = o.getObjectByName(n); if (!w) continue; const s = w.userData.side;
  w.rotation.set(BIRD_FOLD.x, s * BIRD_FOLD.y, -s * BIRD_FOLD.droop, 'YXZ'); w.position.x = s * BIRD_FOLD.out; w.userData.folded = true; } };
const spread = (o, a) => { for (const n of ['wingL', 'wingR']) { const w = o.getObjectByName(n); if (!w) continue; const s = w.userData.side;
  w.rotation.set(0, 0, s * a, 'YXZ'); w.position.x = s * 0.03; w.userData.folded = false; } };

// #439 a heron's wings folded back along its body (swung back from the shoulder, tucked to just past the tail), and open
const heronFold = (o) => { for (const n of ['wingL', 'wingR']) { const w = o.getObjectByName(n); if (!w) continue; const s = w.userData.side;
  w.rotation.set(Math.PI / 2, s * 1.45, 0, 'YXZ'); w.scale.set(0.55, 1, 0.5); w.position.x = s * 0.1; } };   // on edge against the flank
const heronSpread = (o) => { for (const n of ['wingL', 'wingR']) { const w = o.getObjectByName(n); if (!w) continue; w.rotation.set(0, 0, w.rotation.z, 'YXZ'); w.scale.set(1, 1, 1); w.position.x = w.userData.side * 0.08; } };

class Critter {
  constructor(kind, model, home, ctx, rand) {
    Object.assign(this, { kind, o: model, home, ctx, rand, state: 'idle', t: 0, wait: 1 + rand() * 3 });
    this.pos = new THREE.Vector3(home.x, ctx.heightAt(home.x, home.z), home.z);
    this.yaw = rand() * 6.283;
    this.o.position.copy(this.pos);
    this.o.rotation.y = this.yaw;
  }
  scared(player, base) {
    const d = Math.hypot(player.position.x - this.pos.x, player.position.z - this.pos.z);
    return d < base * (player.sprinting ? 2 : 1);
  }
  far(player, r) { return Math.hypot(player.position.x - this.pos.x, player.position.z - this.pos.z) > r; }
  awayFrom(player) { return Math.atan2(this.pos.x - player.position.x, this.pos.z - player.position.z); }
}

// #435 a climbing squirrel on its tree's bark: home.trunk.surf (trunkSurface.js) gives the real surface at any height
// and side, with the taper, flare and lean of that species; without one (a bare { x, z, r, h }) a straight cylinder.
const _res = { p: new THREE.Vector3(), n: new THREE.Vector3(), up: new THREE.Vector3() }, _f = new THREE.Vector3();
export function barkAt(tr, h, ang, out = _res) {
  if (tr.surf) return tr.surf.at(h, ang, out);
  out.n.set(Math.sin(ang), 0, Math.cos(ang)); out.up.set(0, 1, 0);
  out.p.set(tr.x + out.n.x * tr.r, (tr.y ?? 0) + h, tr.z + out.n.z * tr.r);
  return out;
}
/** Lay a climber on the bark: feet into it by WILD.grip, belly along it, head up the trunk (dir 1) or down it (-1). */
export function placeOnBark(o, b, dir) {
  _f.copy(b.up).multiplyScalar(dir).addScaledVector(b.n, -_f.dot(b.n)).normalize();   // along the bark, square to its normal
  o.position.copy(b.p).addScaledVector(b.n, -WILD.grip);
  orient(o, _f, b.n);
}

class Squirrel extends Critter {   // home: { x, z, trunk: { x, z, r, h, surf? } }
  update(dt, player) {
    const c = this.ctx, tr = this.home.trunk, tail = this.o.getObjectByName('tail');
    this.t += dt;
    if (this.state === 'idle' || this.state === 'hop') {
      if (this.scared(player, WILD.scare.squirrel)) { this.state = 'run'; this.t = 0; this.ctx.onEvent?.('bolt', this); }   // #410 heard
      else if (this.state === 'idle' && this.t > this.wait) { this.state = 'hop'; this.t = 0; this.yaw += (this.rand() - 0.5) * 2.4; this.wait = 0.8 + this.rand() * 2.5; }
      else if (this.state === 'hop') {   // a couple of bounds, then sits up
        const step = Math.min(this.t, 0.6), dx = Math.sin(this.yaw) * dt * 0.9, dz = Math.cos(this.yaw) * dt * 0.9;
        if (Math.hypot(this.pos.x + dx - this.home.x, this.pos.z + dz - this.home.z) < 2.5) { this.pos.x += dx; this.pos.z += dz; }
        this.pos.y = c.heightAt(this.pos.x, this.pos.z) + Math.abs(Math.sin(step * 10)) * 0.06;
        if (this.t > 0.6) { this.state = 'idle'; this.t = 0; }
      }
      if (this.state !== 'run') { this.o.position.copy(this.pos); this.o.rotation.set(this.state === 'idle' ? -0.5 : 0, this.yaw, 0, 'YXZ'); }   // sitting up on its haunches
      if (tail) tail.rotation.x = Math.sin(this.t * 7) * (this.state === 'idle' ? 0.15 : 0.35);
      return;
    }
    const foot = tr.surf?.climbFoot ?? 0.1;
    if (this.state === 'run') {   // to the foot of the trunk, then a leap onto the bark and up it in a spiral
      const a = Math.atan2(this.pos.x - tr.x, this.pos.z - tr.z), b = barkAt(tr, 0.1, a), tx = b.p.x + b.n.x * 0.12, tz = b.p.z + b.n.z * 0.12;
      const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz), v = 5 * dt;
      this.yaw = Math.atan2(dx, dz);
      if (d > v) { this.pos.x += dx / d * v; this.pos.z += dz / d * v; this.pos.y = c.heightAt(this.pos.x, this.pos.z) + Math.abs(Math.sin(this.t * 16)) * 0.05; this.o.position.copy(this.pos); this.o.rotation.set(0, this.yaw, 0); }
      else { this.state = 'climb'; this.t = 0; this.ang = a; this.h = foot; this.top = Math.min(tr.h * 0.6, 4.5 + this.rand() * 2.5, tr.surf?.climbTop ?? Infinity); }
      if (tail) tail.rotation.x = 0.5;
      return;
    }
    if (this.state === 'climb' || this.state === 'perch' || this.state === 'down') {
      if (!WILD.pin) {   // #435 pinned (gym): held where it is
        if (this.state === 'climb') { this.h += dt * 2.6; this.ang += dt * 0.9; if (this.h >= this.top) { this.state = 'perch'; this.t = 0; } }
        else if (this.state === 'perch') { if (this.far(player, WILD.calm.squirrel) && this.t > 12) { this.state = 'down'; this.t = 0; } }
        else { this.h -= dt * 1.6; if (this.h <= foot) { this.state = 'idle'; this.t = 0; const b = barkAt(tr, 0.1, this.ang); this.pos.set(b.p.x + b.n.x * 0.9, 0, b.p.z + b.n.z * 0.9); this.pos.y = c.heightAt(this.pos.x, this.pos.z); return; } }
      }
      // #435 belly to the bark of this very tree (its taper, flare and lean); head up on the way up and when perched,
      // head down coming down (as they do)
      const b = barkAt(tr, this.h, this.ang);
      placeOnBark(this.o, b, this.state === 'down' ? -1 : 1);
      this.pos.copy(this.o.position);
      if (tail) tail.rotation.x = this.state === 'perch' ? 0.2 + Math.sin(this.t * 3) * 0.1 : 0.6;
    }
  }
  /** #435 (gym) put it on its trunk at height h on the side facing (x, z), perched. */
  perchAt(h, x, z) {
    const tr = this.home.trunk;
    this.state = 'perch'; this.t = 0; this.h = Math.max(tr.surf?.climbFoot ?? 0.1, Math.min(h, tr.surf?.climbTop ?? h)); this.ang = Math.atan2(x - tr.x, z - tr.z);
    this.o.visible = true;
    this.update(0, { position: new THREE.Vector3(x, 0, z), sprinting: false });
  }
}

class Chipmunk extends Critter {   // home: { x, z, y (the top of its log or rock), burrow: { x, z } }
  update(dt, player) {
    const c = this.ctx, tail = this.o.getObjectByName('tail');
    this.t += dt;
    if (this.state === 'idle') {
      if (this.scared(player, WILD.scare.chipmunk)) { this.state = 'dash'; this.t = 0; this.yaw = Math.atan2(this.home.burrow.x - this.pos.x, this.home.burrow.z - this.pos.z); return; }
      this.pos.set(this.home.x, this.home.y, this.home.z);
      if (this.t > this.wait) { this.t = 0; this.wait = 0.6 + this.rand() * 2; this.yaw += (this.rand() - 0.5) * 2; }   // a quick turn
      this.o.position.copy(this.pos); this.o.position.y += Math.max(0, Math.sin(this.t * 30)) * 0.004;   // cheeks working
      this.o.rotation.set(this.t % 3 < 1.6 ? -0.45 : 0, this.yaw, 0, 'YXZ');   // sits up, then down to feed
      this.o.scale.setScalar(1); this.o.visible = true;
      if (tail) tail.rotation.x = 0.2 + Math.sin(this.t * 5) * 0.2;
    } else if (this.state === 'dash') {
      const b = this.home.burrow, dx = b.x - this.pos.x, dz = b.z - this.pos.z, d = Math.hypot(dx, dz), v = 4.5 * dt;
      if (d > v) {
        this.pos.x += dx / d * v; this.pos.z += dz / d * v;
        const g = c.heightAt(this.pos.x, this.pos.z), k = Math.min(1, this.t * 3);
        this.pos.y = Math.max(g, this.home.y * (1 - k) + g * k) + Math.abs(Math.sin(this.t * 18)) * 0.04;
        this.o.position.copy(this.pos); this.o.rotation.set(0, this.yaw, 0);
        if (tail) tail.rotation.x = 0.9;   // tail straight up as it runs
      } else { this.state = 'hidden'; this.t = 0; this.o.visible = false; }
    } else if (this.t > 10 && this.far(player, WILD.calm.chipmunk)) { this.state = 'idle'; this.t = 0; this.pos.set(this.home.x, this.home.y, this.home.z); }
  }
}

class Bird extends Critter {   // home: { x, z, perch: { x, y, z } }; birds in a group share a home, offset a little
  update(dt, player) {
    const c = this.ctx;
    this.t += dt;
    if (this.state === 'idle' || this.state === 'hop' || this.state === 'peck') {
      if (this.scared(player, WILD.scare.bird)) { this.ctx.onEvent?.('flush', this); spread(this.o, 1.1); this.state = 'fly'; this.t = 0; this.from = this.pos.clone(); this.to = new THREE.Vector3(this.home.perch.x + (this.rand() - 0.5) * 1.2, this.home.perch.y + this.rand() * 1.2, this.home.perch.z + (this.rand() - 0.5) * 1.2); this.dur = this.from.distanceTo(this.to) / 6 + 0.3; return; }
      if (this.state === 'idle' && this.t > this.wait) { this.t = 0; this.state = this.rand() < 0.6 ? 'hop' : 'peck'; this.wait = 0.4 + this.rand() * 1.6; if (this.state === 'hop') this.yaw += (this.rand() - 0.5) * 2.5; }
      let lift = 0, dip = 0;
      if (this.state === 'hop') {   // two little two-footed hops
        const k = this.t / 0.5, dx = Math.sin(this.yaw) * dt * 0.5, dz = Math.cos(this.yaw) * dt * 0.5;
        if (Math.hypot(this.pos.x + dx - this.home.x, this.pos.z + dz - this.home.z) < 3) { this.pos.x += dx; this.pos.z += dz; }
        lift = Math.abs(Math.sin(k * Math.PI * 2)) * 0.05; if (k >= 1) { this.state = 'idle'; this.t = 0; }
      } else if (this.state === 'peck') { dip = Math.max(0, Math.sin(this.t * 14)) * 0.5; if (this.t > 0.7) { this.state = 'idle'; this.t = 0; } }
      this.pos.y = c.heightAt(this.pos.x, this.pos.z);
      this.o.position.set(this.pos.x, this.pos.y + lift, this.pos.z); this.o.rotation.set(dip, this.yaw, 0, 'YXZ');
      fold(this.o);   // #412 hopping and pecking: wings folded
      return;
    }
    if (this.state === 'fly' || this.state === 'land') {   // an arc up to the branch, or back down to the ground
      const k = Math.min(1, this.t / this.dur), p = this.from.clone().lerp(this.to, k);
      p.y += Math.sin(k * Math.PI) * (this.state === 'fly' ? 1.2 : 0.6);
      const dir = this.to.clone().sub(this.from); this.yaw = Math.atan2(dir.x, dir.z);
      this.pos.copy(p); this.o.position.copy(p); this.o.rotation.set(-Math.atan2(dir.y, Math.hypot(dir.x, dir.z)) * 0.6, this.yaw, 0, 'YXZ');
      if (this.state === 'land' && k > 0.85) fold(this.o);   // #412 wings in as it touches down
      else spread(this.o, Math.sin(this.t * 55) * 1.1);
      if (k >= 1) { this.state = this.state === 'fly' ? 'perch' : 'idle'; this.t = 0; }
      return;
    }
    // perched on the branch: a head turn now and then, wings folded; back down once you've gone
    this.o.rotation.set(0, this.yaw + Math.sin(this.t * 1.7) * 0.6, 0); fold(this.o);
    if (this.t > 8 && this.far(player, WILD.calm.bird)) {
      const a = this.rand() * 6.283, r = 0.5 + this.rand() * 2, x = this.home.x + Math.cos(a) * r, z = this.home.z + Math.sin(a) * r;
      this.state = 'land'; this.t = 0; this.from = this.pos.clone(); this.to = new THREE.Vector3(x, this.ctx.heightAt(x, z), z); this.dur = this.from.distanceTo(this.to) / 5 + 0.3;
    }
  }
}

class Heron extends Critter {   // home: { x, z, spots: [{ x, z }] }: shallow water it wades between
  update(dt, player) {
    const c = this.ctx, neck = this.o.getObjectByName('neckPivot');
    this.t += dt;
    const wadeY = (x, z) => Math.max(c.heightAt(x, z), (c.waterY ?? -Infinity) - 0.35);
    if (this.state === 'idle' || this.state === 'walk' || this.state === 'strike') {
      if (this.scared(player, WILD.scare.heron)) {   // off: to the farthest of its spots from you
        const away = this.home.spots.reduce((a, b) => (Math.hypot(b.x - player.position.x, b.z - player.position.z) > Math.hypot(a.x - player.position.x, a.z - player.position.z) ? b : a));
        this.state = 'fly'; this.t = 0; this.from = this.pos.clone(); this.to = new THREE.Vector3(away.x, wadeY(away.x, away.z), away.z); this.dur = Math.max(2.5, this.from.distanceTo(this.to) / 7);
        return;
      }
      if (this.state === 'idle' && this.t > this.wait) {
        this.t = 0; this.wait = 2 + this.rand() * 4;
        if (this.rand() < 0.3) this.state = 'strike';
        else { this.state = 'walk'; this.goal = this.home.spots[Math.floor(this.rand() * this.home.spots.length)]; }
      }
      if (this.state === 'walk') {   // slow high steps toward a spot, a few metres at most
        const dx = this.goal.x - this.pos.x, dz = this.goal.z - this.pos.z, d = Math.hypot(dx, dz), v = 0.35 * dt;
        if (d < 0.3 || this.t > 6) { this.state = 'idle'; this.t = 0; }
        else { this.yaw = lerpAngle(this.yaw, Math.atan2(dx, dz), Math.min(1, dt * 2)); this.pos.x += Math.sin(this.yaw) * v; this.pos.z += Math.cos(this.yaw) * v; }
      }
      const strike = this.state === 'strike' ? Math.max(0, Math.sin(Math.min(1, this.t / 0.8) * Math.PI)) : 0;
      if (this.state === 'strike' && this.t > 0.8) { this.state = 'idle'; this.t = 0; }
      if (neck) neck.rotation.x = 0.15 + strike * 1.1 + (this.state === 'walk' ? Math.sin(this.t * 3) * 0.08 : 0);
      this.pos.y = wadeY(this.pos.x, this.pos.z);
      this.o.position.copy(this.pos); this.o.rotation.set(0, this.yaw, 0);
      heronFold(this.o);   // #439 folded back along the body
      return;
    }
    // flight: up off the water, low along the shore, down again (slow deep beats, then a glide in)
    const k = Math.min(1, this.t / this.dur), p = this.from.clone().lerp(this.to, k);
    p.y += Math.sin(k * Math.PI) * 5;
    const dir = this.to.clone().sub(this.from); this.yaw = Math.atan2(dir.x, dir.z);
    this.pos.copy(p); this.o.position.copy(p); this.o.rotation.set(0, this.yaw, 0);
    heronSpread(this.o); flap(this.o, k > 0.75 ? 0.15 : Math.sin(this.t * 6) * 0.7);
    if (neck) neck.rotation.x = 1.2;   // neck drawn back in flight
    if (k >= 1) { this.state = 'idle'; this.t = 0; this.wait = 3; }
  }
}

class Butterfly extends Critter {   // home: { x, z, r }: a patch of meadow
  update(dt, player) {
    const c = this.ctx;
    this.t += dt;
    this.ph ??= this.rand() * 100;
    const t = this.t * 0.35 + this.ph;
    if (this.scared(player, WILD.scare.butterfly)) { const a = this.awayFrom(player); this.off = { x: (this.off?.x ?? 0) + Math.sin(a) * dt * 2.5, z: (this.off?.z ?? 0) + Math.cos(a) * dt * 2.5 }; }
    const ox = this.off?.x ?? 0, oz = this.off?.z ?? 0;
    if (this.off) { this.off.x *= 1 - dt * 0.05; this.off.z *= 1 - dt * 0.05; }
    const x = this.home.x + Math.sin(t * 1.3) * this.home.r * 0.6 + Math.sin(t * 3.1) * 0.8 + ox, z = this.home.z + Math.cos(t * 0.9) * this.home.r * 0.6 + Math.cos(t * 2.7) * 0.8 + oz;
    const y = c.heightAt(x, z) + 0.7 + Math.sin(t * 2.3) * 0.35 + Math.abs(Math.sin(this.t * 4)) * 0.15;
    const yaw = Math.atan2(x - this.pos.x, z - this.pos.z);
    this.pos.set(x, y, z); this.o.position.copy(this.pos); this.o.rotation.set(0, yaw, 0);
    flap(this.o, Math.sin(this.t * 22) * 1.1);
  }
}
const KINDS = { squirrel: Squirrel, chipmunk: Chipmunk, chickadee: Bird, robin: Bird, heron: Heron, butterfly: Butterfly };

/**
 * Put the creatures in the scene. homes: [{ kind, x, z, ... }] (see each class for its extra fields).
 * ctx: { heightAt(x, z), waterY }. Returns { group, critters, update(dt, player) }.
 */
export function buildWildlife(scene, homes, ctx, rand = Math.random) {
  const group = new THREE.Group(); group.name = 'wildlife';
  const critters = homes.map((h) => { const c = new KINDS[h.kind](h.kind, WILD_MODELS[h.kind](), h, ctx, rand); group.add(c.o); return c; });
  scene.add(group);
  const update = (dt, player) => {
    dt = Math.min(dt, 0.1);
    for (const c of critters) {
      const near = Math.hypot(player.position.x - c.pos.x, player.position.z - c.pos.z) < WILD.range;
      if (!near || c.off) { c.o.visible = false; continue; }   // #410 off: thinned out by the density knob
      if (c.state !== 'hidden') c.o.visible = true;
      c.update(dt, player);
    }
  };
  return { group, critters, update };
}
