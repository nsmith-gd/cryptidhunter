import * as THREE from 'three';
import { pixelTexture } from '../art/pixelTex.js';
import { lookMaterial } from '../art/look.js';
import { hardMetal } from './hardMetal.js';
import { FONT } from './tunnelMaterials.js';   // #261 the sign font

// Cabbagetown Sewers, round 3 (#220): tunnel shape and wall dressing after the Toronto Tunnel refs.
//   haunches     a 0.6 m 45-degree brick chamfer where every wall meets the vault, and a 0.25 m cove at
//                the floor, so a corridor reads as a chamfered vault, not a box
//   pipe bundles three pipes of different gauges on brackets along most walls, plus a cable tray with
//                its cable run, so the walls carry long lines into the dark
//   wall detail  stencilled signs (pixel lettering), valve wheels on the pipes, rust streaks under brackets
// Visual only: no colliders, no lights; its own seeded random (never the game's streams).

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16;
const band = (v, n, x, y, edge = 0.35) => Math.max(0, Math.min(n - 1, Math.floor(v * n + (bayer(x, y) - 0.5) * edge * 2)));
const BRICK = ['#2a1430', '#4a1a28', '#6a2a1a', '#8a3c28'], MORTAR = '#151224', GRIME = '#1e1424';

/** Haunch brick, 128 x 20 (4 m x 0.6 m at 32 texels/m): courses along the chamfer, soot along the top. */
function haunchTexture() {
  return pixelTexture('sewer-haunch-r3', 128, 20, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, MORTAR);
    for (let course = 0, y = 0; y < h; course++, y += 3) {
      const off = course % 2 ? 4 : 0;
      for (let bx = -8 + off; bx < w; bx += 8) {
        const v = 0.3 + r() * 0.3 - y * 0.012;   // darker toward the vault
        for (let dy = 1; dy <= 2 && y + dy < h; dy++) for (let dx = 0; dx < 7; dx++) { const x = bx + dx; if (x >= 0 && x < w) px(x, y + dy, BRICK[band(v + (dy === 1 && dx < 3 ? 0.15 : 0), 4, x, y + dy)]); }
      }
    }
    for (let i = 0; i < 40; i++) { const x0 = Math.floor(r() * w), bw = 2 + Math.floor(r() * 5); for (let dx = 0; dx < bw; dx++) for (let y = 0; y < 2 + Math.floor(r() * 3); y++) if (r() < 0.8) px((x0 + dx) % w, y, GRIME); }
  }, { seed: 2202 });
}

/** Pipe, 16 x 16: painted metal round 8 facets, a 1-texel lit top edge, rust along the underside. */
/** #276 (critic r8: pipes and brackets read as flat black slabs): a chamfered iron face, 16 x 16: a 1-texel lit top edge
 *  (#5a5ab0, the cold rim; warm pools turn it toward #c89a20), a 3-value body ramp and a dark bottom chamfer. */
function slabTexture(key, ramp = ['#141a40', '#2a2a48', '#3a3a58', '#46445e']) {
  return pixelTexture(key, 16, 16, (g, px, r) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, y === 0 ? '#5a5ab0' : y === 1 ? ramp[3] : y === 15 ? ramp[0] : y > 11 ? ramp[1] : ramp[2]);
    for (let i = 0; i < 4; i++) { const x = Math.floor(r() * 14), y = 3 + Math.floor(r() * 8); px(x, y, '#6a2a1a'); px(x + 1, y + 1, '#4a0e14'); }   // rust blooms
  }, { seed: 2761 + key.length });
}
function pipeTexture(key, base) {
  return pixelTexture(key, 16, 16, (g, px, r) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, base[(x >> 1) % 2]);
    for (let y = 0; y < 16; y++) { px(4, y, '#8090d0'); px(5, y, base[2]); px(12, y, '#1c1828'); if (r() < 0.45) px(11, y, '#6a2a1a'); if (r() < 0.15) px(10, y, '#4a0e14'); }
  }, { seed: 2203 + base[0].length });
}

/** Enamel sign plates, 104 x 32 texels on a 0.98 x 0.3 m plate (#261: was 32 x 16 with 3 x 5 letters too small
 *  to read past arm's length). The 5 x 7 sign font at 2 texels a pixel: letters 14 texels (13 cm) tall. Beige
 *  enamel with a 1-texel lit top and left edge, chips and a rust run kept off the lettering. */
export const PLATE = { w: 104, h: 32, mw: 0.98, mh: 0.3 };
function signTexture(key, text, { bg = ['#8a7a68', '#c8a888'], ink = '#3a2a1a', arrow = false } = {}) {
  const { w, h } = PLATE, S = 2;
  return pixelTexture(key, w, h, (g, px, r) => {
    const mask = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, bg[band(0.62 - y * 0.012, 2, x, y, 0.3)]);
    for (let x = 0; x < w; x++) { px(x, 0, '#e0dcd0'); px(x, h - 1, ink); } for (let y = 0; y < h; y++) { px(0, y, '#e0dcd0'); px(w - 1, y, ink); }
    const tw = text.length * 6 * S - S, ox = Math.floor((w - tw) / 2) - (arrow ? 10 : 0), oy = Math.floor((h - 7 * S) / 2);
    [...text].forEach((ch, i) => {
      const f = FONT[ch] ?? FONT[' '];
      for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < 5; gx++) if (f[gy * 5 + gx] === '1') for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
        const x = ox + (i * 6 + gx) * S + sx, y = oy + gy * S + sy; px(x, y, ink); mask[y * w + x] = 1;
      }
    });
    if (arrow) {   // a solid red arrow after the text: the way the culvert runs
      const ax = ox + tw + 6, ay = oy + 1;
      const A = ['00100', '00110', '11111', '11111', '00110', '00100'];
      A.forEach((row, y) => [...row].forEach((c, x) => { if (c === '1') for (let k = 0; k < 4; k++) { const xx = ax + x * 2 + (k & 1), yy = ay + y * 2 + (k >> 1); px(xx, yy, '#7a2018'); mask[yy * w + xx] = 1; } }));
    }
    const clear = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (mask[(y + dy) * w + x + dx]) return false; return true; };
    for (let i = 0; i < 30; i++) { const x0 = 1 + Math.floor(r() * (w - 3)), y0 = 1 + Math.floor(r() * (h - 3)); if (clear(x0, y0) && clear(x0 + 1, y0)) { px(x0, y0, '#5a4a3a'); px(x0 + 1, y0, '#5a4a3a'); } }   // chipped enamel
    for (let y = oy + 7 * S + 1; y < h - 1; y++) if (r() < 0.6) px(4 + Math.floor(r() * 3), y, '#6a2a1a');   // a rust run from the screw, below the letters
    for (const [x, y] of [[3, 3], [w - 4, 3], [3, h - 4], [w - 4, h - 4]]) { px(x, y, '#3a3a48'); px(x + 1, y, '#8a88a8'); }   // screws
  }, { seed: 2210 + text.length });
}

/** Rust streak, 8 x 40 (0.12 x 0.6 m at 64 texels/m) with alpha: drips widening downward. */
function rustTexture() {
  return pixelTexture('sewer-rust-streak-r3', 8, 40, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let x = 1; x < 7; x++) { let len = 8 + Math.floor(r() * 30); if (x === 3 || x === 4) len = 34 + Math.floor(r() * 6); for (let y = 0; y < Math.min(h, len); y++) px(x, y, y < 6 ? '#8a3c28' : y < len * 0.6 ? '#6a2a1a' : '#4a0e14'); }
  }, { seed: 2220, alpha: true });
}

export function dressSewersR3(root, { walls, rand, cell = 4, ceiling = 3.2 }) {
  const group = new THREE.Group(); group.name = 'sewer:dressing-r3';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
  const lists = {};
  const push = (k, m) => (lists[k] ??= []).push(m.clone());
  // #244 (critic r5: bare brick tubes) denser dressing on its own seeded stream, so round 3's layout keeps its places.
  let seed2 = 2440; const r2 = () => ((seed2 = (seed2 * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (const w of walls) {
    const [ax, az] = w.a, [bx, bz] = w.b, n = w.n, mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const yaw = Math.atan2(-(bz - az), bx - ax);
    const qw = new THREE.Quaternion().setFromAxisAngle(Y, yaw);
    // Haunch: a plane along the wall, tilted 45 degrees, spanning 0.42 m out and 0.42 m down from the corner.
    const tilt = new THREE.Quaternion().setFromAxisAngle(X, Math.PI / 4);
    // The wall's local +z is its normal side after yaw when n points along the rotated z; pick the sign that faces into the tunnel.
    const nz = new THREE.Vector3(0, 0, 1).applyQuaternion(qw), flip = nz.x * n[0] + nz.z * n[2] < 0 ? -1 : 1;
    push('haunch', m4.compose(v.set(mx + n[0] * 0.21, ceiling - 0.21, mz + n[2] * 0.21), q.copy(qw).multiply(tilt.setFromAxisAngle(X, flip * -Math.PI / 4)), s));
    push('cove', m4.compose(v.set(mx + n[0] * 0.09, w.floor + 0.09, mz + n[2] * 0.09), q.copy(qw).multiply(tilt.setFromAxisAngle(X, flip * Math.PI / 4)), s));
    if (w.floor !== 0) continue;
    // Debris gathered at the foot of the wall: 2-5 broken bricks and stones in a corner pile.
    if (r2() < 0.6) {
      const t0 = 0.1 + r2() * 0.8, k = 2 + Math.floor(r2() * 4);
      for (let i = 0; i < k; i++) {
        const t = t0 + (r2() - 0.5) * 0.12, off = 0.12 + r2() * 0.3, sz = 0.08 + r2() * 0.14;
        const e = new THREE.Euler(r2() * 0.6, r2() * Math.PI, r2() * 0.6);
        push(r2() < 0.65 ? 'debrisBrick' : 'debrisStone', m4.compose(v.set(ax + (bx - ax) * t + n[0] * off, sz * 0.35, az + (bz - az) * t + n[2] * off), q.setFromEuler(e), new THREE.Vector3(sz * 1.6, sz * 0.7, sz)));
      }
    }
    // Pipe bundle on 70% of walls: three gauges stacked under the haunch, brackets at the segment's start.
    if (rand() < 0.7) {
      q.copy(qw);
      push('pipeA', m4.compose(v.set(mx + n[0] * 0.16, 2.42, mz + n[2] * 0.16), q, s));
      push('pipeB', m4.compose(v.set(mx + n[0] * 0.3, 2.28, mz + n[2] * 0.3), q, s));
      push('pipeC', m4.compose(v.set(mx + n[0] * 0.13, 2.13, mz + n[2] * 0.13), q, s));
      push('bracket', m4.compose(v.set(ax + (bx - ax) * 0.1 + n[0] * 0.18, 2.3, az + (bz - az) * 0.1 + n[2] * 0.18), q, s));
      // #270 (critic r7): a rust drip under every bracket, and a second bracket (with its drip) at 0.6 of the run.
      rand();   // (keeps round 3's stream: this was the 35% roll for the drip)
      for (const bt of [0.1, 0.6]) {
        if (bt !== 0.1) push('bracket', m4.compose(v.set(ax + (bx - ax) * bt + n[0] * 0.18, 2.3, az + (bz - az) * bt + n[2] * 0.18), q.copy(qw), s));
        push('rust', m4.compose(v.set(ax + (bx - ax) * bt + n[0] * 0.012, 1.75, az + (bz - az) * bt + n[2] * 0.012), q.copy(qw).multiply(new THREE.Quaternion().setFromAxisAngle(Y, flip > 0 ? 0 : Math.PI)), s));
      }
      // #244: rust drips bleed down the brick under the bundle, and more valve wheels.
      for (let i = 0; i < 2; i++) if (r2() < 0.45) { const t = 0.2 + r2() * 0.7; push('rust', m4.compose(v.set(ax + (bx - ax) * t + n[0] * 0.012, 1.72, az + (bz - az) * t + n[2] * 0.012), q.copy(qw).multiply(new THREE.Quaternion().setFromAxisAngle(Y, flip > 0 ? 0 : Math.PI)), s)); }
      if (r2() < 0.4) push('valve', m4.compose(v.set(mx - (bx - ax) * 0.25 + n[0] * 0.48, 2.28, mz - (bz - az) * 0.25 + n[2] * 0.48), q.copy(qw), s));
      if (rand() < 0.12) push('valve', m4.compose(v.set(mx + (bx - ax) * 0.2 + n[0] * 0.48, 2.28, mz + (bz - az) * 0.2 + n[2] * 0.48), q.copy(qw), s));
    }
    // Cable tray on the other walls: a shallow steel tray with a cable bundle lying in it.
    else {
      q.copy(qw);
      push('tray', m4.compose(v.set(mx + n[0] * 0.18, 2.2, mz + n[2] * 0.18), q, s));
      push('cable', m4.compose(v.set(mx + n[0] * 0.18, 2.24, mz + n[2] * 0.18), q, s));
    }
    // A sign now and then, at eye height.
    const r = rand();
    if (r >= 0.07 && r2() < 0.08) push(['signA', 'signB', 'signC'][Math.floor(r2() * 3)], m4.compose(v.set(mx + (bx - ax) * 0.25 + n[0] * 0.02, 1.55, mz + (bz - az) * 0.25 + n[2] * 0.02), q.copy(qw).multiply(new THREE.Quaternion().setFromAxisAngle(Y, flip > 0 ? 0 : Math.PI)), s));   // #244: signs twice as often
    if (r < 0.07) push(r < 0.025 ? 'signA' : r < 0.05 ? 'signB' : 'signC', m4.compose(v.set(mx + n[0] * 0.02, 1.55, mz + n[2] * 0.02), q.copy(qw).multiply(new THREE.Quaternion().setFromAxisAngle(Y, flip > 0 ? 0 : Math.PI)), s));
  }
  const inst = (k, geo, mat) => {
    const list = lists[k]; if (!list?.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length); im.name = `sewer:${k}`;
    list.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; group.add(im);
  };
  const haunchMat = lookMaterial({ color: '#7a7088', map: haunchTexture() });   // in the vault's shadow: it faces down, so the floor-level practicals mustn't make it glow haunchMat.side = THREE.DoubleSide;
  inst('haunch', new THREE.PlaneGeometry(cell, 0.6), haunchMat);
  inst('cove', new THREE.PlaneGeometry(cell, 0.25), lookMaterial({ color: '#3a3858', side: THREE.DoubleSide }));
  const pipe = (r, sides = 8) => { const g = new THREE.CylinderGeometry(r, r, cell, sides); g.rotateZ(Math.PI / 2); return g; };
  inst('pipeA', pipe(0.09, 10), hardMetal(lookMaterial({ kind: 'metal', color: '#9a98a8', map: pipeTexture('sewer-pipe-a-r3', ['#2a2a48', '#34324e', '#5a5878']) })));
  inst('pipeB', pipe(0.05, 10), hardMetal(lookMaterial({ kind: 'metal', color: '#9a98a8', map: pipeTexture('sewer-pipe-b-r3', ['#3a2a1a', '#4a3424', '#a07a48']) })));
  inst('pipeC', pipe(0.035, 8), hardMetal(lookMaterial({ kind: 'metal', color: '#9a98a8', map: pipeTexture('sewer-pipe-c-r3', ['#4a1a28', '#5a2230', '#8a3c28']) })));
  inst('bracket', new THREE.BoxGeometry(0.06, 0.42, 0.34), hardMetal(lookMaterial({ kind: 'metal', color: '#c8c4d8', map: slabTexture('sewer-bracket-r9') })));   // #276
  // #276 (critic r8: red octagon rings read as floating hollow wireframes, a purposeless red accent): solid cast-iron
  // wheels, a thick rim, chunky spokes and a hub, in iron, so the #7a2018 red stays for gear and clues.
  const valveGeo = new THREE.TorusGeometry(0.13, 0.03, 6, 10); const spoke = new THREE.BoxGeometry(0.24, 0.04, 0.035);
  inst('valve', valveGeo, hardMetal(lookMaterial({ kind: 'metal', color: '#5a5870' })));
  inst('valve', spoke, lookMaterial({ kind: 'metal', color: '#3a3a48' }));
  const tray = new THREE.BoxGeometry(cell, 0.05, 0.3); inst('tray', tray, hardMetal(lookMaterial({ kind: 'metal', color: '#c8c4d8', map: slabTexture('sewer-tray-r9') })));   // #276
  inst('cable', pipe(0.05, 8), lookMaterial({ color: '#c8c4d8', map: pipeTexture('sewer-cable-r9', ['#1c1828', '#2a2a40', '#46445e']) }));   // #276: 8 facets, a lit line, a 3-value ramp
  const rustMat = lookMaterial({ color: '#ffffff', map: rustTexture() }); rustMat.transparent = false; rustMat.alphaTest = 0.5; rustMat.polygonOffset = true; rustMat.polygonOffsetFactor = -2; rustMat.polygonOffsetUnits = -4;
  inst('rust', new THREE.PlaneGeometry(0.12, 0.6), rustMat);
  const chunk = new THREE.BoxGeometry(1, 1, 1);   // scaled per instance; flat-shaded, so each face catches its own band
  inst('debrisBrick', chunk, lookMaterial({ color: '#6a2a1a' }));
  inst('debrisStone', chunk, lookMaterial({ color: '#4a4858' }));
  const signGeo = new THREE.PlaneGeometry(PLATE.mw, PLATE.mh);   // #261: bigger plates, readable lettering
  const sm = (t) => { const m = lookMaterial({ color: '#ffffff', map: t }); m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; return m; };
  inst('signA', signGeo, sm(signTexture('sewer-sign-cw4-r3', 'CW-4', { arrow: true })));
  inst('signB', signGeo, sm(signTexture('sewer-sign-noentry-r3', 'NO ENTRY', { bg: ['#6a2a1a', '#7a2018'], ink: '#e0dcd0' })));
  inst('signC', signGeo, sm(signTexture('sewer-sign-valve-r3', 'VALVE 27')));
  root.add(group);
  return group;
}
