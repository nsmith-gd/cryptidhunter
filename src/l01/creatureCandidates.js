import * as THREE from 'three';
import { furTexture, skinTexture } from '../art/pixelTex.js';
import { buildTunnelMonsterKnuckler } from './tunnelMonsterModel.js';

// Tunnel creature design candidates (#172): three greybox directions for the Cabbagetown Tunnel
// Monster (GDD 1.5 L01, 5.4: shelters in side chambers, avoids light, brief curiosity, retreats;
// evidence is fur, tracks and glimpses). Same style as the proxy: flat-shaded low-poly primitives with
// the shared fur pixel texture (bare parts in the skin texture). Each stands about 1.2 m at the head in
// its idle pose, so the photo test's head point (the profile's 1.25 m column) lands on the head.
//
// Each direction's DIAGNOSTIC FEATURES are geometry, not paint, so a photo can actually catch them,
// and each is listed in userData.features ({ name, parts }) for the gym's visibility readout.
//
//   A  The Knuckler   a hunched sewer primate: pale bare face under a heavy brow, long-fingered hands
//                     it walks on, a ridge of coarse mane down the back
//   B  The Gnawer     a giant rat that rears up to look at you: long orange incisors, a naked ringed
//                     tail, round bare ears
//   C  The Delver     a mole-thing grown huge in the dark: spade claws for digging, a star of pink
//                     feeler tendrils round its nose, small eyes deep in its fur
//   All three have red glowing eyes (the director's call on #174: classic for this monster).
//
// Interface (the same as the L01 model, so the tunnel can swap it in):
//   userData.body / userData.head    the main body and head (state tint, head tilt)
//   userData.animate(dt, speed, state)   idle while still, the flee pose when moving fast
//   userData.setPose('idle' | 'flee' | 'warn' | 'charge' | 'swipe' | 'duck')   for turnarounds and the gym
//     #201 body language: warn = reared tall, head low, arms spread, eyes flared (the hiss before a
//     charge); charge = low and fast; swipe = one arm sweeping across; duck = dropped low, turning away.
//     A candidate without its own pose falls back (warn -> idle, the rest -> flee); the eye flare is shared.
//   userData.features                 [{ name, parts: [Object3D] }]
//   userData.tris                     triangle count
// Forward is -Z (the tunnel faces the model with rotation.y = atan2(-dx, -dz)).

const TAU = Math.PI * 2;

function materials() {
  const fur = new THREE.MeshStandardMaterial({ map: furTexture(1), color: 0x4a3f36, roughness: 1, flatShading: true });
  const darkFur = new THREE.MeshStandardMaterial({ map: furTexture(1), color: 0x2e2722, roughness: 1, flatShading: true });
  const skin = new THREE.MeshStandardMaterial({ map: skinTexture(), color: 0xb8a294, roughness: 0.85, flatShading: true });
  const pink = new THREE.MeshStandardMaterial({ map: skinTexture(), color: 0xd89a8e, roughness: 0.7, flatShading: true });
  const tooth = new THREE.MeshStandardMaterial({ color: 0xd8902a, roughness: 0.45, flatShading: true });
  const claw = new THREE.MeshStandardMaterial({ color: 0x2a221c, roughness: 0.4, flatShading: true });
  // Red glowing eyes (director, on #174: "red glowing eyes is classic for this monster").
  const eye = new THREE.MeshBasicMaterial({ color: 0xff2a12, fog: false });
  const socket = new THREE.MeshStandardMaterial({ color: 0x0c0806, roughness: 1, flatShading: true });
  return { fur, darkFur, skin, pink, tooth, claw, eye, socket };
}

// Tiny scene-graph helpers.
function mesh(geo, mat, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], name = '' } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...p); m.rotation.set(...r); m.scale.set(...s); m.name = name;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function joint(parent, p = [0, 0, 0], name = '') { const g = new THREE.Group(); g.position.set(...p); g.name = name; parent.add(g); return g; }
const sph = (r, w = 7, h = 5) => new THREE.SphereGeometry(r, w, h);
const cyl = (r0, r1, len, seg = 6) => { const g = new THREE.CylinderGeometry(r1, r0, len, seg); g.translate(0, -len / 2, 0); return g; };   // hangs down from its joint
const cone = (r, len, seg = 5) => { const g = new THREE.ConeGeometry(r, len, seg); g.translate(0, len / 2, 0); return g; };
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

// A soft round red glow in front of an eye (additive, unfogged, stepped alpha) so the eyes carry in the dark.
let GLOW_TEX = null;
function glowTexture() {
  if (GLOW_TEX || typeof document === 'undefined') return GLOW_TEX;
  const c = Object.assign(document.createElement('canvas'), { width: 16, height: 16 }), g = c.getContext('2d');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const a = Math.max(0, 1 - Math.hypot(x - 7.5, y - 7.5) / 8);
    g.fillStyle = `rgba(255,60,30,${(Math.round(a * a * 4) / 4).toFixed(2)})`; g.fillRect(x, y, 1, 1);
  }
  GLOW_TEX = new THREE.CanvasTexture(c); GLOW_TEX.magFilter = THREE.NearestFilter;
  return GLOW_TEX;
}
function eyeGlow(parent, p, size) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xff4020, transparent: true, opacity: 1,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  m.position.set(p[0], p[1], p[2] - 0.01); m.castShadow = false; m.name = '';
  parent.add(m);
  return m;
}

function countTris(root) {
  let n = 0;
  root.traverse((o) => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return Math.round(n);
}

/** Shared finishing: poses (rotation targets per joint), animate(), features, tris. */
function finish(g, { name, label, body, head, poses, features, bob = 0.06, motion = null }) {
  g.name = `creature-candidate-${name}`;
  const joints = {};
  g.traverse((o) => { if (o !== g && o.name && !o.isMesh) joints[o.name] = o; });   // never the root: it is placed by whoever owns it
  const rest = new Map();
  for (const j of Object.values(joints)) rest.set(j, { p: j.position.clone(), r: j.rotation.clone() });
  // #201 The eyes, for the flare: the eyeshine halos (additive) and the eyes themselves.
  const glows = [], eyeParts = features.find((f) => /eye/.test(f.name))?.parts ?? [];
  g.traverse((o) => { if (o.isMesh && o.material?.blending === THREE.AdditiveBlending) glows.push(o); });
  const glowRest = new Map(glows.map((o) => [o, { s: o.scale.clone(), a: o.material.opacity }]));
  const eyeRest = new Map(eyeParts.map((o) => [o, o.scale.clone()]));
  const FALLBACK = { warn: 'idle', charge: 'flee', swipe: 'flee', duck: 'flee' };
  const FLARE = { warn: 1, swipe: 0.9, charge: 0.6 };
  // The eyes light their own face in the flare (always present, dark unless flaring, so no shader rebuilds):
  // with no torch on it, the reared-up head, shoulders and spread arms still show round the glare.
  const headJ = g.getObjectByName('head');
  const eyeLight = glows.length && headJ ? new THREE.PointLight(glows[0].material.color.getHex(), 0, 2.6, 2) : null;
  if (eyeLight) { eyeLight.position.set(0, -0.05, -0.45); eyeLight.name = 'eye-flare-light'; headJ.add(eyeLight); }
  const flare = (k) => {   // 0 normal .. 1 blazing: the halos tighten into a hot glare, the eyes widen a little
    for (const [o, r] of glowRest) { o.scale.copy(r.s).multiplyScalar(1 + 0.6 * k); o.material.opacity = Math.min(0.55, r.a + (0.55 - r.a) * k); }
    for (const [o, r] of eyeRest) o.scale.copy(r).multiplyScalar(1 + 0.2 * k);
    if (eyeLight) eyeLight.intensity = 1.3 * k;
  };
  let pose = 'idle', t = 0, inPose = 0;
  // #302 Its real ground speed: how far the root actually moved this frame (the AI places it), smoothed. While
  // something is moving it (the game, the tunnel gym) the gait uses that; a still model (the turntable gym's
  // preview) uses the speed it was given, as a treadmill.
  let lastX = null, lastZ = null, measured = 0, movedAt = -1e9;
  const apply = (which, k = 1) => {
    for (const [j, r0] of rest) { j.position.copy(r0.p); j.rotation.copy(r0.r); }
    const P = poses[which] ?? poses[FALLBACK[which]] ?? {};
    for (const [jn, v] of Object.entries(P)) {
      const j = joints[jn]; if (!j) continue;
      if (v.r) j.rotation.set(j.rotation.x + v.r[0] * k, j.rotation.y + v.r[1] * k, j.rotation.z + v.r[2] * k);
      if (v.p) j.position.set(j.position.x + v.p[0] * k, j.position.y + v.p[1] * k, j.position.z + v.p[2] * k);
    }
    flare(FLARE[which] ?? 0);
  };
  const offset = (which, jn, axis) => (poses[which] ?? poses[FALLBACK[which]] ?? {})[jn]?.[axis];
  g.userData = {
    ...g.userData, candidate: name, label, body, head, features, poses,   // #245 poses exposed for the gym (tuning)
    setPose(which) { if (which !== pose) inPose = 0; pose = which; apply(which); },
    get pose() { return pose; },
    animate(dt, speed = 0, state = 'idle') {
      t += dt; inPose += dt;
      if (dt > 0) {
        const p = g.position;
        if (lastX != null) {
          const d = Math.hypot(p.x - lastX, p.z - lastZ);
          if (d < 1.5) { measured += (d / dt - measured) * Math.min(1, dt * 12); if (d > 1e-4) movedAt = t; }   // a jump over 1.5 m in a frame is a teleport, not a stride
        }
        lastX = p.x; lastZ = p.z;
        if (t - movedAt < 0.4) speed = measured;
        g.userData.groundSpeed = speed;
      }
      const fleeing = speed > 2 || state === 'flee' || state === 'withdraw' || state === 'startled';
      const want = state === 'warn' ? 'warn' : state === 'charge' || state === 'lunge' ? 'charge' : state === 'swipe' ? 'swipe' : state === 'duck' ? 'duck' : fleeing ? 'flee' : 'idle';
      if (want !== pose) g.userData.setPose(want);
      const root = joints.hips, rp = (w) => offset(w, 'hips', 'p')?.[1] ?? 0;
      // #237 the Knuckler's own cycles (skulk, charge, warn) and face: the base pose is laid down fresh each
      // frame, then the cycle and the expression are added on top (tunnelMonsterMotion.js).
      const cycle = motion?.cycleFor(state, speed);
      if (cycle) {
        apply(cycle === 'gait' ? motion.gaitBase?.(state, speed) ?? pose : pose);   // #302 the gait is laid over its base pose
        if (pose === 'warn') flare(0.8 + 0.2 * Math.sin(t * 20));
        motion.step(dt, state, speed, joints, rest);
        return;
      }
      if (pose === 'warn') {
        // Reared up and hissing: a fast shiver through the chest and head, the eyes pulsing hot.
        if (joints.chest) joints.chest.rotation.z = rest.get(joints.chest).r.z + Math.sin(t * 38) * 0.025;
        if (root) root.position.y = rest.get(root).p.y + rp('warn') + Math.min(1, inPose / 0.25) * 0.02;
        flare(0.8 + 0.2 * Math.sin(t * 20));
      } else if (pose === 'charge' || pose === 'flee' || pose === 'duck') {
        if (root) root.position.y = rest.get(root).p.y + rp(pose) + Math.abs(Math.sin(t * (pose === 'charge' ? 18 : 14))) * bob;
      } else if (pose === 'swipe') {
        // One arm sweeps across in front of it: out to the side, then across the body, in about 0.4 s.
        const sh = joints.shoulder1, r0 = sh && rest.get(sh).r, o = offset('swipe', 'shoulder1', 'r') ?? [0, 0, 0];
        const k = Math.min(1, inPose / 0.4), e = k * k * (3 - 2 * k);
        if (sh) sh.rotation.set(r0.x + o[0], r0.y + o[1] + 2.7 * e, r0.z + o[2] - 0.85 * e);   // raised out to the side -> raking level across the front
        if (joints.chest) joints.chest.rotation.y = rest.get(joints.chest).r.y + (offset('swipe', 'chest', 'r')?.[1] ?? 0) - 0.6 * e;
      } else {
        if (root) root.position.y = rest.get(root).p.y + rp('idle') + Math.sin(t * 2.1) * 0.012;
        if (joints.head && (state === 'linger' || state === 'watching' || state === 'idle')) joints.head.rotation.z = rest.get(joints.head).r.z + (poses.idle?.head?.r?.[2] ?? 0) + Math.sin(t * 2.2) * 0.18;
      }
      motion?.step(dt, state, speed, joints, rest);   // #237 the face (and the blink) in every other state
    },
    /** #237 the creature's motion controller (expressions), when it has one. */
    motion,
  };
  g.userData.setPose('idle');
  g.userData.tris = countTris(g);
  return g;
}

// ---- A · The Knuckler ---------------------------------------------------------------------------
// #190 art round 1: A is now drawn after the director's Toronto Tunnel references (tunnelMonsterModel.js).
// The #172 greybox stays below as buildKnucklerGreybox (?creature=a0 in the gym) for before/after.
function buildKnuckler() {
  const k = buildTunnelMonsterKnuckler();
  return finish(k.group, { name: 'a', label: 'A · The Knuckler (round 1)', body: k.body, head: k.head, features: k.features, poses: k.poses, motion: k.motion });
}
function buildKnucklerGreybox() {
  const M = materials();
  const g = new THREE.Group();
  const hips = joint(g, [0, 0.62, 0.12], 'hips');
  const pelvis = mesh(sph(0.27, 8, 6), M.fur, { s: [1.05, 0.9, 1] }); hips.add(pelvis);
  const chest = joint(hips, [0, 0.12, -0.12], 'chest');
  chest.rotation.x = -0.55;                                   // hunched far forward
  const torso = mesh(sph(0.36, 9, 7), M.fur, { p: [0, 0.3, 0], s: [1.15, 1.05, 0.95] }); chest.add(torso);
  // Mane: a ridge of coarse fur spikes down the spine (silhouette diagnostic).
  const mane = [];
  for (let i = 0; i < 7; i++) {
    const c = mesh(cone(0.07 - i * 0.004, 0.2 - i * 0.012, 4), M.darkFur, { p: [0, 0.62 - i * 0.09, 0.22 + Math.sin(i * 0.5) * 0.05], r: [0.9, 0, 0] });
    chest.add(c); mane.push(c);
  }
  const neck = joint(chest, [0, 0.55, -0.12], 'neck');
  const head = joint(neck, [0, 0.06, -0.12], 'head');
  head.rotation.x = 0.55;                                     // face level, looking at you
  const skull = mesh(sph(0.19, 8, 6), M.fur, { p: [0, 0.04, 0.04], s: [1, 0.95, 1.05] }); head.add(skull);
  // Pale bare face: a flat oval mask with a heavy brow, a flat nose and sunken eyes (diagnostic).
  const face = mesh(sph(0.15, 8, 6), M.skin, { p: [0, -0.01, -0.12], s: [1, 1.15, 0.45] }); head.add(face);
  const brow = mesh(box(0.27, 0.05, 0.08), M.skin, { p: [0, 0.07, -0.17], r: [-0.25, 0, 0] }); head.add(brow);
  const nose = mesh(box(0.06, 0.05, 0.05), M.skin, { p: [0, -0.02, -0.19] }); head.add(nose);
  const mouth = mesh(box(0.1, 0.012, 0.02), M.socket, { p: [0, -0.09, -0.18] }); head.add(mouth);
  const eyes = [];
  for (const s of [-1, 1]) {
    const so = mesh(sph(0.032, 6, 4), M.socket, { p: [s * 0.058, 0.025, -0.175], s: [1.2, 0.8, 0.6] }); head.add(so);
    const e = mesh(sph(0.014, 5, 3), M.eye, { p: [s * 0.058, 0.025, -0.19] }); head.add(e); eyes.push(so, e);
    eyeGlow(head, [s * 0.058, 0.025, -0.19], 0.17);
  }
  // Long arms it walks on, ending in long-fingered hands (diagnostic).
  const hands = [];
  for (const s of [-1, 1]) {
    const sh = joint(chest, [s * 0.36, 0.42, -0.05], `shoulder${s}`);
    sh.rotation.x = 0.55 - 0.15;                              // undo the hunch: arms hang down and forward
    sh.add(mesh(sph(0.11, 6, 5), M.fur));
    sh.add(mesh(cyl(0.085, 0.07, 0.44), M.fur));
    const el = joint(sh, [0, -0.44, 0], `elbow${s}`);
    el.rotation.x = -0.35;
    el.add(mesh(cyl(0.07, 0.05, 0.42), M.fur));
    const wr = joint(el, [0, -0.42, 0], `wrist${s}`);
    wr.rotation.x = 0.2;
    const palm = mesh(box(0.13, 0.05, 0.12), M.skin, { p: [0, -0.03, -0.03] }); wr.add(palm);
    const parts = [palm];
    for (let f = 0; f < 4; f++) {
      const fj = joint(wr, [(f - 1.5) * 0.032, -0.04, -0.08]);
      fj.rotation.x = 1.25;                               // long fingers curl forward along the floor
      const fg = mesh(cyl(0.016, 0.011, 0.17, 4), M.skin); fj.add(fg); parts.push(fg);
      fj.add(mesh(cone(0.012, 0.035, 4), M.claw, { p: [0, -0.17, 0], r: [Math.PI, 0, 0] }));   // nail at the tip
    }
    const th = mesh(cyl(0.017, 0.012, 0.1, 4), M.skin, { p: [s * 0.07, -0.03, -0.02], r: [-0.9, 0, -s * 0.7] }); wr.add(th); parts.push(th);
    hands.push(...parts);
  }
  // Short bowed legs.
  for (const s of [-1, 1]) {
    const hip = joint(hips, [s * 0.17, -0.05, 0.02], `hip${s}`);
    hip.rotation.x = -0.5;
    hip.add(mesh(cyl(0.1, 0.075, 0.34), M.fur));
    const kn = joint(hip, [0, -0.34, 0], `knee${s}`);
    kn.rotation.x = 0.9;
    kn.add(mesh(cyl(0.07, 0.05, 0.3), M.fur));
    const an = joint(kn, [0, -0.3, 0], `ankle${s}`);
    an.rotation.x = -0.4;
    an.add(mesh(box(0.11, 0.05, 0.22), M.skin, { p: [0, -0.02, -0.07] }));
  }
  return finish(g, {
    name: 'a', label: 'A · The Knuckler (sewer primate)', body: torso, head: skull,
    features: [{ name: 'pale bare face', parts: [face, brow, ...eyes] }, { name: 'long-fingered hands', parts: hands }, { name: 'mane ridge', parts: mane }],
    poses: {
      idle: { head: { r: [0.1, 0.25, 0] } },
      flee: { hips: { p: [0, -0.12, 0], r: [0, 0, 0] }, chest: { r: [-0.35, 0, 0] }, head: { r: [0.35, 0, 0] },
        'shoulder-1': { r: [0.55, 0, 0.05] }, shoulder1: { r: [-0.3, 0, -0.05] }, 'hip-1': { r: [-0.4, 0, 0] }, hip1: { r: [0.35, 0, 0] } },
    },
  });
}

// ---- B · The Gnawer -----------------------------------------------------------------------------
function buildGnawer() {
  const M = materials();
  const g = new THREE.Group();
  const hips = joint(g, [0, 0.34, 0.25], 'hips');
  const haunch = mesh(sph(0.33, 9, 6), M.fur, { s: [1, 0.95, 1.15] }); hips.add(haunch);
  const chest = joint(hips, [0, 0.12, -0.12], 'chest');
  chest.rotation.x = 0.95;                                   // idle: rearing up on its haunches
  const torso = mesh(sph(0.28, 9, 6), M.fur, { p: [0, 0, -0.32], s: [0.95, 0.9, 1.35] }); chest.add(torso);
  const neck = joint(chest, [0, 0.02, -0.62], 'neck');
  const head = joint(neck, [0, 0.02, -0.04], 'head');
  head.rotation.x = -0.95;                                   // head level while rearing
  const skull = mesh(sph(0.15, 8, 6), M.fur, { p: [0, 0.02, -0.06], s: [1, 0.9, 1.25] }); head.add(skull);
  const snout = mesh(cone(0.085, 0.24, 6), M.fur, { p: [0, -0.01, -0.12], r: [-Math.PI / 2, 0, 0] }); head.add(snout);
  const nose = mesh(sph(0.03, 5, 4), M.pink, { p: [0, -0.01, -0.37] }); head.add(nose);
  // Long orange incisors (diagnostic): two upper, two lower, sticking out past the lip.
  const teeth = [];
  for (const s of [-1, 1]) {
    const up = mesh(box(0.022, 0.085, 0.016), M.tooth, { p: [s * 0.013, -0.08, -0.33], r: [0.2, 0, 0] }); head.add(up);
    const lo = mesh(box(0.018, 0.06, 0.014), M.tooth, { p: [s * 0.011, -0.1, -0.3], r: [-0.25, 0, 0] }); head.add(lo);
    teeth.push(up, lo);
  }
  // Round bare ears (diagnostic).
  const ears = [];
  for (const s of [-1, 1]) {
    const e = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.015, 9), M.pink, { p: [s * 0.1, 0.13, 0.0], r: [Math.PI / 2 - 0.3, 0, s * 0.5] }); head.add(e); ears.push(e);
    head.add(mesh(sph(0.022, 5, 4), M.eye, { p: [s * 0.07, 0.05, -0.2] }));      // on the front of the skull, either side of the snout
    eyeGlow(head, [s * 0.07, 0.05, -0.21], 0.18);
  }
  // Whiskers.
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) head.add(mesh(cyl(0.004, 0.002, 0.22, 3), M.claw, { p: [s * 0.05, -0.02, -0.3], r: [0, 0, s * (1.25 + k * 0.2)] }));
  // Forelegs: small clawed hands held up to the chest while rearing.
  for (const s of [-1, 1]) {
    const sh = joint(chest, [s * 0.17, -0.1, -0.5], `shoulder${s}`);
    sh.rotation.x = -0.6;
    sh.add(mesh(cyl(0.07, 0.045, 0.24), M.fur));
    const wr = joint(sh, [0, -0.24, 0], `wrist${s}`);
    wr.rotation.x = -0.9;
    wr.add(mesh(box(0.07, 0.035, 0.08), M.pink, { p: [0, -0.02, -0.03] }));
    for (let f = 0; f < 4; f++) wr.add(mesh(cone(0.009, 0.05, 3), M.claw, { p: [(f - 1.5) * 0.016, -0.03, -0.08], r: [-1.6, 0, 0] }));
  }
  // Hind legs: big feet.
  for (const s of [-1, 1]) {
    const hip = joint(hips, [s * 0.2, -0.08, 0.05], `hip${s}`);
    hip.rotation.x = -0.9;
    hip.add(mesh(cyl(0.11, 0.07, 0.26), M.fur));
    const an = joint(hip, [0, -0.26, 0], `ankle${s}`);
    an.rotation.x = 0.9;
    an.add(mesh(box(0.09, 0.04, 0.26), M.pink, { p: [0, -0.02, -0.08] }));
  }
  // Naked ringed tail (diagnostic): eight tapering segments with a dark ring at each joint.
  const tail = [];
  let parent = joint(hips, [0, -0.12, 0.3], 'tail0');
  parent.rotation.x = 1.25;
  for (let i = 0; i < 8; i++) {
    const r0 = 0.05 - i * 0.0055, len = 0.16;
    const seg = mesh(cyl(r0, r0 - 0.005, len, 5), M.pink); parent.add(seg); tail.push(seg);
    const ring = mesh(new THREE.TorusGeometry(r0, 0.007, 3, 6), M.socket, { r: [Math.PI / 2, 0, 0] }); parent.add(ring); tail.push(ring);
    const next = joint(parent, [0, -len, 0], `tail${i + 1}`);
    next.rotation.x = 0.12; next.rotation.z = (i % 2 ? 1 : -1) * 0.12;
    parent = next;
  }
  return finish(g, {
    name: 'b', label: 'B · The Gnawer (giant rat)', body: torso, head: skull,
    features: [{ name: 'orange incisors', parts: teeth }, { name: 'naked ringed tail', parts: tail }, { name: 'round bare ears', parts: ears }],
    poses: {
      idle: { head: { r: [0, 0.3, 0] } },
      // Flee: down on all fours, body stretched long and low, ears back, tail streaming.
      flee: { hips: { p: [0, 0.04, 0] }, chest: { r: [-0.95, 0, 0] }, head: { r: [0.95, 0, 0] },
        'shoulder-1': { r: [-0.3, 0, 0], p: [0, 0, 0] }, shoulder1: { r: [0.9, 0, 0] }, wrist1: { r: [0.9, 0, 0] }, 'wrist-1': { r: [0.9, 0, 0] },
        'hip-1': { r: [0.4, 0, 0] }, hip1: { r: [-0.3, 0, 0] }, tail0: { r: [-0.6, 0, 0] } },
    },
  });
}

// ---- C · The Delver -----------------------------------------------------------------------------
function buildDelver() {
  const M = materials();
  const g = new THREE.Group();
  const hips = joint(g, [0, 0.42, 0.08], 'hips');
  const rump = mesh(sph(0.34, 9, 6), M.darkFur, { s: [1.1, 0.85, 1.05] }); hips.add(rump);
  const chest = joint(hips, [0, 0.16, -0.08], 'chest');
  chest.rotation.x = -0.25;
  // Barrel chest with a pale naked belly patch, huge sloping shoulders.
  const torso = mesh(sph(0.4, 9, 7), M.darkFur, { p: [0, 0.25, -0.04], s: [1.3, 1.0, 0.95] }); chest.add(torso);
  chest.add(mesh(sph(0.27, 7, 5), M.skin, { p: [0, 0.16, -0.2], s: [1.1, 1.2, 0.55] }));
  const neck = joint(chest, [0, 0.46, -0.4], 'neck');
  const head = joint(neck, [0, 0.02, -0.06], 'head');
  head.rotation.x = 0.25;
  // A long pointed head, small red eyes sunk in the fur, ending in the star of feelers.
  const skull = mesh(sph(0.16, 8, 6), M.darkFur, { p: [0, 0, -0.04], s: [1.05, 0.85, 1.15] }); head.add(skull);
  const snout = mesh(cone(0.08, 0.2, 7), M.darkFur, { p: [0, -0.02, -0.12], r: [-Math.PI / 2, 0, 0] }); head.add(snout);
  // Star nose (diagnostic): a ring of 11 pink fleshy tendrils round the nostrils.
  const star = [];
  const disc = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 8), M.pink, { p: [0, -0.02, -0.33], r: [Math.PI / 2, 0, 0] }); head.add(disc); star.push(disc);
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * TAU;
    const t = mesh(cone(0.014, 0.075, 4), M.pink, { p: [Math.cos(a) * 0.035, -0.02 + Math.sin(a) * 0.035, -0.335], r: [0, 0, a - Math.PI / 2] });
    t.rotateX(-0.5);
    head.add(t); star.push(t);
  }
  // Small eyes deep in the fur that glow red in the dark (director's call, #174).
  for (const s of [-1, 1]) { head.add(mesh(sph(0.014, 4, 3), M.eye, { p: [s * 0.075, 0.05, -0.2] })); eyeGlow(head, [s * 0.075, 0.05, -0.21], 0.15); }
  // Huge spade forepaws turned outward, five long digging claws each (diagnostic).
  const spades = [];
  for (const s of [-1, 1]) {
    const sh = joint(chest, [s * 0.42, 0.38, -0.12], `shoulder${s}`);
    sh.rotation.set(0.6, 0, s * 0.35);
    sh.add(mesh(sph(0.13, 6, 5), M.darkFur));
    sh.add(mesh(cyl(0.1, 0.085, 0.3), M.darkFur));
    const wr = joint(sh, [0, -0.3, 0], `wrist${s}`);
    wr.rotation.set(-1.1, 0, -s * 0.5);
    const palm = mesh(box(0.24, 0.06, 0.2), M.skin, { p: [0, -0.04, -0.06] }); wr.add(palm); spades.push(palm);
    for (let f = 0; f < 5; f++) {
      const c = mesh(cone(0.026, 0.17, 4), M.claw, { p: [(f - 2) * 0.046, -0.05, -0.15], r: [-1.5, 0, (f - 2) * 0.08] });
      wr.add(c); spades.push(c);
    }
  }
  // Stumpy legs.
  for (const s of [-1, 1]) {
    const hip = joint(hips, [s * 0.22, -0.12, 0.04], `hip${s}`);
    hip.rotation.x = -0.3;
    hip.add(mesh(cyl(0.11, 0.08, 0.24), M.darkFur));
    const an = joint(hip, [0, -0.24, 0], `ankle${s}`);
    an.rotation.x = 0.3;
    an.add(mesh(box(0.13, 0.05, 0.2), M.skin, { p: [0, -0.02, -0.06] }));
    for (let f = 0; f < 3; f++) an.add(mesh(cone(0.012, 0.05, 3), M.claw, { p: [(f - 1) * 0.035, -0.03, -0.17], r: [-1.55, 0, 0] }));
  }
  // Short naked tail.
  hips.add(mesh(cone(0.04, 0.18, 5), M.pink, { p: [0, -0.05, 0.33], r: [1.9, 0, 0] }));
  return finish(g, {
    name: 'c', label: 'C · The Delver (mole-thing)', body: torso, head: skull,
    features: [{ name: 'spade claws', parts: spades }, { name: 'star-nose feelers', parts: star }],
    poses: {
      idle: { head: { r: [0, -0.3, 0] }, 'wrist-1': { r: [0.3, 0, 0] } },
      // Flee: drops low and digs forward, paws reaching out ahead, head down.
      flee: { hips: { p: [0, -0.1, 0] }, chest: { r: [-0.75, 0, 0] }, head: { r: [0.6, 0, 0] },
        'shoulder-1': { r: [0.7, 0, 0] }, shoulder1: { r: [0.3, 0, 0] } },
    },
  });
}

export const CANDIDATES = {
  a: { id: 'a', name: 'The Knuckler', build: buildKnuckler },
  a0: { id: 'a0', name: 'The Knuckler (#172 greybox)', build: buildKnucklerGreybox },
  b: { id: 'b', name: 'The Gnawer', build: buildGnawer },
  c: { id: 'c', name: 'The Delver', build: buildDelver },
};

/** Build a candidate by id ('a' | 'b' | 'c'). */
export function buildCandidate(id) {
  const c = CANDIDATES[id];
  if (!c) throw new Error(`no creature candidate ${id}`);
  return c.build();
}
