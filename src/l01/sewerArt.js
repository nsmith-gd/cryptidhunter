import * as THREE from 'three';
import { pixelTexture } from '../art/pixelTex.js';
import { LOOK, lookMaterial } from '../art/look.js';

// Cabbagetown Sewers art, round 1 (#216; look bible v1). Hand-painted pixel textures and set dressing
// for the Level 1 tunnels, built on the look kit (src/art/look.js).
//
// Textures follow the bible's material rules: 3-5 posterised bands from one hue-shifted ramp (shadows
// lean violet, lights lean warm), 4x4 Bayer dither 1-2 texels wide at band edges, no all-over noise,
// blocky 2-6 texel grime patches gathered low and under drips (15-30% cover), 1-2 focal details,
// one-texel painted outlines on material breaks (mortar, cracks), 32 texels per metre.
//
// Dressing is visual only (no colliders, no lights), so it can't change how Level 1 plays: conduit
// pipe runs with brackets and junction boxes along the walls, puddles, and litter with a reason to be
// there (newspaper and tins washed down from the street, rags from a past squatter).

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16;
/** Ramp index for a value 0..1 across n bands, with a Bayer-dithered edge about `edge` of a band wide. */
const band = (v, n, x, y, edge = 0.35) => Math.max(0, Math.min(n - 1, Math.floor(v * n + (bayer(x, y) - 0.5) * edge * 2)));

// Hue-shifted ramps, dark to light (palette anchors from the bible, in-betweens on the same hue path).
const BRICK = ['#2a1420', '#4a1e1c', '#6a2a1a', '#8a3e24', '#a8583a'];       // violet-brown shadow -> brick and rust -> warm lit
const MORTAR = ['#2e2436', '#4a3e4c', '#6a5e66'];
const CONCRETE = ['#141a40', '#2a2a48', '#46445e', '#6a6880', '#8a88a8'];   // ultramarine shadow -> concrete cold
const GRIME = '#1e1424', RUST = '#6a2a1a', RUST_DARK = '#4a0e14', SALT = '#c8a888';

/** Brick wall, 64 x 102 texels: 2 m wide, floor to vault spring (3.2 m), canvas bottom = floor. */
export function sewerBrickTexture() {
  return pixelTexture('sewer-brick', 64, 102, (g, px, r, w, h) => {
    const Y = (fromFloor) => h - 1 - fromFloor;              // texel row measured up from the floor
    // Concrete plinth, 0-0.4 m, with the high-water tide line at 0.3 m.
    for (let fy = 0; fy < 13; fy++) for (let x = 0; x < w; x++) px(x, Y(fy), CONCRETE[band(0.42 + fy * 0.01, 5, x, fy)]);
    for (let x = 0; x < w; x++) { px(x, Y(13), MORTAR[0]); if ((x * 7) % 11 < 6) px(x, Y(10), CONCRETE[1]); }
    // Brick courses above it: 7 x 2 brick faces with a 1-texel mortar outline, half-offset per course.
    for (let course = 0, fy = 14; fy < h; course++, fy += 3) {
      for (let x = 0; x < w; x++) px(x, Y(fy), MORTAR[1]);
      const off = course % 2 ? 4 : 0;
      for (let bx = -8 + off; bx < w; bx += 8) {
        const v = 0.5 + r() * 0.3 + (fy > 70 ? -0.08 : 0);    // mid-value bricks: they must read under the cold fill alone
        for (let dy = 1; dy <= 2 && fy + dy < h; dy++) for (let dx = 0; dx < 7; dx++) {
          const x = bx + dx; if (x < 0 || x >= w) continue;
          px(x, Y(fy + dy), BRICK[band(v + (dy === 2 && dx < 3 ? 0.18 : 0), 5, x, fy + dy)]);   // lit top-left lip
        }
        px(((bx + 7) % w + w) % w, Y(fy + 1), MORTAR[0]); px(((bx + 7) % w + w) % w, Y(fy + 2), MORTAR[0]);
      }
    }
    // Grime: blocky 2-6 texel patches, gathered low (most below 1.2 m), about a fifth of the wall.
    for (let i = 0; i < 70; i++) {
      const fy0 = Math.floor(Math.pow(r(), 2.2) * 80), x0 = Math.floor(r() * w), bw = 2 + Math.floor(r() * 5), bh = 2 + Math.floor(r() * 4);
      for (let dy = 0; dy < bh; dy++) for (let dx = 0; dx < bw; dx++) if (r() < 0.8) px((x0 + dx) % w, Y(Math.min(h - 1, fy0 + dy)), GRIME);
    }
    // Salt bloom along the tide line (efflorescence), sparse.
    for (let x = 0; x < w; x++) if (r() < 0.22) px(x, Y(14 + Math.floor(r() * 3)), SALT);
    // Focal detail: a rust streak running down from a bracket bolt high on the wall.
    const sx = 41;
    px(sx, Y(84), '#8a88a8'); px(sx + 1, Y(84), '#8a88a8');
    for (let fy = 83; fy > 30; fy--) { px(sx, Y(fy), fy > 60 ? RUST : RUST_DARK); if (r() < 0.5) px(sx + 1, Y(fy), RUST); if (r() < 0.15) px(sx - 1, Y(fy), RUST_DARK); }
  }, { seed: 216 });
}

/** Floor, 64 x 64 texels (2 m): cold concrete, cracks, wet patches with hard 1-texel glints. */
export function sewerFloorTexture() {
  return pixelTexture('sewer-floor', 64, 64, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, CONCRETE[band(0.5 + 0.1 * Math.sin((x + y * 0.6) * 0.15), 5, x, y, 0.25)]);
    for (let i = 0; i < 4; i++) {                                // cracks: one-texel outline, wandering
      let x = Math.floor(r() * w), y = Math.floor(r() * h);
      for (let k = 0; k < 24; k++) { px(x, y, CONCRETE[0]); x += Math.round(r() * 2 - 1); y += r() < 0.7 ? 1 : 0; }
    }
    for (let i = 0; i < 3; i++) {                                // wet patches: darker, with a glint
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h), rx = 4 + Math.floor(r() * 5), ry = 2 + Math.floor(r() * 3);
      for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x * x) / (rx * rx) + (y * y) / (ry * ry) < 1) px(cx + x, cy + y, CONCRETE[1]);
      px(cx - 1, cy - 1, '#8090d0'); px(cx, cy - 1, '#8090d0');
    }
    for (let i = 0; i < 26; i++) {                               // grime blocks
      const x0 = Math.floor(r() * w), y0 = Math.floor(r() * h), bw = 2 + Math.floor(r() * 4), bh = 2 + Math.floor(r() * 3);
      for (let dy = 0; dy < bh; dy++) for (let dx = 0; dx < bw; dx++) if (r() < 0.75) px(x0 + dx, y0 + dy, GRIME);
    }
  }, { seed: 217 });
}

/** Vault (ceiling), 64 x 64 texels: darker concrete, soot, rust drip stains. */
export function sewerVaultTexture() {
  return pixelTexture('sewer-vault', 64, 64, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, CONCRETE[band(0.35 + 0.08 * Math.sin(x * 0.2), 4, x, y, 0.25)]);
    for (let i = 0; i < 5; i++) {                                // rust stains around old fixings
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h);
      for (let y = -2; y <= 2; y++) for (let x = -3; x <= 3; x++) if (r() < 0.7 && x * x + y * y < 8) px(cx + x, cy + y, r() < 0.5 ? RUST : RUST_DARK);
    }
    for (let i = 0; i < 30; i++) { const x0 = Math.floor(r() * w), y0 = Math.floor(r() * h); for (let d = 0; d < 4; d++) px(x0 + d, y0, GRIME); }
  }, { seed: 218 });
}

/**
 * Set dressing along the tunnels. walls: [{ a: [x, z], b: [x, z], n: [nx, 0, nz] }] wall segments
 * (each one cell wide) from the map builder; floors: [{ x, z, y, kind }] floor cell centres.
 * rand: seeded () => [0, 1). Returns the group (visual only).
 */
export function dressSewers(root, { walls, floors, rand, cell = 4 }) {
  const group = new THREE.Group(); group.name = 'sewer-dressing';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  const P = LOOK.palette;
  // Conduit: a 14 cm pipe along most walls at 2.55 m, brackets at each end, a junction box now and then.
  const pipeGeo = new THREE.CylinderGeometry(0.07, 0.07, cell, 8); pipeGeo.rotateZ(Math.PI / 2);
  const pipes = [], brackets = [], boxes = [];
  for (const wseg of walls) {
    if (rand() > 0.7) continue;
    const [ax, az] = wseg.a, [bx, bz] = wseg.b, n = wseg.n;
    const mx = (ax + bx) / 2 + n[0] * 0.13, mz = (az + bz) / 2 + n[2] * 0.13;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-(bz - az), bx - ax));
    pipes.push(m4.compose(v.set(mx, 2.55, mz), q, s).clone());
    brackets.push(m4.compose(v.set(ax + n[0] * 0.07 + (bx - ax) * 0.05, 2.55, az + n[2] * 0.07 + (bz - az) * 0.05), q, s).clone());
    if (rand() < 0.18) boxes.push(m4.compose(v.set(mx + n[0] * 0.05, 1.7, mz + n[2] * 0.05), q, s).clone());
  }
  const inst = (geo, mat, list, name) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length); im.name = name;
    list.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; group.add(im);
  };
  inst(pipeGeo, lookMaterial({ kind: 'metal', color: '#4a4860' }), pipes, 'sewer:conduit');
  inst(new THREE.BoxGeometry(0.06, 0.24, 0.16), lookMaterial({ kind: 'metal', color: P.brickRust.hex }), brackets, 'sewer:bracket');
  inst(new THREE.BoxGeometry(0.34, 0.42, 0.14), lookMaterial({ color: P.concreteCold.hex }), boxes, 'sewer:junction-box');
  // Puddles on dry floor cells, and litter washed down from the street.
  const puddles = [], papers = [], tins = [], rags = [];
  for (const f of floors) {
    if (f.kind !== 1) continue;
    if (rand() < 0.22) puddles.push(m4.compose(v.set(f.x + (rand() - 0.5) * 2.4, f.y + 0.006, f.z + (rand() - 0.5) * 2.4), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 3), s.set(0.6 + rand() * 0.9, 1, 0.4 + rand() * 0.6)).clone());
    if (rand() < 0.12) papers.push(m4.compose(v.set(f.x + (rand() - 0.5) * 3, f.y + 0.01, f.z + (rand() - 0.5) * 3), q.setFromEuler(new THREE.Euler(0, rand() * 6, 0)), s.set(1, 1, 1)).clone());
    if (rand() < 0.08) tins.push(m4.compose(v.set(f.x + (rand() - 0.5) * 3, f.y + 0.04, f.z + (rand() - 0.5) * 3), q.setFromEuler(new THREE.Euler(Math.PI / 2, rand() * 6, 0)), s.set(1, 1, 1)).clone());
    if (rand() < 0.05) rags.push(m4.compose(v.set(f.x + (rand() - 0.5) * 3, f.y + 0.03, f.z + (rand() - 0.5) * 3), q.setFromEuler(new THREE.Euler(0, rand() * 6, 0)), s.set(1, 1, 1)).clone());
  }
  s.set(1, 1, 1);
  const puddleGeo = new THREE.CircleGeometry(1, 10); puddleGeo.rotateX(-Math.PI / 2);
  inst(puddleGeo, new THREE.MeshStandardMaterial({ color: P.ultramarineShadow.hex, roughness: 0.4, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), puddles, 'sewer:puddle');
  inst(new THREE.BoxGeometry(0.42, 0.015, 0.3), lookMaterial({ color: P.beigePainted.hex }), papers, 'sewer:newspaper');
  inst(new THREE.CylinderGeometry(0.035, 0.035, 0.11, 8), lookMaterial({ kind: 'metal', color: P.signalRed.hex }), tins, 'sewer:tin');
  inst(new THREE.BoxGeometry(0.5, 0.05, 0.35), lookMaterial({ color: '#3a3040' }), rags, 'sewer:rag');
  root.add(group);
  return group;
}

/**
 * Round 2 (#218): warm against cold in every beat. The pump room is the template: a sodium work lamp's
 * ringed pool inside cold violet ambient. Adds a caged sodium lamp over the flooded culvert and by the
 * exit ladder, and a cold shaft from a street vent into the junction beside the mural. These are real
 * lights, so they also make light pools on the floor (lightPools.js): you count as lit inside them.
 * Each spot has penumbra 1 so the banded falloff (art/bandedLights.js) lays its pool in even rings.
 */
export function addSewerLightsR2(scene, { cellToWorld, ceiling = 3.2 }) {
  const root = new THREE.Group(); root.name = 'sewer:lights-r2';
  const P = LOOK.palette;
  const lamp = (name, c, { color, intensity, distance = 9, angleDeg = 38, height = ceiling - 0.12, shade = true, offset = [0, 0] }) => {
    const w = cellToWorld(c), x = w.x + offset[0], z = w.z + offset[1];
    const l = new THREE.SpotLight(color, intensity, distance, THREE.MathUtils.degToRad(angleDeg), 1, 2);
    l.position.set(x, height, z); l.target.position.set(x, 0, z); l.name = name; l.castShadow = false;
    root.add(l, l.target);
    if (shade) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ color: P.warmHot.hex, toneMapped: false })); bulb.position.set(x, height - 0.04, z);
      const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.2, 0.14, 8, 1, true), lookMaterial({ kind: 'metal', color: '#3a3a48' })); hood.material.side = THREE.DoubleSide; hood.position.set(x, height + 0.02, z);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, ceiling - height, 6), lookMaterial({ kind: 'metal', color: '#3a3a48' })); rod.position.set(x, (ceiling + height) / 2, z);
      root.add(bulb, hood, rod);
    } else {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.9), lookMaterial({ kind: 'metal', color: '#2a2a40' })); vent.position.set(x, ceiling - 0.01, z);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshBasicMaterial({ color: P.fluorescentWhite.hex, toneMapped: false })); glow.rotation.x = Math.PI / 2; glow.position.set(x, ceiling - 0.035, z);
      root.add(vent, glow);
    }
    return l;
  };
  const lights = {
    culvert: lamp('sewer:culvert-sodium', { x: 21, y: 36 }, { color: P.practicalWarm.hex, intensity: 22, distance: 8 }),
    exit: lamp('sewer:exit-sodium', { x: 58, y: 42.5 }, { color: P.practicalWarm.hex, intensity: 20, distance: 8, offset: [1.3, 0] }),
    junction: lamp('sewer:junction-vent', { x: 34.2, y: 10 }, { color: P.coldFill.hex, intensity: 30, distance: 10, angleDeg: 22, height: ceiling - 0.03, shade: false }),
  };
  scene.add(root);
  return lights;
}
