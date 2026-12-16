import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { pixelTexture, pixelMaterial } from './pixelTex.js';
import { hazeVolume } from './bandedLights.js';

// #390 The player's parked car at the Oro-Medonte trailhead: a plain, older compact SUV in faded oxblood paint, in the
// look bible's low-poly pixel style. Bevelled body pressed from one side profile with real wheel arches, 12-sided tyres
// on dusty steel wheels, a glass greenhouse you can see into (two front buckets, a rear bench, dash, steering wheel and
// a cooler in the back), door seams and handles, mirrors, roof rails, a spare on the tailgate, lamps and plates, and
// road dust thrown up the lower panels and cladding. About 3,000 triangles in a dozen draws.
// #452 Parked, it sits dark like any parked car: no hazards, no lamps, no glow (finding your way back is the task, #70).
// At night it is found by its shape and by your flashlight: the tail lamps, the rear amber lamps and the number plates
// are reflectors that light up when the beam falls on them (reflect()). Once you are in the driver's seat the car is
// running: headlamps with short banded cones and a ringed pool on the gravel ahead, the dome light and the dials.
// Local frame: nose toward -z, the old van group's origin, so the collider and the E zone stay exactly where they were.

const Z0 = -0.35;
// #403 the cabin: where the bonnet ends, the door-wall thickness, the floor; the driver's seat and seated eye (local)
const CAB_F = -0.9, WALL = 0.08, FLOOR = 0.52;
export const DRIVER = { x: -0.38, z: 0.24 + Z0, eye: 1.4, out: { x: -1.75, z: -0.1 + Z0 } };                       // the car's centre (the old van's footprint ran z -3.15 .. 2.45)
const FRONT = -2.3, REAR = 2.3;         // body ends (bumpers stand 0.1 proud)
const AX_F = -1.3, AX_R = 1.32, WR = 0.34, ARCH = 0.44, BOT = 0.3, BELT = 1.02, HALF = 0.87;

// ---- textures (64 texels/m: a hero prop) ----
const PAINT = { dark: '#4a0e14', base: '#6a2a1a', faded: '#5a3a2a', accent: '#7a2018', rust: '#3a2a1a', dust: ['#8a8a78', '#a07a48', '#c8a888'] };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function paintTexture() {   // 128 x 96 = 2 m along the car x 1.5 m of height (row 0 is 1.5 m up, row 95 the ground)
  return pixelTexture('car390-paint', 128, 96, (g, px, r, w, h) => {
    g.fillStyle = PAINT.base; g.fillRect(0, 0, w, h);
    g.fillStyle = PAINT.accent; g.fillRect(0, 40, w, 18);                    // the doors' flank holds the deeper red
    for (let k = 0; k < 14; k++) {   // sun-faded, chalky patches in blocks, on the upper panels and the roof rows
      const x = Math.floor(r() * w), y = Math.floor(r() * 38), pw = 4 + Math.floor(r() * 10), ph = 2 + Math.floor(r() * 4);
      g.fillStyle = PAINT.faded; g.fillRect(x, y, pw, ph);
    }
    // road dust in three bands up the lower panels, the band edges broken by a 4x4 ordered dither (no all-over noise)
    for (let y = 50; y < h; y++) for (let x = 0; x < w; x++) {
      const cover = y >= 70 ? 1 : y >= 62 ? 0.55 : 0.2, t = (BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16;
      if (t < cover) px(x, y, y >= 82 ? PAINT.dust[1] : PAINT.dust[0]);
    }
    for (let k = 0; k < 16; k++) {   // blocky splash marks (2-6 texels) thrown up behind the wheels
      const x = Math.floor(r() * w), y = 52 + Math.floor(r() * 34);
      g.fillStyle = PAINT.dust[2 - Math.floor(r() * 2)]; g.fillRect(x, y, 2 + Math.floor(r() * 5), 2 + Math.floor(r() * 3));
    }
    g.fillStyle = PAINT.dark; g.fillRect(0, h - 2, w, 2);                    // the sill's shadow edge
    // the focal detail: one rust bubble on a panel, with a drip
    g.fillStyle = PAINT.rust; g.fillRect(84, 54, 6, 4); g.fillStyle = PAINT.dark; g.fillRect(85, 55, 4, 2); g.fillStyle = PAINT.rust; g.fillRect(87, 58, 1, 5);
  }, { seed: 390 });
}
function plasticTexture() {   // dark trim plastic (bumpers, cladding, arches, mirrors), scuffed light on top, dusty below
  return pixelTexture('car390-plastic', 32, 32, (g, px, r, w, h) => {
    g.fillStyle = '#141a40'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x++) { if (r() < 0.5) px(x, 0, '#8a88a8'); if (r() < 0.25) px(x, 1, '#2a1a6a'); }
    for (let y = 14; y < h; y++) for (let x = 0; x < w; x++) if ((BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16 < (y >= 24 ? 0.75 : 0.3)) px(x, y, '#3a2a1a');
    for (let k = 0; k < 6; k++) { g.fillStyle = '#a07a48'; g.fillRect(Math.floor(r() * w), 18 + Math.floor(r() * 12), 2 + Math.floor(r() * 3), 2); }
  }, { seed: 391 });
}
function steelTexture() {   // painted steel wheels, dusty
  return pixelTexture('car390-steel', 16, 16, (g, px, r, w, h) => {
    g.fillStyle = '#8a88a8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5a5ab0'; g.fillRect(0, 12, w, 4);   // the shadowed lower rim
    for (let k = 0; k < 5; k++) { g.fillStyle = '#a07a48'; g.fillRect(Math.floor(r() * w), 9 + Math.floor(r() * 5), 2 + Math.floor(r() * 3), 2); }
  }, { seed: 392 });
}
function tyreTexture() {   // tread blocks round the tyre (u), dust on the rubber
  return pixelTexture('car390-tyre', 32, 8, (g, px, r, w, h) => {
    g.fillStyle = '#0c0b1e'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) for (let y = 1; y < h - 1; y++) if ((x + (y > 3 ? 1 : 0)) % 4 === 0) px(x, y, '#141a40');
    for (let k = 0; k < 30; k++) px(Math.floor(r() * w), Math.floor(r() * h), '#3a2a1a');
  }, { seed: 393 });
}
function fabricTexture() {   // seat cloth: brown with a woven stripe
  return pixelTexture('car390-fabric', 16, 16, (g, px, r, w, h) => {
    g.fillStyle = '#3a2a1a'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) { g.fillStyle = '#5a3a2a'; g.fillRect(0, y, w, 1); }
    for (let k = 0; k < 14; k++) px(Math.floor(r() * w), Math.floor(r() * h), '#2a1a6a');
  }, { seed: 394 });
}
// 3 x 5 pixel lettering for the plates (1-texel stroke)
const GLYPH = { A: '010101111101101', B: '110101110101110', K: '101101110101101', R: '110101110110101', T: '111010010010010', 3: '111001011001111', 4: '101101111001001', 7: '111001010010010', 9: '111101111001111', 0: '111101101101111', 2: '111001111100111', ' ': '000000000000000' };
function plateTexture() {   // a pale plate, blue lettering and border (made-up number, no real province's design)
  return pixelTexture('car390-plate', 32, 16, (g, px) => {
    g.fillStyle = '#e0dcd0'; g.fillRect(0, 0, 32, 16);
    g.fillStyle = '#1f3590'; g.fillRect(0, 0, 32, 1); g.fillRect(0, 15, 32, 1); g.fillRect(0, 0, 1, 16); g.fillRect(31, 0, 1, 16);
    g.fillRect(2, 2, 28, 1);   // the top band
    let x = 2;
    for (const ch of 'BKRT 390') { const s = GLYPH[ch]; for (let i = 0; i < 15; i++) if (s[i] === '1') px(x + (i % 3), 6 + Math.floor(i / 3), '#1f3590'); x += ch === ' ' ? 2 : 4; }
    g.fillStyle = '#c8a888'; g.fillRect(1, 13, 30, 2);   // dust along its foot
  }, { seed: 395, mips: false });
}
function grilleTexture() {
  return pixelTexture('car390-grille', 32, 8, (g) => {
    g.fillStyle = '#141a40'; g.fillRect(0, 0, 32, 8);
    g.fillStyle = '#0c0b1e'; for (let y = 1; y < 8; y += 2) g.fillRect(1, y, 30, 1);
    g.fillStyle = '#8a88a8'; g.fillRect(0, 0, 32, 1);
  }, { seed: 396, mips: false });
}

// #403 cabin textures (64 texels/m; the dials and the radio at 128): dark plastics and cloth in the exterior's palette
function carpetTexture() {   // floor and tub: dark needle-felt carpet, scuffed lighter where heels rest
  return pixelTexture('car403-carpet', 32, 32, (g, px, r, w, h) => {
    g.fillStyle = '#141a40'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (BAYER[(y % 4) * 4 + (x % 4)] < 3) px(x, y, '#2a1a6a');
    for (let k = 0; k < 5; k++) { g.fillStyle = '#3a2a1a'; g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 3 + Math.floor(r() * 4), 2 + Math.floor(r() * 3)); }
    g.fillStyle = '#a07a48'; g.fillRect(20, 9, 2, 1); g.fillRect(21, 10, 1, 1);   // a dried leaf crumb: the focal speck
  }, { seed: 4031 });
}
function trimTexture() {   // moulded trim plastic: two bands, a 1-texel lit lip, a few pale scuffs low down
  return pixelTexture('car403-trim', 32, 32, (g, px, r, w, h) => {
    g.fillStyle = '#2a1a6a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#141a40'; g.fillRect(0, 18, w, h - 18);
    for (let x = 0; x < w; x++) { px(x, 0, '#8a88a8'); if (BAYER[(17 % 4) * 4 + (x % 4)] < 8) px(x, 17, '#141a40'); }
    for (let k = 0; k < 4; k++) { g.fillStyle = '#5a5ab0'; g.fillRect(Math.floor(r() * w), 22 + Math.floor(r() * 8), 2 + Math.floor(r() * 3), 1); }
  }, { seed: 4032 });
}
function dashTexture() {   // the dash: sun-faded top plastic over a darker face, grain in a coarse dither, one crack
  return pixelTexture('car403-dash', 32, 32, (g, px, r, w, h) => {
    g.fillStyle = '#3a2a1a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2a1a6a'; g.fillRect(0, 12, w, h - 12);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (BAYER[(y % 4) * 4 + (x % 4)] < 2) px(x, y, y < 12 ? '#5a3a2a' : '#141a40');
    for (let x = 0; x < w; x++) px(x, 0, '#8a88a8');
    g.fillStyle = '#0c0b1e'; g.fillRect(9, 3, 1, 3); g.fillRect(10, 5, 1, 2); g.fillRect(11, 6, 2, 1);   // the crack in the sun-baked top
  }, { seed: 4033 });
}
function gaugeTexture() {   // 64 x 32: top half the cluster (speedo, tach, fuel and temperature, lamps), bottom half the radio
  return pixelTexture('car403-gauges', 64, 32, (g, px) => {
    g.fillStyle = '#0c0b1e'; g.fillRect(0, 0, 64, 16);
    const dial = (cx, cy, rad, ang) => {
      for (let a = 0; a < 40; a++) { const t = a / 40 * Math.PI * 2; px(Math.round(cx + Math.cos(t) * rad), Math.round(cy + Math.sin(t) * rad), '#8a88a8'); }
      for (let k = 0; k <= 8; k++) { const t = Math.PI * 0.75 + k / 8 * Math.PI * 1.5; px(Math.round(cx + Math.cos(t) * (rad - 1.5)), Math.round(cy + Math.sin(t) * (rad - 1.5)), '#c8a888'); }
      for (let d = 0; d < rad - 1; d++) px(Math.round(cx + Math.cos(ang) * d), Math.round(cy + Math.sin(ang) * d), '#e07050');
      px(cx, cy, '#8a88a8');
    };
    dial(14, 8, 6.5, Math.PI * 1.05); dial(36, 8, 6.5, Math.PI * 0.85);   // speed at rest, revs at idle
    for (let y = 3; y < 13; y++) { px(50, y, '#8a88a8'); px(57, y, '#8a88a8'); }   // fuel and temperature bars
    g.fillStyle = '#c89a20'; g.fillRect(51, 9, 2, 4); g.fillStyle = '#c8a888'; g.fillRect(58, 7, 2, 6);
    px(24, 13, '#7a2018'); px(26, 13, '#c89a20'); px(28, 13, '#5aa0ff');   // the warning lamps (unlit)
    g.fillStyle = '#141a40'; g.fillRect(0, 16, 64, 16);                    // the radio
    g.fillStyle = '#0c0b1e'; g.fillRect(16, 19, 32, 7);
    const DIG = { 8: '111101111101111', 1: '010110010010111', '.': '000000000000010' };
    let x = 19; for (const ch of '88.1') { const d = DIG[ch]; for (let i = 0; i < 15; i++) if (d[i] === '1') px(x + (i % 3), 20 + Math.floor(i / 3), '#c89a20'); x += 4; }
    for (const cx of [7, 56]) { g.fillStyle = '#8a88a8'; g.fillRect(cx - 3, 20, 6, 6); g.fillStyle = '#2a1a6a'; g.fillRect(cx - 2, 21, 4, 4); }
    for (let k = 0; k < 6; k++) { g.fillStyle = '#5a5ab0'; g.fillRect(16 + k * 5 + 1, 28, 4, 2); }   // preset buttons
  }, { seed: 4034, mips: false });
}
function doorCardTexture() {   // 64 x 32 (one door, waist to floor): vinyl top roll, cloth insert, map pocket, speaker, kick scuffs
  return pixelTexture('car403-door', 64, 32, (g, px, r, w, h) => {
    g.fillStyle = '#3a2a1a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5a3a2a'; g.fillRect(0, 0, w, 3); for (let x = 0; x < w; x++) px(x, 0, '#a07a48');
    g.fillStyle = '#0c0b1e'; g.fillRect(0, 9, w, 1);
    for (let y = 10; y < 19; y += 3) { g.fillStyle = '#5a3a2a'; g.fillRect(2, y, w - 4, 1); }   // the cloth insert's stripe
    g.fillStyle = '#141a40'; g.fillRect(18, 21, 44, 9); g.fillStyle = '#0c0b1e'; g.fillRect(18, 21, 44, 1);   // the map pocket
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (Math.hypot(x - 3.5, y - 3.5) < 4 && (x + y) % 2 === 0) px(5 + x, 21 + y, '#0c0b1e');   // speaker
    for (let k = 0; k < 7; k++) { g.fillStyle = '#8a88a8'; g.fillRect(Math.floor(r() * w), 29 + Math.floor(r() * 2), 2 + Math.floor(r() * 3), 1); }   // boot scuffs
  }, { seed: 4035 });
}
function linerTexture() {   // the headliner: plain beige-grey cloth with stitched ribs across it
  return pixelTexture('car403-liner', 32, 32, (g, px, r, w, h) => {
    g.fillStyle = '#8a8a78'; g.fillRect(0, 0, w, h);   // (laid 3 x 4 over the roof: plain cloth and its stitched ribs)
    g.fillStyle = '#5a3a2a'; g.fillRect(0, 15, w, 1);   // a stitched rib across the lining
  }, { seed: 4036 });
}
function mapTexture() {   // the folded trail map on the passenger seat: paper, woods, the lake, contours and the red trail
  return pixelTexture('car403-map', 32, 24, (g, px, r, w, h) => {
    g.fillStyle = '#e0dcd0'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#8a8a40'; g.fillRect(2, 2, 13, 9); g.fillRect(4, 13, 9, 8); g.fillRect(19, 14, 10, 7);
    g.fillStyle = '#5a5ab0'; g.fillRect(20, 3, 8, 6); g.fillRect(22, 9, 4, 2);
    for (let x = 1; x < w - 1; x++) { const y = Math.round(12 + Math.sin(x / 4) * 3); if (x % 3) px(x, y, '#c8a868'); }
    for (const [x, y] of [[3, 20], [5, 18], [7, 17], [9, 15], [11, 14], [13, 12], [15, 11], [17, 9], [19, 7]]) px(x, y, '#7a2018');
    for (let y = 0; y < h; y++) { px(16, y, '#c8a888'); } for (let x = 0; x < w; x++) px(x, 12, x % 3 ? '#c8a888' : '#c8a868');   // the folds
  }, { seed: 4037, mips: false });
}
function mirrorTexture() {   // the rear-view mirror's face: the back window's sky band over dark trees and the headrests
  return pixelTexture('car403-mirror', 32, 8, (g, px) => {
    g.fillStyle = '#5a5ab0'; g.fillRect(0, 0, 32, 3); g.fillStyle = '#2a1a6a'; g.fillRect(0, 3, 32, 5);
    for (const x of [3, 9, 12, 20, 27]) { g.fillStyle = '#141a40'; g.fillRect(x, 1, 2, 4); }
    g.fillStyle = '#0c0b1e'; g.fillRect(6, 5, 6, 3); g.fillRect(20, 5, 6, 3); g.fillRect(0, 7, 32, 1);
    g.fillStyle = '#8a88a8'; g.fillRect(0, 0, 32, 1);
  }, { seed: 4039, mips: false });
}
function cupTexture() {   // a paper coffee cup: white paper, a kraft sleeve, a red stripe (no brand)
  return pixelTexture('car403-cup', 16, 16, (g) => {
    g.fillStyle = '#e0dcd0'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#a07a48'; g.fillRect(0, 5, 16, 6); g.fillStyle = '#7a2018'; g.fillRect(0, 7, 16, 1);
    g.fillStyle = '#c8a888'; g.fillRect(0, 0, 16, 1);
  }, { seed: 4038, mips: false });
}

// ---- geometry helpers ----
const clean = (geo) => {
  let g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.clearGroups();
  return g;
};
/** Planar UVs in metres by each triangle's facing: sides take (z, y), ends (x, y), tops the clean upper rows. */
function paintUV(geo) {
  const p = geo.attributes.position, uv = geo.attributes.uv, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let t = 0; t < p.count; t += 3) {
    a.fromBufferAttribute(p, t); b.fromBufferAttribute(p, t + 1); c.fromBufferAttribute(p, t + 2);
    n.subVectors(c, b).cross(a.clone().sub(b)).normalize();
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (let k = 0; k < 3; k++) {
      const x = p.getX(t + k), y = p.getY(t + k), z = p.getZ(t + k);
      if (ay > ax && ay > az) uv.setXY(t + k, z / 2, 1 - (x + 1) / 2 * 0.3);          // roof, bonnet: the faded top rows
      else if (ax >= az) uv.setXY(t + k, z / 2, y / 1.5);
      else uv.setXY(t + k, x / 2, y / 1.5);
    }
  }
  uv.needsUpdate = true;
  return geo;
}
const quad = (a, b, c, d) => {   // two triangles a b c, a c d (both faces drawn by the glass material)
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  g.computeVertexNormals();
  return g;
};
/** #403 A box with every edge chamfered flat (44 triangles, against a rounded box's 108), UVs boxed per face. */
function cbox(w, h, d, r = 0.02) {
  const a = w / 2, b = h / 2, c = d / 2, pts = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    pts.push(new THREE.Vector3(sx * a, sy * (b - r), sz * (c - r)), new THREE.Vector3(sx * (a - r), sy * b, sz * (c - r)), new THREE.Vector3(sx * (a - r), sy * (b - r), sz * c));
  }
  const g = new ConvexGeometry(pts), p = g.attributes.position, n = g.attributes.normal, uv = [];
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ax >= ay && ax >= az ? [p.getZ(i) / d, p.getY(i) / h] : ay >= az ? [p.getX(i) / w, p.getZ(i) / d] : [p.getX(i) / w, p.getY(i) / h];
    uv.push(u + 0.5, v + 0.5);
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
/** A box strut from point a to point b, w x d in section. */
function strut(a, b, w, d) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
  const g = new THREE.BoxGeometry(w, len, d);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
  return g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
}

/** #403 The profile clipped to z0 <= z <= z1 and y <= y1 (Sutherland-Hodgman), for the shell's pieces. */
function clipShape(shape, z0, z1, y1) {
  let pts = shape.getPoints().map((p) => [p.x, p.y]);
  const cut = (inside, hit) => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], ia = inside(a), ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) out.push(hit(a, b));
    }
    pts = out;
  };
  const atZ = (z) => (a, b) => [z, a[1] + (b[1] - a[1]) * (z - a[0]) / (b[0] - a[0])];
  cut((p) => p[0] >= z0, atZ(z0)); cut((p) => p[0] <= z1, atZ(z1));
  cut((p) => p[1] <= y1, (a, b) => [a[0] + (b[0] - a[0]) * (y1 - a[1]) / (b[1] - a[1]), y1]);
  return new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
}

/** #403 The cabin, as you see it from the driver's seat and through the glass: a dash with lit dials, a wheel, a centre
 *  console with the shifter, handbrake and a coffee cup, bucket seats and the bench with headrests, door cards and
 *  armrests, belts, the headliner, visors and the rear-view mirror, the pedals, and the trail map on the passenger seat. */
function buildCabin(put, zc) {
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  // dash: the main moulding, the knee panel below it, the hood over the dials, the dials, the radio, vents, glovebox
  put('dash', cbox(1.5, 0.3, 0.36, 0.04).translate(0, 0.93, zc(-0.78)));
  put('dash', box(1.46, 0.22, 0.1).translate(0, 0.69, zc(-0.66)));
  put('dash', cbox(0.48, 0.08, 0.2, 0.03).rotateX(-0.12).translate(DRIVER.x, 1.11, zc(-0.66)));
  const face = (w, h, v0, v1) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) ? v1 : v0); return g; };
  put('gauges', face(0.42, 0.105, 0.5, 1).rotateX(-0.12).translate(DRIVER.x, 1.02, zc(-0.594)));
  put('gauges', face(0.28, 0.07, 0, 0.5).rotateX(-0.25).translate(0, 0.92, zc(-0.588)));
  for (const x of [-0.12, 0.12]) put('seam', box(0.12, 0.04, 0.01).translate(x, 1.0, zc(-0.594)));   // vent slots
  put('seam', box(0.4, 0.008, 0.01).translate(0.4, 0.84, zc(-0.6)));   // the glovebox's shut line
  // the wheel: 10-sided rim tilted toward you, three spokes and a hub, on its column
  const C = new THREE.Vector3(DRIVER.x, 1.06, zc(-0.42)), U = new THREE.Vector3(1, 0, 0), V = new THREE.Vector3(0, Math.cos(-0.45), Math.sin(-0.45)), N = new THREE.Vector3().crossVectors(U, V);
  put('plastic', new THREE.TorusGeometry(0.17, 0.022, 4, 10).rotateX(-0.45).translate(C.x, C.y, C.z));
  const pt = (u, v, n = 0) => C.clone().addScaledVector(U, u).addScaledVector(V, v).addScaledVector(N, n).toArray();
  for (const [u, v] of [[0.16, 0], [-0.16, 0], [0, -0.16]]) put('plastic', strut(pt(0, 0, -0.02), pt(u, v), 0.035, 0.015));
  put('plastic', new THREE.CylinderGeometry(0.05, 0.055, 0.05, 8).rotateX(Math.PI / 2 - 0.45).translate(...pt(0, 0, -0.03)));
  put('plastic', strut(pt(0, 0, -0.04), [DRIVER.x, 0.96, zc(-0.66)], 0.06, 0.06));
  for (const x of [-0.52, -0.4, -0.28]) put('chrome', box(0.06, 0.08, 0.02).rotateX(-0.5).translate(x, 0.64, zc(-0.62)));   // pedals
  // centre console: shifter in its boot, the handbrake, a coffee cup in the holder
  put('trim', cbox(0.22, 0.26, 0.9, 0.03).translate(0, FLOOR + 0.14, zc(-0.16)));
  put('plastic', box(0.09, 0.03, 0.12).translate(0, 0.81, zc(-0.4)));
  put('plastic', strut([0, 0.8, zc(-0.4)], [0, 0.93, zc(-0.43)], 0.02, 0.02));
  put('chrome', cbox(0.05, 0.05, 0.05, 0.015).translate(0, 0.95, zc(-0.435)));
  put('plastic', strut([0.0, 0.81, zc(0.24)], [0.0, 0.86, zc(0.02)], 0.035, 0.03));
  put('cup', new THREE.CylinderGeometry(0.04, 0.03, 0.13, 8).translate(0, 0.85, zc(-0.17)));
  put('trim', new THREE.CylinderGeometry(0.043, 0.043, 0.014, 8).translate(0, 0.922, zc(-0.17)));
  // seats: buckets (cushion, side bolsters, back, back bolsters, a headrest on two posts) and the rear bench
  const headrest = (x, y, z, tilt, posts = true) => {
    put('fabric', cbox(0.26, 0.17, 0.1, 0.03).rotateX(tilt).translate(x, y, z));
    if (posts) for (const dx of [-0.07, 0.07]) put('chrome', box(0.012, 0.12, 0.012).rotateX(tilt).translate(x + dx, y - 0.13, z - 0.02));
  };
  for (const sx of [DRIVER.x, -DRIVER.x]) {
    put('plastic', box(0.42, 0.1, 0.4).translate(sx, FLOOR + 0.06, zc(0.1)));
    put('fabric', cbox(0.5, 0.14, 0.5, 0.05).translate(sx, 0.69, zc(0.1)));
    put('fabric', cbox(0.5, 0.6, 0.13, 0.04).rotateX(0.18).translate(sx, 1.03, zc(0.44)));
    for (const dx of [-0.22, 0.22]) put('fabric', cbox(0.08, 0.5, 0.1, 0.025).rotateX(0.18).translate(sx + dx, 1.02, zc(0.38)));
    headrest(sx, 1.47, zc(0.53), 0.18);
  }
  put('fabric', cbox(1.4, 0.14, 0.5, 0.04).translate(0, 0.67, zc(1.05)));
  put('fabric', cbox(1.4, 0.58, 0.12, 0.04).rotateX(0.12).translate(0, 0.99, zc(1.38)));
  for (const x of [-0.42, 0.42]) headrest(x, 1.35, zc(1.43), 0.12, false);   // the bench's sit on its top
  // belts hanging down the B pillars
  for (const sx of [-1, 1]) put('seam', box(0.012, 0.82, 0.045).translate(sx * 0.72, 1.15, zc(0.6)));
  // door cards (front and rear doors), armrests with a pull, the sill trim under the glass, the load-bay side panels
  const IN = HALF - WALL - 0.035;
  for (const sx of [-1, 1]) {
    for (const [z0, z1] of [[CAB_F, 0.66], [0.66, 1.72]]) {
      const card = new THREE.PlaneGeometry(z1 - z0, BELT - FLOOR - 0.02).rotateY(-sx * Math.PI / 2);
      put('door', card.translate(sx * IN, (BELT + FLOOR) / 2, zc((z0 + z1) / 2)));
      put('trim', cbox(0.07, 0.05, (z1 - z0) * 0.45, 0.02).translate(sx * (IN - 0.035), 0.84, zc(z0 + (z1 - z0) * 0.45)));
      put('chrome', box(0.012, 0.025, 0.09).translate(sx * (IN - 0.006), 0.93, zc(z0 + 0.12)));
    }
    put('trim', box(0.05, 0.03, REAR - CAB_F - 0.1).translate(sx * (IN - 0.02), BELT + 0.005, zc((CAB_F + REAR) / 2)));
    put('trim', new THREE.PlaneGeometry(REAR - 1.72 - WALL, BELT - FLOOR - 0.02).rotateY(-sx * Math.PI / 2).translate(sx * IN, (BELT + FLOOR) / 2, zc((1.72 + REAR - WALL) / 2)));
  }
  // the pillars' inner trim (so from the seat they read as dark moulded plastic, not the body paint)
  const GW = 0.76, RY = 1.68, P = GW - 0.05;
  for (const sx of [-1, 1]) {
    put('trim', strut([sx * P, BELT + 0.02, zc(-0.92)], [sx * P * 0.97, RY - 0.05, zc(-0.06)], 0.05, 0.1));
    put('trim', strut([sx * P, BELT, zc(0.66)], [sx * P * 0.97, RY - 0.05, zc(0.66)], 0.05, 0.14));
    put('trim', strut([sx * P, BELT, zc(1.72)], [sx * P * 0.97, RY - 0.05, zc(1.72)], 0.05, 0.12));
  }
  // headliner, sun visors, the rear-view mirror on its stalk
  put('liner', new THREE.PlaneGeometry(1.46, 2.2).rotateX(Math.PI / 2).translate(0, 1.645, zc(1.03)));
  for (const sx of [-1, 1]) put('liner', cbox(0.36, 0.025, 0.16, 0.01).rotateX(0.15).translate(sx * 0.38, 1.615, zc(0.0)));
  put('plastic', strut([0, 1.645, zc(-0.03)], [0, 1.57, zc(-0.09)], 0.025, 0.02));
  put('plastic', cbox(0.25, 0.075, 0.035, 0.012).translate(0, 1.55, zc(-0.11)));
  put('mirror', new THREE.PlaneGeometry(0.23, 0.058).translate(0, 1.55, zc(-0.092)));
  // the load bay: the cooler and a red duffel bag (as before)
  put('cooler', cbox(0.62, 0.36, 0.4, 0.04).translate(0.3, FLOOR + 0.2, zc(1.85)));
  put('signal', cbox(0.5, 0.26, 0.3, 0.05).rotateY(0.3).translate(-0.35, FLOOR + 0.15, zc(1.9)));
  // personal items: the trail map open on the passenger seat (two leaves on its fold), the coffee in the console
  for (const [dz, tilt] of [[-0.06, 0.05], [0.07, -0.05]]) put('map', new THREE.PlaneGeometry(0.34, 0.13).rotateX(-Math.PI / 2 + tilt).rotateY(0.35).translate(-DRIVER.x + 0.02, 0.745, zc(0.08 + dz)));
}

/** The body's side profile in (z, y): sills, two round wheel arches (10 facets), a short bonnet and an upright tail. */
function bodyShape() {
  const pts = [[FRONT - 0.02, 0.36], [FRONT, BOT + 0.02]];
  for (const ax of [AX_F, AX_R]) {
    pts.push([ax - ARCH, BOT]);
    for (let i = 1; i < 10; i++) { const a = Math.PI - (i / 10) * Math.PI; pts.push([ax + Math.cos(a) * ARCH, WR + Math.sin(a) * ARCH]); }
    pts.push([ax + ARCH, BOT]);
  }
  pts.push([REAR, BOT + 0.02], [REAR + 0.02, 0.96], [REAR - 0.03, BELT], [-0.92, BELT], [FRONT + 0.1, 0.86], [FRONT - 0.02, 0.76]);
  return new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
}

/** Builds the car. Returns { group, beacon, setNight(k), reflect(flashlight) }; beacon holds the four amber corner lamps (dark: #452). */
export function buildTrailheadCar() {
  const buckets = {};
  const put = (key, geo) => (buckets[key] ??= []).push(clean(geo));
  const zc = (z) => z + Z0;

  // body: the side profile, pressed out to the car's width, every edge chamfered 3 cm. #403 A shell, not a solid: the
  // bonnet solid to the windscreen's foot, two door-thick side walls, the tailgate, and a tub under the cabin floor, so
  // the cabin is open from the floor up (a solid body's top hid everything below the windows).
  const press = (z0, z1, y1, x0, x1, bevel = true) => {
    const g = new THREE.ExtrudeGeometry(clipShape(bodyShape(), z0, z1, y1), { depth: x1 - x0, bevelEnabled: bevel, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
    return g.translate(0, 0, x0).rotateY(-Math.PI / 2).translate(0, 0, Z0);
  };
  put('paint', press(-9, CAB_F, 9, -HALF, HALF));                       // bonnet and scuttle
  put('paint', press(CAB_F, 9, 9, -HALF, -HALF + WALL));                // the driver's side (x -), door thick
  put('paint', press(CAB_F, 9, 9, HALF - WALL, HALF));                  // the passenger's side
  put('paint', press(REAR - WALL, 9, 9, -HALF + WALL - 0.02, HALF - WALL + 0.02));   // the tailgate
  put('cabin', press(CAB_F, REAR, FLOOR, -HALF + WALL - 0.02, HALF - WALL + 0.02, false));   // the tub under the floor
  // tailgate and door seams (dark 2 cm lines) and handles
  for (const sx of [-1, 1]) {
    const x = sx * (HALF + 0.035);
    for (const z of [-0.86, 0.66, 1.72]) put('seam', new THREE.BoxGeometry(0.012, BELT - 0.42, 0.02).translate(x, (BELT + 0.42) / 2, zc(z)));
    for (const z of [-0.5, 1.0]) put('plastic', new THREE.BoxGeometry(0.03, 0.04, 0.16).translate(x, 0.9, zc(z)));
    // lower cladding between the arches and on the corners: dark plastic, where the dust sits thickest
    put('plastic', new THREE.BoxGeometry(0.05, 0.16, AX_R - AX_F - 2 * ARCH - 0.04).translate(x, BOT + 0.1, zc((AX_F + AX_R) / 2)));
    for (const ax of [AX_F, AX_R]) {   // wheel arch flares: a faceted half ring of plastic standing proud of the panel
      const flare = new THREE.TorusGeometry(ARCH + 0.03, 0.045, 3, 10, Math.PI).rotateY(Math.PI / 2).scale(1.4, 1, 1);
      put('plastic', flare.translate(x, WR, zc(ax)));
    }
  }
  put('seam', new THREE.BoxGeometry(1.5, 0.012, 0.02).translate(0, BELT - 0.06, zc(REAR + 0.035)));   // tailgate shut line
  put('seam', new THREE.BoxGeometry(1.5, 0.02, 0.012).translate(0, 0.87, zc(FRONT + 0.18)));          // bonnet shut line

  // greenhouse: pillars, a roof slab with rails, glass all round
  const GW = 0.76, RY = 1.68;
  const A0 = [-0.94, BELT], A1 = [-0.06, RY - 0.02], D0 = [REAR - 0.06, BELT], D1 = [REAR - 0.18, RY - 0.02];
  for (const sx of [-1, 1]) {
    const x = sx * GW;
    put('paint', strut([x, A0[1], zc(A0[0])], [x * 0.97, A1[1], zc(A1[0])], 0.07, 0.09));
    put('paint', strut([x, BELT, zc(0.66)], [x * 0.97, RY - 0.02, zc(0.66)], 0.07, 0.12));
    put('paint', strut([x, BELT, zc(1.72)], [x * 0.97, RY - 0.02, zc(1.72)], 0.07, 0.1));
    put('paint', strut([x, D0[1], zc(D0[0])], [x * 0.97, D1[1], zc(D1[0])], 0.07, 0.12));
    // side glass: one pane per side from the A to the D pillar (the pillars cover the joins)
    const g = new THREE.ShapeGeometry(new THREE.Shape([A0, A1, D1, D0].map(([z, y]) => new THREE.Vector2(z, y))));
    g.rotateY(-Math.PI / 2).translate(x * 0.99, 0, Z0);
    put('glass', g);
    // mirrors on short arms at the A pillar's foot
    put('plastic', strut([x, BELT + 0.04, zc(-0.82)], [sx * (GW + 0.2), BELT + 0.08, zc(-0.8)], 0.03, 0.05));
    put('plastic', cbox(0.07, 0.15, 0.2, 0.02).translate(sx * (GW + 0.26), BELT + 0.1, zc(-0.78)));
    put('glass', new THREE.PlaneGeometry(0.06, 0.11).rotateY(Math.PI).translate(sx * (GW + 0.26), BELT + 0.1, zc(-0.677)));
    // roof rails on three feet
    put('plastic', cbox(0.05, 0.04, 1.9, 0.012).translate(sx * 0.6, RY + 0.11, zc(1.05)));
    for (const z of [0.15, 1.05, 1.95]) put('plastic', new THREE.BoxGeometry(0.05, 0.08, 0.06).translate(sx * 0.6, RY + 0.06, zc(z)));
  }
  put('paint', cbox(GW * 2 + 0.04, 0.07, D1[0] - A1[0] + 0.12, 0.025).translate(0, RY + 0.015, zc((A1[0] + D1[0]) / 2)));
  put('paint', strut([-GW, RY - 0.02, zc(A1[0])], [GW, RY - 0.02, zc(A1[0])], 0.09, 0.07));    // header over the windscreen
  put('paint', strut([-GW, RY - 0.02, zc(D1[0])], [GW, RY - 0.02, zc(D1[0])], 0.09, 0.07));
  put('glass', quad([-GW, A0[1], zc(A0[0])], [GW, A0[1], zc(A0[0])], [GW * 0.97, A1[1], zc(A1[0])], [-GW * 0.97, A1[1], zc(A1[0])]));   // windscreen
  put('glass', quad([GW, D0[1] + 0.06, zc(D0[0] + 0.02)], [-GW, D0[1] + 0.06, zc(D0[0] + 0.02)], [-GW * 0.97, D1[1] - 0.04, zc(D1[0] + 0.01)], [GW * 0.97, D1[1] - 0.04, zc(D1[0] + 0.01)]));   // tailgate glass
  put('seam', new THREE.BoxGeometry(0.7, 0.03, 0.02).translate(-0.3, BELT + 0.07, zc(A0[0] + 0.06)));   // a wiper resting at the screen's foot

  buildCabin(put, zc);

  // front: bumper, grille, headlamps, plate; back: bumper, tail lamps, plate, the spare on the tailgate
  put('plastic', cbox(1.86, 0.22, 0.18, 0.04).translate(0, 0.42, zc(FRONT - 0.06)));
  put('plastic', cbox(1.86, 0.22, 0.18, 0.04).translate(0, 0.42, zc(REAR + 0.06)));
  put('grille', new THREE.PlaneGeometry(0.72, 0.2).rotateY(Math.PI).translate(0, 0.66, zc(FRONT - 0.06)));
  put('plate', new THREE.PlaneGeometry(0.34, 0.17).rotateY(Math.PI).translate(0, 0.42, zc(FRONT - 0.162)));
  put('plate', new THREE.PlaneGeometry(0.34, 0.17).translate(0, 0.66, zc(REAR + 0.06)));
  const tyreGeo = () => new THREE.CylinderGeometry(WR, WR, 0.22, 12).rotateZ(Math.PI / 2);
  put('tyre', tyreGeo().scale(1, 0.95, 0.95).translate(0, 0.98, zc(REAR + 0.16)).rotateX(0));   // not on a wheel: the spare
  put('plastic', new THREE.CylinderGeometry(WR * 0.97, WR * 0.97, 0.06, 12).rotateX(Math.PI / 2).translate(0, 0.98, zc(REAR + 0.28)));   // its cover
  // wheels: 12-sided tyres, 8-sided steel wheels with a hub; the front pair steered a little
  for (const [ax, steer] of [[AX_F, 0.14], [AX_R, 0]]) for (const sx of [-1, 1]) {
    const m = new THREE.Matrix4().makeRotationY(steer).setPosition(sx * (HALF - 0.04), WR, zc(ax));
    put('tyre', tyreGeo().applyMatrix4(m));
    put('steel', new THREE.CylinderGeometry(0.2, 0.2, 0.23, 8).rotateZ(Math.PI / 2).applyMatrix4(m));
    put('plastic', new THREE.CylinderGeometry(0.06, 0.06, 0.245, 6).rotateZ(Math.PI / 2).applyMatrix4(m));
  }

  const paintMat = pixelMaterial(paintTexture(), { flatShading: true, roughness: 0.55 });
  const mats = {
    paint: paintMat,
    seam: new THREE.MeshStandardMaterial({ color: '#0c0b1e', roughness: 1 }),
    plastic: pixelMaterial(plasticTexture(), { flatShading: true }),
    glass: new THREE.MeshStandardMaterial({ color: '#5a6ab0', roughness: 0.35, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }),
    cabin: pixelMaterial(carpetTexture(), { flatShading: true }),
    trim: pixelMaterial(trimTexture(), { flatShading: true }),
    dash: pixelMaterial(dashTexture(), { flatShading: true }),
    gauges: pixelMaterial(gaugeTexture(), { roughness: 0.6 }),
    door: pixelMaterial(doorCardTexture()),
    liner: pixelMaterial(linerTexture(), { side: THREE.DoubleSide, repeat: [3, 4] }),
    map: pixelMaterial(mapTexture(), { side: THREE.DoubleSide }),
    cup: pixelMaterial(cupTexture(), { flatShading: true }),
    chrome: new THREE.MeshStandardMaterial({ color: '#8a88a8', roughness: 0.4, flatShading: true }),
    mirror: new THREE.MeshBasicMaterial({ map: mirrorTexture() }),   // what it shows: the tailgate glass and the trees behind
    fabric: pixelMaterial(fabricTexture(), { flatShading: true }),
    cooler: new THREE.MeshStandardMaterial({ color: '#b0a8e0', roughness: 0.9, flatShading: true }),
    signal: new THREE.MeshStandardMaterial({ color: '#7a2018', roughness: 1, flatShading: true }),
    grille: pixelMaterial(grilleTexture()),
    plate: pixelMaterial(plateTexture(), { roughness: 0.6 }),
    tyre: pixelMaterial(tyreTexture(), { flatShading: true }),
    steel: pixelMaterial(steelTexture(), { flatShading: true, roughness: 0.6 }),
  };
  const group = new THREE.Group(); group.name = 'trailhead-car';
  for (const [key, list] of Object.entries(buckets)) {
    const geo = mergeGeometries(list, false);
    if (key === 'paint') paintUV(geo);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mats[key]);
    mesh.name = `car-${key}`;
    mesh.castShadow = key !== 'glass';
    mesh.receiveShadow = true;
    if (key === 'glass') mesh.renderOrder = 1;
    group.add(mesh);
  }

  // lamps: headlamps, tail lamps and the dome light are separate so they can come on at dusk
  const lamp = (color) => new THREE.MeshBasicMaterial({ color, fog: false });   // emitters: unlit, through the haze
  const headMat = lamp('#8a88a8'), domeMat = lamp('#3a2a1a'), tailMats = [];   // #452 a material per tail lamp (each reflects on its own)
  for (const sx of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.17, 0.05), headMat); h.position.set(sx * 0.6, 0.7, zc(FRONT - 0.05)); h.name = 'car-headlamp'; group.add(h);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.05), tailMats[tailMats.push(lamp('#4a0e14')) - 1]); t.position.set(sx * 0.8, 0.82, zc(REAR + 0.05)); t.name = 'car-taillamp'; group.add(t);
  }
  const dome = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.14), domeMat); dome.position.set(0, RY - 0.05, zc(0.55)); dome.name = 'car-dome-light'; group.add(dome);
  // the amber corner lamps: front corners beside the headlamps, rear corners under the tail lamps. #452 dark (the car is
  // parked, no hazards); the rear pair are reflectors like the tail lamps, so they get their own material
  const beacon = new THREE.Group(); beacon.name = 'hazard-lights';
  const amberFront = lamp('#3a2814');
  for (const sx of [-1, 1]) for (const [y, z, front] of [[0.7, zc(FRONT - 0.05), true], [0.6, zc(REAR + 0.05), false]]) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.05), front ? amberFront : lamp('#3a2814')); a.position.set(sx * 0.84, y, z); a.name = 'car-amber-lamp'; beacon.add(a);
  }
  group.add(beacon);

  // dusk: two short banded headlamp cones (look bible: additive, fading 0.2 -> 0 in hard bands) and a ringed pool ahead
  const night = new THREE.Group(); night.name = 'car-night'; group.add(night);
  const cones = [];
  for (const sx of [-1, 1]) {
    const cone = hazeVolume({ color: '#c89a20', alpha: 0.14, exposure: 0.5, length: 7, radiusTop: 0.12, radiusBottom: 1.5, sides: 10 }, 4);
    cone.position.set(sx * 0.6, 0.7, zc(FRONT - 0.06));
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(sx * 0.04, -0.1, -1).normalize());
    cone.name = 'car-headlamp-cone'; cone.renderOrder = 3; night.add(cone); cones.push(cone);
  }
  // a lamp glare (the look's emitter bloom, 2-4 render pixels): a small banded sprite on each headlamp, so the pair
  // reads as two warm points down the trail from 40 m even where the car park's shrubs hide the bumper
  const glareTex = pixelTexture('car390-glare', 16, 16, (g, px) => {
    g.fillStyle = '#000000'; g.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 7.5); if (d < 7.5) px(x, y, d < 2.5 ? '#fff2c0' : d < 4.5 ? '#c89a20' : '#4a3410'); }
  }, { seed: 397, mips: false });
  const glareMat = new THREE.SpriteMaterial({ map: glareTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false });
  for (const sx of [-1, 1]) {
    const s0 = new THREE.Sprite(glareMat); s0.scale.set(0.6, 0.6, 1); s0.position.set(sx * 0.6, 0.72, zc(FRONT - 0.2)); s0.name = 'car-headlamp-glare'; night.add(s0);
  }
  const RINGS = ['#f0b040', '#c89a20', '#8a6010', '#4a3410'], ringGeos = [];
  RINGS.forEach((hex, i) => {
    const g = new THREE.RingGeometry(i * 0.6, (i + 1) * 0.6, 20).rotateX(-Math.PI / 2).scale(1.3, 1, 1);
    const c = new THREE.Color(hex).multiplyScalar([0.2, 0.15, 0.1, 0.05][i]), col = [];
    for (let v = 0; v < g.attributes.position.count; v++) col.push(c.r, c.g, c.b);
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    ringGeos.push(g.index ? g.toNonIndexed() : g);
  });
  const pool = new THREE.Mesh(mergeGeometries(ringGeos), new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  pool.position.set(0, 0.05, zc(FRONT - 4)); pool.name = 'car-headlamp-pool'; pool.renderOrder = 2; night.add(pool);

  const off = { head: new THREE.Color('#8a88a8'), tail: new THREE.Color('#4a0e14'), dome: new THREE.Color('#3a2a1a') };
  const on = { head: new THREE.Color('#fff2c0'), tail: new THREE.Color('#e07050'), dome: new THREE.Color('#fff2c0') };
  const cabinGlow = new THREE.Color('#f0b040');
  const cabinMats = [mats.cabin, mats.fabric, mats.trim, mats.dash, mats.door, mats.liner, mats.map, mats.cup];
  for (const m of [...cabinMats, mats.gauges]) m.emissiveMap = m.map;   // set before the first compile
  const glassOff = new THREE.Color('#000000'), glassOn = new THREE.Color('#f0b040');
  /** k: 0 by day .. 1 at dusk and night. #452 Parked (you outside) the car stays dark whatever k is; seated in it, it is
   *  running: lamps on, the dials and dome light glow, the headlamp cones and pool fade in with the dusk. */
  const setNight = (k) => {
    k = inside ? Math.min(1, Math.max(0, k)) : 0;
    const lit = Math.min(1, k * 2);
    night.visible = k > 0.02;
    headMat.color.copy(off.head).lerp(on.head, lit); for (const m of tailMats) m.color.copy(off.tail).lerp(on.tail, lit); domeMat.color.copy(off.dome).lerp(on.dome, lit);
    // the cab's warm glow on the glass is for seeing it from outside; from the driver's seat the glass stays clear
    mats.glass.emissive.copy(glassOff).lerp(glassOn, inside ? 0 : lit); mats.glass.emissiveIntensity = 1 + lit; mats.glass.opacity = inside ? 0.22 : 0.38 + 0.3 * lit; glareMat.opacity = k;
    // #403 the dome light's warm wash and the dials' backlight, through each surface's own pixels (so detail stays)
    for (const m of cabinMats) m.emissive.copy(glassOff).lerp(cabinGlow, lit * 0.35);
    mats.gauges.emissive.copy(glassOff).lerp(new THREE.Color('#f0b040'), lit);
    for (const c of cones) c.material.uniforms.uOpacity.value = k;
    pool.material.opacity = k;
  };
  let inside = false, lastK = 0;
  const setNightK = (k) => { lastK = k; setNight(k); };
  setNightK(0);

  // #452 Reflectors: the tail lamps, the rear amber lamps and the plates catch the flashlight. A retroreflector sends the
  // beam back toward its source, and the torch is in your hand, so each one lights when it sits inside the beam's cone,
  // within its range, and faces the torch: a hard on/off over a few degrees at the cone's rim (no soft glow), dimmed a
  // little with distance. Each reflector's colour: tail lamps #e07050, amber #f0b040, plates the plate's own paint.
  const reflectors = [];
  const addReflector = (obj, base, hot, apply) => reflectors.push({ obj, base: new THREE.Color(base), hot: new THREE.Color(hot), apply, k: 0 });
  group.children.filter((o) => o.name === 'car-taillamp').forEach((o) => addReflector(o, '#4a0e14', '#e07050', null));
  beacon.children.filter((o) => o.position.z > 0).forEach((o) => addReflector(o, '#3a2814', '#f0b040', null));
  mats.plate.emissiveMap = mats.plate.map; mats.plate.emissive.set('#000000');
  const plates = [[0, 0.42, zc(FRONT - 0.162), -1], [0, 0.66, zc(REAR + 0.06), 1]].map(([x, y, z, nz]) => ({ p: new THREE.Vector3(x, y, z), nz }));
  const V = new THREE.Vector3(), L = new THREE.Vector3(), D = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Quaternion();
  /** Strength 0..1 of a reflector at local point p facing local +z*nz, lit by a spot light at L shining along D. */
  const hit = (p, nz, cosEdge, range) => {
    V.copy(p).applyMatrix4(group.matrixWorld);
    const toR = V.sub(L), d = toR.length();
    if (d > range || d < 0.05) return 0;
    toR.divideScalar(d);
    const c = toR.dot(D);                                                 // inside the cone?
    if (c < cosEdge) return 0;
    N.set(0, 0, nz).applyQuaternion(group.getWorldQuaternion(Q));
    if (-toR.dot(N) < 0.15) return 0;                                    // facing the torch (not seen edge-on or from behind)
    const rim = Math.min(1, (c - cosEdge) / 0.004);                       // a hard edge, a couple of degrees wide
    return rim * (d < 12 ? 1 : 1 - 0.5 * (d - 12) / (range - 12));
  };
  /** Call each frame with the player's Flashlight (or null): lights the reflectors the beam falls on. */
  const reflect = (torch) => {
    const lightObj = torch?.light, f = lightObj && torch.lit && torch.baseIntensity ? Math.min(1, lightObj.intensity / torch.baseIntensity) : 0;
    if (f > 0) {
      lightObj.getWorldPosition(L); lightObj.target.getWorldPosition(D); D.sub(L).normalize();
    }
    const cosEdge = f > 0 ? Math.cos(lightObj.angle) : 1, range = f > 0 ? (lightObj.distance || 30) : 0;
    group.updateMatrixWorld();
    for (const r of reflectors) {
      r.k = f > 0 ? f * hit(r.obj.position, 1, cosEdge, range) : 0;
      if (!inside) r.obj.material.color.copy(r.base).lerp(r.hot, r.k);   // seated, the car is running: setNight owns the lamps
    }
    let pk = 0;
    if (f > 0) for (const pl of plates) pk = Math.max(pk, f * hit(pl.p, pl.nz, cosEdge, range));
    mats.plate.emissive.setScalar(0.7 * pk);
    return Math.max(pk, ...reflectors.map((r) => r.k));
  };
  return { group, beacon, setNight: setNightK, reflect, seat: DRIVER, setInside: (v) => { inside = !!v; setNight(lastK); } };
}
