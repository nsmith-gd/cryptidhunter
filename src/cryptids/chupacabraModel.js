import * as THREE from 'three';
import { capsule, ellipsoid, roundBox, surfaceNets, facetUV } from '../art/sdfMesh.js';
import { pixelTexture, pixelMaterial, chupaHideTexture, chupaHeadTexture, chupaSpineTexture, chupaGumTexture, chupaEarTexture, chupaEyeTexture } from '../art/pixelTex.js';

// Chupacabra: one sculpted, low-poly skinned body with pixel textures (#93, rebuilt in #158).
//
// The "goat-sucker" of the 1990s reports: a gaunt, hairless, dog-sized night predator with
// grey-green leathery hide stretched over its bones, a hunched back with a ridge of quills, a
// heavy skull with glowing slit-pupilled eyes sunk under an angry brow, a long snarling muzzle
// full of needle teeth, bat ears, a thin whip tail and long, wiry legs. Low (back about 0.6 m),
// so it reads as something skulking through the reeds, not a person.
//
// #158 (director: "that model can be so much better"): the sculpt now has real anatomy, so the
// silhouette and the face read at a glance like the Bigfoot reference:
//  · skull: a domed cranium, cheekbones, a V-shaped scowling brow over eye sockets carved deep
//    into the head, a muzzle wrinkled in a snarl, a nose pad with nostrils, a lip line cut along
//    the mouth so the jaw opens on dark gums and rows of teeth;
//  · starved body: ribs pushing through the flanks, a knuckled spine, jutting shoulder blades and
//    hip bones, a dewlap of loose throat skin, knobbed elbows and hocks, splayed clawed toes;
//  · cupped bat ears with pink membranes; eyes are glowing amber-red with black slit pupils;
//  · shading baked into vertex colours: ambient occlusion from the sculpt (creases and sockets
//    go dark), a dark back fading to a pale belly, darker muzzle, hands and feet.
//
// Body masses are signed-distance shapes, smoothly blended and meshed into an even faceted
// surface, each shape tagged with the bone that carries it. Skin weights come from how close a
// surface point lies to each tagged shape, so joints bend smoothly. Animation is procedural.
//
// Forward is +Z (the Chupacabra class faces its mesh with rotation.y = atan2(dx, dz)).
// Units are metres; the model's origin is on the ground between its feet.

const CELL = 0.0115;

// ---- skeleton ---------------------------------------------------------------------------------
const RIG = [
  ['hips', null, [0, 0.42, -0.26]],
  ['spine', 'hips', [0, 0.05, 0.22]],
  ['chest', 'spine', [0, -0.01, 0.22]],
  ['neck', 'chest', [0, 0.06, 0.14]],
  ['head', 'neck', [0, 0.06, 0.12]],
  ['jaw', 'head', [0, -0.05, 0.04]],
  ['tail1', 'hips', [0, 0.0, -0.14]],
  ['tail2', 'tail1', [0, -0.05, -0.2]],
  ['tail3', 'tail2', [0, -0.06, -0.2]],
  ...['L', 'R'].flatMap((side) => {
    const s = side === 'L' ? -1 : 1;
    return [
      [`upperArm${side}`, 'chest', [s * 0.12, -0.08, 0.04]],
      [`forearm${side}`, `upperArm${side}`, [0, -0.15, -0.05]],
      [`hand${side}`, `forearm${side}`, [0, -0.15, 0.04]],
      [`thigh${side}`, 'hips', [s * 0.11, -0.05, 0]],
      [`shin${side}`, `thigh${side}`, [0, -0.14, 0.1]],
      [`ankle${side}`, `shin${side}`, [0, -0.13, -0.1]],
      [`foot${side}`, `ankle${side}`, [0, -0.08, 0.04]],
    ];
  }),
];

function jointPositions() {
  const pos = {};
  for (const [name, parent, o] of RIG) {
    const p = parent ? pos[parent] : [0, 0, 0];
    pos[name] = [p[0] + o[0], p[1] + o[1], p[2] + o[2]];
  }
  return pos;
}

const add = (p, d) => [p[0] + d[0], p[1] + d[1], p[2] + d[2]];

// Muzzle profile (head-relative): the snout is a tapered capsule from z 0.08 to 0.215 ahead of the
// head joint; these give its centre height and radius at a given z, for teeth and wrinkles.
const MUZ = { z0: 0.08, z1: 0.198, y0: 0.004, y1: -0.018, r0: 0.046, r1: 0.029 };
function muzzleAt(dz) {
  const t = Math.max(0, Math.min(1, (dz - MUZ.z0) / (MUZ.z1 - MUZ.z0)));
  return { y: MUZ.y0 + (MUZ.y1 - MUZ.y0) * t, r: MUZ.r0 + (MUZ.r1 - MUZ.r0) * t };
}
// Mouth line height (head-relative) and the eye sockets (head-relative centre, radius).
const LIP_Y = -0.036;
const SOCKET = { x: 0.04, y: 0.024, z: 0.086, r: 0.021 };

// ---- the sculpt -------------------------------------------------------------------------------
function sculpt(J) {
  const parts = [];
  // Every part keeps a bounding sphere so the field can skip parts that can't touch a point.
  const E = (bone, c, r, k = 0.04) => parts.push({ bone, f: ellipsoid(c, r), k, c, R: Math.max(...r) });
  const C = (bone, a, b, ra, rb, k = 0.03) => parts.push({ bone, f: capsule(a, b, ra, rb), k,
    c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], R: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2 + Math.max(ra, rb) });
  const H = J.head, Jw = J.jaw;
  // Torso: bony pelvis and haunches, a pinched starved waist, a deep keel of a ribcage.
  E('hips', add(J.hips, [0, -0.01, -0.02]), [0.1, 0.095, 0.13]);
  E('spine', add(J.spine, [0, -0.035, 0]), [0.072, 0.07, 0.14], 0.05);          // gaunt waist
  E('spine', add(J.spine, [0, 0.025, -0.02]), [0.045, 0.05, 0.16], 0.04);       // hunched spine
  E('chest', add(J.chest, [0, -0.06, 0.02]), [0.112, 0.145, 0.15], 0.05);       // deep keel chest
  E('chest', add(J.chest, [0, 0.03, 0.06]), [0.1, 0.065, 0.1], 0.04);           // withers
  for (const s of [-1, 1]) {
    E('chest', add(J.chest, [s * 0.072, 0.055, 0.04]), [0.03, 0.045, 0.065], 0.025);   // shoulder blades
    E('hips', add(J.hips, [s * 0.07, 0.06, 0.04]), [0.028, 0.028, 0.04], 0.02);        // hip bones
    // Ribs: arcs over the flanks, pressing through the hide (starved).
    for (let k = 0; k < 6; k++) {
      const dz = -0.1 + k * 0.038;
      const top = add(J.chest, [s * 0.075, 0.02, dz]), mid = add(J.chest, [s * 0.108, -0.07, dz + 0.012]), low = add(J.chest, [s * 0.062, -0.17, dz + 0.04]);
      C('chest', top, mid, 0.011, 0.012, 0.018);
      C('chest', mid, low, 0.012, 0.009, 0.018);
    }
  }
  // Neck thrust forward and low, with a dewlap of loose throat skin.
  C('neck', add(J.neck, [0, -0.04, -0.05]), add(H, [0, -0.02, -0.02]), 0.068, 0.05, 0.04);
  E('neck', add(J.neck, [0, -0.085, 0.03]), [0.03, 0.035, 0.06], 0.03);
  // Skull: domed cranium and occiput, cheekbones, the scowling V brow.
  E('head', add(H, [0, 0.022, 0.0]), [0.06, 0.056, 0.074], 0.03);
  E('head', add(H, [0, 0.03, -0.055]), [0.048, 0.045, 0.04], 0.03);
  for (const s of [-1, 1]) {
    E('head', add(H, [s * 0.048, -0.004, 0.05]), [0.026, 0.024, 0.04], 0.02);          // cheekbones
    C('head', add(H, [s * 0.066, 0.058, 0.058]), add(H, [s * 0.012, 0.04, 0.094]), 0.017, 0.014, 0.016);   // brow, angled down to the centre
  }
  // Muzzle, snarl wrinkles across its bridge, and the nose pad.
  C('head', add(H, [0, MUZ.y0, MUZ.z0]), add(H, [0, MUZ.y1, MUZ.z1]), MUZ.r0, MUZ.r1, 0.025);
  for (const dz of [0.118, 0.138, 0.158]) {
    const m = muzzleAt(dz), w = m.r * 0.8;
    C('head', add(H, [-w, m.y + m.r * 0.82, dz]), add(H, [w, m.y + m.r * 0.82, dz + 0.004]), 0.0055, 0.0055, 0.008);
  }
  E('head', add(H, [0, -0.008, 0.214]), [0.02, 0.015, 0.014], 0.014);
  // Jaw: a long lower jaw with a heavy chin.
  C('jaw', add(Jw, [0, -0.008, 0.0]), add(Jw, [0, -0.016, 0.14]), 0.032, 0.02, 0.02);
  E('jaw', add(Jw, [0, -0.026, 0.11]), [0.02, 0.014, 0.03], 0.015);
  // Bat ears: thick swept-back leaves (hollowed below).
  for (const s of [-1, 1]) {
    C('head', add(H, [s * 0.045, 0.06, -0.02]), add(H, [s * 0.098, 0.15, -0.075]), 0.036, 0.008, 0.015);
    C('head', add(H, [s * 0.06, 0.07, -0.035]), add(H, [s * 0.1, 0.12, -0.1]), 0.026, 0.006, 0.012);   // a lobe flaring back
  }
  // Tail: a thin whip.
  C('tail1', J.tail1, J.tail2, 0.04, 0.028, 0.03);
  C('tail2', J.tail2, J.tail3, 0.028, 0.016, 0.02);
  C('tail3', J.tail3, add(J.tail3, [0, -0.04, -0.22]), 0.016, 0.004, 0.015);
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? -1 : 1;
    // Front legs: wiry, a muscled forearm, knobbed elbow and wrist, three long clawed fingers.
    C(`upperArm${side}`, add(J[`upperArm${side}`], [0, 0.04, 0]), J[`forearm${side}`], 0.052, 0.03, 0.04);
    E(`forearm${side}`, add(J[`forearm${side}`], [0, 0.0, -0.022]), [0.022, 0.024, 0.022], 0.015);   // elbow
    C(`forearm${side}`, J[`forearm${side}`], add(J[`hand${side}`], [0, 0.03, -0.01]), 0.03, 0.017, 0.015);
    E(`forearm${side}`, add(J[`forearm${side}`], [0, -0.05, 0.008]), [0.024, 0.04, 0.026], 0.02);    // forearm muscle
    E(`hand${side}`, add(J[`hand${side}`], [0, -0.012, 0.004]), [0.021, 0.02, 0.022], 0.012);        // wrist knob
    for (let f = -1; f <= 1; f++) C(`hand${side}`, add(J[`hand${side}`], [f * 0.011, -0.03, 0.02]), add(J[`hand${side}`], [f * 0.022 + s * 0.004, -0.05, 0.075 - Math.abs(f) * 0.012]), 0.011, 0.007, 0.01);
    // Hind legs: a muscled haunch and hamstring, long bare digitigrade shins, a bony hock.
    E(`thigh${side}`, add(J[`thigh${side}`], [0, -0.055, 0.025]), [0.054, 0.098, 0.078], 0.04);
    E(`thigh${side}`, add(J[`thigh${side}`], [0, -0.09, -0.035]), [0.042, 0.07, 0.05], 0.035);       // hamstring
    C(`shin${side}`, J[`shin${side}`], J[`ankle${side}`], 0.03, 0.018, 0.02);
    E(`ankle${side}`, add(J[`ankle${side}`], [0, 0.008, -0.014]), [0.018, 0.022, 0.02], 0.012);      // hock
    C(`ankle${side}`, J[`ankle${side}`], J[`foot${side}`], 0.017, 0.015, 0.014);
    for (let f = -1; f <= 1; f++) C(`foot${side}`, add(J[`foot${side}`], [f * 0.012, 0.0, 0.0]), add(J[`foot${side}`], [f * 0.024, -0.012, 0.07 - Math.abs(f) * 0.014]), 0.013, 0.008, 0.01);
  }
  // Knuckled spine: a row of vertebra knobs along the top line, nape to tail root.
  const union = fieldOf(parts, []);
  for (let z = J.hips[2] - 0.12; z < J.neck[2] + 0.02; z += 0.04) {
    let y = 0.75;
    while (y > 0.3 && union(0, y, z) > 0) y -= 0.004;
    if (y > 0.3) E(z > J.chest[2] + 0.02 ? 'neck' : z > J.spine[2] + 0.1 ? 'chest' : z > J.hips[2] + 0.1 ? 'spine' : 'hips', [0, y + 0.002, z], [0.016, 0.013, 0.014], 0.012);
  }
  // Carved: eye sockets, nostrils, the lip line (so the jaw opens), hollows inside the ears.
  const carve = [];
  const sph = (c, r) => (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;
  for (const s of [-1, 1]) {
    carve.push([sph(add(H, [s * SOCKET.x, SOCKET.y, SOCKET.z]), SOCKET.r), 0.008]);
    carve.push([sph(add(H, [s * 0.009, -0.01, 0.228]), 0.005), 0.003]);
    carve.push([capsule(add(H, [s * 0.064, 0.072, -0.012]), add(H, [s * 0.112, 0.148, -0.066]), 0.02, 0.004), 0.006]);
  }
  carve.push([roundBox(add(H, [0, LIP_Y, 0.145]), [0.052, 0.0045, 0.075], 0.003), 0.006]);
  return { parts, carve, sdf: fieldOf(parts, carve) };
}

/** The blended field: smooth union of the parts (skipping ones out of reach), minus the carves. */
function fieldOf(parts, carve) {
  return (x, y, z) => {
    let d = Infinity;
    for (const p of parts) {
      if (d !== Infinity && Math.hypot(x - p.c[0], y - p.c[1], z - p.c[2]) - p.R - p.k > d) continue;
      const v = p.f(x, y, z);
      if (d === Infinity) d = v;
      else { const h = Math.max(p.k - Math.abs(d - v), 0) / p.k; d = Math.min(d, v) - h * h * p.k * 0.25; }
    }
    for (const [f, k] of carve) {
      const b = f(x, y, z);
      const h = Math.max(k - Math.abs(-d - b), 0) / k;
      d = -(Math.min(-d, b) - h * h * k * 0.25);
    }
    return d;
  };
}

// ---- skinning ---------------------------------------------------------------------------------
// Each surface point follows the bones of the shapes it lies on, weighted by how close it is to
// each (1 / distance^4, top 4). Where two shapes blend (a knee, the neck), the point is shared.
function skin(geo, parts, names) {
  const pos = geo.attributes.position, n = pos.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const acc = new Float32Array(names.length);
  const idx = parts.map((p) => names.indexOf(p.bone));
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    acc.fill(0);
    parts.forEach((p, k) => {
      if (Math.hypot(x - p.c[0], y - p.c[1], z - p.c[2]) - p.R > 0.12) return;
      const d = Math.max(0, p.f(x, y, z)) + 0.006;
      acc[idx[k]] += 1 / (d * d * d * d);
    });
    const top = [...acc.keys()].filter((j) => acc[j] > 0).sort((a, b) => acc[b] - acc[a]).slice(0, 4);
    let tot = 0; for (const j of top) tot += acc[j];
    top.forEach((j, k) => { si[i * 4 + k] = j; sw[i * 4 + k] = acc[j] / tot; });
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
}

// ---- baked shading ------------------------------------------------------------------------------
// Vertex colours multiply the pixel textures: ambient occlusion sampled from the sculpt along each
// facet's normal (creases, sockets, the mouth line and the armpits go dark), countershading (dark
// back, paler flanks), and darker extremities (muzzle tip, hands, feet).
function shade(geo, sdf, J) {
  const pos = geo.attributes.position, n = pos.count;
  const col = new Float32Array(n * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nm = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (let t = 0; t < n; t += 3) {
    a.fromBufferAttribute(pos, t); b.fromBufferAttribute(pos, t + 1); c.fromBufferAttribute(pos, t + 2);
    nm.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)).normalize();
    for (let k = 0; k < 3; k++) {
      const p = [a, b, c][k];
      let occ = 0;
      for (const [h, w] of [[0.012, 0.5], [0.026, 0.3], [0.05, 0.2]]) {
        const d = sdf(p.x + nm.x * h, p.y + nm.y * h, p.z + nm.z * h);
        occ += Math.max(0, (h - d) / h) * w;
      }
      const ao = Math.max(0.3, 1 - occ * 1.15);
      const dorsal = 1 - 0.22 * Math.max(0, nm.y) * (p.y > 0.38 ? 1 : 0);
      const extremity = p.z > J.head[2] + 0.2 && p.y > J.head[1] - 0.03 ? 0.42 : p.y < 0.1 || p.z > J.head[2] + 0.16 ? 0.78 : 1;   // wet black nose
      const v = ao * dorsal * extremity;
      col.set([v, v * (0.98 + 0.02 * ao), v * (0.95 + 0.05 * ao)], (t + k) * 3);
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

let GEO = null;   // the sculpt is the same for every Chupacabra: mesh it once
function buildGeometry() {
  if (GEO) return GEO;
  const J = jointPositions();
  const { parts, sdf } = sculpt(J);
  const raw = surfaceNets(sdf, [-0.22, -0.03, -1.12], [0.22, 0.8, 0.72], CELL, { smooth: 2 });
  // Materials: 0 hide, 1 belly, 2 head, 3 gums (along the lip line), 4 ear membrane.
  const H = J.head;
  const geo = facetUV(raw, 3, (c, nm) => {
    const hx = c.x - H[0], hy = c.y - H[1], hz = c.z - H[2];
    if (hz > 0.06 && Math.abs(hy - LIP_Y) < 0.011 && Math.abs(hx) < 0.05) return 3;
    if (hy > 0.06 && hz < 0.0 && Math.abs(hx) > 0.05 && nm.x * Math.sign(hx) > 0.2 && nm.y < 0.6) return 4;
    if (hz > -0.07 && c.y > 0.47) return 2;
    return nm.y < -0.45 && c.y > 0.25 && c.z > -0.4 ? 1 : 0;
  });
  shade(geo, sdf, J);
  skin(geo, parts, RIG.map(([name]) => name));
  GEO = { geo, J, sdf };
  return GEO;
}

// ---- procedural animation ---------------------------------------------------------------------
/**
 * animate(dt, speed m/s, state) with state 'stalk' | 'windup' | 'charge' | 'retreat' | 'feed' |
 * 'idle'. Gait: a creeping walk below ~1 m/s, a trot, and a bounding run above ~6 m/s. Diagonal
 * legs move together (trot); in the run the hind pair drives together and the back flexes.
 */
function createAnimator(root, body, bones) {
  const rest = Object.fromEntries(Object.entries(bones).map(([k, b]) => [k, b.quaternion.clone()]));
  const restY = body.position.y;
  let phase = 0, t = 0, blendMove = 0, crouch = 0, sniff = 0, sniffT = 2;
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const rot = (name, x = 0, y = 0, z = 0) => { e.set(x, y, z); bones[name].quaternion.copy(rest[name]).multiply(q.setFromEuler(e)); };
  const s = { clip: 'idle' };
  s.animate = (dt, speed = 0, state = 'idle') => {
    t += dt;
    const run = state === 'charge' || speed > 6;
    const moving = speed > 0.15;
    s.clip = state === 'windup' ? 'crouch' : run && moving ? 'run' : moving ? 'walk' : 'idle';
    blendMove += ((moving ? 1 : 0) - blendMove) * Math.min(1, dt * 8);
    crouch += ((state === 'windup' ? 1 : state === 'stalk' && moving ? 0.35 : 0) - crouch) * Math.min(1, dt * (state === 'windup' ? 10 : 4));
    // Stride: ~0.5 m per cycle walking, 1.1 m running.
    const stride = run ? 1.1 : 0.5;
    phase += (speed * dt) / stride * Math.PI * 2;
    const A = blendMove * (run ? 0.85 : 0.5);
    const sp = (k) => Math.sin(phase + k), cp = (k) => Math.cos(phase + k);
    // Trot: FL with HR, FR with HL. Run (bound): both hinds together, both fronts together.
    const off = run ? { upperArmL: 0, upperArmR: 0.4, thighL: Math.PI, thighR: Math.PI + 0.4 } : { upperArmL: 0, upperArmR: Math.PI, thighL: Math.PI, thighR: 0 };
    for (const side of ['L', 'R']) {
      const fa = off[`upperArm${side}`], ha = off[`thigh${side}`];
      rot(`upperArm${side}`, -sp(fa) * A * 0.9 + crouch * 0.5);
      rot(`forearm${side}`, Math.max(0, cp(fa)) * A * 1.2 - crouch * 0.9);
      rot(`hand${side}`, -Math.max(0, cp(fa)) * A * 0.8 + crouch * 0.4);
      rot(`thigh${side}`, sp(ha) * A * 0.8 - crouch * 0.6);
      rot(`shin${side}`, -Math.max(0, cp(ha)) * A * 0.7 + crouch * 0.9);
      rot(`ankle${side}`, Math.max(0, cp(ha)) * A * 0.9 - crouch * 0.6);
      rot(`foot${side}`, -sp(ha) * A * 0.3);
    }
    // Breathing, sniffing the air, a twitching tail.
    const breath = Math.sin(t * (state === 'windup' ? 9 : 2.4)) * 0.03;
    sniffT -= dt;
    if (sniffT <= 0) { sniff = (Math.random() - 0.5) * 1.1; sniffT = 1.2 + Math.random() * 2.5; }
    const idle = 1 - blendMove;
    const flex = run ? Math.sin(phase * 2) * 0.12 * blendMove : 0;
    rot('spine', breath + flex - crouch * 0.12);
    rot('chest', -breath * 0.6 - flex + crouch * 0.1, 0, 0);
    rot('neck', -0.15 * idle + Math.sin(t * 7) * 0.04 * idle + crouch * 0.35 - (run ? 0.25 : 0) * blendMove, sniff * 0.6 * idle);
    rot('head', Math.sin(t * 13) * 0.03 * idle, sniff * 0.4 * idle, Math.sin(t * 0.9) * 0.08 * idle);
    rot('jaw', state === 'windup' ? 0.45 : state === 'charge' ? 0.6 : 0.03 + Math.max(0, Math.sin(t * 0.7)) * 0.06);
    const whip = Math.sin(t * (moving ? 6 : 1.7)) * (moving ? 0.35 : 0.25);
    rot('tail1', 0.25 - crouch * 0.5, whip * 0.5);
    rot('tail2', 0.15, whip * 0.8);
    rot('tail3', 0.1, whip);
    body.position.y = restY - crouch * 0.12 + (run ? Math.abs(Math.sin(phase)) * 0.06 * blendMove : Math.abs(Math.sin(phase)) * 0.015 * blendMove);
  };
  return s;
}

// ---- build ------------------------------------------------------------------------------------
export function buildChupacabraModel() {
  const { geo, J, sdf } = buildGeometry();
  const root = new THREE.Group();
  root.name = 'cryptid-chupacabra';
  const body = new THREE.Group();
  body.name = 'chupacabra-body';
  root.add(body);
  const bones = {}, list = [];
  for (const [name, parent, o] of RIG) {
    const b = new THREE.Bone();
    b.name = name; b.position.set(...o);
    (parent ? bones[parent] : body).add(b);
    bones[name] = b; list.push(b);
  }
  const vc = { vertexColors: true };
  const hide = pixelMaterial(chupaHideTexture(0), { roughness: 0.62, ...vc });
  const belly = pixelMaterial(chupaHideTexture(1), { roughness: 0.75, ...vc });
  const head = pixelMaterial(chupaHeadTexture(), { roughness: 0.6, ...vc });
  const gum = pixelMaterial(chupaGumTexture(), { roughness: 0.35, ...vc });
  const ear = pixelMaterial(chupaEarTexture(), { roughness: 0.7, ...vc });
  const mesh = new THREE.SkinnedMesh(geo, [hide, belly, head, gum, ear]);
  mesh.name = 'chupacabra-skin';
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  body.add(mesh);
  body.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(list));

  // Head-local offsets: bones carry world bind positions, so subtract the joint.
  const at = (bone, p) => p.map((v, i) => v - J[bone][i]);
  const H = J.head;
  // Eyes, deep in their sockets: a wet black ball with a glowing amber-to-red iris and a black
  // slit pupil looking forward and a little out, plus a soft additive glow that carries at night.
  const eyeBall = new THREE.MeshStandardMaterial({ color: 0x0c0606, roughness: 0.15, metalness: 0.1 });
  const iris = new THREE.MeshBasicMaterial({ map: chupaEyeTexture() });
  const glowTex = pixelTexture('chupaGlow', 16, 16, (g) => {          // soft round glow, stepped alpha
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5) / 8, a = Math.max(0, 1 - d);
      g.fillStyle = `rgba(255,80,30,${(Math.round(a * a * 4) / 4).toFixed(2)})`; g.fillRect(x, y, 1, 1);
    }
  });
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xff5020, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  for (const sx of [-1, 1]) {
    const c = [sx * SOCKET.x, H[1] + SOCKET.y - 0.002, H[2] + SOCKET.z + 0.002];
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.0165, 10, 8), eyeBall);
    ball.position.set(...at('head', c));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.0125, 10), iris);
    disc.position.set(...at('head', [c[0] + sx * 0.004, c[1], c[2] + 0.0145]));
    disc.rotation.y = sx * 0.35;
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.045), glowMat);
    glow.position.set(...at('head', [c[0] + sx * 0.005, c[1], c[2] + 0.02]));
    bones.head.add(ball, disc, glow);
  }
  // Mouth: a dark wet interior behind the lip line and a tongue on the jaw, seen when it opens.
  const throat = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), new THREE.MeshStandardMaterial({ color: 0x2a0806, roughness: 0.3 }));
  throat.position.set(...at('head', [0, H[1] + LIP_Y - 0.004, H[2] + 0.13])); throat.scale.set(0.026, 0.013, 0.08);
  bones.head.add(throat);
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 5), new THREE.MeshStandardMaterial({ color: 0x7a2a2a, roughness: 0.3 }));
  tongue.position.set(...at('jaw', [0, J.jaw[1] + 0.004, J.jaw[2] + 0.08])); tongue.scale.set(0.017, 0.007, 0.06);
  bones.jaw.add(tongue);
  // Teeth: rows of yellowed needles along both jaws, long upper fangs that overlap the lower lip,
  // and lower fangs that hook up outside the muzzle.
  const toothTex = chupaSpineTexture();
  const tooth = new THREE.MeshStandardMaterial({ color: 0xe0d4b0, roughness: 0.35, flatShading: true });
  const fangMat = pixelMaterial(toothTex, { roughness: 0.4, flatShading: true });
  const needle = (bone, p, len, r, down, lean = 0) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, len, 4), len > 0.035 ? fangMat : tooth);
    m.position.set(...at(bone, p)); m.rotation.set(down ? Math.PI - 0.15 : 0.15, 0, lean);
    if (len > 0.035) m.scale.y = 1;
    bones[bone].add(m);
  };
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 7; k++) {
      const dz = 0.098 + k * 0.0145, m = muzzleAt(dz);
      const x = sx * (m.r * 0.72), y = H[1] + LIP_Y + 0.002;
      const fang = k === 5;
      const len = fang ? 0.05 : 0.014 + (k % 2) * 0.006;
      needle('head', [x, y - len / 2 + 0.004, H[2] + dz], len, fang ? 0.0065 : 0.0032, true, sx * 0.08);
      // Lower row rises from the jaw.
      const jz = J.jaw[2] + 0.04 + k * 0.0145, jr = 0.028 - k * 0.0016;
      const llen = k === 6 ? 0.03 : 0.011 + (k % 2) * 0.004;
      needle('jaw', [sx * jr * 0.68, J.jaw[1] + 0.006 + llen / 2 - 0.003, jz], llen, k === 6 ? 0.005 : 0.0028, false, -sx * 0.1);
    }
  }
  // Quills: a ridge of long, swept-back spines from the nape down the hunched back to the tail,
  // longest over the shoulders, with smaller rows beside them; the tips are dried-blood dark.
  const spineMat = pixelMaterial(chupaSpineTexture(), { roughness: 0.5, flatShading: true });
  const quill = (len) => {
    const g = new THREE.ConeGeometry(len * 0.11, len, 5, 4);
    g.translate(0, len / 2, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) / len; p.setZ(i, p.getZ(i) - t * t * len * 0.35); }   // curve back
    g.computeVertexNormals();
    return g;
  };
  const ridge = [['neck', 0.07, 0.05], ['neck', 0.02, 0.075], ['neck', -0.03, 0.1], ['chest', 0.12, 0.12], ['chest', 0.07, 0.15], ['chest', 0.02, 0.17],
    ['chest', -0.035, 0.16], ['spine', 0.12, 0.15], ['spine', 0.06, 0.14], ['spine', 0.0, 0.13], ['spine', -0.06, 0.12], ['hips', 0.08, 0.11],
    ['hips', 0.02, 0.095], ['hips', -0.04, 0.08], ['hips', -0.1, 0.065], ['tail1', -0.06, 0.05], ['tail1', -0.13, 0.04], ['tail2', -0.08, 0.03], ['tail2', -0.15, 0.022]];
  for (const [bone, dz, len] of ridge) {
    const c = J[bone];
    let y = c[1] + 0.3;
    while (y > c[1] - 0.2 && sdf(0, y, c[2] + dz) > 0) y -= 0.004;
    const q = new THREE.Mesh(quill(len), spineMat);
    q.position.set(0, y - c[1] - 0.006, dz);
    q.rotation.x = -0.5;
    bones[bone].add(q);
    if (len > 0.09) for (const sx of [-1, 1]) {            // side rows over the shoulders and back
      let ys = y;
      while (ys > c[1] - 0.2 && sdf(sx * 0.03, ys, c[2] + dz - 0.015) > 0) ys -= 0.004;
      const s2 = new THREE.Mesh(quill(len * 0.55), spineMat);
      s2.position.set(sx * 0.03, ys - c[1] - 0.004, dz - 0.015);
      s2.rotation.set(-0.6, 0, -sx * 0.55);
      bones[bone].add(s2);
    }
  }
  // Claws: hooked, blood-tipped, one at the end of every finger and toe.
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? -1 : 1;
    for (const bone of [`hand${side}`, `foot${side}`]) {
      for (let f = -1; f <= 1; f++) {
        const tip = bone.startsWith('hand')
          ? add(J[bone], [f * 0.022 + s * 0.004, -0.05, 0.075 - Math.abs(f) * 0.012])
          : add(J[bone], [f * 0.024, -0.012, 0.07 - Math.abs(f) * 0.014]);
        const c = new THREE.Mesh(quill(0.034), spineMat);
        c.position.set(...at(bone, add(tip, [0, 0.0, 0.004])));
        c.rotation.set(Math.PI / 2 + 0.35, 0, 0);
        bones[bone].add(c);
      }
    }
  }
  // Invisible proxy for the AI debug tint, like Bigfoot.
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial({ visible: false }));
  root.add(proxy);
  root.userData.body = proxy;
  const anim = createAnimator(root, body, bones);
  root.userData.animate = anim.animate;
  Object.defineProperty(root.userData, 'clip', { get: () => anim.clip });
  root.userData.bones = bones;
  return root;
}
