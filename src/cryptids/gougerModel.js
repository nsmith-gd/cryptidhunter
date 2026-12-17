import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { capsule, ellipsoid, surfaceNets, facetUV } from '../art/sdfMesh.js';
import { pixelTexture, pixelMaterial } from '../art/pixelTex.js';
import { buildQuadruped } from './species.js';
import { groundAt } from '../maps/ground.js';
import { withGougerLight, trackGougerKey } from './gougerRim.js';

// Sidehill Gouger: one sculpted, low-poly skinned body with pixel textures, on the shared species framework (it
// replaces the quadruped greybox; the profile's legs still set the lopsided stance).
//
// #360 (round 1): the Yankee folklore grazer whose legs are shorter on one side, so it can only circle a hill one
// way. A heavy barrel-bodied beast the size of a pony (back 1.1 m, nose to rump 1.5 m), high withers, a long boar
// head carried low as it grazes, a stiff dark bristle mane from the poll to the rump, cloven hooves (its lopsided
// cloven prints), amber eyeshine.
// #367 (round 2, look critic): fur repainted as strand clumps that run down the flanks and back along the spine; a
// carved face: a heavy brow 3 cm proud of the eyes over sockets painted #5a3a2a, a broad wrinkled snout plate in
// #d0b098 / #c8a888 with 2-texel nostril slits, a downturned lip line with teeth showing, ivory tusks and horns that
// curl forward; legs 1.6x thicker with 8-sided bevelled forearms and gaskins, broad split hooves 15 cm across;
// the short (left, uphill) legs 35% shorter with a lower, more bent knee; a heavier tail tuft; value carved into
// the hide (lit top planes, shadowed undersides).
//
// #369 (round 4, director): wet clumped strand fur painted as tapered, curving clumps with a lit edge and dark
// partings (64 px tile, 64 texels/m), extra fringe cards along the belly and down the haunches; a more carved face
// (a heavier brow with modelled furrows between, a lit pale brow top, lower-lid pouches, flared nostrils, snout
// wrinkles and a crease from nostril to mouth); tusks that sweep forward out of the jaw for a charge; violet fill on
// the shadow side; and a programmatic gait that reads the ground: on a hillside with its short legs uphill it walks
// level and even, on flat ground it leans to its short side and hobbles (a dip and a small roll on each short-leg
// step, the long legs reaching a little further), and the 'aggress' charge carries the head low with tusks forward.
//
// Forward is -Z (the framework's heading: mesh.rotation.y = agent.heading); built facing +Z and turned inside.
// The creature's left is the short side. Units are metres; the origin is on the ground under its middle.
// animate(dt, speed m/s, state): a walk, a trot and a rocking flee gallop, the head down to graze (feed, roam
// pauses), the head up to listen (observe, stalk, investigate), and the huff-and-stamp display.

const CELL = 0.019;
const SOLE = 0.098;          // the hoof sole sits this far below the hand / foot joint
const EYE = (s) => [s * 0.08, 0.01, 0.095];   // #372 the eye (head space): below the brow's lower edge, so it shows head-on
const SHORT = 0.8;           // the short legs' lower segments at most this fraction of the long ones (director, after #360: a
                             // shorter permanent lean, about half the old 27 degrees, so flat-ground animation reads; was 0.6)

// ---- skeleton ---------------------------------------------------------------------------------
// Built facing +Z: the creature's LEFT is +X.
function rig(k) {   // k: the short legs' lower-segment length as a fraction of the long ones
  return [
    ['hips', null, [0, 0.76, -0.42]],
    ['spine', 'hips', [0, 0.05, 0.28]],
    ['chest', 'spine', [0, 0.03, 0.3]],
    ['neck', 'chest', [0, 0.05, 0.2]],
    ['head', 'neck', [0, -0.06, 0.22]],
    ['jaw', 'head', [0, -0.085, 0.05]],
    ['tail1', 'hips', [0, 0.04, -0.2]],
    ['tail2', 'tail1', [0, -0.15, -0.15]],
    ['tail3', 'tail2', [0, -0.2, -0.06]],
    ...['L', 'R'].flatMap((side) => {
      const s = side === 'L' ? 1 : -1, f = side === 'L' ? k : 1, b = side === 'L' ? 1 : 0;   // b: the short legs crouch, knees out of line
      return [
        [`upperArm${side}`, 'chest', [s * 0.15, -0.14, 0.04]],
        [`forearm${side}`, `upperArm${side}`, [s * 0.03, -0.25 * f, -0.03 + 0.07 * b]],
        [`hand${side}`, `forearm${side}`, [s * 0.05, -0.33 * f, 0.03 - 0.07 * b]],
        [`thigh${side}`, 'hips', [s * 0.15, -0.06, 0.02]],
        [`shin${side}`, `thigh${side}`, [s * 0.03, -0.24 * f, 0.09 + 0.05 * b]],
        [`ankle${side}`, `shin${side}`, [s * 0.03, -0.22 * f, -0.11 - 0.05 * b]],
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

/** An 8-sided bevelled limb from a to b (radius ra to rb): flat facets that catch a highlight, as the bible's trunks. */
function octLimb(a, b, ra, rb) {
  const ba = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...ba), n = ba.map((v) => v / L);
  let e1 = [n[1] * 1 - n[2] * 0, n[2] * 0 - n[0] * 1, 0];   // n x z
  const l1 = Math.hypot(...e1) || 1; e1 = e1.map((v) => v / l1);
  const e2 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]];
  return (x, y, z) => {
    const p = [x - a[0], y - a[1], z - a[2]], h = p[0] * n[0] + p[1] * n[1] + p[2] * n[2];
    const r = ra + (rb - ra) * Math.min(1, Math.max(0, h / L));
    const q = [p[0] - n[0] * h, p[1] - n[1] * h, p[2] - n[2] * h];
    const u = Math.abs(q[0] * e1[0] + q[1] * e1[1] + q[2] * e1[2]), v = Math.abs(q[0] * e2[0] + q[1] * e2[1] + q[2] * e2[2]);
    const dc = Math.max(u, v, (u + v) * 0.7071) - r, da = Math.max(-h, h - L);
    return Math.hypot(Math.max(dc, 0), Math.max(da, 0)) + Math.min(Math.max(dc, da), 0);
  };
}

// ---- the sculpt -------------------------------------------------------------------------------
function sculpt(J) {
  const parts = [], hooves = [];
  const E = (bone, c, r, k = 0.05) => parts.push({ bone, f: ellipsoid(c, r), k, c, R: Math.max(...r) });
  const seg = (bone, a, b, ra, rb, k, f) => parts.push({ bone, f, k,
    c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], R: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2 + Math.max(ra, rb) * 1.1 });
  const C = (bone, a, b, ra, rb, k = 0.04) => seg(bone, a, b, ra, rb, k, capsule(a, b, ra, rb));
  const O = (bone, a, b, ra, rb, k = 0.03) => seg(bone, a, b, ra, rb, k, octLimb(a, b, ra, rb));
  const H = J.head, Jw = J.jaw;
  // Torso: a deep barrel, high withers over the shoulders, a sagging belly, square haunches, muscle masses.
  E('spine', add(J.spine, [0, -0.07, 0]), [0.24, 0.23, 0.36], 0.08);
  E('spine', add(J.spine, [0, -0.17, 0.02]), [0.2, 0.12, 0.26], 0.07);             // the belly hangs
  E('chest', add(J.chest, [0, -0.08, 0.02]), [0.22, 0.26, 0.24], 0.08);            // deep chest
  E('chest', add(J.chest, [0, 0.06, -0.04]), [0.15, 0.1, 0.22], 0.07);             // withers hump
  E('hips', add(J.hips, [0, -0.03, 0.02]), [0.22, 0.21, 0.22], 0.08);               // rump
  E('hips', add(J.hips, [0, 0.05, -0.03]), [0.12, 0.06, 0.14], 0.06);              // croup
  E('chest', add(J.chest, [0, -0.2, 0.17]), [0.12, 0.11, 0.09], 0.06);             // brisket
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? 1 : -1, j = (n) => J[`${n}${side}`];
    // Shoulder blade and triceps, haunch and gaskin: big masses that take a lit top and a shadowed underside.
    E('chest', add(J.chest, [s * 0.17, 0.0, 0.02]), [0.09, 0.2, 0.16], 0.05);                     // shoulder blade
    E(`upperArm${side}`, add(j('upperArm'), [0, -0.06, 0.02]), [0.155, 0.22, 0.19], 0.06);           // the arm mass
    E(`upperArm${side}`, add(j('upperArm'), [0, -0.1, -0.07]), [0.115, 0.14, 0.1], 0.05);           // triceps
    // #372 (critic: thin even columns) forelimbs about 1.4x thicker, with the forearm's extensor mass in front so the
    // limb carries a lit front plane and a shadowed back; the hind legs 1.2x
    O(`upperArm${side}`, j('upperArm'), j('forearm'), 0.165, 0.145, 0.05);
    E(`forearm${side}`, j('forearm'), [0.13, 0.115, 0.125], 0.03);                                     // thick knee
    O(`forearm${side}`, j('forearm'), j('hand'), 0.145, 0.095, 0.03);                                   // 8-sided forearm
    E(`forearm${side}`, add(j('forearm'), [0, -0.09, 0.045]), [0.1, 0.13, 0.075], 0.04);              // extensor bulge
    E(`thigh${side}`, add(j('thigh'), [0, -0.08, -0.01]), [0.13, 0.2, 0.16], 0.06);                  // haunch
    O(`thigh${side}`, j('thigh'), j('shin'), 0.14, 0.11, 0.05);                                         // gaskin
    O(`shin${side}`, j('shin'), j('ankle'), 0.11, 0.075, 0.03);
    E(`ankle${side}`, add(j('ankle'), [0, 0.01, -0.025]), [0.075, 0.08, 0.08], 0.025);               // hock
    O(`ankle${side}`, j('ankle'), j('foot'), 0.075, 0.07, 0.025);
    // #372 Big clawed feet (sidehill2): a heavy pastern into three splayed toes, 20 cm across, a heel pad behind; the
    // claws themselves are bone meshes (see the build) that curl down off each toe.
    for (const [bone, tip] of [[`hand${side}`, j('hand')], [`foot${side}`, j('foot')]]) {
      C(bone, tip, add(tip, [0, -0.045, 0.02]), 0.072, 0.076, 0.03);
      E(bone, add(tip, [0, -SOLE + 0.036, -0.025]), [0.07, 0.036, 0.06], 0.015);   // heel pad
      for (const t of [-1, 0, 1]) {
        const c = add(tip, [t * 0.058, -SOLE + 0.03, 0.06 + (t ? 0 : 0.02)]);
        E(bone, c, [0.036, 0.03, 0.07], 0.012);
        hooves.push(c);
      }
      E(bone, add(tip, [0, -0.03, -0.05]), [0.022, 0.02, 0.026], 0.012);
      hooves.push(add(tip, [0, -0.03, -0.05]));
    }
  }
  // Neck: thick, carried forward and down, a heavy dewlap under the throat.
  C('neck', add(J.chest, [0, 0.03, 0.06]), add(H, [0, 0.01, -0.06]), 0.2, 0.11, 0.07);
  E('neck', add(J.neck, [0, -0.11, 0.0]), [0.06, 0.07, 0.1], 0.05);
  // Head: a broad cranium, a long boar muzzle with a flat top plate, a snout disc, a heavy brow over deep sockets.
  E('head', add(H, [0, 0.03, -0.02]), [0.1, 0.095, 0.11], 0.04);
  // #374 (critic: head-on it read as a pig mask) the muzzle is long and droops: it narrows and turns down to a heavy
  // nose pad over the lip, no round snout disc.
  C('head', add(H, [0, -0.01, 0.05]), add(H, [0, -0.07, 0.27]), 0.09, 0.06, 0.04);
  E('head', add(H, [0, -0.005, 0.18]), [0.072, 0.04, 0.12], 0.03);                    // the snout plate
  E('head', add(H, [0, -0.088, 0.305]), [0.056, 0.046, 0.034], 0.025);                // the drooping nose pad
  for (const s of [-1, 1]) {
    C('head', add(H, [s * 0.1, 0.058, 0.085]), add(H, [s * 0.016, 0.066, 0.155]), 0.044, 0.036, 0.02);   // brow ridge (#374 lower and further out: it overhangs the eye and shades the socket)
    C('head', add(H, [s * 0.022, 0.082, 0.085]), add(H, [s * 0.014, 0.112, 0.0]), 0.013, 0.01, 0.01);     // #369 furrow ridges climbing between the brows
    E('head', add(H, [s * 0.078, -0.016, 0.098]), [0.024, 0.011, 0.018], 0.008);                         // #369 lower-lid pouch under the eye (#372 lower: the eye shows)
    E('head', add(H, [s * 0.03, -0.082, 0.325]), [0.02, 0.016, 0.014], 0.01);                           // nostril rim (#374 on the drooping pad)
    E('head', add(H, [s * 0.066, -0.03, 0.06]), [0.045, 0.05, 0.065], 0.03);          // cheeks
    C('head', add(H, [s * 0.065, 0.08, -0.06]), add(H, [s * 0.13, 0.13, -0.14]), 0.032, 0.008, 0.02);    // ears swept back
  }
  C('jaw', add(Jw, [0, 0.0, -0.03]), add(Jw, [0, -0.045, 0.2]), 0.058, 0.04, 0.03);   // #374 the jaw follows the drooping muzzle
  E('jaw', add(Jw, [0, -0.045, 0.02]), [0.055, 0.04, 0.065], 0.03);                   // the jowl
  // Tail: a thick root tapering, then a heavier club the tuft grows from.
  C('tail1', add(J.tail1, [0, 0.02, 0.06]), J.tail2, 0.05, 0.034, 0.04);
  C('tail2', J.tail2, J.tail3, 0.034, 0.026, 0.025);
  C('tail3', J.tail3, add(J.tail3, [0, -0.12, 0.0]), 0.03, 0.036, 0.015);
  // Carved: deep sockets under the brow, nostril slits, a downturned mouth line, the inside of the ears.
  const carve = [];
  const sph = (c, r) => (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;
  const lips = [];
  for (const s of [-1, 1]) {
    carve.push([sph(add(H, EYE(s)), 0.026), 0.01]);   // #372 the socket, under the brow's overhang
    carve.push([capsule(add(H, [s * 0.014, -0.074, 0.34]), add(H, [s * 0.04, -0.1, 0.33]), 0.007, 0.006), 0.004]);   // #374 nostril slits, angled down
    carve.push([capsule(add(H, [s * 0.05, -0.09, 0.29]), add(H, [s * 0.088, -0.115, 0.15]), 0.006, 0.007), 0.004]);   // #369 nostril-to-mouth crease
    const front = add(H, [s * 0.012, -0.124, 0.285]), corner = add(H, [s * 0.082, -0.142, 0.07]);   // the lip line falls to the corners
    carve.push([capsule(front, corner, 0.011, 0.014), 0.006]);
    lips.push([front, corner]);
    carve.push([capsule(add(H, [s * 0.075, 0.09, -0.07]), add(H, [s * 0.125, 0.13, -0.13]), 0.016, 0.004), 0.006]);
  }
  carve.push([capsule(add(H, [0, 0.082, 0.09]), add(H, [0, 0.11, 0.0]), 0.008, 0.006), 0.004]);   // #369 the groove between the furrows
  // #374 the cross wrinkles went (head-on they drew a smile across the snout)
  return { parts, carve, hooves, lips, sdf: fieldOf(parts, carve) };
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
    for (let far = 0.18, tries = 0; tries < 2 && !acc.some((v) => v > 0); tries++, far = Infinity) {   // a stray vertex falls back to every shape
      parts.forEach((p, k) => {
        if (Math.hypot(x - p.c[0], y - p.c[1], z - p.c[2]) - p.R > far) return;
        const d = Math.max(0, p.f(x, y, z)) + 0.008;
        acc[idx[k]] += 1 / (d * d * d * d);
      });
    }
    const top = [...acc.keys()].filter((j) => acc[j] > 0).sort((a, b) => acc[b] - acc[a]).slice(0, 4);
    let tot = 0; for (const j of top) tot += acc[j];
    top.forEach((j, k) => { si[i * 4 + k] = j; sw[i * 4 + k] = acc[j] / tot; });
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
}

// ---- baked shading: occlusion from the sculpt, then value carving: lit top planes, shadowed undersides ----
function shade(geo, sdf) {
  const pos = geo.attributes.position, n = pos.count, col = new Float32Array(n * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nm = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (let t = 0; t < n; t += 3) {
    a.fromBufferAttribute(pos, t); b.fromBufferAttribute(pos, t + 1); c.fromBufferAttribute(pos, t + 2);
    nm.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)).normalize();
    for (let k = 0; k < 3; k++) {
      const p = [a, b, c][k];
      let occ = 0;
      for (const [h, w] of [[0.02, 0.5], [0.045, 0.3], [0.09, 0.2]]) { const d = sdf(p.x + nm.x * h, p.y + nm.y * h, p.z + nm.z * h); occ += Math.max(0, (h - d) / h) * w; }
      const ao = Math.max(0.3, 1 - occ * 1.25);
      const carve = nm.y > 0.35 ? 1.12 : nm.y < -0.35 ? 0.62 : 0.88;            // three bands: top planes, sides, undersides
      const legs = p.y < 0.4 ? 0.75 + 0.25 * (p.y / 0.4) : 1;                    // legs darken toward the hooves
      const v = Math.min(1.1, ao * carve * legs);
      const cool = 1 - v;                                                       // shadows lean violet, lights warm
      col.set([v * (1 - 0.16 * cool), v * (1 - 0.15 * cool), v * (1 + 0.3 * cool)], (t + k) * 3);   // #369 undersides lean violet (#2a1a6a fill)
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

// ---- pixel textures: body 64 texels/m (32 px tiles at 2 tiles/m), face 128 texels/m (64 px tiles) ------------
const FUR = { root: '#3a2814', crease: '#5a3a2a', mid: '#6a4a28', tip: '#a07a48', reed: '#c8a868', pale: '#d0b098', beige: '#c8a888', bone: '#e0dcd0', floor: '#0c0b1e' };
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const dith = (x, y, t) => BAYER[((y % 4) + 4) % 4][((x % 4) + 4) % 4] < t * 16;

/** Strand clumps (bible, #368 flowing): rows of tapered clumps, 3 texels at the root narrowing to 1 at the tip,
 *  8-12 long, swaying a texel along their length, each overlapping the roots of the row below like shingles, with
 *  every column's rows offset so no edges line up (no brick or checkerboard). Root, body and tip bands with one
 *  Bayer texel at each change; strands run down v (the body's UVs hang them from the spine down the flanks). */
function strandTexture(name, ramp, seed, focal = null) {
  return pixelTexture(name, 32, 32, (g, px, r, w, h) => {
    g.fillStyle = ramp[0]; g.fillRect(0, 0, w, h);
    for (let x0 = 0, col = 0; x0 < w; col++) {
      const step = 2 + (r() < 0.5 ? 1 : 0), phase = Math.floor(r() * 8), sway = r() < 0.5 ? -1 : 1;
      for (let row = -1; row < 5; row++) {
        const y0 = row * 7 + phase + Math.floor(r() * 2), len = 8 + Math.floor(r() * 5);
        for (let k = 0; k < len; k++) {
          const t = k / (len - 1), wdt = t < 0.45 ? 3 : t < 0.8 ? 2 : 1, xs = x0 + (t > 0.5 ? sway : 0);
          for (let i = 0; i < wdt; i++) {
            let c = t < 0.18 ? 1 : t < 0.7 ? 2 : 3;
            if (t >= 0.6 && t < 0.7 && dith(xs + i, y0 + k, 0.5)) c = 3;
            if (t >= 0.1 && t < 0.18 && dith(xs + i, y0 + k, 0.5)) c = 2;
            if (i === wdt - 1 && wdt > 1 && c > 1) c -= 1;                       // the clump's shadowed edge
            px(xs + i, y0 + k, ramp[c]);
          }
        }
      }
      x0 += step;
    }
    focal?.(px, r, w, h);
  }, { seed });
}

/** #368 The hide's UVs wrap round the body's long axis, so strands hang continuously from the spine down both
 *  flanks (a parting along the spine) instead of switching direction from facet to facet (that made the brick look).
 *  u runs along the body (or across, on faces that look forward or back), v is the arc from the belly up. */
function cylinderUV(geo, mats, yc = 0.62, R = 0.3, ppm = 2) {
  const p = geo.attributes.position, uv = geo.attributes.uv;
  const nm = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const gr of geo.groups) {
    if (!mats.includes(gr.materialIndex)) continue;
    for (let t = gr.start; t < gr.start + gr.count; t += 3) {
      a.fromBufferAttribute(p, t); b.fromBufferAttribute(p, t + 1); c.fromBufferAttribute(p, t + 2);
      nm.subVectors(b, a).cross(c.clone().sub(a)).normalize();
      const front = Math.abs(nm.z) > 0.8;
      for (let k = 0; k < 3; k++) {
        const q = [a, b, c][k], ang = Math.atan2(q.x, q.y - yc);
        uv.setXY(t + k, (front ? q.x : q.z) * ppm, (Math.PI - Math.abs(ang)) * R * ppm);
      }
    }
  }
  uv.needsUpdate = true;
}
/** #369 Wet clumped fur (director: more realistic within the pixel art): a 64 px tile at 64 texels/m of tapered
 *  clumps, 2-4 texels wide at the root to a 1-texel point, 10-20 long, each curving gently along its length. A clump
 *  flows back along the body as it hangs (a slant toward the rump, as wet hair lies), and
 *  is root-dark where it leaves the hide, mid along its body with a 1-texel lit edge on its left (the light side) and
 *  a shadowed right edge, and a tip-coloured point; the gaps between clumps stay root-dark (the partings). Rows are
 *  painted bottom-up so each clump's tip lies over the roots below, like wet hair lying in shingles. One wet glint
 *  per few clumps (a single straw texel), one burr-matted knot as the focal detail. */
function clumpTexture(name, ramp, seed, focal = null) {
  return pixelTexture(name, 64, 64, (g, px, r, w, h) => {
    g.fillStyle = ramp[0]; g.fillRect(0, 0, w, h);
    for (let row = 9; row >= -1; row--) {
      for (let x0 = Math.floor(r() * 3); x0 < w; x0 += 3 + Math.floor(r() * 2)) {
        const y0 = row * 7 + Math.floor(r() * 5), len = 10 + Math.floor(r() * 11), w0 = 2 + Math.floor(r() * 3);
        let drift = 0; const bend = -0.32 + (r() - 0.5) * 0.18, dark = r() < 0.22;   // strands flow back (-u) as they hang   // a few clumps sit in shadow: a darker body
        for (let k = 0; k < len; k++) {
          const t = k / (len - 1), wd = Math.max(1, Math.round(w0 * (1 - t * 0.85)));
          drift += bend * (0.5 + t);
          const xs = x0 + Math.round(drift) - Math.floor(wd / 2);
          for (let i = 0; i < wd; i++) {
            let c = t < 0.15 ? 1 : t < 0.75 ? 2 : 3;
            if (t >= 0.68 && t < 0.75 && dith(xs + i, y0 + k, 0.5)) c = 3;
            if (t >= 0.1 && t < 0.15 && dith(xs + i, y0 + k, 0.5)) c = 2;
            if (dark && c > 1) c -= 1;
            if (i === wd - 1 && wd > 1 && c > 1) c = 1;                  // the shadowed edge of the clump
            if (i === 0 && wd > 2 && t > 0.25 && t < 0.75) c = 3;       // the lit edge catching the light
            px(xs + i, y0 + k, ramp[c]);
          }
        }
        if (r() < 0.25) px(x0 + Math.round(drift), y0 + Math.floor(len * 0.55), FUR.reed);   // a wet glint
      }
    }
    focal?.(px, r, w, h);
  }, { seed });
}
const hideTexture = () => clumpTexture('gougerHide5', [FUR.root, FUR.crease, FUR.mid, FUR.tip], 3691,
  (px, r) => { const x = 12 + Math.floor(r() * 36), y = 8 + Math.floor(r() * 40); for (let k = 0; k < 6; k++) { px(x + k, y + k, FUR.floor); px(x + k + 1, y + k, FUR.crease); px(x + k - 1, y + k + 1, FUR.root); } });   // one burr-matted knot (the focal detail)
const paleTexture = () => clumpTexture('gougerPale5', [FUR.root, FUR.crease, FUR.mid, FUR.tip], 3692);
/** The head's short hair: shorter clumps (3-6 texels at 128/m) so the brow and cheeks stay readable. */
function headTexture() {
  return pixelTexture('gougerHead2', 64, 64, (g, px, r, w, h) => {
    g.fillStyle = FUR.root; g.fillRect(0, 0, w, h);
    for (let y0 = 0; y0 < h; y0 += 5) for (let x0 = (y0 / 5) % 2; x0 < w; x0 += 3) {
      const len = 3 + Math.floor(r() * 4);
      for (let k = 0; k < len; k++) for (let i = 0; i < 2; i++) px(x0 + i, y0 + k, k === len - 1 ? FUR.tip : i === 0 ? FUR.crease : FUR.mid);
    }
  }, { seed: 3673 });
}
/** The snout plate (#372, critic: a lit plane, not a tan block with glyph marks): bare pale leather, mostly flat
 *  #d0b098, two broad soft folds (a #c8a888 band with one #5a3a2a crease texel row under a #d0b098 lip) and a darker
 *  #c8a888 underside band; dither only at band edges, no pores. The modelled wrinkles carry the rest. */
function snoutTexture() {
  return pixelTexture('gougerSnout4', 64, 64, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const band = (y % 32) / 32;
      let c = band < 0.7 ? FUR.pale : FUR.beige;
      if (band >= 0.64 && band < 0.7 && dith(x, y, 0.5)) c = FUR.beige;
      px(x, y, c);
    }
    // #374 the folds' crease rows went: head-on they drew a smile across the snout
  }, { seed: 3674 });
}
/** Sockets, nostrils, mouth: the face crease colour and its shadow. */
function creaseTexture() {
  return pixelTexture('gougerCrease2', 16, 16, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, dith(x, y, 0.35) ? FUR.root : FUR.crease);
  }, { seed: 3675 });
}
/** Hooves: dark keratin with growth rings and a 1-texel highlight up one side. */
function hoofTexture() {
  return pixelTexture('gougerHoof2', 16, 16, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, y % 5 === 0 ? FUR.root : x === 3 ? FUR.tip : x < 3 ? FUR.crease : FUR.root);
  }, { seed: 3676 });
}
/** Ivory (#372, critic: the tusks read lavender, as horns): bone #c8a888 with a #6a4a28 stained root, #a07a48 growth
 *  rings and a 1-texel #e0dcd0 highlight column; the underside goes violet through vertex colour (boneShade). */
function ivoryTexture() {
  return pixelTexture('gougerIvory3', 8, 32, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = 1 - y / h;   // canvas top is the tip
      let c = t < 0.18 ? FUR.mid : t < 0.4 ? FUR.tip : FUR.beige;
      if (Math.abs(t - 0.18) < 0.04 && dith(x, y, 0.5)) c = FUR.tip;
      if (Math.abs(t - 0.4) < 0.04 && dith(x, y, 0.5)) c = FUR.beige;
      if (y % 6 === 3 && t < 0.85) c = FUR.tip;                                   // growth rings
      if (x === 2 && t > 0.3) c = FUR.bone;                                       // the 1-texel highlight
      px(x, y, c);
    }
  }, { seed: 3677 });
}
/** #372 Bone shading as vertex colour: facets looking down take the violet #2a1a6a fill, the sides a little of it. */
function boneShade(geo) {
  const n = geo.attributes.normal, col = [];
  for (let i = 0; i < n.count; i++) { const y = n.getY(i), c = y < -0.3 ? [0.42, 0.34, 0.8] : y < 0.25 ? [0.85, 0.82, 0.95] : [1, 1, 1]; col.push(...c); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}
/** #372 Claws: a #3a2814 root, #6a4a28 body and a lit #c8a888 point (v up). */
function clawTexture() {
  return pixelTexture('gougerClaw', 4, 16, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = 1 - y / h; px(x, y, t > 0.7 ? (x === 1 ? FUR.bone : FUR.beige) : t > 0.35 ? FUR.mid : FUR.root); }
  }, { seed: 3684 });
}
/** Bristles: stiff dark hair, night-floor root, umber shaft, a fur-tip catch at the end (v up). */
function bristleTexture() {
  return pixelTexture('gougerBristle2', 8, 16, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = 1 - y / h;
      px(x, y, t > 0.82 ? FUR.tip : t > 0.4 ? (x % 3 === 0 ? FUR.mid : FUR.root) : x % 3 === 0 ? FUR.root : FUR.floor);
    }
  }, { seed: 3678 });
}

/** #368 Fur cards: hanging strands (alpha-cut at 0.5), full at the top, ragged lengths at the bottom. */
function fringeTexture() {
  return pixelTexture('gougerFringe', 32, 32, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let x0 = 0; x0 < w; x0 += 2) {
      const len = 14 + Math.floor(r() * 18), sway = r() < 0.5 ? -1 : 1;
      for (let k = 0; k < Math.min(len, h); k++) {
        const t = k / len, xs = x0 + (t > 0.6 ? sway : 0);
        px(xs, k, t < 0.15 ? FUR.root : t < 0.7 ? FUR.mid : FUR.tip);
        if (t < 0.7) px(xs + 1, k, t < 0.3 ? FUR.root : FUR.crease);
      }
    }
  }, { seed: 3683, alpha: true });
}

const GEO = new Map();   // one sculpt per leg ratio
function buildGeometry(k) {
  if (GEO.has(k)) return GEO.get(k);
  const RIG = rig(k), J = jointPositions(RIG);
  const { parts, sdf, hooves, lips } = sculpt(J);
  const raw = surfaceNets(sdf, [-0.44, -0.03, -1.0], [0.44, 1.2, 1.0], CELL, { smooth: 2 });
  {   // drop the odd stray triangle the mesher leaves (a vertex flung far off the surface)
    const P = raw.attributes.position, I = raw.index.array, keep = [];
    const ok = (i) => P.getY(i) <= 1.2 && P.getY(i) >= -0.03 && Math.abs(P.getX(i)) <= 0.44 && Math.abs(P.getZ(i)) <= 1.0;
    const len = (i, j) => Math.hypot(P.getX(i) - P.getX(j), P.getY(i) - P.getY(j), P.getZ(i) - P.getZ(j));
    for (let t = 0; t < I.length; t += 3) {
      const [i, j, kk] = [I[t], I[t + 1], I[t + 2]];
      if (ok(i) && ok(j) && ok(kk) && Math.max(len(i, j), len(j, kk), len(kk, i)) < CELL * 5) keep.push(i, j, kk);
    }
    raw.setIndex(keep);
  }
  const H = J.head;
  const d3 = (c, q) => Math.hypot(c.x - q[0], c.y - q[1], c.z - q[2]);
  const segDist = (c, a, b) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = Math.max(0, Math.min(1, ((c.x - a[0]) * ab[0] + (c.y - a[1]) * ab[1] + (c.z - a[2]) * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2))); return d3(c, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]); };
  const eyes = [-1, 1].map((s) => add(H, EYE(s)));
  const nostrils = [-1, 1].map((s) => add(H, [s * 0.027, -0.087, 0.336]));
  // Materials: 0 hide, 1 pale belly and throat, 2 head hair, 3 snout plate, 4 hooves, 5 crease (sockets, nostrils, mouth).
  const geo = facetUV(raw, 2, (c, nm) => {
    if (c.y < 0.4 && hooves.some((q) => d3(c, q) < 0.092)) return 4;
    const hx = c.x - H[0], hy = c.y - H[1], hz = c.z - H[2];
    if (hz > -0.15) {
      if (eyes.some((q) => d3(c, q) < 0.042) && hy < 0.05) return 5;
      if (hy > -0.01 && hy < 0.045 && Math.abs(hx) > 0.035 && Math.abs(hx) < 0.125 && hz > 0.05 && hz < 0.135 && nm.y < 0.2) return 5;   // #374 the socket under the brow, #5a3a2a
      if (nostrils.some((q) => d3(c, q) < 0.014)) return 5;
      if (lips.some(([a, b]) => segDist(c, a, b) < 0.017)) return 5;
      if (nm.y > 0.25 && [-1, 1].some((k) => segDist(c, add(H, [k * 0.1, 0.058, 0.085]), add(H, [k * 0.016, 0.066, 0.155])) < 0.042)) return 3;   // #374 the lit brow ridges only
      if (hy > -0.02 && hz < 0.16 && Math.abs(hx) < 0.13) return 5;   // #374 under and between the brows: the dark socket band   // #369 the lit pale brow top
      const lipY = -0.142 + (hz - 0.07) / 0.215 * 0.018;
      if (hz > 0.16 && hy > lipY + 0.01 && Math.abs(hx) < 0.11 && (nm.y > -0.2 || hz > 0.28)) return 3;
      if (c.z > J.neck[2] + 0.05) return 2;
    }
    if ((nm.y < -0.4 && c.y > 0.4 && c.y < 0.75) || (c.z > J.chest[2] && c.y < J.chest[1] - 0.12 && nm.z > 0.1)) return 1;
    return 0;
  });
  cylinderUV(geo, [0, 1], 0.62, 0.3, 1);   // #369 one 64 px tile per metre: 64 texels/m
  shade(geo, sdf);
  skin(geo, parts, RIG.map(([name]) => name));
  const out = { geo, J, RIG, sdf, lips };
  GEO.set(k, out);
  return out;
}

// ---- procedural animation ---------------------------------------------------------------------
/** #369 Gait logic. `stance` = { roll, setLean(angle), root }: roll is the lean that puts all four feet on flat
 *  ground (negative: toward its short left side). Each tick the ground across the beast is sampled (left minus right,
 *  as the same kind of angle; root.userData.crossSlope overrides it, e.g. the look-dev hillside). The body leans by
 *  roll minus that slope: on a hillside that matches its legs (short side uphill) it stands level and walks evenly
 *  and fluidly, hunched a little into the slope; on flat ground it keeps the full lean and hobbles: each short-leg
 *  step dips and rolls it a few centimetres toward the short side, nods the head, and the long legs reach 12%
 *  further than the short ones. With the short legs downhill it leans further still (it can't go that way well).
 *  #372 On a slope steeper than its legs (the 25-35 degree hillsides it lives on) the body stays level and the uphill
 *  legs fold (crouch, an angle of extra slope taken up, at most CROUCH_MAX): on a 29 degree slope the short legs stand
 *  at about 60-70% of the long ones. Past that the body tips with the ground, so all four feet stay down. */
export const CROUCH_MAX = 0.45;
const HUNCH = { spine: 0, chest: 0.07, neck: 0.3, head: 0.06, fore: 0.08 };   // #372 the rest hunch (radians)
export function gaitFor(roll, cross) {
  const flush = roll - cross, s = roll < 0 ? 1 : -1;   // flush: the lean that keeps all four feet on the ground
  let lean, crouch = 0;
  if (flush * s > 0) { crouch = Math.min(CROUCH_MAX, Math.abs(flush)); lean = flush - crouch * s; }
  else lean = roll < 0 ? Math.max(2 * roll, flush) : Math.min(2 * roll, flush);
  const hobble = roll ? Math.min(1.5, Math.max(0, lean / roll)) : 0;
  return { lean, hobble, hill: 1 - Math.min(1, hobble), crouch };
}

function createAnimator(body, bones, stance = null) {
  const rest = Object.fromEntries(Object.entries(bones).map(([k, b]) => [k, b.quaternion.clone()]));
  const restY = body.position.y;
  let phase = 0, t = 0, move = 0, graze = 0, alert = 0, st = 0, chew = 0, look = 0, lookT = 3, low = 0, paw = 0;   // #460 low: head down (threat, dazed)
  const e = new THREE.Euler(), q = new THREE.Quaternion();
  const rot = (name, x = 0, y = 0, z = 0) => { e.set(x, y, z); bones[name].quaternion.copy(rest[name]).multiply(q.setFromEuler(e)); };
  const s = { clip: 'idle', gait: { lean: stance?.roll ?? 0, hobble: 1, hill: 0, crouch: 0, cross: 0 } };
  // #372 the uphill legs fold to take up a slope steeper than they were made for: the height the short soles must
  // rise (d), then the fold angle of each short leg that gives it (two segments tipped +/-a lose len * (1 - cos a))
  // The fold is solved on the short legs' real segments (their rest offsets in y/z, rotated as the rot() calls below
  // rotate them): bisect the angle until the leg is d shorter.
  const R = Object.fromEntries((stance?.rig ?? []).map(([n, , o]) => [n, o]));
  const height = (segs, rots) => segs.reduce((y, [sy, sz], i) => y + sy * Math.cos(rots[i]) - sz * Math.sin(rots[i]), 0);
  const fore = R.forearmL ? [[R.forearmL[1], R.forearmL[2]], [R.handL[1], R.handL[2]]] : null;
  const hind = R.shinL ? [[R.shinL[1], R.shinL[2]], [R.ankleL[1], R.ankleL[2]], [R.footL[1], R.footL[2]]] : null;
  const b0 = HUNCH.fore + HUNCH.chest;
  const foreAt = (a) => [b0 - a, b0 + a], hindAt = (a) => [-a, a, 0];
  const fold = (segs, at, d) => {
    if (!segs || d <= 0) return 0;
    const h0 = height(segs, at(0));
    let lo = 0, hi = 1.3;
    for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (height(segs, at(m)) - h0 > d) hi = m; else lo = m; }   // the leg's drop is negative: folding raises it
    return (lo + hi) / 2;
  };
  let crouchD = 0, aFore = 0, aHind = 0;
  let cross = 0;
  s.animate = (dt, speed = 0, state = 'roam') => {
    t += dt;
    // #369 read the ground across the beast (its left is root-local -X), then lean and gait from it
    if (stance) {
      const root = stance.root, o = root.userData.crossSlope;
      let c = o ?? 0;
      if (o == null && root.parent) {
        const h = root.rotation.y, lx = -Math.cos(h), lz = Math.sin(h), x = root.position.x, z = root.position.z;
        c = -Math.atan2(groundAt(x + lx * 0.4, z + lz * 0.4) - groundAt(x - lx * 0.4, z - lz * 0.4), 0.8);
      }
      cross += (c - cross) * Math.min(1, dt * 3);
      s.gait = { ...gaitFor(stance.roll, cross), cross };
      const r0 = Math.abs(stance.roll);
      crouchD = stance.w * (Math.tan(r0 + s.gait.crouch) - Math.tan(r0));
      aFore = fold(fore, foreAt, crouchD); aHind = fold(hind, hindAt, crouchD);
    }
    const G = s.gait, hob = stance ? G.hobble : 0, hill = stance ? G.hill : 0;
    const charging = state === 'aggress' || state === 'charge';   // #434 the ladder's attack
    const threat = state === 'threat', dazed = state === 'dazed';   // #460 the threat display / the set-up, and stunned on a trunk
    low += ((threat || dazed ? 1 : 0) - low) * Math.min(1, dt * 6); paw = threat ? paw + dt : 0;
    const moving = speed > 0.12, run = speed > 3.2;
    move += ((moving ? 1 : 0) - move) * Math.min(1, dt * 6);
    const grazing = (state === 'feed' || state === 'roam' || state === 'return') && !moving;
    const listening = state === 'observe' || state === 'stalk' || state === 'investigate' || state === 'alert';   // #434 alert: head up
    graze += ((grazing ? 1 : 0) - graze) * Math.min(1, dt * 2.5);
    alert += ((listening || state === 'display' || state === 'flee' ? 1 : 0) - alert) * Math.min(1, dt * 5);
    st = state === 'display' ? st + dt : 0;
    s.clip = state === 'display' ? 'display' : run && moving ? 'gallop' : moving ? 'walk' : grazing ? 'graze' : listening ? 'listen' : 'idle';
    const stride = (run ? 1.6 : speed > 1.6 ? 1.0 : 0.7) * (1 + 0.15 * hill);   // #369 a longer, easier stride on its hillside
    phase += (speed * dt) / stride * Math.PI * 2;
    const A0 = move * (run ? 0.75 : 0.42);
    const off = run ? { upperArmL: 0, upperArmR: 0.5, thighL: Math.PI, thighR: Math.PI + 0.5 } : { upperArmL: 0, upperArmR: Math.PI, thighL: Math.PI * 1.5, thighR: Math.PI * 0.5 };
    const sp = (k) => Math.sin(phase + k), cp = (k) => Math.cos(phase + k);
    for (const side of ['L', 'R']) {
      const fa = off[`upperArm${side}`], ha = off[`thigh${side}`];
      const A = A0 * (1 + (side === 'L' ? -0.12 : 0.12) * Math.min(1, hob));   // #369 the long legs reach further
      const cf = side === 'L' ? aFore : 0, ch = side === 'L' ? aHind : 0;   // #372 the uphill legs folded
      rot(`upperArm${side}`, -sp(fa) * A * 0.8 + HUNCH.fore - cf);   // #372 the shoulders sit forward of the feet
      rot(`forearm${side}`, Math.max(0, cp(fa)) * A * 1.3 + 2 * cf);
      rot(`hand${side}`, -Math.max(0, cp(fa)) * A * 0.7 - cf - HUNCH.fore - HUNCH.chest);   // the hoof sole stays flat
      rot(`thigh${side}`, sp(ha) * A * 0.7 - ch);
      rot(`shin${side}`, -Math.max(0, cp(ha)) * A * 0.8 + 2 * ch);
      rot(`ankle${side}`, Math.max(0, cp(ha)) * A * 0.9 - ch);
      rot(`foot${side}`, -sp(ha) * A * 0.3);
    }
    if (st > 0) {   // the huff-and-stamp display: the front legs stamp in turn, the head tosses
      for (const [side, k] of [['L', 0], ['R', Math.PI]]) {
        const lift = Math.max(0, Math.sin(st * 8 + k));
        rot(`upperArm${side}`, -lift * 0.7); rot(`forearm${side}`, lift * 1.2); rot(`hand${side}`, -lift * 0.4);
      }
    }
    if (paw > 0) {   // #460 one front hoof scrapes back through the litter, over and over
      const k = Math.max(0, Math.sin(paw * 7));
      rot('upperArmR', 0.55 * k - 0.2); rot('forearmR', 0.9 * k); rot('handR', -0.3 * k);
    }
    lookT -= dt;
    if (lookT <= 0) { look = (Math.random() - 0.5) * 0.9; lookT = 2 + Math.random() * 4; }
    chew += dt * (grazing ? 7 : 0);
    const breath = Math.sin(t * (st > 0 ? 6 : 1.6)) * 0.025;
    const toss = st > 0 ? Math.max(0, Math.sin(st * 4)) * 0.35 : 0;
    const gallopRock = run ? Math.sin(phase) * 0.12 * move : 0;
    // #369 the short-leg step: the short fore leg plants (sin > 0 of its phase) and the body drops onto it
    const shortStep = Math.max(0, Math.sin(phase)) * move * Math.min(1, hob) * (run ? 0.5 : 1);
    const charge = charging ? move : 0;
    // #372 the hunch (sidehill2): withers forward and down, the neck carried low off them, the head brought back up so
    // the snout looks ahead out from under the brow; alert lifts it only part way
    rot('spine', breath + gallopRock * 0.5 - 0.06 * hill * move - HUNCH.spine - 0.14 * low);   // #480 the wind-up: forequarters dropped
    rot('chest', -breath * 0.5 - gallopRock * 0.4 + 0.08 * hill * move + HUNCH.chest);   // hunched into the slope
    rot('neck', HUNCH.neck + graze * 0.8 - alert * 0.2 + (run ? 0.15 : 0) * move - toss + Math.sin(t * 0.8) * 0.03 * (1 - move)
      + 0.05 * shortStep + 0.1 * hill * move + 0.3 * charge + 0.45 * low, look * 0.5 * (1 - move) + (dazed ? Math.sin(t * 5) * 0.3 * low : 0));
    rot('head', HUNCH.head + graze * 0.25 - alert * 0.1 + toss * 0.5 - 0.5 * charge - 0.5 * low, look * 0.35 * (1 - move), Math.sin(t * 0.7) * 0.04 * (1 - move));   // charge: head low, snout and tusks level
    // The mouth hangs a little open so the teeth show; it chews when grazing and gapes in the display.
    rot('jaw', 0.1 + (grazing ? Math.max(0, Math.sin(chew)) * 0.08 : st > 0 ? Math.max(0, Math.sin(st * 8)) * 0.25 : paw > 0 ? Math.max(0, Math.sin(paw * 3.5)) * 0.2 : 0));
    const swish = Math.sin(t * (moving ? 5 : 1.3)) * (moving ? 0.35 : 0.22);
    rot('tail1', 0.15 + (run ? -0.6 : 0) * move + alert * -0.2, swish * 0.4);
    rot('tail2', 0.1, swish * 0.7);
    rot('tail3', 0.05, swish);
    body.position.y = restY + (run ? Math.abs(Math.sin(phase)) * 0.07 : Math.abs(Math.sin(phase * 2)) * 0.012) * move - 0.022 * shortStep - 0.06 * low;   // #480 crouched low in the wind-up
    stance?.setLean(G.lean + Math.sign(stance.roll) * 0.035 * shortStep, crouchD);   // a small roll onto the short side with the dip
  };
  return s;
}

// ---- build ------------------------------------------------------------------------------------
/** A faceted cone bent along its length (bend > 0 curls the tip toward -Z). */
function bentCone(len, r, bend, sides = 6, segs = 4) {
  const g = new THREE.ConeGeometry(r, len, sides, segs); g.translate(0, len / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const tt = p.getY(i) / len; p.setZ(i, p.getZ(i) - tt * tt * len * bend); }
  g.computeVertexNormals(); return g;
}
/** A tapered, 6-sided swept horn along points (bevelled facets, v from root to tip). */
function sweptHorn(points, r0, r1, sides = 6, segs = 10) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const fr = curve.computeFrenetFrames(segs, false), pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, c = curve.getPointAt(t), r = r0 + (r1 - r0) * t ** 0.8;
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2, n = fr.normals[i].clone().multiplyScalar(Math.cos(a)).add(fr.binormals[i].clone().multiplyScalar(Math.sin(a)));
      pos.push(c.x + n.x * r, c.y + n.y * r, c.z + n.z * r); uv.push(j / sides, t);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + sides + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const flat = g.toNonIndexed(); flat.computeVertexNormals();
  return flat;
}

/** #416 A bone's rigid mesh children that share a material (and attribute layout) merged into one mesh in the bone's
 * space: they move with the bone exactly as before, but cost one draw instead of one each. Named parts merge too. */
function mergeRigidParts(bone) {
  const groups = new Map();
  for (const m of bone.children) {
    if (!m.isMesh || m.isSkinnedMesh || m.children.length || Array.isArray(m.material)) continue;
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    const key = `${m.material.uuid}|${Object.keys(g.attributes).sort().join(',')}`;
    if (!groups.has(key)) groups.set(key, { mat: m.material, parts: [], geos: [] });
    m.updateMatrix(); g.applyMatrix4(m.matrix);
    const e = groups.get(key); e.parts.push(m); e.geos.push(g);
  }
  for (const { mat, parts, geos } of groups.values()) {
    if (parts.length < 2) continue;
    const geo = mergeGeometries(geos); if (!geo) continue;
    for (const p of parts) bone.remove(p);
    const m = new THREE.Mesh(geo, mat); m.name = `${parts[0].name || 'gouger-part'}~merged`; bone.add(m);
  }
}

/** The Sidehill Gouger body for a profile (legs.left / legs.right give the lopsided stance). */
export function buildGougerModel(profile = {}) {
  if (typeof document === 'undefined') return buildQuadruped(profile);   // node tests: no canvas for pixel textures
  const left = profile.legs?.left ?? 0.42, right = profile.legs?.right ?? 0.62;
  const k = Math.round(Math.min(SHORT, left / right) * 100) / 100;
  const { geo, J, RIG, sdf, lips } = buildGeometry(k);
  const root = new THREE.Group(); root.name = `cryptid-${profile.id ?? 'gouger'}`;
  // The stance: the short side's feet stand higher, so the whole body leans until all four are on the ground.
  const sole = (side) => [J[`hand${side}`][0], J[`hand${side}`][1] - SOLE];
  const [xL, yL] = sole('L'), [xR, yR] = sole('R');
  const roll = -Math.atan2(yL - yR, xL - xR);
  const stance = new THREE.Group(); stance.name = 'gouger-stance';
  stance.rotation.set(0, Math.PI, 0);   // built facing +Z; the framework's forward is -Z
  const lean = new THREE.Group(); lean.name = 'gouger-lean';
  // #369 any lean: the mid-point between the two sides' soles stays on the ground under the middle (on a slope that
  // matches the soles' line, all four feet touch). At lean = roll this is the flat-ground stance.
  const setLean = (a, dL = 0) => {   // #372 dL: the short soles drawn up this far by the folded legs
    const c = Math.cos(a), sn = Math.sin(a), X = (x, y) => x * c - y * sn, Y = (x, y) => x * sn + y * c, yl = yL + dL;
    lean.rotation.z = a;
    lean.position.set(-(X(xL, yl) + X(xR, yR)) / 2, -(Y(xL, yl) + Y(xR, yR)) / 2, 0);
  };
  setLean(roll);
  root.add(stance); stance.add(lean);
  const body = new THREE.Group(); body.name = 'gouger-body'; lean.add(body);
  root.userData.roll = roll;
  const bones = {}, list = [];
  for (const [name, parent, o] of RIG) { const b = new THREE.Bone(); b.name = name; b.position.set(...o); (parent ? bones[parent] : body).add(b); bones[name] = b; list.push(b); }
  const vc = { vertexColors: true, flatShading: true };
  // #372 every material carries the light pass (gougerRim.js): the coat locked to the fur ramp, violet on the away
  // side, a warm strand-tip rim on the key side and a cold line on the far side
  const mats = [
    pixelMaterial(hideTexture(), { roughness: 0.92, ...vc }),
    pixelMaterial(paleTexture(), { roughness: 0.92, ...vc }),
    pixelMaterial(headTexture(), { roughness: 0.95, ...vc }),
    // #368 the bare snout reads warm #d0b098 under cold moonlight too: a warm albedo tint, a faint self-warmth through
    // its own texture (so creases stay #5a3a2a) and no glossy highlight (that was the yellow glare on the brow).
    pixelMaterial(snoutTexture(), { roughness: 0.9, color: '#ecdcd0', emissive: '#d0b098', emissiveMap: snoutTexture(), emissiveIntensity: 0.1, ...vc }),
    pixelMaterial(hoofTexture(), { roughness: 0.5, ...vc }),
    pixelMaterial(creaseTexture(), { roughness: 0.95, ...vc }),
  ];
  mats.forEach((m, i) => withGougerLight(m, i === 3 ? { ramp: ['#3a2420', '#5a3a2a', '#9a7a68', '#d0b098'], rampGain: 1.5, fill: false } : { ramp: i <= 2, rim: i !== 5, fill: i !== 3 }));   // #374 the snout locked to the pale-face ramp, tops out at #d0b098   // the snout stays a warm lit plane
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
    const e = EYE(sx), c = [e[0], H[1] + e[1], H[2] + e[2] + 0.006];   // #372 lower and forward: 2+ px of amber head-on
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), eyeMat); eye.position.set(...at('head', c)); eye.name = 'gouger-eye';
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.03), glowMat); glow.position.set(...at('head', [c[0] + sx * 0.004, c[1], c[2] + 0.02]));
    bones.head.add(eye, glow);
  }
  // Ivory: horns that rise behind the brow and curl forward, tusks hooking up out of the jaw, teeth along the lips.
  const ivory = withGougerLight(pixelMaterial(ivoryTexture(), { roughness: 0.6, flatShading: true, vertexColors: true }), { fill: false });   // bone, violet only underneath (boneShade)
  for (const sx of [-1, 1]) {
    const r0 = [sx * 0.085, 0.095, 0.0];
    const pts = [[0, 0, 0], [0.04, 0.07, -0.05], [0.09, 0.11, 0.0], [0.11, 0.08, 0.08], [0.09, 0.02, 0.12]].map(([x, y, z]) => [r0[0] + sx * x, r0[1] + y, r0[2] + z]);
    const horn = new THREE.Mesh(boneShade(sweptHorn(pts, 0.04, 0.008)), ivory); horn.name = 'gouger-horn';
    horn.position.set(...at('head', H)); bones.head.add(horn);
    // #369 tusks sweep out and FORWARD from the jaw (the charge leads with them), lifting only a little at the tips
    const t0 = [sx * 0.06, J.jaw[1] - 0.02, J.jaw[2] + 0.15];   // #374 lower tusks hooking up beside the muzzle
    const tpts = [[0, 0, 0], [0.02, 0.03, 0.035], [0.036, 0.075, 0.075], [0.034, 0.125, 0.11]].map(([x, y, z]) => [t0[0] + sx * x, t0[1] + y, t0[2] + z]);
    const tusk = new THREE.Mesh(boneShade(sweptHorn(tpts, 0.024, 0.005, 6, 8)), ivory); tusk.name = 'gouger-tusk';
    tusk.position.set(-J.jaw[0], -J.jaw[1], -J.jaw[2]);   // the points are in body space; the jaw bone sits at J.jaw
    bones.jaw.add(tusk);
  }
  // Teeth: a row of blunt pegs hanging from the upper lip line (longer toward the front), a few pegs up from the jaw.
  const tooth = (len) => boneShade(bentCone(len, 0.012, 0, 4, 1));
  for (const [front, corner] of lips) {
    for (let i = 0; i < 7; i++) {
      const t = (i + 0.5) / 7, p = front.map((v, d) => v + (corner[d] - v) * t);
      const up = new THREE.Mesh(tooth(0.034 - t * 0.014 + (i === 1 ? 0.016 : 0)), ivory);
      up.position.set(...at('head', [p[0] * 0.92, p[1] + 0.008, p[2]])); up.rotation.x = Math.PI; bones.head.add(up);
      if (i % 2 === 0) {
        const lo = new THREE.Mesh(tooth(0.018), ivory);
        lo.position.set(...at('jaw', [p[0] * 0.88, p[1] - 0.012, p[2] - 0.005])); bones.jaw.add(lo);
      }
    }
  }
  // The mane: a crest of stiff bristles from the poll down the neck and spine to the rump, longest over the withers.
  const brMat = withGougerLight(pixelMaterial(bristleTexture(), { roughness: 0.9, flatShading: true }), { ramp: true, rimEdge: 0.9 });
  // #372 the claws: three per foot, curling down off the toes, lit #c8a888 points
  const clawMat = withGougerLight(pixelMaterial(clawTexture(), { roughness: 0.6, flatShading: true }));
  for (const side of ['L', 'R']) for (const bone of [`hand${side}`, `foot${side}`]) {
    const tip = J[bone], fore = bone.startsWith('hand');
    for (const t of [-1, 0, 1]) {
      const g = bentCone(fore ? 0.09 : 0.075, 0.018, -0.55, 5, 3); g.rotateX(Math.PI / 2);
      const m = new THREE.Mesh(g, clawMat); m.name = 'gouger-claw';
      m.position.set(...at(bone, add(tip, [t * 0.062, -SOLE + 0.042, 0.12 + (t ? 0 : 0.02)])));
      m.rotation.y = t * 0.3; bones[bone].add(m);
    }
  }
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
  // Fur cards (bible: 3-6 alpha-cut layers on the shoulders and neck, #368): hanging fringes of strands with ragged
  // ends over each shoulder, down the forearm and along the neck, and a throat ruff, so the outline is shaggy.
  const cardMat = withGougerLight(pixelMaterial(fringeTexture(), { roughness: 0.95, side: THREE.DoubleSide }), { ramp: true, rimEdge: 0.95 });   // #374 cards: only their grazing edge
  const card = (bone, p, w, h, ry, rx, rz = 0) => {
    const g = new THREE.PlaneGeometry(w, h); g.translate(0, -h / 2, 0);
    const m = new THREE.Mesh(g, cardMat); m.position.set(...at(bone, p)); m.rotation.set(rx, ry, rz, 'YXZ'); bones[bone].add(m);
  };
  const sideHit = (s, y, z, from = 0.45) => { let x = s * from; while (Math.abs(x) > 0.02 && sdf(x, y, z) > 0) x -= s * 0.006; return x; };
  for (const s of [-1, 1]) {
    const side = s > 0 ? 'L' : 'R', a = J[`upperArm${side}`], f = J[`forearm${side}`];
    for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 4; i++) {   // shoulder: three staggered layers of fringe
      const y = a[1] + 0.16 - layer * 0.09, z = a[2] - 0.1 + i * 0.075 + layer * 0.02;
      card(`upperArm${side}`, [sideHit(s, y, z) + s * 0.012, y, z], 0.1, 0.13 + rr() * 0.04, s * Math.PI / 2, -0.25 - rr() * 0.15);
    }
    for (let i = 0; i < 3; i++) {   // feathering down the back of the forearm
      const y = f[1] + 0.02 - i * 0.07, z = f[2] - 0.08;
      card(`forearm${side}`, [f[0] + s * 0.015, y, z], 0.08, 0.1, Math.PI, 0.35);
    }
    for (let i = 0; i < 5; i++) {   // along the side of the neck, under the mane
      const t = i / 4, z = J.chest[2] + 0.05 + t * (J.neck[2] - J.chest[2] + 0.12), y = J.chest[1] + 0.1 - t * 0.05;
      card(i < 2 ? 'chest' : 'neck', [sideHit(s, y, z) + s * 0.012, y, z], 0.11, 0.15, s * Math.PI / 2, -0.2);
    }
  }
  for (let i = 0; i < 5; i++) {   // the throat ruff, hanging forward of the chest
    const z = J.neck[2] - 0.06 + i * 0.05, x = 0;
    let y = J.neck[1] - 0.3; while (y < J.neck[1] && sdf(x, y, z) > 0) y += 0.006;
    card('neck', [x, y + 0.01, z], 0.14, 0.14, 0, 0.2);
  }
  // #369 a ragged fringe under the barrel on both sides, and feathering down the back of each haunch
  for (const s of [-1, 1]) {
    const side = s > 0 ? 'L' : 'R', th = J[`thigh${side}`];
    for (let i = 0; i < 7; i++) {
      const z = J.hips[2] + 0.08 + i * (J.chest[2] - J.hips[2]) / 6, y = J.spine[1] - 0.2;
      const bone = z > J.spine[2] + 0.15 ? 'chest' : z > J.hips[2] + 0.15 ? 'spine' : 'hips';
      card(bone, [sideHit(s, y, z) + s * 0.01, y, z], 0.1, 0.11 + rr() * 0.05, s * Math.PI / 2, -0.12 - rr() * 0.1);
    }
    for (let i = 0; i < 3; i++) card(`thigh${side}`, [th[0] + s * 0.03, th[1] - 0.02 - i * 0.08, th[2] - 0.13], 0.1, 0.12, Math.PI, 0.3);
  }
  const tip = add(J.tail3, [0, -0.12, 0]);
  for (let i = 0; i < 18; i++) {   // the heavy tail tuft: a club of long bristles
    const m = new THREE.Mesh(bristle(0.16 + rr() * 0.1, 0.03), brMat);
    m.position.set(...at('tail3', add(tip, [0, 0.03 + rr() * 0.05, 0]))); m.rotation.set(Math.PI + (rr() - 0.5) * 0.9, rr() * 6.28, (rr() - 0.5) * 0.9);
    bones.tail3.add(m);
  }
  for (let i = 0; i < 6; i++) {   // chin whiskers
    const m = new THREE.Mesh(bristle(0.06, 0.006), brMat);
    m.position.set(...at('jaw', [(rr() - 0.5) * 0.07, J.jaw[1] - 0.05, J.jaw[2] + 0.06 + rr() * 0.08])); m.rotation.set(Math.PI - 0.3, 0, (rr() - 0.5) * 0.6);
    bones.jaw.add(m);
  }
  for (const b of list) mergeRigidParts(b);   // #416 ~220 draws (bristles, teeth, claws, cards) down to one per bone and material
  body.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  trackGougerKey(root);   // #372 the light pass follows the nearest warm practical (else the sun or moon)
  // Invisible proxy for the AI debug tint, like Bigfoot and the Chupacabra.
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial({ visible: false }));
  root.add(proxy); root.userData.body = proxy;
  const anim = createAnimator(body, bones, { roll, setLean, root, w: xL - xR, rig: RIG });
  root.userData.setLean = setLean;
  Object.defineProperty(root.userData, 'gait', { get: () => anim.gait });
  root.userData.animate = anim.animate;
  Object.defineProperty(root.userData, 'clip', { get: () => anim.clip });
  root.userData.bones = bones;
  anim.animate(0.016, 0, 'idle');   // settle the rest pose (mouth a little open)
  return root;
}
