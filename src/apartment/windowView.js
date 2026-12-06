import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LOOK, lookMaterial, emitterLinear } from '../art/look.js';
import { pixelTexture } from '../art/pixelTex.js';
import { fadingBandedVolume } from '../art/bandedLights.js';

// #317 The night out of the spare-room window, built as a real street in 3D (it replaces #310's painted cards).
// An east-end Toronto residential street, seen from a second-floor window. Near to far:
//   near   the porch roof right under the window (wet shingles, a gutter), the front yard, the sidewalk, the
//          sodium cobra-head streetlight on its wooden hydro pole, maples in full leaf on the boulevard (#328 summer)
//   mid    the wet street (banded sodium pools and broken reflections of every lamp and lit window), parked cars
//          on both curbs, the bay-and-gable rowhouses opposite (a few windows lamplit, one TV, a porch light),
//          hydro poles and sagging wires, bare trees, a corner variety store with a flickering neon sign
//   far    rooftops and chimneys a block over, a water tower and a church spire, low haze, the skyline glow and
//          the CN Tower on a dithered sky with pixel stars
// Everything out here is painted and unlit (the room's lights don't reach it): the night is baked into vertex
// colours and textures, in the look bible's palette, and run backwards through the post (emitterLinear) so each
// lands on its hex. Static parts are merged into a handful of meshes to stay in the frame budget. The near and
// mid layers take the scene's fog (depth); the sky does not.
//
// buildWindowView({ x0, x1, sill, head, z }) returns a Group in the room's own coordinates (+Z is outside), with
//   userData.update(t)        life: the sign flickers, the TV flickers, a car passes now and then (t in seconds)
//   userData.setMode(mode)    'night' | 'dusk' (the sky and the far glow change; the street stays lit)

const P = LOOK.palette;
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const G = -3.0;
const PORCH_TOP = 0.4;   // m: the porch roof meets the wall just under the sill (0.9), so you see it from near the glass   // m: street level, below the room's floor (second floor)
// Distances out from the window wall (+Z).
const D = { porchEnd: 1.9, yard: 2.0, walk: 4.2, curb: 6.0, road: 6.2, roadFar: 14.2, walkFar: 15.8, houses: 18.0, far: 30 };
// #328 How far the street runs each way from between the two windows. The coverage trace (windowCoverage.js) finds
// sight lines grazing the wall out to about 84 degrees either side; the room's fog (0.02) is 95% thick by 87 m, so the
// street, its two rows and the rooftops behind run well past that and their ends are never seen. The sky is a dome.
const SIDE = { x0: 24.0, x1: 32.4 };   // #328 the side street at the corner store (x off the spare room's window)
const SHOPS = [   // #328 the shops across the side street (x of each centre, off the spare room's window)
  { kind: 'laundry', x: SIDE.x1 + 3.5, w: 7, word: 'COIN LAUNDRY', fg: P.fluorescentWhite.hex, bar: P.starBlue.hex, brick: '#2a1c34', upLit: true },
  { kind: 'pizza', x: SIDE.x1 + 10, w: 6, word: 'PIZZA', fg: P.practicalWarm.hex, bar: P.signalRed.hex, brick: '#2e1c2c', warm: true, awning: ['#5a1a1a', '#7a6a5a'] },
];
const SHOPS_W = 13;
const RUN = 130, SKY_R = 200, PORCH_RUN = 9.2 * 7;   // the porch roofs: ours and three neighbours' each way

/** Unlit, painted: the texel colours are what you see. */
const painted = (map, { fog = true, alpha = false, color = '#e0dcd0' } = {}) => {
  const m = lookMaterial({ kind: 'emitter', color, map });
  m.fog = fog;
  if (alpha) m.alphaTest = 0.5;
  return m;
};
const lin = (hex) => emitterLinear(hex);

// ---- merged, vertex-coloured silhouettes ---------------------------------------------------------------------------
// Every face takes a colour by which way it faces: towards the room (the street-lit fronts), up, or the sides.
class Bucket {
  constructor() { this.geos = []; }
  add(geo, shade, m = null) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (m) g.applyMatrix4(m);
    g.computeVertexNormals();
    const n = g.attributes.normal, col = new Float32Array(n.count * 3);
    const s = typeof shade === 'string' ? { front: shade, side: shade, top: shade, back: shade } : shade;
    const cache = {};
    for (let i = 0; i < n.count; i++) {
      const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      const key = ny > 0.45 ? 'top' : nz < -0.5 ? 'front' : nz > 0.5 ? 'back' : 'side';
      const c = cache[key] ??= lin(s[key] ?? s.side ?? s.front);
      col.set(c, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.geos.push(g);
    return this;
  }
  mesh(name, { fog = true } = {}) {
    const geo = mergeGeometries(this.geos, false);
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog });
    const m = new THREE.Mesh(geo, mat); m.name = name; return m;
  }
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
const at = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
/** A flat quad facing the room (-Z). */
const quadIn = (w, h) => new THREE.PlaneGeometry(w, h).rotateY(Math.PI);
/** A flat quad lying on the ground. */
const quadFlat = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);

/** A seeded random (so the street is the same every time). */
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- textures --------------------------------------------------------------------------------------------------------
function bands(g, colors, y0, y1, w) {
  const n = colors.length, span = (y1 - y0) / n;
  for (let y = y0; y < y1; y++) {
    const f = (y - y0) / span, i = Math.min(n - 1, Math.floor(f)), frac = f - i;
    for (let x = 0; x < w; x++) {
      const next = i + 1 < n && frac > 0.6 && (frac - 0.6) / 0.4 * 16 > BAYER[y & 3][x & 3];
      g.fillStyle = next ? colors[i + 1] : colors[i]; g.fillRect(x, y, 1, 1);
    }
  }
}

function skyTexture(mode) {
  const night = mode !== 'dusk';
  return pixelTexture(`apt-street-sky-${mode}`, 128, 64, (g, px, r, w, h) => {
    // Zenith down to the horizon. At night the city's glow warms the last band; at dusk the sky is lavender over ember.
    bands(g, night ? [P.nightSkyLow.hex, '#122050', '#172a6c', P.nightSkyHorizon.hex, '#2a2a78', '#3a2a5a']
      : [P.violetAmbient.hex, '#3a2a7a', '#4a3a8a', '#6a4a90', '#8a6aa0', P.duskEmber.hex], 0, 60, w);
    // The far downtown skyline low on the horizon, lit floors sprinkled.
    let x = 0;
    while (x < w) {
      const bw = 3 + Math.floor(r() * 7), bh = 2 + Math.floor(r() * 8); g.fillStyle = night ? '#18225a' : '#3a2a6a'; g.fillRect(x, h - 4 - bh, bw, bh + 4);
      for (let k = 0; k < bw * bh / 8; k++) px(x + Math.floor(r() * bw), h - 4 - Math.floor(r() * bh), r() < 0.75 ? P.sodiumMid.hex : P.coldFill.hex);
      x += bw + Math.floor(r() * 2);
    }
  }, { seed: mode === 'dusk' ? 3172 : 3171, detail: 4, mips: false, after: (g, px, r, w, h) => {
    // #329 Stars on the up-resolved sky, so each is 1 fine texel (about 1 screen pixel) with the odd 3 px cross.
    const stars = night ? 70 : 14, k = w / 128;
    for (let i = 0; i < stars; i++) { const x = Math.floor(r() * w), y = Math.floor(r() * 30 * k); px(x, y, r() < 0.8 ? P.starBlue.hex : P.fluorescentWhite.hex); }
    if (night) for (const [x, y] of [[20, 8], [77, 14], [109, 5]]) { px(x * k, y * k, P.fluorescentWhite.hex); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) px(x * k + dx, y * k + dy, P.starBlue.hex); }
  } });
}

function towerTexture() {
  return pixelTexture('apt-view-cntower', 16, 128, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const dark = '#141a48', lit = '#1c2a64';
    g.fillStyle = dark; g.fillRect(6, 44, 4, h - 44); g.fillRect(5, 100, 6, h - 100); g.fillRect(4, 118, 8, h - 118);
    g.fillStyle = lit; g.fillRect(9, 44, 1, h - 44);
    g.fillStyle = dark; g.fillRect(3, 58, 10, 6); g.fillRect(4, 56, 8, 2); g.fillRect(4, 64, 8, 2);
    g.fillStyle = P.sodiumMid.hex; for (let x = 4; x < 12; x += 2) g.fillRect(x, 60, 1, 1);
    g.fillStyle = dark; g.fillRect(6, 36, 4, 3); g.fillRect(7, 4, 2, 32);
    px(7, 2, P.signalRed.hex); px(8, 2, P.duskEmber.hex); px(7, 3, P.signalRed.hex); px(8, 3, P.signalRed.hex);
    for (let y = 70; y < 118; y += 8) px(9, y, P.signalRed.hex);
  }, { seed: 3102, alpha: true, mips: false });
}

function shingleTexture() {
  // The porch roof: courses of asphalt shingles, wet, the streetlight catching the drips on each course's edge.
  return pixelTexture('apt-street-shingles', 32, 32, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) { g.fillStyle = (y >> 2) & 1 ? '#241c3a' : '#2a2042'; g.fillRect(0, y, w, 1); }
    for (let y = 0; y < h; y += 4) { g.fillStyle = '#161230'; g.fillRect(0, y + 3, w, 1); for (let x = ((y >> 2) & 1) * 4; x < w; x += 8) px(x, y, '#161230'), px(x, y + 1, '#161230'), px(x, y + 2, '#161230'); }
    for (let i = 0; i < 30; i++) { const x = Math.floor(r() * w), y = Math.floor(r() * 8) * 4 + 2; px(x, y, r() < 0.6 ? P.umberShadow.hex : P.sodiumDark.hex); }
    for (let i = 0; i < 10; i++) px(Math.floor(r() * w), Math.floor(r() * h), '#3a3a7a');   // sky glints in the wet
  }, { seed: 3173, detail: 4, mips: false });   // #329 up-resolved: near 1:1 seen from the window
}

function asphaltTexture() {
  // Wet asphalt in the night shadow: near-black blue, grit, and patches of sky reflected in the wet.
  return pixelTexture('apt-street-asphalt', 64, 64, (g, px, r, w, h) => {
    g.fillStyle = '#10143a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) px(Math.floor(r() * w), Math.floor(r() * h), r() < 0.5 ? '#161a44' : '#0c0f30');
    for (let k = 0; k < 6; k++) {   // puddles holding the sky
      const cx = r() * w, cy = r() * h, rx = 4 + r() * 8, ry = 1.5 + r() * 2.5;
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d < 1 - BAYER[y & 3][x & 3] / 40) px(x, y, d < 0.4 ? '#1f2a68' : '#182258');
      }
    }
  }, { seed: 3174, detail: 3, mips: false });
}

function walkTexture() {
  // Concrete sidewalk slabs: joints every metre (the texture spans 2 m).
  return pixelTexture('apt-street-walk', 32, 16, (g, px, r, w, h) => {
    g.fillStyle = '#1c2050'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) px(Math.floor(r() * w), Math.floor(r() * h), '#222658');
    g.fillStyle = '#121640'; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h); g.fillRect(16, 0, 1, h);
  }, { seed: 3175, detail: 3, mips: false });
}

// 3 x 5 letters for the store sign.
// A 3x5 pixel face (#328: the whole alphabet, for the shop signs and window cards).
const FONT = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101',
  S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
  4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001110',
  $: '011110010011110', '.': '000000000000010', '-': '000000111000000', ' ': '000000000000000',
};
/** Pixel text in the 3x5 face, 4 px a letter. */
function text(px, str, x0, y0, col) {
  [...str].forEach((ch, i) => { const bits = FONT[ch] ?? FONT[' ']; for (let k = 0; k < 15; k++) if (bits[k] === '1') px(x0 + i * 4 + (k % 3), y0 + Math.floor(k / 3), col); });
}
/** #328 A lit shop sign: a word on a dark board between two bars. */
function wordSign(name, word, fg, bar, bg = '#1a1430') {
  return pixelTexture(`apt-street-sign-${name}`, word.length * 4 + 3, 9, (g, px, r, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = bar; g.fillRect(0, 0, w, 1); g.fillRect(0, h - 1, w, 1);
    text(px, word, 2, 2, fg);
  }, { seed: 3282 });
}
/**
 * #328 The inside of a lit shop, painted for its window: the fluorescent strips, the back wall, what fills the floor
 * (the variety store's shelves and cooler, the laundromat's machines, the pizza counter and its oven), and the cards
 * taped to the glass.
 */
function shopInterior(kind) {
  return pixelTexture(`apt-street-shop-${kind}`, 48, 20, (g, px, r, w, h) => {
    const warm = kind === 'pizza';
    g.fillStyle = warm ? '#6a4a28' : '#5a5ab0'; g.fillRect(0, 0, w, h);                                        // the back wall
    g.fillStyle = warm ? P.sodiumMid.hex : P.coldFill.hex; g.fillRect(0, 0, w, 3);                               // the ceiling, lit
    for (let x = 3; x < w; x += 12) { g.fillStyle = warm ? P.warmHot.hex : P.fluorescentWhite.hex; g.fillRect(x, 1, 7, 1); }   // the tubes
    g.fillStyle = warm ? '#3a2a1a' : '#2a2a68'; g.fillRect(0, h - 3, w, 3);                                       // the floor
    if (kind === 'variety') {
      for (const sx of [2, 14, 26]) {   // three runs of shelving, stocked
        g.fillStyle = '#2a2a68'; g.fillRect(sx, 6, 10, 11);
        for (let y = 7; y < 17; y += 3) for (let x = sx + 1; x < sx + 9; x++) if (r() < 0.8) px(x, y, [P.practicalWarm.hex, P.signalRed.hex, P.starBlue.hex, P.swampMoss.hex, P.duskPink.hex, P.lavenderAppliance.hex][Math.floor(r() * 6)]), r() < 0.6 && px(x, y + 1, '#8a6010');
      }
      g.fillStyle = '#20245a'; g.fillRect(38, 4, 10, 13);   // the cooler, its glass doors lit
      for (let x = 39; x < 47; x += 3) { g.fillStyle = P.fluorescentWhite.hex; g.fillRect(x, 5, 2, 11); for (let y = 6; y < 16; y += 2) px(x + (y & 1), y, r() < 0.5 ? P.signalRed.hex : P.starBlue.hex); }
      text(px, 'LOTTO', 2, 14, P.signalRed.hex); text(px, 'ICE', 30, 14, P.starBlue.hex);   // cards on the glass
    } else if (kind === 'laundry') {
      for (let x = 2; x < w - 4; x += 6) {   // the washers along the wall, their round doors, two running
        g.fillStyle = P.lavenderAppliance.hex; g.fillRect(x, 9, 5, 8);
        g.fillStyle = '#20245a'; g.fillRect(x + 1, 11, 3, 3); if (r() < 0.35) { px(x + 2, 12, P.coldFill.hex); }
      }
      g.fillStyle = '#8a88a8'; g.fillRect(0, 5, w, 2);   // the dryers' row above
      for (let x = 2; x < w - 4; x += 6) px(x + 2, 5, '#20245a');
      text(px, 'OPEN', 34, 14, P.signalRed.hex);
    } else {
      g.fillStyle = '#3a2a1a'; g.fillRect(4, 11, 28, 6);  g.fillStyle = P.beigePainted.hex; g.fillRect(4, 10, 28, 1);   // the counter
      g.fillStyle = '#1a1430'; g.fillRect(34, 5, 12, 10); g.fillStyle = P.duskEmber.hex; g.fillRect(36, 9, 8, 3); g.fillStyle = P.practicalWarm.hex; g.fillRect(37, 10, 6, 1);   // the oven's mouth
      g.fillStyle = '#1a1430'; g.fillRect(6, 4, 18, 5); for (let y = 5; y < 8; y++) for (let x = 7; x < 23; x += 2) if (r() < 0.7) px(x, y, P.beigePainted.hex);   // the menu board
      text(px, 'SLICE', 6, 13, P.warmHot.hex);
    }
  }, { seed: kind === 'pizza' ? 3285 : kind === 'laundry' ? 3284 : 3283 });
}

function signTexture() {
  return pixelTexture('apt-street-sign', 32, 9, (g, px, r, w, h) => {
    g.fillStyle = '#1a1430'; g.fillRect(0, 0, w, h);
    g.fillStyle = P.signalRed.hex; g.fillRect(0, 0, w, 1); g.fillRect(0, h - 1, w, 1);
    [...'VARIETY'].forEach((ch, i) => {
      const bits = FONT[ch], x0 = 2 + i * 4;
      for (let k = 0; k < 15; k++) if (bits[k] === '1') px(x0 + (k % 3), 2 + Math.floor(k / 3), P.duskEmber.hex);
    });
  }, { seed: 3176, detail: 2, mips: false });
}

/**
 * #328 A band of distant buildings for a skyline layer (alpha): flat tops, setbacks, a few masts with a red light,
 * lit windows thinning out with distance. Layer 0 is the midrise ring (~75 m), layer 1 downtown (~150 m), hazier.
 */
function skylineTexture(layer) {
  return pixelTexture(`apt-street-skyline-${layer}`, 256, 64, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const body = layer ? '#1c2462' : '#161c52', edge = layer ? '#222c6c' : '#1c2460';
    const lights = layer ? [P.sodiumDark.hex, '#5a5ab0', P.sodiumMid.hex] : [P.sodiumMid.hex, P.coldFill.hex, P.practicalWarm.hex];
    let x = 0;
    while (x < w) {
      const bw = 6 + Math.floor(r() * (layer ? 14 : 18)), tall = r() < (layer ? 0.3 : 0.15);
      const bh = Math.floor(layer ? (tall ? 34 + r() * 26 : 12 + r() * 20) : (tall ? 26 + r() * 18 : 8 + r() * 16));
      if (r() < 0.2) { x += 2 + Math.floor(r() * 6); continue; }   // a gap: sky between
      g.fillStyle = body; g.fillRect(x, h - bh, bw, bh);
      g.fillStyle = edge; g.fillRect(x, h - bh, 1, bh);                                       // the lit edge
      if (r() < 0.4) { const sw = Math.max(2, Math.floor(bw * 0.6)), sh = 2 + Math.floor(r() * 6); g.fillStyle = body; g.fillRect(x + Math.floor((bw - sw) / 2), h - bh - sh, sw, sh); }   // a setback
      if (tall && r() < 0.7) { const mx = x + Math.floor(bw / 2); g.fillStyle = body; g.fillRect(mx, h - bh - 9, 1, 9); px(mx, h - bh - 10, P.signalRed.hex); }   // a mast, its light
      const density = layer ? 0.12 : 0.22;
      for (let yy = h - bh + 3; yy < h - 1; yy += 3) for (let xx = x + 2; xx < x + bw - 1; xx += 2) if (r() < density) px(xx, yy, lights[Math.floor(r() * lights.length)]);
      x += bw;
    }
  }, { seed: 3288 + layer, alpha: true });
}

function hazeTexture() {
  // A low band of haze: dithered alpha, thickest at the bottom.
  return pixelTexture('apt-street-haze', 256, 64, (g, px, r, w, h) => {   // #329 painted at 4x: a fine dither, near 1:1
    g.clearRect(0, 0, w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((y / h) * 16 > BAYER[y & 3][x & 3] + 2) px(x, y, '#2a2a70');
  }, { seed: 3177, alpha: true, mips: false });
}

// ---- parts ------------------------------------------------------------------------------------------------------------
/** A sagging wire from a to b as a run of thin boxes (added to a bucket). */
function wire(bucket, a, b, sag, color = '#080a24') {
  const n = 8; let p = a.clone();
  for (let i = 1; i <= n; i++) {
    const t = i / n, q = new THREE.Vector3().lerpVectors(a, b, t); q.y -= sag * 4 * t * (1 - t);
    const len = p.distanceTo(q), m = new THREE.Matrix4().lookAt(p, q, new THREE.Vector3(0, 1, 0));
    m.setPosition(V.copy(p).add(q).multiplyScalar(0.5));
    bucket.add(box(0.03, 0.03, len), color, m);
    p = q;
  }
}

/**
 * #328 A parked car of one of five kinds: a sedan (the old car()), a hatchback (short, the cabin to the back), a wagon
 * (the cabin running to the tail), a minivan (tall, one box) or a pickup (a cab and an open bed). Wheels, a bumper,
 * the glass catching the street, and tail lights (dark: it's parked).
 */
function parkedCar(bucket, glass, x, z, ry, paint, kind = 'sedan') {
  if (kind === 'sedan') return car(bucket, glass, x, z, ry, paint);
  const m = at(x, G, z, ry), sd = shadeDown(paint);
  const body = { front: paint, side: sd, top: '#2a2c60', back: sd }, cab = { front: '#0c1030', side: '#0c1030', top: '#30306a' };
  const L = { hatch: 3.7, wagon: 4.6, van: 4.8, pickup: 5.2 }[kind], hw = L / 2;
  if (kind === 'van') {
    bucket.add(box(L, 1.3, 1.9).translate(0, 0.95, 0), body, m);
    bucket.add(box(L * 0.7, 0.5, 1.92).translate(-0.3, 1.3, 0), cab, m);
    bucket.add(box(0.8, 0.5, 1.8).translate(hw - 0.3, 0.6, 0).rotateZ(0), body, m);
  } else if (kind === 'pickup') {
    bucket.add(box(L, 0.7, 1.9).translate(0, 0.6, 0), body, m);
    bucket.add(box(1.6, 0.65, 1.8).translate(0.4, 1.28, 0), cab, m);
    for (const sz of [-0.9, 0.9]) bucket.add(box(2.0, 0.35, 0.08).translate(-1.5, 1.1, sz), body, m);   // the bed's sides
    bucket.add(box(0.08, 0.35, 1.9).translate(-hw + 0.04, 1.1, 0), body, m);
  } else {
    bucket.add(box(L, 0.62, 1.75).translate(0, 0.52, 0), body, m);
    const cl = kind === 'wagon' ? L * 0.68 : L * 0.55, cxo = kind === 'wagon' ? -L * 0.13 : -L * 0.15;
    bucket.add(box(cl, 0.58, 1.6).translate(cxo, 1.1, 0), cab, m);
  }
  for (const sx of [-hw + 0.75, hw - 0.8]) for (const sz of [-0.86, 0.86]) bucket.add(box(0.66, 0.6, 0.22).translate(sx, 0.3, sz), '#0a0b22', m);
  for (const sx of [-hw - 0.02, hw + 0.02]) bucket.add(box(0.08, 0.16, 1.7).translate(sx, 0.38, 0), '#2a2a48', m);   // bumpers
  for (const sz of [-0.62, 0.62]) bucket.add(box(0.05, 0.12, 0.24).translate(-hw - 0.01, kind === 'van' ? 0.9 : 0.66, sz), '#4a1a20', m);   // tail lights, off
  glass.add(quadIn(L * 0.42, 0.28).translate(kind === 'van' ? -0.3 : -0.2, kind === 'van' ? 1.4 : 1.16, kind === 'van' ? -0.97 : -0.82), '#3a3a7a', m);   // the glint along the glass
}

/** #328 A summer street tree: a trunk and limbs under a full canopy of faceted leaf clumps (seeded), into a bucket. */
function summerTree(bucket, x, z, seed, { height = 9, width = 6, shade, fine = false, clumps = fine ? 16 : 9 } = {}) {
  const r = rng(seed), m = at(x, G, z, r() * Math.PI * 2);
  const trunkH = height * 0.42;
  bucket.add(new THREE.CylinderGeometry(0.16, 0.24, trunkH, 6).translate(0, trunkH / 2, 0), { front: '#1e1830', side: '#141026', top: '#1e1830' }, m);
  for (let k = 0; k < 3; k++) {   // limbs reaching into the canopy
    const a = k * 2.1 + r(), len = height * 0.32;
    const limb = new THREE.CylinderGeometry(0.06, 0.12, len, 5).translate(0, len / 2, 0).rotateZ(0.6).rotateY(a).translate(0, trunkH - 0.2, 0);
    bucket.add(limb, { front: '#1e1830', side: '#141026', top: '#1e1830' }, m);
  }
  const n = clumps, cy = trunkH + (height - trunkH) * 0.5, ry = (height - trunkH) * 0.5;
  for (let k = 0; k < n; k++) {
    const t = r() * Math.PI * 2, u = r() * 2 - 1, rr = Math.cbrt(r()) * 0.8;
    const px = Math.cos(t) * Math.sqrt(1 - u * u) * rr * width / 2, py = u * rr * ry, pz = Math.sin(t) * Math.sqrt(1 - u * u) * rr * width / 2;
    const rad = (fine ? 1.1 : 1.5) + r() * (width * 0.14);
    const blob = new THREE.IcosahedronGeometry(1, fine ? 1 : 0);
    const pos = blob.attributes.position;
    for (let i = 0; i < pos.count; i++) {   // jitter by where the vertex is, so the faces that share it stay joined
      const hsh = Math.sin(Math.round(pos.getX(i) * 1e3) * 0.1271 + Math.round(pos.getY(i) * 1e3) * 0.3117 + Math.round(pos.getZ(i) * 1e3) * 0.0747 + k * 19.3 + seed) * 43758.5453, j = 0.85 + (hsh - Math.floor(hsh)) * 0.3;
      pos.setXYZ(i, pos.getX(i) * j, pos.getY(i) * j * 0.8, pos.getZ(i) * j); }
    bucket.add(blob, shade, m.clone().multiply(at(px, cy + py, pz, 0, rad, rad, rad)));
  }
}

/** A parked car: a body and a cabin, wheels, and the street's light on the roof and glass. */
function car(bucket, glass, x, z, ry, paint) {
  const m = at(x, G, z, ry);
  bucket.add(box(4.2, 0.62, 1.8).translate(0, 0.52, 0), { front: paint, side: shadeDown(paint), top: '#2a2c60', back: shadeDown(paint) }, m);
  bucket.add(box(2.2, 0.55, 1.62).translate(-0.2, 1.1, 0), { front: '#0c1030', side: '#0c1030', top: '#30306a' }, m);
  for (const sx of [-1.35, 1.35]) for (const sz of [-0.82, 0.82]) bucket.add(box(0.66, 0.6, 0.22).translate(sx, 0.3, sz), '#0a0b22', m);
  glass.add(quadIn(1.9, 0.3).translate(-0.2, 1.18, -0.82), '#3a3a7a', m);   // the sodium glint along the glass
}
const shadeDown = (hex) => { const c = new THREE.Color(hex).multiplyScalar(0.6); return `#${c.getHexString()}`; };

/**
 * One brick rowhouse, its front at z = 0 (the street side), centred on x = 0, into buckets. #328 two kinds down the row
 * (bay-and-gable, and every fifth a flat-fronted one with a bracketed cornice and parapet), each with stone string
 * courses, lintels and sills, sash bars, a cornice frieze, a porch with turned posts, a railing and steps, and on some
 * a striped awning. With detail off (far down the run, in the fog) the brackets, spindles and sash bars are left out.
 */
function rowhouse(b, x, z, seed, lit, { detail = true } = {}) {
  const r = rng(seed);
  const brick = ['#2a1830', '#221a38', '#2e1c32', '#261a36', '#2a1a2c'][seed % 5];   // red and buff brick, in the night
  const stone = '#3e3456', stoneTop = '#4a3e60', paint = ['#3a3050', '#2e2a4a', '#3a2a40'][seed % 3];
  const flat = seed % 5 === 3;
  const m = at(x, G, z);
  const w = 5.0, wallH = flat ? 7.4 : 6.4, peak = 9.4, depth = 9;
  const put = (bucket, geo, shade) => bucket.add(geo, shade, m);
  if (flat) {
    put(b.walls, box(w, wallH, depth).translate(0, wallH / 2, depth / 2), { front: brick, side: '#140f2a', top: '#161438', back: '#140f2a' });
    put(b.walls, box(w, 0.6, 0.25).translate(0, wallH + 0.3, 0.12), { front: brick, side: '#140f2a', top: '#1c1a46' });                  // the parapet
    put(b.trim, box(w + 0.1, 0.32, 0.55).translate(0, wallH - 0.2, -0.2), { front: paint, side: shadeDown(paint), top: stoneTop });      // the cornice
    put(b.trim, box(w, 0.4, 0.06).translate(0, wallH - 0.55, -0.03), { front: shadeDown(paint), side: shadeDown(paint) });              // its frieze
    if (detail) for (let bx = -2.25; bx <= 2.25; bx += 0.5) put(b.trim, box(0.12, 0.34, 0.36).translate(bx, wallH - 0.52, -0.18), { front: paint, side: shadeDown(paint), top: paint });   // brackets
  } else {
    // Main block: a pentagon (the front gable) extruded back from the street.
    const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(w / 2, wallH), new THREE.Vector2(0, peak), new THREE.Vector2(-w / 2, wallH)]);
    put(b.walls, new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }), { front: brick, side: '#140f2a', top: '#161438', back: '#140f2a' });
    // The roof's slopes: two thin slabs over the gable, overhanging, catching a little moonlight.
    const slope = Math.atan2(peak - wallH, w / 2), len = Math.hypot(w / 2, peak - wallH) + 0.3;
    for (const sx of [-1, 1]) {
      const g = box(len, 0.14, depth + 0.5).translate(0, 0.07, (depth) / 2 - 0.25);
      const mm = new THREE.Matrix4().compose(new THREE.Vector3(sx * w / 4, (wallH + peak) / 2, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -sx * slope)), S1);
      b.roofs.add(g, { top: '#1c1a4a', front: '#121034', side: '#121034' }, m.clone().multiply(mm));
      // The bargeboard: pale trim up the gable edges (the street catches it).
      const mb = new THREE.Matrix4().compose(new THREE.Vector3(sx * w / 4, (wallH + peak) / 2 - 0.12, -0.12), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -sx * slope)), S1);
      b.trim.add(box(len - 0.1, 0.16, 0.08), '#4a3a5a', m.clone().multiply(mb));
    }
    put(b.trim, box(w + 0.2, 0.22, 0.24).translate(0, wallH - 0.05, -0.1), { front: paint, side: shadeDown(paint), top: stoneTop });       // the eave's frieze across the gable foot
    if (detail) for (const bx of [-2.4, 2.4]) put(b.trim, box(0.16, 0.5, 0.4).translate(bx, wallH - 0.35, -0.18), { front: paint, side: shadeDown(paint) });   // its end brackets
  }
  // Stone string courses at the floor lines.
  for (const y of [3.05, 0.55]) put(b.trim, box(w, 0.12, 0.08).translate(0, y, -0.04), { front: stone, top: stoneTop, side: stone });
  // The two-storey bay: a trapezoid in plan, pushed out of the front on the left, with its own cornice and roof.
  const bayX = -0.9, bay = new THREE.Shape([new THREE.Vector2(-1.3, 0), new THREE.Vector2(1.3, 0), new THREE.Vector2(0.9, 0.85), new THREE.Vector2(-0.9, 0.85)]);
  const bayGeo = new THREE.ExtrudeGeometry(bay, { depth: 5.2, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(bayX, 0.4, 0);
  // rotateX(-PI/2) stands it up (the extrusion runs up +Y) with the trapezoid's narrow side out towards the street.
  put(b.walls, bayGeo, { front: brick, side: shadeDown(brick), top: '#1c1a46' });
  put(b.roofs, box(2.7, 0.18, 1.1).translate(bayX, 5.78, -0.42), { top: '#1c1a4a', front: '#121034', side: '#121034' });
  put(b.trim, box(2.8, 0.26, 1.16).translate(bayX, 5.56, -0.44), { front: paint, side: shadeDown(paint), top: stoneTop });              // the bay's cornice
  put(b.trim, box(2.0, 0.1, 0.96).translate(bayX, 3.05, -0.46), { front: stone, side: stone, top: stoneTop });                          // its string course
  if (detail) for (const bx of [-0.75, 0, 0.75]) put(b.trim, box(0.1, 0.22, 0.2).translate(bayX + bx, 5.32, -0.88), paint);           // its brackets
  // The porch: a flat roof on two turned posts, right of the bay, a railing, steps down to the walk, the front door.
  put(b.roofs, box(2.2, 0.16, 1.7).translate(1.35, 2.9, -0.85), { top: '#1c1a4a', front: '#2a2040', side: '#1a1430' });
  put(b.trim, box(2.3, 0.22, 0.05).translate(1.35, 2.8, -1.72), { front: paint, side: paint });                                          // its fascia
  for (const px of [0.4, 2.3]) {
    if (detail) put(b.trim, new THREE.CylinderGeometry(0.06, 0.08, 2.4, 6).translate(px, 1.7, -1.6), paint), put(b.trim, box(0.18, 0.4, 0.18).translate(px, 0.7, -1.6), paint);
    else put(b.trim, box(0.12, 2.8, 0.12).translate(px, 1.4, -1.6), '#3a3050');
  }
  put(b.walls, box(2.4, 0.5, 1.8).translate(1.35, 0.25, -0.9), { front: '#241c3a', top: '#2a2244', side: '#1a1430' });                 // the porch deck
  for (let st = 0; st < 3; st++) put(b.walls, box(1.0, 0.5 - st * 0.16, 0.3).translate(1.8, (0.5 - st * 0.16) / 2, -1.95 - st * 0.3), { front: '#2a2244', top: '#3a3050', side: '#1a1430' });   // steps
  put(b.trim, box(1.2, 0.06, 0.06).translate(0.95, 0.95, -1.6), paint);                                                                 // the railing's top rail
  if (detail) for (let sx = 0.45; sx < 1.5; sx += 0.13) put(b.trim, box(0.03, 0.45, 0.03).translate(sx, 0.72, -1.6), paint);           // its spindles
  // Windows: the bay's three faces on two floors, the upper window right, the attic window in the gable.
  const win = (wx, wy, wz, ww, wh, ry, state, trimmed = true) => {
    const mm = m.clone().multiply(at(wx, wy, wz, ry));
    b.sash.add(quadIn(ww + 0.16, wh + 0.16), '#2a2238', mm);
    const g = mm.clone().multiply(at(0, 0, -0.01));
    if (trimmed) {   // a stone lintel and sill
      b.trim.add(box(ww + 0.3, 0.16, 0.1).translate(0, wh / 2 + 0.16, -0.03), { front: stone, top: stoneTop, side: stone }, mm);
      b.trim.add(box(ww + 0.24, 0.07, 0.16).translate(0, -wh / 2 - 0.1, -0.06), { front: stone, top: stoneTop, side: stone }, mm);
    }
    if (detail) {   // sash bars: the meeting rail and a centre bar, standing just proud of the glass
      b.sash.add(box(ww, 0.05, 0.03).translate(0, wh * 0.08, -0.03), '#2a2238', mm);
      b.sash.add(box(0.04, wh, 0.03).translate(0, 0, -0.03), '#2a2238', mm);
    }
    if (state === 'tv') { b.tv.add(quadIn(ww, wh), P.coldFill.hex, g); return; }
    if (state === 'warm') {
      b.glass.add(quadIn(ww, wh * 0.62).translate(0, wh * 0.19, 0), P.practicalWarm.hex, g);
      b.glass.add(quadIn(ww, wh * 0.38).translate(0, -wh * 0.31, 0), P.sodiumMid.hex, g);   // a blind half down
      b.glass.add(quadIn(0.08, wh).translate(-ww / 2 + 0.1, 0, -0.002), P.sodiumDark.hex, g);   // a curtain edge
      b.lit.push(new THREE.Vector3(wx, wy, wz).applyMatrix4(m));
      return;
    }
    if (state === 'dim') { b.glass.add(quadIn(ww, wh), '#3a2a1a', g); return; }
    b.glass.add(quadIn(ww, wh), '#0f1438', g);
  };
  const L = (i) => lit[i] ?? 'dark';
  win(bayX, 1.7, -0.86, 1.2, 1.6, 0, L(0));
  win(bayX, 4.3, -0.86, 1.2, 1.4, 0, L(1));
  win(1.35, 4.3, -0.01, 1.1, 1.4, 0, L(2));
  if (flat) win(1.35, 6.4, -0.01, 1.0, 1.0, 0, L(3) === 'warm' ? 'warm' : 'dark');
  else win(0, 7.4, -0.01, 0.7, 0.9, 0, L(3));
  for (const sx of [-1, 1]) { win(bayX + sx * 1.12, 1.7, -0.44, 0.5, 1.6, -sx * 1.13, L(0) === 'warm' ? 'dim' : 'dark', false); win(bayX + sx * 1.12, 4.3, -0.44, 0.5, 1.4, -sx * 1.13, L(1) === 'warm' ? 'dim' : 'dark', false); }
  b.glass.add(quadIn(0.9, 2.0).translate(1.35, 1.5, -0.02), lit[4] === 'door' ? '#3a2a1a' : '#14102c', m);   // the door (a glow behind its glass)
  put(b.trim, box(1.15, 0.12, 0.08).translate(1.35, 2.58, -0.03), paint);                                                          // its head casing
  b.glass.add(quadIn(0.9, 0.28).translate(1.35, 2.36, -0.025), lit[4] === 'door' ? P.sodiumDark.hex : '#1a1640', m);               // the transom
  if (lit[4] === 'door') { b.glass.add(quadIn(0.16, 0.2).translate(2.0, 2.3, -0.03), P.warmHot.hex, m); b.lit.push(new THREE.Vector3(x + 2.0, G + 2.3, z)); }   // the porch light
  // An awning on some: striped canvas over the upper right window, or an aluminium one over the porch.
  const aw = r();
  if (aw < 0.3) {
    const cols = [['#4a2a3a', '#6a5a7a'], ['#1c3a4a', '#5a6a8a'], ['#5a3a1a', '#7a6a5a']][seed % 3], n = 7, ww = 1.4;
    const ma = m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(1.35, 5.2, -0.3), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.55, 0, 0)), S1));
    for (let k = 0; k < n; k++) b.trim.add(box(ww / n, 0.03, 0.7), { top: cols[k % 2], front: cols[k % 2], side: shadeDown(cols[k % 2]) }, ma.clone().multiply(at(-ww / 2 + ww / n * (k + 0.5), 0, 0)));
    b.trim.add(box(ww, 0.16, 0.02).translate(0, -0.12, -0.36), cols[0], ma);   // the valance
  } else if (aw < 0.45) {
    put(b.trim, box(2.3, 0.05, 0.6).translate(1.35, 3.25, -1.2), { top: '#4a4a6a', front: '#3a3a5a', side: '#2a2a4a' });   // a flat aluminium porch awning
    if (detail) for (let k = 0; k < 9; k++) put(b.trim, box(0.2, 0.12, 0.02).translate(1.35 - 1.0 + k * 0.25, 3.17, -1.5), '#3a3a5a');   // its scallops
  }
  // A chimney on the party wall.
  put(b.walls, box(0.6, 1.6, 0.8).translate(w / 2 - 0.3, (flat ? wallH + 0.6 : wallH) + 1.2, 3.5), { front: shadeDown(brick), side: '#1a1430', top: '#0c0b1e' });
  return r;
}

/** Concentric banded discs: a sodium pool on the ground. */
function pool(bucket, x, z, y, rx, rz, rings) {
  rings.forEach(([hex, k], i) => bucket.add(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), hex, at(x, y + i * 0.006, z, 0, rx * k, 1, rz * k)));
}

/** A broken reflection on the wet road, from the foot of a light towards the window. */
function streak(bucket, x, z0, z1, y, width, colors) {
  const n = 7, step = (z0 - z1) / n;
  for (let i = 0; i < n; i++) {
    const zz = z0 - step * (i + 0.5), hex = colors[Math.min(colors.length - 1, Math.floor(i / n * colors.length))];
    const wob = (i % 2 ? 0.08 : -0.06) * width * 4;
    bucket.add(quadFlat(width * (1 - i / n * 0.4), step * 0.62), hex, at(x + wob, y, zz));
  }
}

/**
 * #328 The street's furniture and edges: gutters and lit curb edges, sidewalk patches and covers, the side street at
 * the corner store with its stop sign and street-name blades, a hydrant, bins out for the morning, post-and-ring
 * bike stands, hedges and low iron fences along the front yards opposite, and hedges under our porch.
 */
function streetscape(b, { cx, ox, Z, W }) {
  const r = rng(3281);
  // Gutters (a dark wet band against each curb) and the curbs' top edges catching the light.
  for (const [dz, dir] of [[D.curb, 1], [D.roadFar, -1]]) {
    b.ground.add(quadFlat(W, 0.35), '#0a0c2c', at(ox, G + 0.003, Z(dz + dir * 0.28)));
    b.ground.add(quadFlat(W, 0.05), '#3a3a70', at(ox, G + 0.152, Z(dz - dir * 0.08)));
  }
  // Sidewalk patches, cracks and utility covers, both sides, out to where the fog closes in.
  for (const [z0, z1] of [[D.walk, D.curb], [D.roadFar, D.walkFar]]) {
    for (let x = -70; x < 70; x += 2 + r() * 5) {
      const k = r();
      if (k < 0.35) b.ground.add(quadFlat(1.2 + r(), z1 - z0 - 0.2), r() < 0.5 ? '#22264e' : '#1a1e48', at(cx + x, G + 0.004, Z((z0 + z1) / 2)));
      else if (k < 0.5) b.ground.add(new THREE.CircleGeometry(0.3, 8).rotateX(-Math.PI / 2), '#141640', at(cx + x, G + 0.005, Z(z0 + 0.3 + r() * (z1 - z0 - 0.6))));
      else if (k < 0.65) b.ground.add(quadFlat(0.04, z1 - z0), '#10123a', at(cx + x, G + 0.005, Z((z0 + z1) / 2), r() - 0.5));
    }
  }
  // The side street, running away from the main road between the store and the next row.
  const sx = cx + (SIDE.x0 + SIDE.x1) / 2, sw = SIDE.x1 - SIDE.x0, sz0 = D.walkFar, sz1 = D.far + 4, sl = sz1 - sz0;
  b.ground.add(quadFlat(sw - 3.2, sl), '#10143a', at(sx, G + 0.006, Z(sz0 + sl / 2)));                                // its asphalt
  for (const e of [-1, 1]) {
    b.ground.add(quadFlat(1.4, sl), '#20244e', at(sx + e * (sw / 2 - 0.7), G + 0.007, Z(sz0 + sl / 2)));             // its sidewalks
    b.ground.add(box(0.18, 0.15, sl), { front: '#2a2c60', top: '#22265a', side: '#22265a' }, at(sx + e * (sw / 2 - 1.5), G + 0.075, Z(sz0 + sl / 2)));
  }
  for (let i = 0; i < 6; i++) b.ground.add(quadFlat(0.4, 2.4), '#4a4870', at(sx - 2 + i * 0.8, G + 0.008, Z(D.roadFar - 1.4)));   // a crosswalk at its mouth
  // The stop sign and the street-name blades on one pole at the corner (by the store).
  const corner = at(cx + SIDE.x0 + 0.5, G, Z(D.walkFar - 0.5));
  b.near.add(new THREE.CylinderGeometry(0.04, 0.04, 3.0, 6).translate(0, 1.5, 0), '#3a3858', corner);
  b.near.add(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 8).rotateX(Math.PI / 2).rotateZ(Math.PI / 8).translate(0, 2.3, -0.04), { front: P.signalRed.hex, back: '#2a2240', side: '#2a2240', top: '#2a2240' }, corner);
  b.near.add(box(0.5, 0.06, 0.02).translate(0, 2.33, -0.065), '#c8c0d0', corner);                                     // the word's white band
  b.near.add(box(1.0, 0.18, 0.03).translate(0.35, 2.9, 0), { front: '#1c2a64', side: '#141a40', back: '#1c2a64' }, corner);          // the blades
  b.near.add(box(0.03, 0.18, 1.0).translate(0, 2.7, 0.35), { front: '#1c2a64', side: '#1c2a64', back: '#1c2a64' }, corner);
  b.near.add(box(0.9, 0.06, 0.035).translate(0.35, 2.9, 0), '#8a88a8', corner);
  // A hydrant on this side, bins out on both curbs, a few post-and-ring bike stands.
  const hyd = at(cx + 6.2, G, Z(D.curb - 0.45));
  b.near.add(new THREE.CylinderGeometry(0.13, 0.15, 0.6, 8).translate(0, 0.3, 0), { front: '#6a2a1a', side: '#4a1a14', top: '#8a6010' }, hyd);
  b.near.add(new THREE.SphereGeometry(0.13, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.6, 0), { front: '#8a6010', side: '#6a2a1a', top: '#c89a20' }, hyd);
  b.near.add(box(0.42, 0.08, 0.08).translate(0, 0.42, 0), '#4a1a14', hyd);
  for (const [x, dz] of [[-6.5, D.curb - 0.5], [-5.8, D.curb - 0.5], [9.0, D.curb - 0.5], [-14, D.roadFar + 0.5], [-13.3, D.roadFar + 0.5], [7.5, D.roadFar + 0.5], [19, D.roadFar + 0.5]]) {
    const blue = r() < 0.5, m = at(cx + x, G, Z(dz), (r() - 0.5) * 0.4);
    b.near.add(box(0.6, 0.95, 0.7).translate(0, 0.475, 0), blue ? { front: '#1c2a64', side: '#141e4c', top: '#2a3a7a' } : { front: '#1a1e2e', side: '#121626', top: '#22263a' }, m);
    b.near.add(box(0.64, 0.06, 0.74).translate(0, 0.98, 0), blue ? '#2a3a7a' : '#2a2e44', m);
  }
  for (const [x, dz] of [[-10.5, D.curb - 0.3], [13, D.curb - 0.3], [15.5, D.roadFar + 0.3], [-4, D.roadFar + 0.3]]) {
    const m = at(cx + x, G, Z(dz));
    b.near.add(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 5).translate(0, 0.47, 0), '#2a2c50', m);
    b.near.add(new THREE.TorusGeometry(0.22, 0.02, 4, 10).translate(0, 0.7, 0), '#3a3c68', m);
  }
  // The yards opposite: a hedge or a low iron fence along each, gates where the walks come in; hedges under our porch.
  for (let hx = -RUN + 1; hx < RUN - 1; hx += 5) {
    if (Math.abs(hx) > 75 || (hx + 2.5 > SIDE.x0 - 4 && hx - 2.5 < SIDE.x1 + SHOPS_W)) continue;   // past the fog; the store and the side street
    const m = at(cx + hx, G, Z(D.walkFar + 0.25));
    if (r() < 0.5) b.trees.add(box(3.0, 0.8 + r() * 0.3, 0.6).translate(-1.0, 0.45, 0), { front: '#16263a', side: '#101c30', top: '#22343a' }, m);
    else {
      b.trim.add(box(3.4, 0.05, 0.05).translate(-0.8, 0.75, 0), '#1a1838', m);
      for (let px = -2.4; px <= 0.9; px += 0.16) b.trim.add(box(0.025, 0.8, 0.025).translate(px, 0.4, 0), '#1a1838', m);
    }
  }
  for (let hx = -30; hx <= 34; hx += 4.6) b.trees.add(box(3.2, 0.9, 0.7).translate(0, 0.45, 0), { front: '#16263a', side: '#101c30', top: '#22343a' }, at(cx + 1.8 + hx, G, Z(D.yard + 0.6)));
}

export function buildWindowView({ x0, x1, sill, head, z }) {
  const g = new THREE.Group(); g.name = 'window-view';
  const cx = (x0 + x1) / 2, Z = (d) => z + d;
  const b = { walls: new Bucket(), roofs: new Bucket(), trim: new Bucket(), sash: new Bucket(), glass: new Bucket(), tv: new Bucket(), near: new Bucket(), ground: new Bucket(), refl: new Bucket(), cars: new Bucket(), carGlass: new Bucket(), trees: new Bucket(), wires: new Bucket(), far: new Bucket(), lit: [] };

  // ---- far: the sky, the CN Tower, rooftops a block over, a water tower and a spire, haze ------------------------------
  const skyMat = painted(null, { fog: false });
  const skyTex = { night: skyTexture('night'), dusk: skyTexture('dusk') };
  skyMat.map = skyTex.night;
  // #328 A dome all round (the flat card's edges and top showed from the corners of the rooms): an open cylinder
  // carrying the painted sky from just under the horizon to 40 degrees up, and a cap in the zenith's colour above it.
  const ox = cx + 1.8;   // between the two windows (the living room's is 3.6 m along)
  for (const t of Object.values(skyTex)) { t.repeat.set(8, 1); t.needsUpdate = true; }
  const skyTop = 1.6 + SKY_R * Math.tan(40 * Math.PI / 180), skyH = skyTop - (G - 1);
  const sky = new THREE.Mesh(new THREE.CylinderGeometry(SKY_R, SKY_R, skyH, 72, 1, true), skyMat); skyMat.side = THREE.BackSide;
  sky.position.set(ox, G - 1 + skyH / 2, z); sky.name = 'view:sky'; g.add(sky);
  const zenith = { night: P.nightSkyLow.hex, dusk: P.violetAmbient.hex };
  const capMat = new THREE.MeshBasicMaterial({ color: new THREE.Color().fromArray(lin(zenith.night)), fog: false, toneMapped: false });
  const cap = new THREE.Mesh(new THREE.CircleGeometry(SKY_R, 72).rotateX(Math.PI / 2), capMat);
  cap.position.set(ox, skyTop - 0.01, z); cap.name = 'view:sky-cap'; g.add(cap);
  const tower = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 16), painted(towerTexture(), { fog: false, alpha: true })); tower.rotation.y = Math.PI;
  tower.position.set(cx + 5.5, G + 9.5, Z(35.5)); tower.name = 'view:cn-tower'; g.add(tower);
  const fr = rng(3178);
  for (let x = -RUN; x < RUN;) {   // the next street's rooftops: gables and flat tops at 28-33 m (#328 the whole run)
    const w = 4 + fr() * 4, h = 6 + fr() * 4, dz = D.far - 2 + fr() * 5;
    b.far.add(box(w, h, 6), { front: '#161a46', side: '#121640', top: '#1a1e50' }, at(cx + x + w / 2, G + h / 2, Z(dz)));
    if (fr() < 0.6) b.far.add(new THREE.ConeGeometry(w * 0.72, 2.4, 4).rotateY(Math.PI / 4), { front: '#121640', side: '#121640', top: '#1a1e50' }, at(cx + x + w / 2, G + h + 1.2, Z(dz), 0, 1, 1, 0.6));
    if (fr() < 0.5) b.far.add(box(0.5, 1.4, 0.5), '#0e1238', at(cx + x + w * fr(), G + h + 0.7, Z(dz)));
    if (fr() < 0.35) b.glass.add(quadIn(0.8, 0.9), fr() < 0.7 ? P.sodiumMid.hex : P.coldFill.hex, at(cx + x + w * (0.25 + fr() * 0.5), G + h * (0.4 + fr() * 0.4), Z(dz - 3.02)));
    x += w + 0.3;
  }
  // The water tower: a tank on four legs, a cone hat, a red aircraft light.
  const wt = at(cx - 7, G, Z(32));
  b.far.add(new THREE.CylinderGeometry(2.0, 2.0, 3.2, 10).translate(0, 15.6, 0), { front: '#1a1e50', side: '#161a46', top: '#20245a' }, wt);
  b.far.add(new THREE.ConeGeometry(2.2, 1.4, 10).translate(0, 17.9, 0), { front: '#161a46', side: '#161a46', top: '#20245a' }, wt);
  for (const [lx, lz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) b.far.add(box(0.2, 14, 0.2).translate(lx, 7, lz), '#10143c', wt);
  b.far.add(box(3.2, 0.12, 0.12).translate(0, 9, -1.4), '#10143c', wt);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 4), lookMaterial({ kind: 'emitter', color: P.signalRed.hex })); beacon.position.set(cx - 7, G + 18.8, Z(32)); g.add(beacon);
  // The church spire.
  const sp = at(cx + 15, G, Z(33));
  b.far.add(box(3, 12, 3).translate(0, 6, 0), { front: '#1a1e50', side: '#141842', top: '#1a1e50' }, sp);
  b.far.add(new THREE.ConeGeometry(1.9, 8, 4).rotateY(Math.PI / 4).translate(0, 16, 0), { front: '#161a46', side: '#121640', top: '#1a1e50' }, sp);
  b.glass.add(quadIn(0.7, 1.6), P.sodiumDark.hex, at(cx + 15, G + 9, Z(31.48)));   // the belfry's lit louvre
  // #328 The layered skyline beyond: two rings of billboards on arcs round the windows (so the grazing lines see them
  // too), midrise blocks at ~75 m and downtown at ~150 m, each higher and hazier than the one in front.
  for (const [layer, R, hgt, rep] of [[1, 150, 70, 2], [0, 75, 34, 1]]) {
    const n = 24, a0 = -88 * Math.PI / 180, a1 = 88 * Math.PI / 180, parts = [];
    for (let i = 0; i < n; i++) {
      const aa = a0 + (a1 - a0) * (i + 0.5) / n, wSeg = 2 * R * Math.sin((a1 - a0) / n / 2) * 1.03;
      const q = new THREE.PlaneGeometry(wSeg, hgt), uv = q.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / n * rep);
      q.rotateY(aa + Math.PI).translate(ox + R * Math.sin(aa), G + hgt / 2 - 1, z + R * Math.cos(aa));
      parts.push(q);
    }
    const tex = skylineTexture(layer);
    const mat = painted(tex, { fog: false, alpha: true }); mat.side = THREE.DoubleSide;
    const ring = new THREE.Mesh(mergeGeometries(parts, false), mat); ring.name = `view:skyline-${layer ? 'downtown' : 'midrise'}`; g.add(ring);
  }
  // Haze: two low dithered bands in front of the far roofs.
  const hazeTex = hazeTexture(); hazeTex.repeat.set(12, 1);
  for (const [dz, hgt, op] of [[24, 5, 1], [29, 8, 1]]) {
    const hz = new THREE.Mesh(new THREE.PlaneGeometry(RUN * 2, hgt), painted(hazeTex, { fog: false, alpha: true })); hz.rotation.y = Math.PI;
    hz.position.set(ox, G + hgt / 2, Z(dz)); hz.name = 'view:haze'; g.add(hz);
  }

  // ---- mid: the rowhouses opposite, the corner store ------------------------------------------------------------------
  // Window states for each house: [bay ground, bay upper, upper right, attic, door/porch light]
  const LIT = [['warm', null, null, null], [null, 'warm', null, null, 'door'], ['tv', null, null, 'warm'], [null, null, 'warm', null], ['warm', null, null, null, 'door'], [null, 'tv', null, null], [null, null, null, 'warm'], ['warm', 'warm', null, null]];
  const HX = [-21, -16, -11, -6, -1, 4, 9, 14];
  HX.forEach((hx, i) => rowhouse(b, cx + hx, Z(D.houses), 3180 + i, LIT[i]));
  // #328 The row carries on both ways past the eight you see straight out (the corner store breaks it on the left).
  const lr = rng(3280), far = (i) => (lr() < 0.22 ? [['warm', null, null, null], [null, 'warm', null, null], [null, null, 'warm', null], ['tv', null, null, null]][i % 4] : []);
  for (let hx = -26, i = 0; hx > -RUN; hx -= 5, i++) rowhouse(b, cx + hx, Z(D.houses), 3200 + i, far(i), { detail: hx > -45 });
  // A side street opens right past the store (it really is the corner store), then the row picks up again.
  for (let hx = SIDE.x1 + SHOPS_W + 2.5, i = 0; hx < RUN; hx += 5, i++) rowhouse(b, cx + hx, Z(D.houses), 3240 + i, far(i), { detail: hx < 45 });
  // The corner store at the right end: a flat-roofed brick block, a lit shop window and the neon VARIETY sign.
  const st = at(cx + 20.2, G, Z(D.houses - 0.5));
  b.walls.add(box(7, 7.2, 10).translate(0, 3.6, 5), { front: '#2e2244', side: '#1a1430', top: '#1c1a46' }, st);
  b.trim.add(box(7.3, 0.4, 0.4).translate(0, 7.3, 0), '#3a3050', st);
  // #328 Its window shows the shop: shelves, the cooler, cards on the glass (painted, unfogged: it's lit).
  const shopWin = (kind, w, h, mm) => { const q = new THREE.Mesh(quadIn(w, h), painted(shopInterior(kind), { fog: false })); q.applyMatrix4(mm); q.name = `view:shop-${kind}`; g.add(q); };
  shopWin('variety', 4.4, 1.9, st.clone().multiply(at(-0.6, 1.5, -0.02)));
  b.glass.add(quadIn(4.4, 0.4).translate(-0.6, 0.35, -0.03), '#2a2a68', st);
  shopWin('variety', 1.0, 2.2, st.clone().multiply(at(2.4, 1.1, -0.02)));   // the door, glass, the same shop beyond
  for (const mx of [-2.8, -1.33, 0.13, 1.6]) b.trim.add(box(0.08, 2.0, 0.06).translate(mx, 1.45, -0.05), '#2a2238', st);   // the window's mullions
  b.trim.add(box(4.6, 0.1, 0.08).translate(-0.6, 2.47, -0.05), '#2a2238', st);
  b.trim.add(box(5.8, 0.12, 0.9).translate(-0.2, 2.68, -0.45), { top: '#3a3a5a', front: '#2a2240', side: '#2a2240' }, st);   // a shallow canopy over the front
  // Out front: the freezer of ice, two newspaper boxes, a payphone on the side wall by the corner, a cold pool of the window's light.
  b.near.add(box(1.3, 0.95, 0.7).translate(-2.2, 0.475, -1.0), { front: P.lavenderAppliance.hex, side: '#8a88a8', top: '#c8c0d0' }, st);
  b.glass.add(quadIn(0.9, 0.28).translate(-2.2, 0.65, -1.36), P.starBlue.hex, st);
  for (const [nx, col] of [[-0.6, '#1c2a64'], [-0.05, '#4a1a20']]) b.near.add(box(0.45, 1.0, 0.4).translate(nx, 0.5, -0.9), { front: col, side: shadeDown(col), top: '#3a3a5a' }, st);
  b.near.add(box(0.5, 0.8, 0.3).translate(3.65, 1.5, 1.2).rotateY(0), { front: '#3a3a5a', side: '#2a2a48', top: '#3a3a5a' }, st);   // the payphone box on the side wall
  b.near.add(box(0.06, 0.7, 0.6).translate(3.52, 1.6, 1.2), { front: '#5a5a8a', side: '#4a4a7a' }, st);
  pool(b.refl, cx + 19.6, Z(D.houses - 2.2), G + 0.014, 3.6, 1.6, [['#20245a', 1], ['#2a2a68', 0.7], [P.moonShaft.hex, 0.4]]);
  b.lit.push(new THREE.Vector3(cx + 19.6, G + 1.5, Z(D.houses - 0.5)));
  // #328 Across the side street, two more shops under flats: a coin laundry (fluorescent) and a pizza place (warm).
  for (const S of SHOPS) {
    const sm = at(cx + S.x, G, Z(D.houses)), wdt = S.w;
    b.walls.add(box(wdt, 7.4, 9).translate(0, 3.7, 4.5), { front: S.brick, side: '#140f2a', top: '#1c1a46' }, sm);
    b.trim.add(box(wdt + 0.1, 0.32, 0.5).translate(0, 7.2, -0.18), { front: '#3a3050', side: '#2a2240', top: '#4a3e60' }, sm);      // the cornice
    for (let k = -wdt / 2 + 0.4; k <= wdt / 2 - 0.3; k += 0.55) b.trim.add(box(0.12, 0.3, 0.3).translate(k, 6.9, -0.15), '#3a3050', sm);
    b.trim.add(box(wdt, 0.12, 0.08).translate(0, 3.4, -0.04), { front: '#3e3456', top: '#4a3e60' }, sm);                                // the string course over the shop
    b.trim.add(box(wdt - 0.4, 0.6, 0.1).translate(0, 0.3, -0.05), { front: '#3e3456', top: '#4a3e60', side: '#2a2240' }, sm);         // the bulkhead under the glass
    shopWin(S.kind, wdt - 1.8, 2.0, sm.clone().multiply(at(-0.5, 1.6, -0.02)));
    b.glass.add(quadIn(0.9, 2.3).translate(wdt / 2 - 0.75, 1.15, -0.02), S.warm ? '#3a2a1a' : '#2a2a68', sm);                       // the shop door
    for (const mx of [-wdt / 2 + 0.4, -0.5, wdt / 2 - 1.3]) b.trim.add(box(0.08, 2.3, 0.06).translate(mx, 1.6, -0.05), '#2a2238', sm);
    const sign = new THREE.Mesh(quadIn(wdt - 0.6, 0.7), painted(wordSign(S.kind, S.word, S.fg, S.bar), { fog: false }));
    sign.applyMatrix4(sm.clone().multiply(at(0, 3.0, -0.06))); sign.name = `view:sign-${S.kind}`; g.add(sign);
    if (S.awning) for (let k = 0; k < 9; k++) b.trim.add(box((wdt - 0.4) / 9, 0.03, 1.1), { top: S.awning[k % 2], front: S.awning[k % 2], side: S.awning[k % 2] }, sm.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(-(wdt - 0.4) / 2 + (wdt - 0.4) / 9 * (k + 0.5), 2.6, -0.5), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.45, 0, 0)), S1)));
    // The flats above: two windows, one lit.
    for (const [ux, on] of [[-wdt / 4, S.upLit], [wdt / 4, false]]) {
      b.sash.add(quadIn(1.3, 1.5), '#2a2238', sm.clone().multiply(at(ux, 5.2, -0.01)));
      b.glass.add(quadIn(1.14, 1.34), on ? P.practicalWarm.hex : '#0f1438', sm.clone().multiply(at(ux, 5.2, -0.02)));
      b.trim.add(box(1.5, 0.15, 0.1).translate(ux, 6.1, -0.03), '#3e3456', sm);
    }
    pool(b.refl, cx + S.x - 0.5, Z(D.houses - 1.6), G + 0.014, 2.8, 1.3, S.warm ? [[P.umberShadow.hex, 1], [P.sodiumDark.hex, 0.6]] : [['#20245a', 1], ['#2a2a68', 0.6]]);
    b.lit.push(new THREE.Vector3(cx + S.x - 0.5, G + 1.6, Z(D.houses)));
  }
  const signMat = painted(signTexture());
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.46), signMat); sign.rotation.y = Math.PI;
  sign.position.set(cx + 19.6, G + 3.3, Z(D.houses - 0.56)); sign.name = 'view:sign'; g.add(sign);
  const signOn = signMat.color.clone();

  // ---- the ground: yard, sidewalks, the wet road, its curbs ---------------------------------------------------------
  const walkTex = walkTexture().clone(); walkTex.repeat.set(30 * RUN / 40, 1); walkTex.needsUpdate = true;
  const roadTex = asphaltTexture().clone(); roadTex.repeat.set(10 * RUN / 40, 1.3); roadTex.needsUpdate = true;
  const flat = (w, d, mat, x, y, zz, name) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, zz); if (name) m.name = name; g.add(m); return m; };
  const W = RUN * 2;   // #328 the street's whole run
  b.ground.add(quadFlat(W, D.walk), '#0c0f2c', at(ox, G, Z(D.walk / 2)));                                          // the front yards (dark, wet grass), up to the houses
  flat(W, D.curb - D.walk, painted(walkTex), ox, G + 0.002, Z((D.walk + D.curb) / 2), 'view:walk');
  flat(W, D.roadFar - D.curb, painted(roadTex), ox, G, Z((D.curb + D.roadFar) / 2), 'view:road');
  flat(W, D.walkFar - D.roadFar, painted(walkTex), ox, G + 0.002, Z((D.roadFar + D.walkFar) / 2));
  b.ground.add(quadFlat(W, D.houses - D.walkFar), '#0c0f2c', at(ox, G, Z((D.walkFar + D.houses) / 2)));
  b.ground.add(new THREE.CircleGeometry(SKY_R + 5, 48).rotateX(-Math.PI / 2), '#0c0b1e', at(ox, G - 0.01, z));      // the ground out to the sky all round
  for (const dz of [D.curb, D.roadFar]) b.ground.add(box(W, 0.15, 0.2), { front: '#2a2c60', top: '#22265a', side: '#22265a' }, at(ox, G + 0.075, Z(dz)));   // curbs
  b.ground.add(quadFlat(W, 0.12), '#5a5470', at(ox, G + 0.004, Z((D.curb + D.roadFar) / 2)));                    // a faded centre line
  for (let i = -20; i <= 20; i++) b.ground.add(quadFlat(0.25, 0.3), '#0a0c28', at(cx + i * 6.5, G + 0.005, Z(D.curb + 0.35)));   // drains and patches
  streetscape(b, { cx, ox, Z, W });

  // ---- streetlights: this side's cobra head (the one lighting the room), and two along the far side ------------------
  // #328 Down the whole run: a pole every 31 m on this side (from the one lighting the room) and on the far side,
  // staggered. Every head glows and pools; only the near ones get a visible cone (each cone is its own draw).
  const lamps = [], SPACING = 31;
  for (let k = -4; k <= 4; k++) lamps.push({ x: cx - 1.6 + k * SPACING, dz: D.walk + 0.9, armTo: D.curb + 1.2, h: 6.0, main: k === 0, side: 0 });
  for (let k = -4; k <= 4; k++) lamps.push({ x: cx + 12.5 + (k - 0.5) * SPACING + SPACING / 2, dz: D.walkFar - 0.6, armTo: D.roadFar - 1.4, h: 6.0, side: 1 });
  b.hot = new Bucket();
  for (const L of lamps) {
    const top = G + L.h + 2.2;
    b.near.add(new THREE.CylinderGeometry(0.12, 0.16, L.h + 2.4, 7).translate(0, (L.h + 2.4) / 2, 0), { front: '#1e1830', side: '#141026', top: '#1e1830' }, at(L.x, G, Z(L.dz)));   // the hydro pole
    b.near.add(box(0.12, 0.12, 2.0), '#141026', at(L.x, top - 0.2, Z(L.dz)));   // the crossarm (#328 across the street, under the lines)
    const len = Math.abs(L.armTo - L.dz), dir = Math.sign(L.armTo - L.dz);
    b.near.add(box(0.08, 0.08, len), '#141026', at(L.x, G + L.h + 0.18, Z(L.dz + dir * len / 2)));
    b.near.add(box(0.36, 0.14, 0.7), { front: '#2a2240', side: '#1a1430', top: '#3a3050' }, at(L.x, G + L.h + 0.1, Z(L.armTo)));
    b.hot.add(new THREE.PlaneGeometry(0.24, 0.46).rotateX(Math.PI / 2), P.warmHot.hex, at(L.x, G + L.h + 0.02, Z(L.armTo)));
    b.near.add(box(0.5, 0.4, 0.3), { front: '#3a3050', side: '#2a2240', top: '#4a3a5a' }, at(L.x, top - 1.1, Z(L.dz) + (L.side ? 0.25 : -0.25)));   // a transformer can / meter box
    if (Math.abs(L.x - ox) > 45) { pool(b.refl, L.x, Z(L.armTo), G + 0.012, 3.4, 2.4, [[P.umberShadow.hex, 1], [P.sodiumDark.hex, 0.6], [P.sodiumMid.hex, 0.25]]); continue; }
    const cone = fadingBandedVolume({ color: P.sodiumMid.hex, colorEnd: P.sodiumDark.hex, opacity: L.main ? 0.1 : 0.07, length: L.h - 0.2, radiusTop: 0.15, radiusBottom: 2.6, sides: 10 }, 4);
    cone.position.set(L.x, G + L.h, Z(L.armTo)); g.add(cone);
    // The pool on the ground (sidewalk and road read as one wet plane from up here) and its reflection.
    pool(b.refl, L.x, Z(L.armTo), G + 0.012, 3.4, 2.4, [[P.umberShadow.hex, 1], [P.sodiumDark.hex, 0.72], ['#a07818', 0.46], [P.sodiumMid.hex, 0.24], [P.practicalWarm.hex, 0.08]]);
    const zf = Z(L.armTo), zNear = Math.max(Z(D.curb), zf - 6);
    if (zf - zNear > 1) streak(b.refl, L.x, zf, zNear, G + 0.05, 0.42, [P.practicalWarm.hex, P.sodiumMid.hex, P.sodiumDark.hex]);
    else streak(b.refl, L.x, Z(D.roadFar - 0.2), Z(D.curb + 0.2), G + 0.05, 0.3, [P.sodiumDark.hex, P.umberShadow.hex]);
  }
  // Reflections of the lit windows and the shop across the wet road.
  for (const p of b.lit) streak(b.refl, p.x, Z(D.roadFar - 0.3), Z(D.roadFar - 4.5), G + 0.04, 0.5, [P.sodiumDark.hex, P.umberShadow.hex]);
  const signRefl = new Bucket(); streak(signRefl, cx + 19.6, Z(D.roadFar - 0.3), Z(D.roadFar - 5.5), G + 0.045, 1.4, [P.signalRed.hex, '#4a1a20']);
  const signReflMesh = signRefl.mesh('view:sign-reflection'); g.add(signReflMesh);

  // ---- hydro wires: along this side from pole to pole, across the street, and the drop to this house -----------------
  // #328 Three lines pole to pole down each side for the whole run (the crossarm's ends and middle), a pair across
  // the street at every far pole, a drop to this house, and a service drop to every house opposite from its pole.
  const poleTop = (L) => new THREE.Vector3(L.x, G + L.h + 2.0, Z(L.dz));
  const main = lamps.find((L) => L.main);
  for (const side of [0, 1]) {
    const row = lamps.filter((L) => L.side === side).sort((a, c) => a.x - c.x);
    for (let i = 0; i + 1 < row.length; i++) for (const [dx, dy] of [[-0.85, 0], [0.85, 0], [0, 0.35]]) {
      const off = new THREE.Vector3(0, dy, dx);   // the crossarm runs across the street (z): its two ends and its peak
      wire(b.wires, poleTop(row[i]).add(off), poleTop(row[i + 1]).add(off), 0.65 + (i % 3) * 0.08);
    }
  }
  const farPoles = lamps.filter((L) => L.side === 1);
  for (const L of farPoles) if (Math.abs(L.x - ox) < 70) wire(b.wires, poleTop(L).add(new THREE.Vector3(0, -0.4, 0)), poleTop(lamps.filter((M) => M.side === 0).reduce((a, c) => (Math.abs(c.x - L.x) < Math.abs(a.x - L.x) ? c : a))).add(new THREE.Vector3(0, -0.4, 0)), 0.9);
  wire(b.wires, poleTop(main), new THREE.Vector3(cx + 1.8, head + 0.7, Z(0.2)), 0.5);       // the drop to this house
  for (let hx = -RUN + 4; hx < RUN - 4; hx += 5) {
    if (Math.abs(hx) > 70) continue;
    const L = farPoles.reduce((a, c) => (Math.abs(c.x - (cx + hx)) < Math.abs(a.x - (cx + hx)) ? c : a));
    wire(b.wires, poleTop(L).add(new THREE.Vector3(0, -0.6, 0.85)), new THREE.Vector3(cx + hx + 1.6, G + 6.0, Z(D.houses - 0.1)), 0.35);
  }

  // ---- parked cars, both curbs ----------------------------------------------------------------------------------------
  // #328 Down both curbs for the run, most spaces taken: sedans, hatchbacks, wagons, minivans and pickups, in the
  // colours of an old street at night. Kept clear: the hydrant, the side street's mouth and its crosswalk.
  const cr = rng(3286), KINDS = ['sedan', 'sedan', 'hatch', 'wagon', 'van', 'pickup'];
  const PAINTS = ['#2a1e44', '#4a1a20', '#1c2a64', '#3a2a1a', '#20244e', '#3a3050', '#5a4a3a', '#6a6888', '#141428', '#1a2e2a', '#6a2a1a'];
  for (const side of [0, 1]) {
    for (let x = -72 + side * 3; x < 72; x += 5.6 + cr() * 2.2) {
      if (cr() < 0.25) continue;
      if (!side && Math.abs(x - 6.2) < 3) continue;
      if (side && x > SIDE.x0 - 3 && x < SIDE.x1 + 1) continue;
      parkedCar(b.cars, b.carGlass, cx + x, Z(side ? D.roadFar - 1.15 : D.curb + 1.15), (cr() - 0.5) * 0.04, PAINTS[Math.floor(cr() * PAINTS.length)], KINDS[Math.floor(cr() * KINDS.length)]);
    }
  }

  // ---- #328 summer trees: the boulevard maples on both sides in full leaf, and back-garden trees over the roofs -------
  // The two in front of us stand either side of the windows, so their canopies frame the view instead of filling it.
  const leaf = { front: '#16263a', side: '#101c30', top: '#22364a', back: '#101c30' };
  const leafLit = { front: '#3a3420', side: '#16263a', top: '#2a3a3a', back: '#101c30' };   // under a streetlight: warm from below
  const lampXs = lamps.map((L) => [L.x, L.side]);
  const nearLamp = (x, side) => lampXs.some(([lx, ls]) => ls === side && Math.abs(lx - x) < 6);
  summerTree(b.trees, cx - 5.2, Z(D.walk - 0.5), 3190, { height: 10, width: 7, shade: nearLamp(cx - 5.2, 0) ? leafLit : leaf, fine: true });
  summerTree(b.trees, cx + 9.6, Z(D.walk - 0.5), 3191, { height: 9.5, width: 6.5, shade: leaf, fine: true });
  const tr = rng(3287);
  for (let x = -72; x < 72; x += 9 + tr() * 4) {
    if (x > -9 && x < 13) continue;
    summerTree(b.trees, cx + x, Z(D.walk - 0.5), 3300 + Math.round(x * 10), { height: 8.5 + tr() * 2, width: 5.5 + tr() * 2, shade: nearLamp(cx + x, 0) ? leafLit : leaf, clumps: Math.abs(x) < 40 ? 14 : 9 });
  }
  for (let x = -72; x < 72; x += 8 + tr() * 4) {
    if (x > SIDE.x0 - 4 && x < SIDE.x1 + SHOPS_W) continue;
    summerTree(b.trees, cx + x, Z(D.walkFar - 0.6), 3400 + Math.round(x * 10), { height: 8 + tr() * 2.5, width: 5 + tr() * 2, shade: nearLamp(cx + x, 1) ? leafLit : leaf, clumps: Math.abs(x) < 40 ? 14 : 9 });
  }
  const backLeaf = { front: '#121c36', side: '#0e1630', top: '#1a2844', back: '#0e1630' };
  for (let x = -90; x < 90; x += 6 + tr() * 7) summerTree(b.trees, cx + x, Z(D.houses + 13 + tr() * 4), 3500 + Math.round(x * 10), { height: 11 + tr() * 4, width: 7 + tr() * 3, shade: backLeaf });

  // ---- near: the porch roof under the window, its gutter, the porch's own corner post -------------------------------
  const shTex = shingleTexture().clone(); shTex.repeat.set(4 * PORCH_RUN / 9.2, 2); shTex.needsUpdate = true;
  const roofLen = Math.hypot(D.porchEnd - 0.12, 0.75), tilt = Math.atan2(0.75, D.porchEnd - 0.12);
  const porch = new THREE.Mesh(new THREE.PlaneGeometry(PORCH_RUN, roofLen),   // #318 under both windows; #328 the neighbours' carry on along the row
  painted(shTex)); porch.name = 'view:porch-roof'; porch.material.side = THREE.DoubleSide;
  porch.rotation.x = -Math.PI / 2 + tilt; porch.position.set(cx + 1.8, PORCH_TOP - 0.375, Z(0.12 + (D.porchEnd - 0.12) / 2)); g.add(porch);
  b.near.add(box(PORCH_RUN + 0.1, 0.14, 0.14), { front: '#3a3050', top: '#4a3a5a', side: '#2a2240' }, at(cx + 1.8, PORCH_TOP - 0.83, Z(D.porchEnd + 0.04)));   // the gutter
  // The party walls between the porches: a low brick parapet up the roof every house width.
  for (let k = -3; k <= 3; k++) if (k) b.near.add(box(0.24, 0.3, roofLen + 0.1), { front: '#2a1830', top: '#3a2440', side: '#221a38' }, new THREE.Matrix4().compose(new THREE.Vector3(cx + 1.8 + (k - Math.sign(k) * 0.5) * 9.2, PORCH_TOP - 0.3, Z(0.12 + (D.porchEnd - 0.12) / 2)), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, 0)), S1));
  b.near.add(box(0.1, 3.0, 0.1), '#241c3a', at(cx + 6.3, PORCH_TOP - 2.3, Z(D.porchEnd + 0.1)));   // its downpipe
  b.near.add(box(0.06, 0.06, 0.06), P.sodiumMid.hex, at(cx - 0.8, PORCH_TOP - 0.77, Z(D.porchEnd + 0.13)));   // a drip catching the streetlight
  // The house's own front wall below the window, and the next-door house's wall edge at the left.
  b.near.add(box(PORCH_RUN + 2, 3.2, 0.1), { front: '#2a2040', side: '#1a1430' }, at(cx + 1.8, (G + PORCH_TOP) / 2, Z(0.0), 0, 1, (PORCH_TOP - G) / 3.2, 1));

  // ---- merge -------------------------------------------------------------------------------------------------------
  for (const [k, name, fog] of [['far', 'view:far', true], ['walls', 'view:rowhouses', true], ['roofs', 'view:roofs', true], ['trim', 'view:trim', true], ['sash', 'view:sash', true], ['glass', 'view:windows', false], ['ground', 'view:ground', true], ['refl', 'view:reflections', false], ['hot', 'view:lamp-heads', false], ['cars', 'view:cars', true], ['carGlass', 'view:car-glass', true], ['trees', 'view:trees', true], ['wires', 'view:wires', true], ['near', 'view:near', true]]) {
    if (b[k].geos.length) g.add(b[k].mesh(name, { fog }));
  }
  const tvMesh = b.tv.mesh('view:tv', { fog: false }); g.add(tvMesh);
  const tvColor = tvMesh.material.color;

  // ---- life: a car passing now and then, headlights first -------------------------------------------------------
  const mover = new THREE.Group(); mover.name = 'view:passing-car'; mover.visible = false;
  const mc = new Bucket(), mg = new Bucket();
  car(mc, mg, 0, 0, 0, '#2a2c50');
  mover.add(mc.mesh('body'), mg.mesh('glass'));
  const hl = new Bucket(), tl = new Bucket();
  for (const sz of [-0.62, 0.62]) { hl.add(box(0.06, 0.16, 0.3), P.warmHot.hex, at(2.12, G + 0.62, sz)); tl.add(box(0.06, 0.14, 0.26), P.signalRed.hex, at(-2.12, G + 0.64, sz)); }
  mover.add(hl.mesh('headlights', { fog: false }), tl.mesh('taillights', { fog: false }));
  const beamPool = new Bucket();
  pool(beamPool, 6.5, 0, G + 0.03, 4.2, 1.4, [['#2a2a68', 1], [P.moonShaft.hex, 0.7], [P.coldFill.hex, 0.4], [P.lavenderAppliance.hex, 0.15]]);
  streak(beamPool, 2.6, -0.2, -3.6, G + 0.06, 0.5, [P.lavenderAppliance.hex, P.moonShaft.hex]);   // its headlights in the wet, towards us
  mover.add(beamPool.mesh('beam-pool', { fog: false }));
  const beam = fadingBandedVolume({ color: P.lavenderAppliance.hex, colorEnd: P.moonShaft.hex, opacity: 0.06, length: 8, radiusTop: 0.2, radiusBottom: 1.6, sides: 8 }, 4);
  beam.position.set(2.1, G + 0.62, 0); beam.rotation.z = Math.PI / 2 + 0.06; mover.add(beam);   // the cone runs down -Y: turn it to point ahead (+X)
  g.add(mover);
  const PASS = { period: 17, speed: 13, span: 46 };

  const pulse = (t, k) => { const s = Math.sin(t * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
  g.userData.update = (t) => {
    // The sign: steady, then a stutter for a second every few seconds, with its reflection.
    const ph = t % 6.3, stutter = ph > 4.6 && ph < 5.5, on = !stutter || pulse(Math.floor(t * 14), 1) > 0.45;
    signMat.color.copy(signOn).multiplyScalar(on ? 1 : 0.3);
    signReflMesh.visible = on;
    // The TV: a cold flicker stepping a few times a second.
    const k = 0.55 + 0.45 * pulse(Math.floor(t * 4), 2);
    tvColor.setScalar(k);
    // The passing car, alternating direction and lane.
    const n = Math.floor(t / PASS.period), u = t - n * PASS.period, dirn = n % 2 ? -1 : 1, dur = (PASS.span * 2) / PASS.speed;
    mover.visible = u < dur;
    if (mover.visible) {
      mover.position.set(cx + dirn * (-PASS.span + u * PASS.speed), 0, Z(dirn > 0 ? D.curb + 3.4 : D.roadFar - 3.4));
      mover.scale.x = dirn;   // mirrored, so its reflection still runs towards the window
    }
  };
  g.userData.setMode = (mode) => { const k = mode === 'dusk' ? 'dusk' : 'night'; skyMat.map = skyTex[k]; skyMat.needsUpdate = true; capMat.color.fromArray(lin(zenith[k])); };
  g.userData.update(0);
  return g;
}

/** #310 A curtain on the left of the window and its rod: a pleated panel (faceted folds), drawn back. */
export function buildCurtain({ x0, x1, sill, head, z }) {
  const g = new THREE.Group(); g.name = 'window-curtain';
  const rodMat = lookMaterial({ kind: 'metal', color: P.concreteCold.hex });
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, x1 - x0 + 0.5, 8), rodMat);
  rod.rotation.z = Math.PI / 2; rod.position.set((x0 + x1) / 2, head + 0.12, z - 0.12); g.add(rod);
  const w = 0.42, h = head + 0.1 - (sill - 0.12), folds = 8;
  const geo = new THREE.PlaneGeometry(w, h, folds, 1), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const k = Math.round((pos.getX(i) + w / 2) / w * folds); pos.setZ(i, k % 2 ? 0.035 : -0.035); }
  geo.computeVertexNormals();
  const cloth = new THREE.Mesh(geo, lookMaterial({ color: '#6a3a3a' }));   // an old rust-red cotton, faded
  cloth.material.side = THREE.DoubleSide; cloth.material.flatShading = true;
  cloth.position.set(x0 - 0.02, sill - 0.12 + h / 2, z - 0.14); cloth.castShadow = true; cloth.receiveShadow = true; cloth.name = 'curtain';
  g.add(cloth);
  return g;
}
