import * as THREE from 'three';
import { pixelTexture } from '../art/pixelTex.js';
import { lookMaterial } from '../art/look.js';
import { hazeVolume, preExposure } from '../art/bandedLights.js';
import { signTexture, signSize } from './tunnelMaterials.js';

// Cabbagetown Sewers, round 8 (#270; look critic on round 7). Look only: geometry and decals, no lights,
// no colliders, its own seeded random, so Level 1 plays exactly as before.
//   cold shafts   hard-edged #5a5ab0 moon shafts down through street manholes in the junction, the culvert
//                 (the storm drain) and the grate corridor: straight-sided, 0.18 at the source stepping to
//                 nothing in 4 bands, with a cold 3-ring pool where each lands. Warm vs cold in every frame.
//   warm pools    the exit's sodium lamp gets a real Zellers cone (0.2 at the bulb) and a 4-ring pool on the
//                 floor (#f0b040 -> #c89a20 -> #8a6010 -> umber) with the cold lavender floor around it.
//   focal decals  1-2 per wall run: spray tags, a 'CITY OF TORONTO' stencil in 1-texel lettering, and red
//                 'DANGER' plates, at 64 texels/m.
//   clutter       hanging cables and roots from the haunches, litter at the foot of the walls (paper, tins,
//                 bottles) and a debris line floating along the culvert's waterline.

const COLD = '#5a5ab0';
let seed = 2700;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

/** Additive flat rings on the floor: a banded pool. radii ascending; each ring adds colours[i] x alphas[i] on screen. */
export function poolRings({ x, y, z, radii, colors, alphas, sides = 12, scaleZ = 1 }) {
  const g = new THREE.Group(); g.name = 'r8:pool';
  let inner = 0;
  radii.forEach((rad, i) => {
    const n = parseInt(colors[i].replace('#', ''), 16), a = alphas[i];
    const hex = '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * a).toString(16).padStart(2, '0')).join('');
    const geo = inner ? new THREE.RingGeometry(inner, rad, sides, 1) : new THREE.CircleGeometry(rad, sides);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: preExposure(hex), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    m.rotation.x = -Math.PI / 2; m.scale.y = scaleZ;
    g.add(m); inner = rad;
  });
  g.position.set(x, y + 0.012, z);
  return g;
}

/** A street manhole in the vault with a cold moon shaft under it and its pool on the floor (or water). */
function coldShaft({ x, z, ceiling, floor, size = 0.55 }) {
  const g = new THREE.Group(); g.name = 'r8:cold-shaft';
  const len = ceiling - floor;
  const v = hazeVolume({ color: COLD, alpha: 0.2, length: len, radiusTop: size * 0.62, radiusBottom: size * 0.62 + 0.18, sides: 4 }, 4);
  v.position.set(x, ceiling, z); v.rotation.y = Math.PI / 4; g.add(v);
  // The manhole: a dark iron collar and a cold lit opening with bars (sky light from the street).
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.7, size * 0.7, 0.06, 10, 1, true), lookMaterial({ kind: 'metal', color: '#2a2a40' }));
  collar.material.side = THREE.DoubleSide; collar.position.set(x, ceiling - 0.03, z);
  const sky = new THREE.Mesh(new THREE.CircleGeometry(size * 0.6, 10), lookMaterial({ kind: 'emitter', color: '#8090d0' }));
  sky.rotation.x = Math.PI / 2; sky.position.set(x, ceiling - 0.005, z);
  g.add(collar, sky);
  const barMat = lookMaterial({ kind: 'metal', color: '#1c1828' });
  for (let i = -2; i <= 2; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, size * 1.2), barMat); b.position.set(x + i * size * 0.22, ceiling - 0.02, z); g.add(b); }
  g.add(poolRings({ x, y: floor, z, radii: [0.45, 0.8, 1.15], colors: ['#8090d0', COLD, COLD], alphas: [0.34, 0.22, 0.12], sides: 10 }));
  return g;
}

/** A spray tag, 64 x 32 (1 x 0.5 m at 64 texels/m): two-colour looping strokes with a drop shadow and drips. */
function tagTexture(k) {
  return pixelTexture(`r8-tag-${k}`, 64, 32, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const [fill, edge] = [['#7a2018', '#e080a0'], ['#5a5ab0', '#b0a8e0'], ['#c8a888', '#7a2018']][k % 3];
    const pts = []; let x = 6, y = 18;
    for (let i = 0; i < 70; i++) { x += 0.75; y = 16 + Math.sin(i * 0.42 + k) * 7 + Math.sin(i * 1.3) * 2; pts.push([Math.round(x), Math.round(y)]); }
    for (const [px0, py0] of pts) { px(px0 + 1, py0 + 2, '#141226'); px(px0 + 1, py0 + 3, '#141226'); }   // drop shadow
    for (const [px0, py0] of pts) { px(px0, py0, fill); px(px0, py0 + 1, fill); px(px0, py0 - 1, edge); }
    for (let i = 0; i < 4; i++) { const [dx, dy] = pts[Math.floor(r() * pts.length)]; for (let j = 2; j < 4 + r() * 8 && dy + j < h; j++) px(dx, dy + j, fill); }   // paint runs
  }, { seed: 2710 + k, alpha: true });
}

const FONT = {
  C: '01111100001000010000100001000001111', I: '01110001000010000100001000010001110', T: '11111001000010000100001000010000100',
  Y: '10001100010101000100001000010000100', O: '01110100011000110001100011000101110', F: '11111100001000011110100001000010000',
  R: '11110100011000111110101001001010001', N: '10001110011010110011100011000110001', ' ': '00000000000000000000000000000000000',
};
/** 'CITY OF TORONTO' sprayed through a stencil: 1-texel strokes at 64 texels/m (letters 11 cm), faded beige. */
function stencilTexture() {
  const text = 'CITY OF TORONTO', w = text.length * 6 + 4, h = 12;
  return pixelTexture('r8-stencil-cot', w, h, (g, px, r) => {
    g.clearRect(0, 0, w, h);
    [...text].forEach((ch, i) => {
      const f = FONT[ch]; for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < 5; gx++) {
        if (f[gy * 5 + gx] !== '1' || (gx === 2 && (gy === 0 || gy === 6) && 'COR'.includes(ch))) continue;   // stencil bridges
        if (r() < 0.08) continue;
        px(2 + i * 6 + gx, 2 + gy, r() < 0.8 ? '#c8a888' : '#8a8a78');
      }
    });
    for (let x = 2; x < w - 2; x += 3) if (r() < 0.25) px(x, 10, '#8a8a78');   // overspray
  }, { seed: 2720, alpha: true });
}

/** #276 stencilled flow arrow, 48 x 16 (0.75 x 0.25 m at 64/m): '>>> FLOW' in faded beige, 1-texel strokes. */
const ARROWFONT = { F: '11111100001000011110100001000010000', L: '10000100001000010000100001000011111', O: '01110100011000110001100011000101110', W: '10001100011000110101101011101110001', S: '01111100000111000001000011111011110', '-': '00000000000111000000000000000000000', '1': '00100011000010000100001000010001110', '2': '01110100010000100010001000100011111', '4': '00010001100101010010111110001000010', '7': '11111000010001000100010000100001000' };
function arrowTexture() {
  return pixelTexture('r9-flow-arrow', 48, 16, (g, px, r) => {
    g.clearRect(0, 0, 48, 16);
    for (let k = 0; k < 3; k++) for (let i = 0; i < 5; i++) { px(2 + k * 5 + i, 3 + i, '#c8a888'); px(2 + k * 5 + i, 11 - i, '#c8a888'); }   // >>>
    [...'FLOW'].forEach((ch, i) => { const f = ARROWFONT[ch]; for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < 5; gx++) if (f[gy * 5 + gx] === '1' && r() > 0.08) px(20 + i * 6 + gx, 4 + gy, r() < 0.8 ? '#c8a888' : '#8a8a78'); });
  }, { seed: 2763, alpha: true });
}
/** #276 a pipe tag, 32 x 12 (0.5 x 0.19 m): an enamel plate 'SW-12' / 'SW-47' / 'FW-2', ink on beige, a lit top edge. */
function pipeTagTexture(k) {
  const text = ['SW-12', 'SW-47', 'FW-2'][k % 3];
  return pixelTexture(`r9-pipe-tag-${k}`, 32, 12, (g, px) => {
    for (let y = 0; y < 12; y++) for (let x = 0; x < 32; x++) px(x, y, y === 0 || y === 11 || x === 0 || x === 31 ? '#3a2a1a' : y === 1 ? '#c8a888' : '#8a7a68');
    [...text].forEach((ch, i) => { const f = ARROWFONT[ch]; if (!f) return; for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < 5; gx++) if (f[gy * 5 + gx] === '1') px(3 + i * 6 + gx, 3 + gy, '#141226'); });
    for (const [x, y] of [[2, 2], [29, 2], [2, 9], [29, 9]]) px(x, y, '#6a2a1a');   // rivets
  }, { seed: 2765 + k });
}

const decalMat = (map) => { const m = lookMaterial({ color: '#ffffff', map }); m.alphaTest = 0.5; m.side = THREE.DoubleSide; m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -6; return m; };

/**
 * walls: [{ a:[x,z], b:[x,z], n:[nx,0,nz], floor }] (the map's wall runs, off the mural). floors: [{x,z,y,kind}].
 * shafts: [{ x, z, floor }] world positions for the manhole shafts. exitLamp: { x, z, y } or null.
 */
export function dressSewersR8(root, { walls, floors, shafts = [], exitLamp = null, warmPools = [], ceiling = 3.2, waterY = -0.02 }) {
  seed = 2700;
  const group = new THREE.Group(); group.name = 'sewer:dressing-r8';
  for (const s of shafts) group.add(coldShaft({ x: s.x, z: s.z, ceiling, floor: s.floor ?? 0 }));
  if (exitLamp) {
    // #280 (critic r11: the exit frame had no focal): the cone at 0.15, a bigger 4-ring floor pool, and the same rings
    // washed up the shaft's back wall over the CH-4 sign, so the lamp's pool covers 6-10% of the exit frame.
    const v = hazeVolume({ color: '#c89a20', alpha: 0.15, length: exitLamp.y - 0.15, radiusTop: 0.16, radiusBottom: 1.3, sides: 10 }, 4);
    v.position.set(exitLamp.x, exitLamp.y - 0.05, exitLamp.z); v.name = 'r8:exit-cone'; group.add(v);
    // The lamp hangs in the ladder shaft: a wall arm from the shaft's back wall carries its rod.
    if (exitLamp.wallZ != null) { const d = exitLamp.wallZ - exitLamp.z, arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, Math.abs(d)), lookMaterial({ kind: 'metal', color: '#3a3a48' })); arm.position.set(exitLamp.x, ceiling, exitLamp.z + d / 2); group.add(arm); }
    group.add(poolRings({ x: exitLamp.x, y: 0, z: exitLamp.z, radii: [0.7, 1.3, 1.9, 2.5], colors: ['#f0b040', '#c89a20', '#8a6010', '#3a2a1a'], alphas: [0.6, 0.5, 0.4, 0.35], sides: 12 }));
    if (exitLamp.wallZ != null) {
      const wash = poolRings({ x: 0, y: 0, z: 0, radii: [0.6, 1.2, 1.8, 2.4], colors: ['#f0b040', '#c89a20', '#8a6010', '#3a2a1a'], alphas: [0.7, 0.6, 0.5, 0.4], sides: 12 });
      wash.rotation.x = Math.PI / 2;   // stand the rings up against the wall, facing back down the shaft
      wash.position.set(exitLamp.x - 0.95, exitLamp.wallY ?? 1.45, exitLamp.wallZ - Math.sign(exitLamp.wallZ - exitLamp.z) * 0.03);
      wash.traverse((o) => { if (o.material) o.material.side = THREE.DoubleSide; });
      wash.name = 'r8:exit-wall-wash'; group.add(wash);
      // ...and the spill on the shaft's two side walls beside it, a ring dimmer (they're further from the bulb).
      if (exitLamp.sideX) for (const sx of exitLamp.sideX) {
        const side = poolRings({ x: 0, y: 0, z: 0, radii: [0.6, 1.25, 1.9], colors: ['#c89a20', '#8a6010', '#3a2a1a'], alphas: [0.55, 0.45, 0.36], sides: 12 });
        side.children.forEach((m) => { m.rotation.x = 0; }); side.rotation.y = Math.PI / 2;   // stood up, facing across the shaft
        side.position.set(sx - Math.sign(sx - exitLamp.x) * 0.03, 1.4, exitLamp.wallZ - Math.sign(exitLamp.wallZ - exitLamp.z) * 0.9);
        side.traverse((o) => { if (o.material) o.material.side = THREE.DoubleSide; });
        side.name = 'r8:exit-side-wash'; group.add(side);
      }
    }
  }
  // #276: a warm gameplay pool graded to the bible's sodium rings (#f0b040 core, #c89a20, #8a6010 outer), as at the exit.
  for (const p of warmPools) {
    const px0 = p.x + (p.dx ?? 0), pz0 = p.z + (p.dz ?? 0), k = p.scale ?? 1;
    group.add(poolRings({ x: px0, y: p.y ?? 0, z: pz0, radii: [0.7, 1.25, 1.8, 2.3].map((r) => r * k), colors: ['#f0b040', '#c89a20', '#8a6010', '#3a2a1a'], alphas: p.alphas ?? [0.34, 0.28, 0.22, 0.2], sides: 12, scaleZ: p.scaleZ ?? 1 }));
    // #279 (critic r10: warm and cold must both read in the culvert pool): hard 1-3 texel #8090d0 glints on the water.
    if (p.glints) {
      const gm = new THREE.MeshBasicMaterial({ color: preExposure('#8090d0'), toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -10 });
      let gs = 9157; const grnd = () => ((gs = (gs * 1664525 + 1013904223) >>> 0) / 4294967296);   // own stream: the dressing layout stays put
      for (let i = 0; i < p.glints; i++) {
        const a = grnd() * Math.PI * 2, d = (0.8 + grnd() * 1.8) * k, len = 0.04 + grnd() * 0.06;
        const gl = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.03), gm); gl.rotation.x = -Math.PI / 2;
        gl.position.set(px0 + Math.cos(a) * d, (p.y ?? 0) + 0.02, pz0 + Math.sin(a) * d); group.add(gl);
      }
    }
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const lists = {}; const push = (k, m) => (lists[k] ??= []).push(m.clone());
  const tagMats = [0, 1, 2].map((k) => decalMat(tagTexture(k)));
  const stencilMat = decalMat(stencilTexture());
  const arrowMat = decalMat(arrowTexture()), tagPlates = [0, 1, 2].map((k) => decalMat(pipeTagTexture(k)));
  const dangerText = 'DANGER - CONFINED SPACE', dsz = signSize(dangerText), dangerMat = decalMat(signTexture(dangerText));
  for (const w of walls) {
    const [ax, az] = w.a, [bx, bz] = w.b, n = w.n, len = Math.hypot(bx - ax, bz - az);
    const along = (t, off, y) => v.set(ax + (bx - ax) * t + n[0] * off, y, az + (bz - az) * t + n[2] * off);
    const face = q.setFromAxisAngle(Y, Math.atan2(n[0], n[2]));   // a plane's +z along the wall normal
    const roll = rnd();
    // Focal decals, 1-2 per run (dry walls): a tag low on the brick, the city stencil, or a red danger plate.
    if (w.floor === 0) {
      if (roll < 0.22) { const k = Math.floor(rnd() * 3); const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), tagMats[k]); mesh.position.copy(along(0.35 + rnd() * 0.3, 0.015, 0.55 + rnd() * 0.5)); mesh.quaternion.copy(face); group.add(mesh); }
      else if (roll < 0.36) { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.19), stencilMat); mesh.position.copy(along(0.55, 0.015, 1.02)); mesh.quaternion.copy(face); group.add(mesh); }
      else if (roll < 0.44) { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(dsz.w * 0.5, dsz.h * 0.5), dangerMat); mesh.position.copy(along(0.72, 0.015, 1.4)); mesh.quaternion.copy(face); group.add(mesh); }
    }
    // #276 (critic r8: 2-4 props per space against ex4's density): every dry run gets a flow arrow or a pipe tag at the
    // pipe line, and most get a debris pile at the wall base (a slumped heap of brick and stone chunks).
    if (w.floor === 0) {
      const d2 = rnd();
      if (d2 < 0.45) { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.25), arrowMat); mesh.position.copy(along(0.2 + rnd() * 0.2, 0.015, 1.75)); mesh.quaternion.copy(face); if (rnd() < 0.5) mesh.rotateY(Math.PI); group.add(mesh); }
      else { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.19), tagPlates[Math.floor(rnd() * 3)]); mesh.position.copy(along(0.3 + rnd() * 0.4, 0.19, 2.02)); mesh.quaternion.copy(face); group.add(mesh); }
      if (rnd() < 0.7) {
        const t0 = 0.15 + rnd() * 0.7, n0 = 5 + Math.floor(rnd() * 6);
        for (let i = 0; i < n0; i++) {
          const sz = 0.06 + rnd() * 0.12, rad = rnd() * 0.35;
          push(rnd() < 0.6 ? 'pileBrick' : 'pileStone', m4.compose(along(t0 + (rnd() - 0.5) * 0.12, 0.08 + rad * 0.6, sz * 0.4 + (rad < 0.12 ? sz * 0.5 : 0)), q.setFromEuler(new THREE.Euler(rnd() * 3, rnd() * 3, rnd() * 3)), new THREE.Vector3(sz * 1.6, sz * 0.8, sz)));
        }
      }
    }
    // Hanging cables and roots from the haunch line: 0-3 per run, 0.3-1.0 m long.
    const hangs = Math.floor(rnd() * 3.4);
    for (let i = 0; i < hangs; i++) {
      const root_ = rnd() < 0.4, l = 0.3 + rnd() * 0.7, t = 0.1 + rnd() * 0.8, off = 0.45 + rnd() * 0.25;
      push(root_ ? 'root' : 'hang', m4.compose(along(t, off, ceiling - 0.42 - l / 2), q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.15, rnd() * Math.PI, (rnd() - 0.5) * 0.15)), new THREE.Vector3(1, l, 1)));
      if (root_ && rnd() < 0.7) push('root', m4.compose(along(t + 0.03, off + 0.05, ceiling - 0.42 - l * 0.35), q.setFromEuler(new THREE.Euler(0.3, rnd() * 3, 0.4)), new THREE.Vector3(0.7, l * 0.6, 0.7)));
    }
    // Litter at the foot of dry walls; a debris line floating along the culvert's waterline.
    if (w.floor === 0) {
      const k = Math.floor(rnd() * 4);
      for (let i = 0; i < k; i++) {
        const t = rnd(), off = 0.3 + rnd() * 0.35, kind = rnd();
        if (kind < 0.45) push('paper', m4.compose(along(t, off, 0.012), q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, rnd() * 6)), new THREE.Vector3(0.7 + rnd() * 0.6, 0.7 + rnd() * 0.5, 1)));
        else if (kind < 0.75) push('tin', m4.compose(along(t, off, 0.05), q.setFromEuler(new THREE.Euler(Math.PI / 2, 0, rnd() * 6)), new THREE.Vector3(1, 1, 1)));
        else push('bottle', m4.compose(along(t, off, 0.04), q.setFromEuler(new THREE.Euler(Math.PI / 2, 0, rnd() * 6)), new THREE.Vector3(1, 1, 1)));
      }
    } else if (w.floor < 0) {
      const k = 3 + Math.floor(rnd() * 5);
      for (let i = 0; i < k; i++) push(rnd() < 0.6 ? 'scum' : 'twig', m4.compose(along(rnd(), 0.08 + rnd() * 0.22, waterY + 0.012), q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, rnd() * 6)), new THREE.Vector3(0.6 + rnd(), 0.6 + rnd() * 0.6, 1)));
    }
  }
  // #279 (critic r10: midground floors in the culvert, grate and pump room were nearly bare): ex4-level clutter,
  // 1-3 items per 2 m of dry walkway, on its own random stream so the earlier dressing stays where it was:
  // drain grates by the kerb, puddles with hard #8090d0 glints, cable bundles along the wall foot, and rust
  // drips (#6a2a1a, 2-6 texel blocks) low on the brick under the pipe line.
  {
    let cs = 27901; const cr = () => ((cs = (cs * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (const w of walls) {
      if (w.floor !== 0) continue;
      const [ax, az] = w.a, [bx, bz] = w.b, n = w.n, len = Math.hypot(bx - ax, bz - az);
      const along = (t, off, y) => v.set(ax + (bx - ax) * t + n[0] * off, y, az + (bz - az) * t + n[2] * off);
      const yaw = Math.atan2(n[0], n[2]);
      for (let m = 0.5; m < len; m += 1) {
        const t = m / len, roll = cr();
        if (roll < 0.22) push('drain', m4.compose(along(t, 0.55, 0.008), q.setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(1, 1, 1)));
        else if (roll < 0.5) {
          const off = 0.6 + cr() * 0.5, sx = 0.6 + cr() * 0.8;
          push('puddle', m4.compose(along(t, off, 0.006), q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, cr() * 6)), new THREE.Vector3(sx, 0.5 + cr() * 0.4, 1)));
          for (let k = 0; k < 2 + Math.floor(cr() * 2); k++) push('glint', m4.compose(along(t + (cr() - 0.5) * 0.08, off + (cr() - 0.5) * 0.2, 0.01), q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, yaw)), new THREE.Vector3(1 + cr() * 1.5, 1, 1)));
        } else if (roll < 0.7) {
          for (let k = 0; k < 3; k++) push('cable', m4.compose(along(t, 0.05 + k * 0.035, 0.03 + (k & 1) * 0.03), q.setFromEuler(new THREE.Euler(0, yaw + Math.PI / 2, Math.PI / 2)), new THREE.Vector3(1, 1.0, 1)));
        }
        if (cr() < 0.55) {   // rust drips under the pipe line, gathered low
          const t1 = t + (cr() - 0.5) * 0.15;
          for (let k = 0; k < 2 + Math.floor(cr() * 3); k++) {
            const hgt = 0.12 + cr() * 0.5;
            push('drip', m4.compose(along(t1 + k * 0.02, 0.012, 1.7 - hgt / 2 - cr() * 0.4), q.setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(0.04 + cr() * 0.06, hgt, 1)));
          }
        }
      }
    }
  }
  const inst = (k, geo, mat) => {
    const list = lists[k]; if (!list?.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length); im.name = `sewer:r8-${k}`;
    list.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; group.add(im);
  };
  inst('hang', new THREE.CylinderGeometry(0.012, 0.012, 1, 4, 1), lookMaterial({ color: '#1c1828' }));
  const chunk = new THREE.BoxGeometry(1, 1, 1);
  inst('pileBrick', chunk, Object.assign(lookMaterial({ color: '#6a2a1a' }), { flatShading: true }));
  inst('pileStone', chunk, Object.assign(lookMaterial({ color: '#4a4858' }), { flatShading: true }));
  inst('root', new THREE.CylinderGeometry(0.006, 0.02, 1, 5, 1), lookMaterial({ color: '#3a2814' }));
  const paper = new THREE.PlaneGeometry(0.22, 0.16); const two = (m) => { m.side = THREE.DoubleSide; return m; };
  inst('paper', paper, two(lookMaterial({ color: '#8a8a78' })));
  const tin = new THREE.CylinderGeometry(0.033, 0.033, 0.12, 8); inst('tin', tin, lookMaterial({ kind: 'metal', color: '#7a2018' }));
  const bottle = new THREE.CylinderGeometry(0.035, 0.035, 0.24, 8); inst('bottle', bottle, lookMaterial({ kind: 'glass', color: '#3a5a4a' }));
  inst('scum', new THREE.PlaneGeometry(0.18, 0.08), two(lookMaterial({ color: '#4a4a30' })));
  inst('twig', new THREE.PlaneGeometry(0.4, 0.03), two(lookMaterial({ color: '#3a2814' })));
  {
    inst('drain', new THREE.BoxGeometry(0.42, 0.016, 0.3), Object.assign(lookMaterial({ kind: 'metal', color: '#2a2a3a' }), { flatShading: true }));
    inst('puddle', new THREE.CircleGeometry(0.3, 10), Object.assign(lookMaterial({ kind: 'wet', color: '#141a40' }), { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
    inst('glint', new THREE.PlaneGeometry(0.035, 0.018), new THREE.MeshBasicMaterial({ color: preExposure('#8090d0'), toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -10 }));
    inst('cable', new THREE.CylinderGeometry(0.016, 0.016, 1, 6, 1), lookMaterial({ color: '#1c1828' }));
    inst('drip', new THREE.PlaneGeometry(1, 1), Object.assign(lookMaterial({ color: '#6a2a1a' }), { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  }
  root.add(group);
  return group;
}
