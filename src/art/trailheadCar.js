import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { pixelTexture, pixelMaterial } from './pixelTex.js';
import { hazeVolume } from './bandedLights.js';

// #390 The player's parked car at the Oro-Medonte trailhead: a plain, older compact SUV in faded oxblood paint, in the
// look bible's low-poly pixel style. Bevelled body pressed from one side profile with real wheel arches, 12-sided tyres
// on dusty steel wheels, a glass greenhouse you can see into (two front buckets, a rear bench, dash, steering wheel and
// a cooler in the back), door seams and handles, mirrors, roof rails, a spare on the tailgate, lamps and plates, and
// road dust thrown up the lower panels and cladding. About 3,000 triangles in a dozen draws.
// It is the extraction point, so at dusk its lights come on (setNight): headlamps with short banded cones and a ringed
// pool on the gravel ahead, the tail lamps and a warm dome light, readable from the trail 40 m away.
// Local frame: nose toward -z, the old van group's origin, so the collider and the E zone stay exactly where they were.

const Z0 = -0.35;                       // the car's centre (the old van's footprint ran z -3.15 .. 2.45)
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
const rbox = (w, h, d, r = 0.025) => new RoundedBoxGeometry(w, h, d, 1, r);   // one-step chamfer on every edge
/** A box strut from point a to point b, w x d in section. */
function strut(a, b, w, d) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
  const g = new THREE.BoxGeometry(w, len, d);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
  return g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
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

/** Builds the car. Returns { group, beacon, setNight(k) }; beacon holds the four amber hazard lamps (the hunt blinks it). */
export function buildTrailheadCar() {
  const buckets = {};
  const put = (key, geo) => (buckets[key] ??= []).push(clean(geo));
  const zc = (z) => z + Z0;

  // body: the side profile, pressed out to the car's width, every edge chamfered 3 cm
  const body = new THREE.ExtrudeGeometry(bodyShape(), { depth: HALF * 2, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
  body.translate(0, 0, -HALF).rotateY(-Math.PI / 2).translate(0, 0, Z0);
  put('paint', body);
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
    put('plastic', rbox(0.07, 0.15, 0.2, 0.02).translate(sx * (GW + 0.26), BELT + 0.1, zc(-0.78)));
    put('glass', new THREE.PlaneGeometry(0.06, 0.11).rotateY(Math.PI).translate(sx * (GW + 0.26), BELT + 0.1, zc(-0.677)));
    // roof rails on three feet
    put('plastic', rbox(0.05, 0.04, 1.9, 0.012).translate(sx * 0.6, RY + 0.11, zc(1.05)));
    for (const z of [0.15, 1.05, 1.95]) put('plastic', new THREE.BoxGeometry(0.05, 0.08, 0.06).translate(sx * 0.6, RY + 0.06, zc(z)));
  }
  put('paint', rbox(GW * 2 + 0.04, 0.07, D1[0] - A1[0] + 0.12, 0.025).translate(0, RY + 0.015, zc((A1[0] + D1[0]) / 2)));
  put('paint', strut([-GW, RY - 0.02, zc(A1[0])], [GW, RY - 0.02, zc(A1[0])], 0.09, 0.07));    // header over the windscreen
  put('paint', strut([-GW, RY - 0.02, zc(D1[0])], [GW, RY - 0.02, zc(D1[0])], 0.09, 0.07));
  put('glass', quad([-GW, A0[1], zc(A0[0])], [GW, A0[1], zc(A0[0])], [GW * 0.97, A1[1], zc(A1[0])], [-GW * 0.97, A1[1], zc(A1[0])]));   // windscreen
  put('glass', quad([GW, D0[1] + 0.06, zc(D0[0] + 0.02)], [-GW, D0[1] + 0.06, zc(D0[0] + 0.02)], [-GW * 0.97, D1[1] - 0.04, zc(D1[0] + 0.01)], [GW * 0.97, D1[1] - 0.04, zc(D1[0] + 0.01)]));   // tailgate glass
  put('seam', new THREE.BoxGeometry(0.7, 0.03, 0.02).translate(-0.3, BELT + 0.07, zc(A0[0] + 0.06)));   // a wiper resting at the screen's foot

  // interior: floor, dash, wheel, two front buckets, a rear bench, a cooler in the load bay
  put('cabin', new THREE.BoxGeometry(1.6, 0.06, 3.1).translate(0, 0.55, zc(0.6)));
  put('cabin', rbox(1.52, 0.22, 0.42, 0.04).translate(0, BELT - 0.02, zc(-0.7)));
  put('plastic', new THREE.TorusGeometry(0.17, 0.025, 4, 10).rotateX(-0.45).translate(-0.38, 1.06, zc(-0.42)));
  put('plastic', strut([-0.38, 1.0, zc(-0.62)], [-0.38, 1.06, zc(-0.44)], 0.05, 0.05));
  for (const sx of [-0.38, 0.38]) {
    put('fabric', rbox(0.5, 0.14, 0.5, 0.04).translate(sx, 0.66, zc(0.1)));
    put('fabric', rbox(0.5, 0.62, 0.12, 0.04).rotateX(0.18).translate(sx, 1.0, zc(0.42)));
    put('fabric', new THREE.BoxGeometry(0.26, 0.16, 0.1).rotateX(0.18).translate(sx, 1.42, zc(0.5)));
  }
  put('fabric', rbox(1.4, 0.14, 0.5, 0.04).translate(0, 0.66, zc(1.05)));
  put('fabric', rbox(1.4, 0.58, 0.12, 0.04).rotateX(0.12).translate(0, 0.98, zc(1.38)));
  put('cooler', rbox(0.62, 0.36, 0.4, 0.04).translate(0.3, 0.76, zc(1.85)));
  put('signal', rbox(0.5, 0.26, 0.3, 0.05).rotateY(0.3).translate(-0.35, 0.71, zc(1.9)));   // a red duffel bag

  // front: bumper, grille, headlamps, plate; back: bumper, tail lamps, plate, the spare on the tailgate
  put('plastic', rbox(1.86, 0.22, 0.18, 0.04).translate(0, 0.42, zc(FRONT - 0.06)));
  put('plastic', rbox(1.86, 0.22, 0.18, 0.04).translate(0, 0.42, zc(REAR + 0.06)));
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
    cabin: new THREE.MeshStandardMaterial({ color: '#2a1a6a', roughness: 1, flatShading: true }),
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
  const headMat = lamp('#8a88a8'), tailMat = lamp('#4a0e14'), domeMat = lamp('#3a2a1a');
  for (const sx of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.17, 0.05), headMat); h.position.set(sx * 0.6, 0.7, zc(FRONT - 0.05)); h.name = 'car-headlamp'; group.add(h);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.05), tailMat); t.position.set(sx * 0.8, 0.82, zc(REAR + 0.05)); t.name = 'car-taillamp'; group.add(t);
  }
  const dome = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.14), domeMat); dome.position.set(0, RY - 0.05, zc(0.55)); dome.name = 'car-dome-light'; group.add(dome);
  // the hazard lamps (blinking amber): front corners beside the headlamps, rear corners under the tail lamps
  const beacon = new THREE.Group(); beacon.name = 'hazard-lights';
  const amber = new THREE.MeshBasicMaterial({ color: '#ffb020' });
  for (const sx of [-1, 1]) for (const [y, z] of [[0.7, zc(FRONT - 0.05)], [0.6, zc(REAR + 0.05)]]) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.05), amber); a.position.set(sx * 0.84, y, z); beacon.add(a);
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
  const glassOff = new THREE.Color('#000000'), glassOn = new THREE.Color('#f0b040');
  /** k: 0 by day .. 1 at dusk and night: lamps on, the cab glows warm through its glass, cones and pool fade in. */
  const setNight = (k) => {
    k = Math.min(1, Math.max(0, k));
    const lit = Math.min(1, k * 2);
    night.visible = k > 0.02;
    headMat.color.copy(off.head).lerp(on.head, lit); tailMat.color.copy(off.tail).lerp(on.tail, lit); domeMat.color.copy(off.dome).lerp(on.dome, lit);
    mats.glass.emissive.copy(glassOff).lerp(glassOn, lit); mats.glass.emissiveIntensity = 1 + lit; mats.glass.opacity = 0.38 + 0.3 * lit; glareMat.opacity = k;
    mats.cabin.emissive.copy(glassOff).lerp(new THREE.Color('#8a6010'), lit * 0.6);
    for (const c of cones) c.material.uniforms.uOpacity.value = k;
    pool.material.opacity = k;
  };
  setNight(0);
  return { group, beacon, setNight };
}
