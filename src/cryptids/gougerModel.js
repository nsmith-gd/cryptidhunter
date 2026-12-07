import * as THREE from 'three';
import { capsule, ellipsoid, roundBox, surfaceNets, facetUV } from '../art/sdfMesh.js';
import { pixelTexture, pixelMaterial } from '../art/pixelTex.js';
import { buildQuadruped } from './species.js';

// Sidehill Gouger (#360, art round 1): one sculpted, low-poly skinned body with pixel textures, on the shared
// species framework (it replaces the quadruped greybox; the profile's legs, height and length still size it).
//
// The Yankee folklore grazer whose legs are shorter on one side, so it can only circle a hill one way. Taken from
// the references: a heavy barrel-bodied grazer the size of a pony (back 1.1 m, nose to rump 1.5 m), high withers
// and a low-slung belly, a long boar-and-horse head carried low as it grazes, small hooked horns over a heavy brow,
// short tusks, a stiff dark bristle mane from the poll down the spine, a long tail ending in a tuft, buff fur that
// is darker along the back and paler on the belly and muzzle (its shed tufts are the pale hair clue), cloven
// hooves (the lopsided pair of cloven prints), and amber eyeshine. The uphill legs (its left) are a third shorter,
// so on level ground it leans hard into a slope that isn't there, and on a hillside it stands level.
//
// Forward is -Z (the framework's heading: mesh.rotation.y = agent.heading); built facing +Z and turned inside.
// The creature's left is the short side. Units are metres; the origin is on the ground under its middle.
// animate(dt, speed m/s, state): a walk, a trot and a rocking flee gallop, the head down to graze (feed, roam
// pauses), the head up and ears forward to listen (observe, stalk, investigate), and the huff-and-stamp display.

const CELL = 0.019;
const TRACK = 0.25;   // half the distance between the left and right feet (the legs splay out a little)

// ---- skeleton ---------------------------------------------------------------------------------
// Built facing +Z: the creature's LEFT is +X (facing +Z with +Y up, the right hand is -X).
function rig(k) {   // k: the short legs' length as a fraction of the long ones
  return [
    ['hips', null, [0, 0.76, -0.42]],
    ['spine', 'hips', [0, 0.05, 0.28]],
    ['chest', 'spine', [0, 0.03, 0.3]],
    ['neck', 'chest', [0, 0.05, 0.2]],
    ['head', 'neck', [0, -0.06, 0.22]],
    ['jaw', 'head', [0, -0.08, 0.04]],
    ['tail1', 'hips', [0, 0.04, -0.2]],
    ['tail2', 'tail1', [0, -0.15, -0.15]],
    ['tail3', 'tail2', [0, -0.2, -0.06]],
    ...['L', 'R'].flatMap((side) => {
      const s = side === 'L' ? 1 : -1, f = side === 'L' ? k : 1;
      return [
        [`upperArm${side}`, 'chest', [s * 0.15, -0.14, 0.04]],
        [`forearm${side}`, `upperArm${side}`, [s * 0.03, -0.25 * f, -0.03]],
        [`hand${side}`, `forearm${side}`, [s * 0.05, -0.33 * f, 0.03]],
        [`thigh${side}`, 'hips', [s * 0.15, -0.06, 0.02]],
        [`shin${side}`, `thigh${side}`, [s * 0.03, -0.24 * f, 0.09]],
        [`ankle${side}`, `shin${side}`, [s * 0.03, -0.22 * f, -0.11]],
        [`foot${side}`, `ankle${side}`, [s * 0.02, -0.12 * f, 0.03]],
      ];
    }),
  ];
}
function jointPositions(RIG) {
  const pos = {};
  for (const [name, parent, o] of RIG) { const p = parent ? pos[parent] : [0, 0, 0]; pos[name] = [p[0] + o[0], p[1] + o[1], p[2] + o[2]]; }
  return pos;
}
const add = (p, d) => [p[0] + d[0], p[1] + d[1], p[2] + d[2]];

// ---- the sculpt -------------------------------------------------------------------------------
function sculpt(J) {
  const parts = [], hooves = [];
  const E = (bone, c, r, k = 0.05) => parts.push({ bone, f: ellipsoid(c, r), k, c, R: Math.max(...r) });
  const C = (bone, a, b, ra, rb, k = 0.04) => parts.push({ bone, f: capsule(a, b, ra, rb), k,
    c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], R: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2 + Math.max(ra, rb) });
  const H = J.head, Jw = J.jaw;
  // Torso: a deep barrel, high withers over the shoulders, a sagging belly, square haunches.
  E('spine', add(J.spine, [0, -0.07, 0]), [0.24, 0.23, 0.36], 0.08);
  E('spine', add(J.spine, [0, -0.17, 0.02]), [0.2, 0.12, 0.26], 0.07);             // the belly hangs
  E('chest', add(J.chest, [0, -0.08, 0.02]), [0.22, 0.26, 0.24], 0.08);            // deep chest
  E('chest', add(J.chest, [0, 0.06, -0.04]), [0.15, 0.1, 0.22], 0.07);             // withers hump
  E('hips', add(J.hips, [0, -0.03, 0.02]), [0.22, 0.21, 0.22], 0.08);               // rump
  E('hips', add(J.hips, [0, 0.05, -0.03]), [0.12, 0.06, 0.14], 0.06);              // croup
  E('chest', add(J.chest, [0, -0.2, 0.17]), [0.11, 0.1, 0.08], 0.06);              // brisket
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? 1 : -1;
    // Shoulder and haunch muscle, then the legs: thick forearm and gaskin, knobbed knee and hock, a short pastern.
    E(`upperArm${side}`, add(J[`upperArm${side}`], [0, -0.05, 0.03]), [0.095, 0.17, 0.12], 0.06);
    C(`upperArm${side}`, J[`upperArm${side}`], J[`forearm${side}`], 0.08, 0.058, 0.05);
    E(`forearm${side}`, J[`forearm${side}`], [0.042, 0.045, 0.045], 0.03);                         // knee
    C(`forearm${side}`, J[`forearm${side}`], J[`hand${side}`], 0.052, 0.036, 0.03);
    E(`thigh${side}`, add(J[`thigh${side}`], [0, -0.08, -0.01]), [0.11, 0.18, 0.14], 0.06);      // haunch
    C(`thigh${side}`, J[`thigh${side}`], J[`shin${side}`], 0.085, 0.062, 0.05);
    C(`shin${side}`, J[`shin${side}`], J[`ankle${side}`], 0.058, 0.038, 0.03);
    E(`ankle${side}`, add(J[`ankle${side}`], [0, 0.01, -0.02]), [0.035, 0.04, 0.04], 0.025);      // hock
    C(`ankle${side}`, J[`ankle${side}`], J[`foot${side}`], 0.038, 0.034, 0.025);
    // Cloven hooves: two toes splayed a little, the pastern dropping into them.
    for (const [bone, tip] of [[`hand${side}`, J[`hand${side}`]], [`foot${side}`, J[`foot${side}`]]]) {
      C(bone, tip, add(tip, [0, -0.04, 0.015]), 0.032, 0.035, 0.025);
      for (const t of [-1, 1]) {
        const a = add(tip, [t * 0.02, -0.055, 0.02]), b = add(tip, [t * 0.026, -tip[1] + 0.022, 0.07]);   // toe tips on the ground under the joint
        b[1] = tip[1] - Math.min(tip[1] - 0.022, 0.09);
        C(bone, a, b, 0.026, 0.019, 0.014);
        hooves.push(a, b);
      }
      E(bone, add(tip, [0, -0.02, -0.04]), [0.016, 0.016, 0.02], 0.012);   // the dewclaw behind
    }
  }
  // Neck: thick, carried forward and down, a heavy dewlap under the throat.
  C('neck', add(J.chest, [0, 0.03, 0.06]), add(H, [0, 0.01, -0.06]), 0.2, 0.11, 0.07);
  E('neck', add(J.neck, [0, -0.11, 0.0]), [0.06, 0.07, 0.1], 0.05);
  // Head: a broad cranium under a heavy brow, a long boar-and-horse muzzle ending in a flat disc of a snout.
  E('head', add(H, [0, 0.03, -0.02]), [0.1, 0.095, 0.11], 0.04);
  C('head', add(H, [0, -0.005, 0.05]), add(H, [0, -0.05, 0.25]), 0.085, 0.066, 0.04);
  E('head', add(H, [0, -0.048, 0.285]), [0.07, 0.058, 0.032], 0.025);                 // the snout disc
  for (const s of [-1, 1]) {
    C('head', add(H, [s * 0.068, 0.074, 0.03]), add(H, [s * 0.018, 0.064, 0.11]), 0.026, 0.02, 0.02);   // brow ridge, angled down to the middle
    E('head', add(H, [s * 0.06, -0.02, 0.05]), [0.04, 0.046, 0.06], 0.03);           // cheeks
    C('head', add(H, [s * 0.065, 0.08, -0.06]), add(H, [s * 0.13, 0.13, -0.14]), 0.032, 0.008, 0.02);    // ears swept back
  }
  C('jaw', add(Jw, [0, 0.0, -0.02]), add(Jw, [0, -0.012, 0.19]), 0.05, 0.034, 0.03);
  E('jaw', add(Jw, [0, -0.04, 0.02]), [0.05, 0.035, 0.06], 0.03);                    // the jowl
  // Tail: a thick root tapering to a whip (the tuft is cards, added on the bone).
  C('tail1', add(J.tail1, [0, 0.02, 0.06]), J.tail2, 0.05, 0.032, 0.04);
  C('tail2', J.tail2, J.tail3, 0.032, 0.02, 0.025);
  C('tail3', J.tail3, add(J.tail3, [0, -0.1, 0.0]), 0.02, 0.012, 0.015);
  // Carved: deep eye sockets under the brow, nostrils in the snout disc, the mouth line, the inside of the ears.
  const carve = [];
  const sph = (c, r) => (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;
  for (const s of [-1, 1]) {
    carve.push([sph(add(H, [s * 0.062, 0.035, 0.085]), 0.024), 0.01]);
    carve.push([sph(add(H, [s * 0.022, -0.045, 0.318]), 0.013), 0.006]);
    carve.push([capsule(add(H, [s * 0.075, 0.09, -0.07]), add(H, [s * 0.125, 0.13, -0.13]), 0.016, 0.004), 0.006]);
  }
  carve.push([roundBox(add(H, [0, -0.083, 0.17]), [0.075, 0.005, 0.11], 0.003), 0.008]);
  return { parts, carve, hooves, sdf: fieldOf(parts, carve) };
}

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

// ---- skinning (as the Chupacabra: 1 / distance^4 to each tagged shape, top 4) --------------------
function skin(geo, parts, names) {
  const pos = geo.attributes.position, n = pos.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), acc = new Float32Array(names.length);
  const idx = parts.map((p) => names.indexOf(p.bone));
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    acc.fill(0);
    parts.forEach((p, k) => {
      if (Math.hypot(x - p.c[0], y - p.c[1], z - p.c[2]) - p.R > 0.18) return;
      const d = Math.max(0, p.f(x, y, z)) + 0.008;
      acc[idx[k]] += 1 / (d * d * d * d);
    });
    const top = [...acc.keys()].filter((j) => acc[j] > 0).sort((a, b) => acc[b] - acc[a]).slice(0, 4);
    let tot = 0; for (const j of top) tot += acc[j];
    top.forEach((j, k) => { si[i * 4 + k] = j; sw[i * 4 + k] = acc[j] / tot; });
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
}

// ---- baked shading: ambient occlusion from the sculpt, a dark back, darker legs toward the hooves ----
function shade(geo, sdf, J) {
  const pos = geo.attributes.position, n = pos.count, col = new Float32Array(n * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nm = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (let t = 0; t < n; t += 3) {
    a.fromBufferAttribute(pos, t); b.fromBufferAttribute(pos, t + 1); c.fromBufferAttribute(pos, t + 2);
    nm.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)).normalize();
    for (let k = 0; k < 3; k++) {
      const p = [a, b, c][k];
      let occ = 0;
      for (const [h, w] of [[0.02, 0.5], [0.045, 0.3], [0.09, 0.2]]) { const d = sdf(p.x + nm.x * h, p.y + nm.y * h, p.z + nm.z * h); occ += Math.max(0, (h - d) / h) * w; }
      const ao = Math.max(0.32, 1 - occ * 1.2);
      const dorsal = p.y > 0.8 && nm.y > 0.2 ? 0.85 : 1;                       // the dark saddle along the back
      const legs = p.y < 0.45 ? 0.7 + 0.3 * (p.y / 0.45) : 1;                    // legs darken toward the hooves
      const v = ao * dorsal * legs;
      col.set([v, v * (0.97 + 0.03 * ao), v * (0.94 + 0.06 * ao)], (t + k) * 3);   // shadows lean cool
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

// ---- pixel textures (64 texels/m on the body, 128 on the head; palette: fur dark/mid/tip, dry reed, umber) ----
const HIDE = ['#21160e', '#3a2814', '#52381e', '#6a4a28', '#86603a', '#a07a48'];
const PALE = ['#3a2814', '#6a4a28', '#86603a', '#a07a48', '#b8925a', '#c8a868'];
/** Short coarse coat: strand clumps 2-3 texels wide running down the body, dark partings, a few pale tips. */
function hideTexture(variant) {
  const pal = variant ? PALE : HIDE;
  return pixelTexture(`gougerHide${variant}`, 32, 32, (g, px, r, w, h) => {
    g.fillStyle = pal[3]; g.fillRect(0, 0, w, h);
    for (let s = 0; s < 70; s++) {
      let x = Math.floor(r() * w); const y0 = Math.floor(r() * h), len = 4 + Math.floor(r() * 7), c = 2 + Math.floor(r() * 4);
      for (let k = 0; k < len; k++) { if (r() < 0.15) x += r() < 0.5 ? -1 : 1; px(x, y0 + k, k > len - 2 ? pal[Math.min(5, c + 1)] : pal[c]); px(x + 1, y0 + k, k === 0 ? pal[1] : pal[c - 1]); }
    }
    for (let i = 0; i < 18; i++) { const x = Math.floor(r() * w), y = Math.floor(r() * h); px(x, y, pal[0]); px(x, y + 1, pal[0]); }   // partings
    if (!variant) for (let i = 0; i < 3; i++) { const x = Math.floor(r() * w), y = Math.floor(r() * h); for (let k = 0; k < 5; k++) px(x + (k >> 1), y + k, '#2a1c12'); }   // mud flecks (the focal detail)
  }, { seed: 3601 + variant });
}
/** The head: short hair on the brow and cheeks, the bare dark snout disc and lips in the lower band. */
function headTexture() {
  return pixelTexture('gougerHead', 32, 32, (g, px, r, w, h) => {
    g.fillStyle = HIDE[3]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { const x = Math.floor(r() * w), y = Math.floor(r() * h); px(x, y, r() < 0.5 ? HIDE[4] : HIDE[2]); }
    for (let i = 0; i < 40; i++) { const x = Math.floor(r() * w), y = Math.floor(r() * h); px(x, y, PALE[4]); }
    for (let k = 0; k < 6; k++) { let x = Math.floor(r() * w); const y = Math.floor(r() * h); for (let i = 0; i < 6; i++) { px(x++, y, HIDE[1]); px(x, y - 1, HIDE[5]); } }   // wrinkles: dark crease, lit lip
  }, { seed: 3603 });
}
function snoutTexture() {
  return pixelTexture('gougerSnout', 16, 16, (g, px, r, w, h) => {
    g.fillStyle = '#3a2a1a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 50; i++) px(Math.floor(r() * w), Math.floor(r() * h), r() < 0.5 ? '#2a1c12' : '#5a3a2a');
    for (let i = 0; i < 6; i++) px(Math.floor(r() * w), Math.floor(r() * h), '#8a6a5a');   // wet glints
  }, { seed: 3604 });
}
/** Keratin: hooves, horns, tusks and claws. Dark at the root, banded, pale and worn at the tip (v up the texture). */
function hornTexture() {
  return pixelTexture('gougerHorn', 8, 16, (g, px, r, w, h) => {
    const ramp = ['#c8a888', '#a07a48', '#6a4a28', '#3a2814', '#21160e'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, ramp[Math.min(4, Math.floor((y / h) * 5 + (r() < 0.2 ? 1 : 0)))]);
    for (let y = 3; y < h; y += 4) for (let x = 0; x < w; x++) if (r() < 0.7) px(x, y, '#21160e');   // growth rings
  }, { seed: 3605 });
}
/** Bristles: stiff dark hair, black at the root, umber up the shaft, a fur-tip catch at the end (v up). */
function bristleTexture() {
  return pixelTexture('gougerBristle', 8, 16, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = 1 - y / h;   // canvas top is the tip
      px(x, y, t > 0.85 ? (r() < 0.6 ? '#a07a48' : '#6a4a28') : t > 0.45 ? (r() < 0.3 ? '#52381e' : '#3a2814') : r() < 0.2 ? '#3a2814' : '#21160e');
    }
  }, { seed: 3606 });
}

const GEO = new Map();   // one sculpt per leg ratio
function buildGeometry(k) {
  if (GEO.has(k)) return GEO.get(k);
  const RIG = rig(k), J = jointPositions(RIG);
  const { parts, sdf, hooves } = sculpt(J);
  const raw = surfaceNets(sdf, [-0.42, -0.03, -1.0], [0.42, 1.2, 1.0], CELL, { smooth: 2 });
  {   // drop the odd stray triangle the mesher leaves (a vertex flung far off the surface)
    const P = raw.attributes.position, I = raw.index.array, keep = [];
    const ok = (i) => P.getY(i) <= 1.2 && P.getY(i) >= -0.03 && Math.abs(P.getX(i)) <= 0.42 && Math.abs(P.getZ(i)) <= 1.0;
    const len = (i, j) => Math.hypot(P.getX(i) - P.getX(j), P.getY(i) - P.getY(j), P.getZ(i) - P.getZ(j));
    for (let t = 0; t < I.length; t += 3) {
      const [i, j, k] = [I[t], I[t + 1], I[t + 2]];
      if (ok(i) && ok(j) && ok(k) && Math.max(len(i, j), len(j, k), len(k, i)) < CELL * 5) keep.push(i, j, k);
    }
    raw.setIndex(keep);
  }
  const H = J.head;
  const near = (c, list, r) => list.some((q) => Math.hypot(c.x - q[0], c.y - q[1], c.z - q[2]) < r);
  // Materials: 0 hide, 1 pale belly and throat, 2 head, 3 snout disc and lips, 4 hooves.
  const geo = facetUV(raw, 2, (c, nm) => {
    if (c.y < 0.2 && near(c, hooves, 0.05)) return 4;
    const hx = c.x - H[0], hy = c.y - H[1], hz = c.z - H[2];
    if ((hz > 0.255 && hy < 0.0) || (hz > 0.06 && Math.abs(hy + 0.083) < 0.014 && Math.abs(hx) < 0.07)) return 3;
    if (hz > -0.1 && c.z > J.neck[2] + 0.05) return 2;
    if ((nm.y < -0.4 && c.y > 0.4 && c.y < 0.75) || (c.z > J.chest[2] && c.y < J.chest[1] - 0.12 && nm.z > 0.1)) return 1;
    return 0;
  });
  shade(geo, sdf, J);
  skin(geo, parts, RIG.map(([name]) => name));
  const out = { geo, J, RIG, sdf };
  GEO.set(k, out);
  return out;
}

// ---- procedural animation ---------------------------------------------------------------------
function createAnimator(stance, body, bones) {
  const rest = Object.fromEntries(Object.entries(bones).map(([k, b]) => [k, b.quaternion.clone()]));
  const restY = body.position.y;
  let phase = 0, t = 0, move = 0, graze = 0, alert = 0, st = 0, chew = 0, look = 0, lookT = 3;
  const e = new THREE.Euler(), q = new THREE.Quaternion();
  const rot = (name, x = 0, y = 0, z = 0) => { e.set(x, y, z); bones[name].quaternion.copy(rest[name]).multiply(q.setFromEuler(e)); };
  const s = { clip: 'idle' };
  s.animate = (dt, speed = 0, state = 'roam') => {
    t += dt;
    const moving = speed > 0.12, run = speed > 3.2;
    move += ((moving ? 1 : 0) - move) * Math.min(1, dt * 6);
    const grazing = (state === 'feed' || state === 'roam' || state === 'return') && !moving;
    const listening = state === 'observe' || state === 'stalk' || state === 'investigate';
    graze += ((grazing ? 1 : 0) - graze) * Math.min(1, dt * 2.5);
    alert += ((listening || state === 'display' || state === 'flee' ? 1 : 0) - alert) * Math.min(1, dt * 5);
    st = state === 'display' ? st + dt : 0;
    s.clip = state === 'display' ? 'display' : run && moving ? 'gallop' : moving ? 'walk' : grazing ? 'graze' : listening ? 'listen' : 'idle';
    // A walk (lateral pairs), a trot, and a gallop where the fronts and the hinds each swing nearly together.
    const stride = run ? 1.6 : speed > 1.6 ? 1.0 : 0.7;
    phase += (speed * dt) / stride * Math.PI * 2;
    const A = move * (run ? 0.75 : 0.42);
    const off = run ? { upperArmL: 0, upperArmR: 0.5, thighL: Math.PI, thighR: Math.PI + 0.5 } : { upperArmL: 0, upperArmR: Math.PI, thighL: Math.PI * 1.5, thighR: Math.PI * 0.5 };
    const sp = (k) => Math.sin(phase + k), cp = (k) => Math.cos(phase + k);
    for (const side of ['L', 'R']) {
      const fa = off[`upperArm${side}`], ha = off[`thigh${side}`];
      rot(`upperArm${side}`, -sp(fa) * A * 0.8);
      rot(`forearm${side}`, Math.max(0, cp(fa)) * A * 1.3);
      rot(`hand${side}`, -Math.max(0, cp(fa)) * A * 0.7);
      rot(`thigh${side}`, sp(ha) * A * 0.7);
      rot(`shin${side}`, -Math.max(0, cp(ha)) * A * 0.8);
      rot(`ankle${side}`, Math.max(0, cp(ha)) * A * 0.9);
      rot(`foot${side}`, -sp(ha) * A * 0.3);
    }
    // The huff-and-stamp display: the front legs stamp in turn, the head tosses, the mane-backed neck arches.
    if (st > 0) {
      for (const [side, k] of [['L', 0], ['R', Math.PI]]) {
        const lift = Math.max(0, Math.sin(st * 8 + k));
        rot(`upperArm${side}`, -lift * 0.7); rot(`forearm${side}`, lift * 1.2); rot(`hand${side}`, -lift * 0.4);
      }
    }
    lookT -= dt;
    if (lookT <= 0) { look = (Math.random() - 0.5) * 0.9; lookT = 2 + Math.random() * 4; }
    chew += dt * (grazing ? 7 : 0);
    const breath = Math.sin(t * (st > 0 ? 6 : 1.6)) * 0.025;
    const toss = st > 0 ? Math.max(0, Math.sin(st * 4)) * 0.35 : 0;
    const gallopRock = run ? Math.sin(phase) * 0.12 * move : 0;
    rot('spine', breath + gallopRock * 0.5);
    rot('chest', -breath * 0.5 - gallopRock * 0.4);
    // Neck: down to the grass when grazing, up and forward when it listens, out level in the gallop.
    rot('neck', graze * 0.95 - alert * 0.25 + (run ? 0.15 : 0) * move - toss + Math.sin(t * 0.8) * 0.03 * (1 - move), look * 0.5 * (1 - move));
    rot('head', graze * 0.25 - alert * 0.1 + toss * 0.5, look * 0.35 * (1 - move), Math.sin(t * 0.7) * 0.04 * (1 - move));
    rot('jaw', grazing ? Math.max(0, Math.sin(chew)) * 0.08 : st > 0 ? Math.max(0, Math.sin(st * 8)) * 0.25 : 0.02);
    const swish = Math.sin(t * (moving ? 5 : 1.3)) * (moving ? 0.35 : 0.22);
    rot('tail1', 0.15 + (run ? -0.6 : 0) * move + alert * -0.2, swish * 0.4);
    rot('tail2', 0.1, swish * 0.7);
    rot('tail3', 0.05, swish);
    body.position.y = restY + (run ? Math.abs(Math.sin(phase)) * 0.07 : Math.abs(Math.sin(phase * 2)) * 0.012) * move;
  };
  return s;
}

// ---- build ------------------------------------------------------------------------------------
/** The Sidehill Gouger body for a profile (legs.left / legs.right give the lopsided stance). */
export function buildGougerModel(profile = {}) {
  if (typeof document === 'undefined') return buildQuadruped(profile);   // node tests: no canvas for pixel textures
  const left = profile.legs?.left ?? 0.42, right = profile.legs?.right ?? 0.62;
  const k = Math.round(Math.min(1, left / right) * 100) / 100;
  const { geo, J, RIG, sdf } = buildGeometry(k);
  const root = new THREE.Group(); root.name = `cryptid-${profile.id ?? 'gouger'}`;
  // The stance: the short side's feet stand higher, so the whole body leans until all four are on the ground.
  const toe = (side) => { const h = J[`hand${side}`]; return [h[0], h[1] - Math.min(h[1] - 0.022, 0.09) - 0.019]; };   // hoof sole
  const [xL, yL] = toe('L'), [xR, yR] = toe('R');
  const roll = -Math.atan2(yL - yR, xL - xR);
  const yAfter = (x, y) => x * Math.sin(roll) + y * Math.cos(roll);
  const xAfter = (x, y) => x * Math.cos(roll) - y * Math.sin(roll);
  const stance = new THREE.Group(); stance.name = 'gouger-stance';
  stance.rotation.set(0, Math.PI, 0);   // built facing +Z; the framework's forward is -Z
  const lean = new THREE.Group(); lean.rotation.z = roll;
  lean.position.set(-(xAfter(xL, yL) + xAfter(xR, yR)) / 2, -Math.min(yAfter(xL, yL), yAfter(xR, yR)), 0);
  root.add(stance); stance.add(lean);
  const body = new THREE.Group(); body.name = 'gouger-body'; lean.add(body);
  root.userData.roll = roll;
  const bones = {}, list = [];
  for (const [name, parent, o] of RIG) { const b = new THREE.Bone(); b.name = name; b.position.set(...o); (parent ? bones[parent] : body).add(b); bones[name] = b; list.push(b); }
  const vc = { vertexColors: true, flatShading: true };
  const mats = [
    pixelMaterial(hideTexture(0), { roughness: 0.92, ...vc }),
    pixelMaterial(hideTexture(1), { roughness: 0.92, ...vc }),
    pixelMaterial(headTexture(), { roughness: 0.9, ...vc }),
    pixelMaterial(snoutTexture(), { roughness: 0.45, ...vc }),   // wet snout: a small hard highlight
    pixelMaterial(hornTexture(), { roughness: 0.55, ...vc }),
  ];
  const mesh = new THREE.SkinnedMesh(geo, mats); mesh.name = 'gouger-skin';
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  body.add(mesh); body.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(list));
  const at = (bone, p) => p.map((v, i) => v - J[bone][i]);
  const H = J.head;
  // Eyes: deep in the sockets, unlit amber eyeshine with a stepped additive halo (bible: creatures only).
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#ffb020', fog: false, toneMapped: false });
  const glowTex = pixelTexture('gougerGlow', 16, 16, (g) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 7.5) / 8, a = Math.max(0, 1 - d); g.fillStyle = `rgba(255,176,32,${(Math.round(a * a * 4) / 4).toFixed(2)})`; g.fillRect(x, y, 1, 1); }
  });
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  for (const sx of [-1, 1]) {
    const c = [sx * 0.062, H[1] + 0.033, H[2] + 0.092];
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), eyeMat); eye.position.set(...at('head', c)); eye.name = 'gouger-eye';
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.05), glowMat); glow.position.set(...at('head', [c[0] + sx * 0.006, c[1], c[2] + 0.02]));
    bones.head.add(eye, glow);
  }
  // Keratin: horns, tusks. A curved, faceted cone (6 sides) bent along its length.
  const kerMat = pixelMaterial(hornTexture(), { roughness: 0.55, flatShading: true });
  const bentCone = (len, r, bend, sides = 6, segs = 4) => {
    const g = new THREE.ConeGeometry(r, len, sides, segs); g.translate(0, len / 2, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const tt = p.getY(i) / len; p.setZ(i, p.getZ(i) - tt * tt * len * bend); }
    g.computeVertexNormals(); return g;
  };
  for (const sx of [-1, 1]) {
    const horn = new THREE.Mesh(bentCone(0.2, 0.034, 0.8), kerMat);   // short hooked horns over the brow, curling back
    horn.position.set(...at('head', [sx * 0.08, H[1] + 0.105, H[2] + 0.03])); horn.rotation.set(-0.5, 0, -sx * 0.55); horn.name = 'gouger-horn';
    bones.head.add(horn);
    const tusk = new THREE.Mesh(bentCone(0.095, 0.016, -0.6, 5, 3), kerMat);   // short tusks hooking up out of the lower jaw
    tusk.position.set(...at('jaw', [sx * 0.05, J.jaw[1] + 0.02, J.jaw[2] + 0.15])); tusk.rotation.set(0.3, 0, -sx * 0.25);
    bones.jaw.add(tusk);
  }
  // The mane: a crest of stiff bristles from the poll down the neck and spine to the rump, longest over the withers,
  // with shorter side rows; a ruff of shaggy cards on the throat and the shoulders (the bible's fur cards); the tail tuft.
  const brMat = pixelMaterial(bristleTexture(), { roughness: 0.9, flatShading: true });
  const bristle = (len, r) => bentCone(len, r, 0.45, 4, 3);
  const surfY = (x, z, from) => { let y = from; while (y > 0.2 && sdf(x, y, z) > 0) y -= 0.006; return y; };
  const boneFor = (z) => (z > J.neck[2] + 0.1 ? 'head' : z > J.chest[2] + 0.05 ? 'neck' : z > J.spine[2] + 0.12 ? 'chest' : z > J.hips[2] + 0.12 ? 'spine' : 'hips');
  let seed = 3607; const rr = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let z = H[2] - 0.13; z > J.hips[2] - 0.12; z -= 0.035) {
    const bone = boneFor(z), c = J[bone];
    const toWithers = Math.exp(-(((z - (J.chest[2] + 0.02)) / 0.35) ** 2));
    const len = 0.07 + 0.17 * toWithers + (z > J.chest[2] + 0.1 ? 0.06 : 0) + rr() * 0.04;
    for (const xo of [0, -0.035, 0.035]) {
      const y = surfY(xo, z, 1.4);
      if (y <= 0.2) continue;
      const m = new THREE.Mesh(bristle(xo ? len * 0.7 : len, xo ? 0.016 : 0.022), brMat);
      m.position.set(xo - c[0], y - 0.012 - c[1], z - c[2]);
      m.rotation.set(-0.35 - rr() * 0.3, 0, -Math.sign(xo) * (0.35 + rr() * 0.2));
      bones[bone].add(m);
    }
  }
  const furMat = pixelMaterial(hideTexture(1), { roughness: 0.95, flatShading: true });
  const shag = (bone, p, len, rx, rz) => { const m = new THREE.Mesh(bentCone(len, 0.03, -0.25, 4, 2), furMat); m.position.set(...at(bone, p)); m.rotation.set(rx, 0, rz); bones[bone].add(m); };
  for (let i = 0; i < 12; i++) {   // the throat ruff, hanging
    const z = J.neck[2] - 0.08 + rr() * 0.2, x = (rr() - 0.5) * 0.16;
    let y = J.neck[1] - 0.25; while (y < J.neck[1] && sdf(x, y, z) > 0) y += 0.006;
    shag('neck', [x, y + 0.01, z], 0.1 + rr() * 0.06, Math.PI + 0.25, (rr() - 0.5) * 0.4);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {   // shoulder shag over each upper foreleg
    const side = s > 0 ? 'L' : 'R', a = J[`upperArm${side}`];
    const y = a[1] + 0.08 - rr() * 0.12, z = a[2] - 0.04 + rr() * 0.12;
    let x = s * 0.32; while (Math.abs(x) > 0.02 && sdf(x, y, z) > 0) x -= s * 0.006;
    shag(`upperArm${side}`, [x + s * 0.01, y, z], 0.09 + rr() * 0.05, Math.PI + 0.15, s * (0.45 + rr() * 0.3));
  }
  const tip = add(J.tail3, [0, -0.1, 0]);
  for (let i = 0; i < 9; i++) {   // the tail tuft
    const m = new THREE.Mesh(bristle(0.12 + rr() * 0.06, 0.02), brMat);
    m.position.set(...at('tail3', tip)); m.rotation.set(Math.PI + (rr() - 0.5) * 0.7, 0, (rr() - 0.5) * 0.7);
    bones.tail3.add(m);
  }
  for (let i = 0; i < 5; i++) {   // whiskers on the chin
    const m = new THREE.Mesh(bristle(0.06, 0.006), brMat);
    m.position.set(...at('jaw', [(rr() - 0.5) * 0.06, J.jaw[1] - 0.04, J.jaw[2] + 0.08 + rr() * 0.08])); m.rotation.set(Math.PI - 0.3, 0, (rr() - 0.5) * 0.6);
    bones.jaw.add(m);
  }
  body.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // Invisible proxy for the AI debug tint, like Bigfoot and the Chupacabra.
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial({ visible: false }));
  root.add(proxy); root.userData.body = proxy;
  const anim = createAnimator(stance, body, bones);
  root.userData.animate = anim.animate;
  Object.defineProperty(root.userData, 'clip', { get: () => anim.clip });
  root.userData.bones = bones;
  return root;
}
