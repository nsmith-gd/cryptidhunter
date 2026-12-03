import * as THREE from 'three';
import { pixelTexture } from '../art/pixelTex.js';
import { lightVolume } from '../art/look.js';
import { tunnelMaterials, TUNNEL_PALETTE as P } from './tunnelMaterials.js';

// Hero props for Level 1's opening beats (#207), low-poly with pixel textures in the tunnel set (#206),
// 64 texels per metre, rough and non-metallic except wet and metal. Each is built to read by its
// silhouette under the torch from about 3 m:
//   buildCollapse()   the entrance cave-in: a heap of brick and vault chunks, broken shoring timbers
//                     jutting out, a slot of daylight above and dust hanging in its shaft
//   buildLunch()      your packed lunch: a brown paper bag, top rolled over, an apple beside it
//   buildBottle()     a sealed 1 L bottle of cold water: faceted, shouldered, blue cap, label band
//   buildExitGrate()  the top of the exit shaft: an iron grate over a patch of daylight, with the light
//                     spilling down the shaft as a visible volume

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const band = (v, n, x, y, edge = 0.3) => Math.max(0, Math.min(n - 1, Math.floor(v * n + ((BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16 - 0.5) * edge * 2)));
const KRAFT = ['#3a2814', '#6a4a28', '#a07a48', '#c8a868'];
const WOOD = ['#2a1420', '#3a2814', '#5a3a2a', '#6a4a28', '#a07a48'];

/** Brown paper, 32 x 32 (0.5 m): fibre streaks, crumple creases (dark line, lit lip), a grease spot. */
export function kraftTexture() {
  return pixelTexture('t207-kraft', 32, 32, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, KRAFT[band(0.62 + 0.08 * Math.sin(y * 0.9 + x * 0.1), 4, x, y)]);
    for (let i = 0; i < 6; i++) {                                  // creases
      let x = Math.floor(r() * w), y = 0;
      for (; y < h; y++) { px(x, y, KRAFT[1]); px(x + 1, y, KRAFT[3]); if (r() < 0.3) x += r() < 0.5 ? -1 : 1; }
    }
    for (let y = -3; y <= 3; y++) for (let x = -4; x <= 4; x++) if (x * x / 16 + y * y / 9 < 1) px(20 + x, 22 + y, KRAFT[1]);   // grease spot (focal)
  }, { seed: 2071 });
}
/** Split shoring timber, 32 x 16 (grain along u): plank bands, a knot, a dark splintered end. */
export function timberTexture() {
  return pixelTexture('t207-timber', 32, 16, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = 0.55 + 0.18 * Math.sin(y * 1.3 + Math.sin(x * 0.2) * 1.5);
      px(x, y, WOOD[band(v, 5, x, y)]);
    }
    for (let y = 0; y < h; y++) { if (y % 5 === 0) for (let x = 0; x < w; x++) if (r() < 0.8) px(x, y, WOOD[1]); }   // checks along the grain
    for (let a = 0; a < 10; a++) { const t = a / 10 * Math.PI * 2; px(Math.round(12 + Math.cos(t) * 2.5), Math.round(8 + Math.sin(t) * 1.5), WOOD[1]); }   // knot
    px(12, 8, WOOD[0]);
    for (let y = 0; y < h; y++) for (let x = w - 4; x < w; x++) if (r() < 0.6) px(x, y, WOOD[r() < 0.5 ? 0 : 4]);   // splintered end grain
  }, { seed: 2072 });
}
/** Bottle label, 32 x 16: a pale band, a blue wave stripe, small lettering blocks, worn edges. */
export function labelTexture() {
  return pixelTexture('t207-label', 32, 16, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, y < 2 || y > 13 ? '#1f3590' : '#e0dcd0');
    for (let x = 0; x < w; x++) { const y = 9 + Math.round(Math.sin(x * 0.4) * 1.5); px(x, y, '#5aa0ff'); px(x, y + 1, '#1f3590'); }
    for (let x = 4; x < 28; x += 4) for (let k = 0; k < 3; k++) px(x + k, 4, '#3a2a1a');                         // the brand line, too small to read
    for (let i = 0; i < 8; i++) px(Math.floor(r() * w), r() < 0.5 ? 2 : 13, '#8a88a8');                            // scuffs
  }, { seed: 2073 });
}

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });
const shadowed = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

/** The entrance collapse, centred on the stair cell's floor (local origin). Faces +z (into the tunnel). */
export function buildCollapse({ cell = 4, ceiling = 3.2 } = {}) {
  const M = tunnelMaterials(), g = new THREE.Group(); g.name = 'entrance:rubble';
  const rnd = (() => { let s = 2074; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  // The heap: chunky bevelled lumps (brick clumps and vault pieces) in a mound that fills the stair to
  // the vault at the back and spills 1.5 m out at the front.
  const lump = new THREE.DodecahedronGeometry(1, 0);
  for (let i = 0; i < 46; i++) {
    const x = (rnd() - 0.5) * cell * 0.95, zf = rnd();                   // zf 0 = back of the stair, 1 = the spill front
    const z = -cell / 2 + zf * (cell + 0.6);
    const top = ceiling * (1 - Math.pow(zf, 1.6)) * (0.85 + rnd() * 0.15);  // the mound's height here
    const s = 0.22 + rnd() * 0.4;
    const m = shadowed(new THREE.Mesh(lump, M.rubble));
    m.scale.set(s * (1 + rnd() * 0.6), s * (0.6 + rnd() * 0.4), s * (1 + rnd() * 0.5));
    m.position.set(x, Math.max(s * 0.5, rnd() * top), z); m.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
    g.add(m);
  }
  // Fallen vault slabs: flat brick plates, tilted, edge-on toward you (strong straight lines in the heap).
  for (let i = 0; i < 4; i++) {
    const slab = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.2 + rnd() * 0.6, 0.18, 0.9), M.vault));
    slab.position.set((i - 1.5) * 0.9, 0.5 + rnd() * 1.4, -0.6 + rnd() * 1.1); slab.rotation.set(0.4 + rnd() * 0.6, rnd() * 1.2, (rnd() - 0.5) * 0.9);
    g.add(slab);
  }
  // Broken shoring timbers jutting out at angles: the silhouette's long diagonals, splintered ends.
  const wood = std({ map: timberTexture() });
  for (const [x, y, z, rx, rz, len] of [[-1.1, 1.3, 0.3, 0.5, 0.75, 2.6], [0.8, 0.9, 0.8, -0.2, -0.95, 2.2], [0.2, 2.2, -0.4, 0.9, 0.2, 2.0], [1.4, 0.45, 1.3, 0.1, -1.4, 1.6]]) {
    const t = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.16, len, 0.16), wood));
    const uv = t.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / 0.5);
    t.position.set(x, y, z); t.rotation.set(rx, 0, rz);
    const split = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 4), wood));   // splintered tip
    split.position.y = len / 2 + 0.14; split.rotation.y = Math.PI / 4; t.add(split);
    g.add(t);
  }
  // The gap above: a slot of daylight in the vault where the cold collapse shaft comes in (the light and
  // its volume belong to the tunnel atmosphere), with dust motes hanging in that shaft.
  const gap = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.35), new THREE.MeshBasicMaterial({ color: '#b0a8e0' }));
  gap.rotation.x = Math.PI / 2; gap.position.set(0.3, ceiling - 0.01, 0.8); gap.name = 'collapse:gap';
  const motes = new THREE.BufferGeometry(), pos = [];
  for (let i = 0; i < 48; i++) { const t = rnd(); pos.push(0.3 + (rnd() - 0.5) * (0.2 + t * 0.7), ceiling - t * 3.0, 0.9 + t * 1.4 + (rnd() - 0.5) * (0.2 + t * 0.6)); }
  motes.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const dust = new THREE.Points(motes, new THREE.PointsMaterial({ color: '#e0dcd0', size: 2, sizeAttenuation: false, transparent: true, opacity: 0.8 }));
  dust.name = 'collapse:dust';
  g.add(gap, dust);
  return g;
}

/** Your packed lunch: a brown paper bag with its top rolled over, an apple beside it (about 0.36 m tall). */
export function buildLunch() {
  const g = new THREE.Group(); g.name = 'pickup:lunch';
  const paper = std({ map: kraftTexture(), roughness: 1 });
  // Bag body: slightly tapered, 8-sided so the corners catch the torch.
  const body = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.28, 4, 1), paper));
  body.rotation.y = Math.PI / 4; body.scale.set(1, 1, 0.62); body.position.y = 0.14;
  // Rolled-over top: a fat 8-sided roll across the bag's width, and the folded flap below it.
  const roll = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 8), paper));
  roll.rotation.z = Math.PI / 2; roll.position.set(0, 0.315, 0.0);
  const flap = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.03), paper));
  flap.position.set(0, 0.27, 0.07); flap.rotation.x = -0.25;
  // The apple: the one saturated red in this corner of the tunnel, so the lunch reads from 3 m.
  const apple = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), std({ color: '#7a2018', roughness: 0.5 })));
  apple.scale.y = 0.9; apple.position.set(0.2, 0.05, 0.07);
  const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.03, 0.008), std({ color: '#3a2814' })); stalk.position.set(0.2, 0.11, 0.07); stalk.rotation.z = 0.3;
  g.add(body, roll, flap, apple, stalk);
  return g;
}

/** A sealed 1 L bottle of cold water: a 10-facet lathe with a shoulder and neck, blue cap, label band. */
export function buildBottle() {
  const g = new THREE.Group(); g.name = 'water:bottle';
  const prof = [[0, 0], [0.058, 0], [0.065, 0.01], [0.065, 0.19], [0.058, 0.215], [0.03, 0.255], [0.022, 0.265], [0.022, 0.28], [0, 0.28]].map(([x, y]) => new THREE.Vector2(x, y));
  const plastic = std({ color: '#8090d0', roughness: 0.35, transparent: true, opacity: 0.82, emissive: '#141a40' });
  const body = shadowed(new THREE.Mesh(new THREE.LatheGeometry(prof, 10), plastic));
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.067, 0.067, 0.08, 10, 1, true), std({ map: labelTexture(), roughness: 0.8 }));
  label.position.y = 0.1;
  const cap = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.035, 10), std({ color: '#1f3590', roughness: 0.6 })));
  cap.position.y = 0.295;
  // Condensation: two hard 1-texel glints down the cold side.
  const glint = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.12, 0.006), new THREE.MeshBasicMaterial({ color: '#d8e4ff' }));
  glint.position.set(-0.048, 0.12, 0.045);
  g.add(body, label, cap, glint);
  return g;
}

/** The exit shaft's top: an iron grate across the shaft, daylight beyond it, and the spill down the shaft. */
export function buildExitGrate({ size = 4, top = 11.2, floor = 0 } = {}) {
  const M = tunnelMaterials(), g = new THREE.Group(); g.name = 'exit:grate';
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ color: '#b0a8e0' }));
  sky.rotation.x = Math.PI / 2; sky.position.set(0, top - 0.01, 1); sky.name = 'exit:daylight';
  // The grate: a square iron frame and a grid of flat bars, under the daylight patch.
  const bars = new THREE.Group();
  for (let i = -3; i <= 3; i++) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 1.7), M.rust); a.position.x = i * 0.24; bars.add(a);
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 0.05), M.rust); b.position.z = i * 0.24; bars.add(b);
  }
  for (const [x, z, w, d] of [[0, 0.85, 1.8, 0.1], [0, -0.85, 1.8, 0.1], [0.85, 0, 0.1, 1.8], [-0.85, 0, 0.1, 1.8]]) { const f = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), M.rust); f.position.set(x, 0, z); bars.add(f); }
  bars.position.set(0, top - 0.15, 1);
  bars.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  // Daylight spilling down the shaft: a straight-sided volume, pale and cold, banded by the dither.
  const spill = lightVolume({ color: '#8090d0', length: top - floor, radiusTop: 0.85, radiusBottom: 1.25, opacity: 0.16, sides: 4 });
  spill.rotation.y = Math.PI / 4; spill.position.set(0, top - 0.1, 1); spill.name = 'exit:daylight-spill';
  g.add(sky, bars, spill);
  return g;
}

/** Iron brackets fixing a ladder to the wall: one every 1.5 m (local ladder space: rails at x +-0.35). */
export function ladderBrackets(height, material) {
  const g = new THREE.Group();
  for (let y = 0.8; y < height; y += 1.5) for (const sx of [-0.35, 0.35]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.25), material); b.position.set(sx, y, -0.14); g.add(b);
  }
  return g;
}
