// #365 Water that sits in the land: Bass Lake with an irregular shoreline cut into the height field (a shallow shelf
// that drops to deep water), and Bass Creek running downhill in a carved bed with banks, ending in a little delta at
// the lake. The same shapes drive the rules: where the ground is under the water line you wade (and can refill), past
// the wading limit is deep (out of bounds), and the banks and shallows are 'mud'. Visuals and terrain only; the
// hydration and wading rules are the ones the map already had.
//   lakeSD(x, z): signed metres from the shoreline (negative = out in the lake); lakeBed(sd): ground there.
//   creekAt(x, z): { d, s, bed, surface } near the creek (null far from it); carveCreek(x, z, h): ground with the channel cut.
//   buildLakeMesh / buildCreekMesh: the animated water surfaces; tickWater(t): advances their ripples and flow.
import * as THREE from 'three';
import { ramp } from '../art/palette.js';
import { pixelTexture } from '../art/pixelTex.js';

export const LAKE = { x: 240, z: -20, r: 60, level: -1.2 };
export const WATER = {
  lakeLevel: LAKE.level + 0.55,  // the lake's water line (the old flat disc sat here)
  wadeDepth: 0.9,                // deeper than this is deep water: out of bounds (the old ring of bounds)
  shelf: 0.11, shelfCurve: 0.004, maxDepth: 3.4,   // the bed drops 0.11 m per metre out, steepening, to 3.4 m
  beach: 0.08,                   // the shore stands this far above the water line
  creekDepth: 0.32,              // water depth in the creek bed
  creekBed: 1.4,                 // half-width of the creek's flat bed (m)
  creekBank: 0.7,                // bank rise per metre beyond the bed
  minCut: 0.5,                   // the bed is cut at least this far below the old ground
  creekGrade: 0.0016,            // gentle fall per metre
  riffles: [55, 118, 176, 236, 284], riffleDrop: 0.14,   // small step-drops (metres along the creek): broken white water
  // #385 Depth along the creek (the water line stays put; the bed under it is cut deeper or left high): shallow over the
  // stones at each riffle, knee-deep pools on the outside of the bends, a gently varying run in between, and a shallow
  // ford wherever a trail crosses (never a pool there).
  riffleDepth: 0.12, riffleReach: 5,      // m of water over the riffle stones, and how far either side of each riffle
  poolDepth: 0.52, poolReach: 8,          // knee-deep at a bend's apex, fading out over this many metres each way
  minBend: 0.12,                          // radians: a bend at least this sharp gets a pool
  fordDepth: 0.22, fordReach: 9,          // at a trail crossing: no deeper than this, this far either side
  poolWiden: 0.9, riffleNarrow: 0.3,      // the bed's half-width: wider in a pool, narrower over a riffle (m)
  // #385 the mouth: a gravel fan the creek has dropped into the lake, widening out from the delta and shelving off
  fan: { reach: 20, half0: 5, spread: 0.45, top: 0.12, shelve: 0.035 },
};

// --- the shoreline ------------------------------------------------------------------------------
const SHORE_PT = { x: 190, z: 14 };   // the map's shore point (refill slab): kept 3.5 m above the water's edge
const baseR = (t) => LAKE.r * (1 + 0.085 * Math.sin(3 * t + 0.7) + 0.06 * Math.sin(5 * t + 2.1) + 0.035 * Math.sin(8 * t + 0.3) + 0.02 * Math.sin(13 * t + 1.7));
const tShore = Math.atan2(SHORE_PT.z - LAKE.z, SHORE_PT.x - LAKE.x);
const shoreFix = Math.hypot(SHORE_PT.x - LAKE.x, SHORE_PT.z - LAKE.z) - 3.5 - baseR(tShore);
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
/** Shoreline radius at angle t (radians, atan2(z, x) about the lake centre). */
export function shoreR(t) {
  return baseR(t) + shoreFix * Math.exp(-((angDiff(t, tShore) / 0.18) ** 2)) + cove(t);
}
let cove = () => 0;   // set once the creek is known: the lake reaches a little way up the creek mouth
export function lakeSD(x, z) {
  const dx = x - LAKE.x, dz = z - LAKE.z;
  return Math.hypot(dx, dz) - shoreR(Math.atan2(dz, dx));
}
/** Ground height out in the lake (sd < 0), matching the shore's height (beach) at sd = 0. */
export function lakeBed(sd) {
  const o = -sd;
  return WATER.lakeLevel + WATER.beach - Math.min(WATER.maxDepth + WATER.beach, WATER.shelf * o + WATER.shelfCurve * o * o);
}

// --- the creek ----------------------------------------------------------------------------------
let C = null;   // { pts: [{x, z, s}], bed: Float32Array per point, len, box, mouthS }
/**
 * Lay the creek: densify the polyline, sample the uncarved ground along it, and fix a bed that only ever runs downhill
 * (a running minimum, cut creekCut below the ground), reaching the lake's bed at the mouth.
 */
export function setupCreek(poly, groundAt, { fords = [] } = {}) {
  const pts = [];
  let s = 0;
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1], b = poly[i], L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(L / 2));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) { const t = k / n; pts.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, s: s + L * t }); }
    s += L;
  }
  // The mouth: where the creek reaches the shoreline; the lake reaches 10 m up it (a cove for the delta).
  let mouth = pts.findIndex((p) => lakeSD(p.x, p.z) < 0);
  if (mouth < 0) mouth = pts.length - 1;
  const mp = pts[mouth], tm = Math.atan2(mp.z - LAKE.z, mp.x - LAKE.x);
  cove = (t) => 7 * Math.exp(-((angDiff(t, tm) / 0.09) ** 2));
  // Built from the mouth upstream: the water line meets the lake's, then climbs a gentle grade plus a few small
  // step-drops (the riffles); never higher than minCut below the ground, and only ever downhill.
  const bed = new Float32Array(pts.length), floor = WATER.lakeLevel - WATER.creekDepth;
  for (let i = 0; i < pts.length; i++) {
    const up = Math.max(0, pts[mouth].s - pts[i].s);
    const steps = WATER.riffles.reduce((h, r) => h + WATER.riffleDrop * Math.max(0, Math.min(1, (r - pts[i].s) / 3 + 1)) * (pts[i].s < r ? 1 : 0) + (pts[i].s >= r ? 0 : 0), 0);
    // the lowest ground across the channel (so the water line always sits below both banks)
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L;
    let g = Infinity;
    for (const o of [0, -2.5, 2.5, -5, 5]) { const x = pts[i].x + nx * o, z = pts[i].z + nz * o, sd = lakeSD(x, z); g = Math.min(g, sd < 0 ? lakeBed(sd) : groundAt(x, z)); }
    if (lakeSD(pts[i].x, pts[i].z) < 0) g = Math.min(g, lakeBed(lakeSD(pts[i].x, pts[i].z)));
    bed[i] = Math.min(floor + WATER.creekGrade * up + steps, g - WATER.minCut);
  }
  for (let i = 1; i < pts.length; i++) bed[i] = Math.min(bed[i], bed[i - 1] - 0.0005);   // downhill all the way
  for (let i = 0; i < pts.length; i++) bed[i] = Math.max(bed[i], i >= mouth ? -99 : floor);   // never below the lake upstream of the mouth
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  const mouthS = pts[mouth].s;
  // #385 bends of the course (its polyline's corners), each a pool unless a riffle or a ford is too close
  const bends = [];
  { let s0 = 0;
    for (let i = 1; i < poly.length - 1; i++) {
      const a = poly[i - 1], b = poly[i], c = poly[i + 1];
      s0 += Math.hypot(b.x - a.x, b.z - a.z);
      const turn = Math.abs(angDiff(Math.atan2(c.z - b.z, c.x - b.x), Math.atan2(b.z - a.z, b.x - a.x)));
      if (turn >= WATER.minBend) bends.push({ s: s0, turn });
    } }
  const fordS = fords.map((f) => { let bi = 0, bd = Infinity; pts.forEach((p, i) => { const d = Math.hypot(p.x - f.x, p.z - f.z); if (d < bd) { bd = d; bi = i; } }); return pts[bi].s; });
  const pools = bends.map((b) => {
    // slide off a riffle or a ford rather than drop the pool (a bend's pool sits just below its apex anyway)
    let ps = b.s;
    for (let k = 0; k < 4; k++) for (const r of [...WATER.riffles, ...fordS]) if (Math.abs(ps - r) < WATER.poolReach + WATER.riffleReach) ps = r + Math.sign(ps - r || 1) * (WATER.poolReach + WATER.riffleReach + 0.5);
    return ps;
  }).filter((ps) => ps > 12 && ps < mouthS - 30 && fordS.every((f) => Math.abs(ps - f) >= WATER.poolReach + WATER.fordReach - 2));
  const depth = new Float32Array(pts.length), wide = new Float32Array(pts.length);
  const bump = (d, reach) => (d >= reach ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * d / reach));   // 1 at the centre, 0 at reach
  for (let i = 0; i < pts.length; i++) {
    const si = pts[i].s;
    let D = WATER.creekDepth + 0.05 * Math.sin(si / 13.7) + 0.03 * Math.sin(si / 5.3 + 1.1);   // a run that varies a little
    for (const ps of pools) D += (WATER.poolDepth - D) * bump(Math.abs(si - ps), WATER.poolReach);
    for (const r of WATER.riffles) D += (WATER.riffleDepth - D) * bump(Math.abs(si - r), WATER.riffleReach);
    for (const f of fordS) { const df = Math.abs(si - f), k = df < 5 ? 1 : bump(df - 5, WATER.fordReach - 5); D = Math.min(D, WATER.fordDepth + (D - WATER.fordDepth) * (1 - k)); }   // flat for 5 m each side
    depth[i] = i >= mouth ? WATER.creekDepth : D;
    // a pool spreads the bed a little (the water bulges round the bend); a riffle narrows it over its stones
    const pw = pools.reduce((m, ps) => Math.max(m, bump(Math.abs(si - ps), WATER.poolReach)), 0), rw = WATER.riffles.reduce((m, r) => Math.max(m, bump(Math.abs(si - r), WATER.riffleReach)), 0);
    wide[i] = i >= mouth - 10 ? 0 : WATER.poolWiden * pw - WATER.riffleNarrow * rw;
  }
  // into the delta: ease back to the old depth over the last 20 m so the fan meets the lake as before
  for (let i = 0; i < pts.length; i++) { const k = Math.max(0, Math.min(1, (pts[i].s - (mouthS - 20)) / 20)); depth[i] += (WATER.creekDepth - depth[i]) * k; }
  // the mouth's place and the creek's heading into the lake (the fan and the current seam run out along it)
  const ma = pts[Math.max(0, mouth - 4)], mb = pts[mouth], ml = Math.hypot(mb.x - ma.x, mb.z - ma.z) || 1;
  const mouthAt = { x: mb.x, z: mb.z, dx: (mb.x - ma.x) / ml, dz: (mb.z - ma.z) / ml };
  C = { pts, bed, depth, wide, mouthAt, len: s, box: [x0 - 16, z0 - 16, x1 + 16, z1 + 16], mouthS, pools, fords: fordS };
  return C;
}
export const creekInfo = () => C;

/** Nearest point on the creek: { d (m), s (m along), side (+/-), bed, surface, i } or null if far off. */
export function creekAt(x, z) {
  if (!C || x < C.box[0] || x > C.box[2] || z < C.box[1] || z > C.box[3]) return null;
  const P = C.pts;
  let best = null;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], ux = b.x - a.x, uz = b.z - a.z, L2 = ux * ux + uz * uz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * ux + (z - a.z) * uz) / L2));
    const px = a.x + ux * t, pz = a.z + uz * t, d = Math.hypot(x - px, z - pz);
    if (!best || d < best.d) best = { d, i, t, side: Math.sign(ux * (z - a.z) - uz * (x - a.x)) || 1 };
  }
  if (best.d > 16) return null;
  const i = best.i, t = best.t, line = C.bed[i - 1] + (C.bed[i] - C.bed[i - 1]) * t + WATER.creekDepth, s = P[i - 1].s + (P[i].s - P[i - 1].s) * t;
  const depth = C.depth[i - 1] + (C.depth[i] - C.depth[i - 1]) * t;   // #385 the water line is fixed; the bed sits `depth` under it
  return { d: best.d, s, side: best.side, bed: line - depth, surface: line, depth, i, halfBed: creekHalfBed(s) };
}
/** The bed widens into a fan over the last 26 m before the mouth (the delta). */
export function creekHalfBed(s) {
  if (!C) return WATER.creekBed;
  const k = Math.max(0, Math.min(1, (s - (C.mouthS - 26)) / 26));
  return WATER.creekBed + k * k * 4.2 + (C.wide ? lerpAt(C.wide, s) : 0);
}
// Sand bars splitting the delta: (metres before the mouth, metres to the side, length, width).
const BARS = [[9, 2.3, 4.2, 1.3], [4, -2.9, 3.6, 1.2], [1, 1.2, 2.8, 0.9]];
/** Ground with the creek's channel cut in (only ever lowers it, except the delta's sand bars). */
export function carveCreek(x, z, h) {
  h = mouthFan(x, z, h);
  const c = creekAt(x, z);
  if (!c) return h;
  const hb = c.halfBed, prof = c.d < hb ? 0.12 * (c.d / hb) ** 2 : 0.12 + (c.d - hb) * WATER.creekBank;
  let g = Math.min(h, c.bed + prof);
  // the banks always rise out of the creek: where the valley floor beside it lies under its water line, lift it to just
  // above, sloping up gently, faded out 6-12 m past the water's edge (the delta stays open to the lake)
  const wh = creekWaterHalf(c.s);
  if (c.d > wh && lakeSD(x, z) > 4) {
    const target = c.surface + 0.15 + (c.d - wh) * 0.12, w = Math.max(0, Math.min(1, 1 - (c.d - wh - 6) / 6));
    if (target > g) g += (target - g) * w;
  }
  if (c.s > C.mouthS - 16 && c.s < C.mouthS + 4) for (const [back, side, len, wid] of BARS) {
    const q = ((c.s - (C.mouthS - back)) / len) ** 2 + ((c.d * c.side - side) / wid) ** 2;
    if (q < 1) g = Math.max(g, c.surface + 0.1 - 0.35 * q);
  }
  return g;
}

/** #385 Where (x, z) sits in the mouth's fan: u metres out from the mouth, v across; w the fan's half-width there. */
function fanAt(x, z) {
  if (!C?.mouthAt) return null;
  const m = C.mouthAt, rx = x - m.x, rz = z - m.z, u = rx * m.dx + rz * m.dz, v = -rx * m.dz + rz * m.dx;
  if (u < -2 || u > WATER.fan.reach) return null;
  const w = WATER.fan.half0 + Math.max(0, u) * WATER.fan.spread;
  return Math.abs(v) < w * 1.5 ? { u, v, w } : null;
}
/** #385 The gravel fan: out in the lake in front of the mouth the bed is raised into a shoal that shelves off with distance
 *  and fades at its sides (only ever raised, and always under the water line: no islands, no dry gaps). */
function mouthFan(x, z, h) {
  const f = fanAt(x, z);
  if (!f || lakeSD(x, z) > 0.5) return h;
  const F = WATER.fan, top = WATER.lakeLevel - F.top - F.shelve * Math.max(0, f.u);
  const side = Math.max(0, Math.min(1, (1.5 - Math.abs(f.v) / f.w) / 0.5)), end = Math.max(0, Math.min(1, (F.reach - f.u) / 6));
  const k = side * side * (3 - 2 * side) * end;
  return top > h ? h + (top - h) * k : h;
}

// --- water surfaces --------------------------------------------------------------------------------
const uni = { uTime: { value: 0 } };
export function tickWater(t) { uni.uTime.value = t; }

const col = (k) => new THREE.Color(k);
// Day colours (palette ramps): the lake goes from warm sandy shallows through olive-grey (ex5's still water) to a deep
// blue-green; the light model darkens them toward dusk and night.
const LAKE_COLS = ['#a49a78', '#7f8670', '#5f6f63', '#3e5554', '#28403f', '#1d3639'].map(col);

/** Bake the lake's depth (water line - ground) into a texture over its box, 1 texel per metre. */
function depthTexture(groundAt, cx, cz, half) {
  const n = Math.ceil(half * 2), data = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = cx - half + i + 0.5, z = cz - half + j + 0.5;
    data[j * n + i] = WATER.lakeLevel - groundAt(x, z);
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.FloatType);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return tex;
}

// Shared GLSL: cellular ripple lines (ex5's pale network), posterised.
const CELL = /* glsl */`
vec2 wHash(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
float wCells(vec2 p, float t) {
  vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), o = wHash(i + g); o = 0.5 + 0.45 * sin(t * 0.6 + 6.2831 * o);
    float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return d2 - d1;
}`;

function waterMaterial(kind, extra) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: kind === 'creek' ? 0.7 : 0.42, metalness: 0, transparent: true, opacity: kind === 'creek' ? 0.92 : 1,
    side: kind === 'lake' ? THREE.DoubleSide : THREE.FrontSide });   // #386 the lake: see into the shallows, and its underside is the ceiling when you dive
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni, extra.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\n${extra.vHead ?? ''}`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n${extra.vBody ?? ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\nuniform float uTime;\n${CELL}\n${extra.fHead}`)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `vec4 diffuseColor = vec4( diffuse, opacity );\n${extra.fColor}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${extra.fNormal}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${extra.fEmissive ?? ''}`);
  };
  m.customProgramCacheKey = () => `oro-water-${kind}`;
  return m;
}

/** Bass Lake's surface: a flat sheet at the water line (the shore hides its edge), coloured by depth. */
export function buildLakeMesh(groundAt) {
  let maxR = 0; for (let k = 0; k < 360; k++) maxR = Math.max(maxR, shoreR((k / 360) * Math.PI * 2));
  const half = Math.ceil(maxR + 8), tex = depthTexture(groundAt, LAKE.x, LAKE.z, half);
  const mat = waterMaterial('lake', {
    uniforms: { uDepth: { value: tex }, uBox: { value: new THREE.Vector3(LAKE.x - half, LAKE.z - half, half * 2) }, uCols: { value: LAKE_COLS },
      uFoam: { value: col('#e0dcd0') }, uLine: { value: col('#b8bca8') } },
    fHead: `uniform sampler2D uDepth; uniform vec3 uBox; uniform vec3 uCols[6]; uniform vec3 uFoam; uniform vec3 uLine;
      float lakeDepth(vec2 p) { return texture2D(uDepth, (p - uBox.xy) / uBox.z).r; }`,
    fColor: `
      float dep = lakeDepth(vWPos.xz);
      if (dep < -0.02) discard;                       // above the water line: dry shore (the terrain covers it anyway)
      // 6 posterised depth bands, with a 2-texel Bayer-ish break at each edge (ordered by world texels, 4 per metre)
      vec2 tx = floor(vWPos.xz * 4.0);
      float bay = fract(dot(tx, vec2(0.5, 0.25)) + 0.125 * mod(tx.x, 2.0));
      float band = clamp(floor(pow(max(dep, 0.0) / 3.4, 0.55) * 5.0 + bay * 0.8), 0.0, 5.0);
      vec3 c = uCols[int(band)];
      // ex5's pale ripple network, drifting; stronger in the shallows
      float cells = wCells(floor(vWPos.xz * 4.0) / 4.0 * 0.38 + vec2(uTime * 0.03, uTime * 0.02), uTime);
      float line = step(cells, 0.07) * (dep < 1.6 ? 0.55 : 0.3);
      c = mix(c, uLine, line);
      // the shoreline foam / wet band: a broken white rim where it's only a few cm deep
      float rim = step(dep, 0.09 + 0.05 * sin(vWPos.x * 1.7 + uTime * 1.3) * sin(vWPos.z * 1.3));
      c = mix(c, uFoam, rim * step(0.35, fract(sin(dot(tx, vec2(12.9, 78.2))) * 437.5)));
      diffuseColor.rgb = c;
      diffuseColor.a = mix(0.5, 1.0, smoothstep(0.15, 1.8, dep));   // #386 the shallows show the bed through them`,
    // gentle ripples: two slow wave sets, quantised so the sun glint breaks into small hard sparkles
    fNormal: `
      vec2 rp = floor(vWPos.xz * 4.0) / 4.0;
      float w1 = sin(rp.x * 1.3 + rp.y * 0.7 + uTime * 1.1), w2 = sin(rp.x * -0.6 + rp.y * 1.7 - uTime * 0.8);
      vec3 rn = normalize(vec3(0.07 * w1 + 0.05 * w2, 1.0, 0.05 * w1 - 0.07 * w2));
      normal = normalize((viewMatrix * vec4(rn, 0.0)).xyz);`,
  });
  const geo = new THREE.CircleGeometry(maxR + 4, 96).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(LAKE.x, WATER.lakeLevel, LAKE.z);
  m.name = 'lake'; m.receiveShadow = true;
  return m;
}

/** Bass Creek's surface: a strip along the bed at the water line, flowing downhill, with riffles where it drops. */
export function buildCreekMesh() {
  const P = C.pts, n = P.length, pos = [], uv = [], riff = [], idx = [];
  for (let i = 0; i < n; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / L, dz = (b.z - a.z) / L;
    const surf = C.bed[i] + WATER.creekDepth, hw = creekWaterHalf(P[i].s);
    const drop = (C.bed[Math.max(0, i - 2)] - C.bed[Math.min(n - 1, i + 2)]) / 8;   // grade along the bed
    const sink = 0.08 * Math.max(0, Math.min(1, (P[i].s - (C.mouthS - 8)) / 8));   // #385 dips under the lake's sheet at the mouth: no hard end on the lake
    for (const sd of [-1, 0, 1]) { pos.push(P[i].x - dz * hw * sd, surf + 0.01 - sink, P[i].z + dx * hw * sd); uv.push(P[i].s, sd * hw); riff.push(riffleAt(P[i].s, drop)); }
    if (i < n - 1) { const k = i * 3; idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3, k + 1, k + 2, k + 4, k + 2, k + 5, k + 4); }   // facing up
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('flow', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('riffle', new THREE.Float32BufferAttribute(riff, 1));
  geo.setIndex(idx); geo.computeVertexNormals();
  const mat = waterMaterial('creek', {
    uniforms: { uDeep: { value: col('#2c4a4b') }, uMid: { value: col('#4a6a66') }, uFoam: { value: col('#e0dcd0') }, uShal: { value: col('#7f8670') } },
    vHead: 'attribute float riffle; attribute vec2 flow; varying float vRiff; varying vec2 vFlow;',
    vBody: 'vRiff = riffle; vFlow = flow;',
    fHead: 'uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uFoam; uniform vec3 uShal; varying float vRiff; varying vec2 vFlow;',
    fColor: `
      // flow: streaks carried downstream (along s), faster through the riffles; texel-snapped at 4 texels per metre
      vec2 q = floor(vec2(vFlow.x, vFlow.y) * 4.0) / 4.0;
      float speed = 0.9 + 1.6 * vRiff, s = q.x - uTime * speed;
      float streak = step(0.72, fract(s * 0.45 + 0.37 * sin(q.y * 2.3 + floor(s * 0.45) * 1.7)));
      float edge = abs(vFlow.y) / 2.0;
      vec3 c = mix(uDeep, uShal, step(0.62, edge));
      c = mix(c, uMid, streak * 0.6);
      // riffles: broken white water where the bed drops
      float foam = step(0.9 - 0.12 * vRiff, fract(sin(dot(floor(vec2(s * 1.5, q.y * 2.0)), vec2(12.9, 78.2))) * 437.5)) * step(0.3, vRiff) * step(abs(vFlow.y), 1.1);
      c = mix(c, uFoam, foam * 0.8);
      diffuseColor.rgb = c;`,
    fNormal: `
      float fw = sin((floor(vFlow.x * 4.0) / 4.0 - uTime * 1.4) * 2.1 + vFlow.y * 1.3);
      vec3 fn = normalize(vec3(0.12 * fw, 1.0, 0.08 * fw));
      normal = normalize((viewMatrix * vec4(fn, 0.0)).xyz);`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.name = 'stream'; m.receiveShadow = true;
  return m;
}

/** Half-width of the creek's water strip at s (out to where the bank meets the water line, a little under the bank). */
export function creekWaterHalf(s) { return creekHalfBed(s) + Math.max(0, creekDepthAt(s) - 0.12) / WATER.creekBank + 0.35; }
/** #385 Water depth over the bed's centre at s (m): riffles shallow, pools knee-deep, fords shallow. */
export function creekDepthAt(s) { return C ? lerpAt(C.depth, s) : WATER.creekDepth; }
/** A per-point creek array (depth, wide) read at s metres along. */
function lerpAt(arr, s) {
  const P = C.pts; let lo = 0, hi = P.length - 1;
  if (s <= P[0].s) return arr[0]; if (s >= P[hi].s) return arr[hi];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].s <= s) lo = m; else hi = m; }
  const t = (s - P[lo].s) / ((P[hi].s - P[lo].s) || 1);
  return arr[lo] + (arr[hi] - arr[lo]) * t;
}

/** 0..1: how broken the water is here (the listed riffles, and anywhere the bed drops). */
export function riffleAt(s, drop = 0) {
  const r = WATER.riffles.reduce((m, q) => Math.max(m, Math.exp(-(((s - q) / 3.2) ** 2))), 0);
  return Math.min(1, Math.max(r, (drop - 0.03) * 12));
}

/** River stones along the bed and banks; bigger ones break the water at the riffles. */
export function buildCreekStones(groundAt, rand) {
  const g = new THREE.Group(); g.name = 'creek-stones';
  const greys = [ramp('rock', 2), ramp('rock', 3), ramp('rock', 4), ramp('rock', 5)].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true }));
  const wet = new THREE.MeshStandardMaterial({ color: ramp('rock', 2), roughness: 0.5, flatShading: true });
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const P = C.pts, sets = new Map(), dummy = new THREE.Object3D();
  const put = (mat, x, y, z, sx, sy, sz, rx, ry, rz) => { dummy.position.set(x, y, z); dummy.scale.set(sx, sy, sz); dummy.rotation.set(rx, ry, rz); dummy.updateMatrix(); if (!sets.has(mat)) sets.set(mat, []); sets.get(mat).push(dummy.matrix.clone()); };
  for (let i = 2; i < P.length - 2; i += 1) {
    const a = P[i - 1], b = P[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / L, dz = (b.z - a.z) / L;
    const rf = riffleAt(P[i].s), nStones = 1 + Math.floor(rand() * 3) + Math.round(rf * 4);   // a stony bar at each riffle
    for (let k = 0; k < nStones; k++) {
      const hb = creekHalfBed(P[i].s), off = (rand() * 2 - 1) * (hb + 1.6), x = P[i].x - dz * off, z = P[i].z + dx * off;
      const inBed = Math.abs(off) < hb, r = inBed ? 0.12 + rand() * (0.22 + rf * 0.18) : 0.15 + rand() * 0.35;
      put(inBed ? wet : greys[Math.floor(rand() * greys.length)], x, groundAt(x, z) + r * 0.15, z, r * (1 + rand() * 0.6), r * (0.45 + rand() * 0.3), r * (1 + rand() * 0.4), rand() * 0.4, rand() * 6.3, rand() * 0.4);
    }
  }
  for (const [mat, ms] of sets) {
    const im = new THREE.InstancedMesh(geo, mat, ms.length);
    ms.forEach((m, k) => im.setMatrixAt(k, m));
    im.castShadow = mat !== wet; im.receiveShadow = true;
    g.add(im);
  }
  return g;
}

// --- #385 step 3, the mouth: foam flecks (fixed-size render pixels) running out into the lake and the current seam ---
const foamSets = [];
/** Position on the creek at s metres along (beyond the mouth it carries on straight out into the lake). */
function creekFrame(s) {
  const P = C.pts, n = P.length;
  let i = 1; while (i < n - 1 && P[i].s < s) i++;
  const a = P[i - 1], b = P[i], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / L, dz = (b.z - a.z) / L;
  const t = (s - a.s) / ((b.s - a.s) || 1);
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx, dz };
}
/**
 * Broken white water: flecks churning down through each riffle (thick at the drop, thinning below it) and a fan of them
 * running out of the mouth into the lake, fading to the lake's colour as the current slows. Stateless: each fleck's place
 * is a function of the water clock, so they flow without any per-fleck state. Returns a THREE.Points (call after the
 * creek is set up); tickWater moves them.
 */
export function buildMouthFlecks({ perRiffle = 0, mouth = 260, seam = 90 } = {}) {   // riffles: buildCreekFoam's patches
  const flecks = [];   // { s0, len, v, speed, phase, size, kind }
  let seed = 385; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const r of WATER.riffles) if (r < C.mouthS - 6) for (let k = 0; k < perRiffle; k++) flecks.push({ s0: r - 1.5, len: 4 + rnd() * 5, v: rnd() * 2 - 1, speed: 0.8 + rnd() * 0.8, phase: rnd(), kind: 0 });
  for (let k = 0; k < mouth; k++) flecks.push({ s0: C.mouthS - 10, len: 10 + rnd() * rnd() * 26, v: rnd() * 2 - 1, speed: 0.45 + rnd() * 0.5, phase: rnd(), kind: 1 });
  // the current seam: a pale line either side where the creek's water meets the still lake, drifting out and fading
  for (const side of [-1, 1]) for (let k = 0; k < seam; k++) flecks.push({ s0: 0, len: WATER.fan.reach + 4, v: side, j: (rnd() - 0.5) * 0.7, speed: 0.18 + rnd() * 0.2, phase: rnd(), kind: 2 });
  const pos = new Float32Array(flecks.length * 3), colr = new Float32Array(flecks.length * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colr, 3));
  const mat = new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true, fog: true });   // 3 render px: the look bible's biggest fleck
  const pts = new THREE.Points(geo, mat); pts.name = 'creek-foam'; pts.frustumCulled = false;
  // posterised fade: foam white -> pale ripple line -> the water itself (3 bands, no smooth gradient)
  const bands = { 0: ['#e0dcd0', '#b8bca8', '#7f8670'], 1: ['#e0dcd0', '#b8bca8', '#8a8a78'], 2: ['#b8bca8', '#8a8a78', '#7f8670'] };
  const cols = Object.fromEntries(Object.entries(bands).map(([k, v]) => [k, v.map((h) => new THREE.Color(h))]));
  const place = (t) => {
    flecks.forEach((f, k) => {
      const life = (f.phase + t * f.speed / f.len) % 1, s = f.s0 + life * f.len;
      if (f.kind === 2) {   // seam: along the fan's edge, bowing outward as the current spreads and slows
        const m = C.mouthAt, u = s, w = WATER.fan.half0 + u * WATER.fan.spread * 0.8, v = f.v * w + f.j + Math.sin(u * 0.35 + t * 0.4 + f.v) * 0.5;
        pos[k * 3] = m.x + m.dx * u - m.dz * v; pos[k * 3 + 1] = WATER.lakeLevel + 0.02; pos[k * 3 + 2] = m.z + m.dz * u + m.dx * v;
        const c = cols[2][Math.min(2, Math.floor(life * 3.4))]; colr[k * 3] = c.r; colr[k * 3 + 1] = c.g; colr[k * 3 + 2] = c.b;
        return;
      }
      const fr = creekFrame(Math.min(s, C.len - 0.01)), past = Math.max(0, s - C.len);
      let x = fr.x + fr.dx * past, z = fr.z + fr.dz * past, y, half;
      if (f.kind === 0) {
        half = creekHalfBed(s) + 0.2; y = lerpAt(C.bed, s) + WATER.creekDepth + 0.03 + (life < 0.25 ? 0.12 * Math.abs(Math.sin((t * 9 + k) * 1.7)) * (1 - life * 4) : 0);   // spray at the drop
      } else {
        const out = Math.max(0, s - C.mouthS);
        half = creekHalfBed(Math.min(s, C.mouthS)) * (0.55 + out * 0.07) + 0.4;   // the fan spreads as it slows
        y = (s >= C.mouthS ? WATER.lakeLevel : lerpAt(C.bed, s) + WATER.creekDepth) + 0.025;
      }
      x += -fr.dz * f.v * half; z += fr.dx * f.v * half;
      pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
      const band = Math.min(2, Math.floor(life * (f.kind === 0 ? 2.6 : 3.2) + Math.abs(f.v) * 0.6)), c = cols[f.kind][band];
      colr[k * 3] = c.r; colr[k * 3 + 1] = c.g; colr[k * 3 + 2] = c.b;
    });
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
  };
  place(0);
  // ticks itself whenever it's drawn (the lake's tick only runs while the lake is on screen), once per frame
  let last = -1;
  pts.onBeforeRender = () => { const t = performance.now() / 1000; if (t - last > 0.012) { last = t; place(t); } };
  foamSets.push(place);
  pts.userData.flecks = flecks.length;
  return pts;
}

/** #385 Gravel on the mouth's fan: small pebbles over the delta's bars and the fan's wet margins (pink-grey granite
 *  and pale gravel; under the lake sheet the fan reads through its sandy shallow band instead). */
export function buildMouthGravel(groundAt, rand) {
  const m = C.mouthAt, g = new THREE.Group(); g.name = 'creek-mouth-gravel';
  const mats = ['#8a88a8', '#a09098', '#c8a888', ramp('rock', 4), ramp('rock', 3)].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, flatShading: true }));
  const geo = new THREE.DodecahedronGeometry(1, 0), dummy = new THREE.Object3D(), sets = mats.map(() => []);
  for (let k = 0; k < 1400; k++) {
    const u = -16 + rand() * 24, w = WATER.fan.half0 + Math.max(0, u) * WATER.fan.spread + (u < 0 ? u * 0.12 : 0), v = (rand() * 2 - 1) * (w + 2);
    const x = m.x + m.dx * u - m.dz * v, z = m.z + m.dz * u + m.dx * v, y = groundAt(x, z);
    if (y < WATER.lakeLevel - 0.06 || y > WATER.lakeLevel + 0.5) continue;   // on the bars and the wet margins, not out under the lake
    const r = 0.04 + rand() * rand() * 0.12;
    dummy.position.set(x, y + r * 0.1, z); dummy.scale.set(r * (1 + rand() * 0.5), r * 0.45, r * (1 + rand() * 0.4)); dummy.rotation.set(0, rand() * 6.3, 0); dummy.updateMatrix();
    sets[Math.floor(rand() * mats.length)].push(dummy.matrix.clone());
  }
  sets.forEach((ms, i) => { if (!ms.length) return; const im = new THREE.InstancedMesh(geo, mats[i], ms.length); ms.forEach((mm, k) => im.setMatrixAt(k, mm)); im.receiveShadow = true; g.add(im); });
  g.userData.count = sets.reduce((a, b) => a + b.length, 0);
  return g;
}

// #385 White broken water and foam (a separate layer over the water; the water shader is untouched).
/** A foam patch, 32 x 32 (frame f of 2): blocky clumps of #e0dcd0 / #b8bca8 with ragged holes, alpha-cut. */
export function foamTexture(f = 0) {
  return pixelTexture(`creekFoam${f}`, 32, 32, (g, px, r, w, h) => {
    for (let i = 0; i < 30; i++) {
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h), rw = 1 + Math.floor(r() * 4), rh = 1 + Math.floor(r() * 2);
      for (let y = -rh; y <= rh; y++) for (let x = -rw; x <= rw; x++) if (Math.abs(x) / (rw + 0.5) + Math.abs(y) / (rh + 0.5) < 1) px(cx + x, cy + y, r() < 0.7 ? '#e0dcd0' : '#b8bca8');
    }
  }, { seed: 3850 + f * 7, alpha: true });
}
/** A splash card, 16 x 16: white water standing up off a stone (two frames). */
export function splashTexture(f = 0) {
  return pixelTexture(`creekSplash${f}`, 16, 16, (g, px, r, w, h) => {
    for (let i = 0; i < 22; i++) {
      const x = 2 + Math.floor(r() * 12), top = 4 + Math.floor(r() * 9);
      for (let y = h - 1; y >= top; y--) if (r() < 0.8) px(x + (y < top + 2 && r() < 0.5 ? 1 : 0), y, y < top + 2 ? '#e0dcd0' : r() < 0.5 ? '#b8bca8' : '#e0dcd0');
    }
  }, { seed: 3870 + f * 5, alpha: true });
}

/**
 * Foam patches lying on the water where it breaks (riffles, the bed's steps) and a band where the creek runs into the
 * lake, plus little splash cards standing up off the riffle stones. Two texture frames swap every 0.2 s (flicker) and
 * the patches creep downstream, so the white water reads as moving. Instanced: a few hundred quads in all.
 */
export function buildCreekFoam(rand) {
  const g = new THREE.Group(); g.name = 'creek-foam';
  const P = C.pts, flat = [], cards = [], dummy = new THREE.Object3D();
  const along = (i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [(b.x - a.x) / L, (b.z - a.z) / L]; };
  for (let i = 1; i < P.length - 1; i++) {
    const s = P[i].s, drop = (C.bed[i - 1] - C.bed[i]), rf = riffleAt(s, drop), mouthK = Math.exp(-(((s - C.mouthS) / 3.5) ** 2));
    const k = Math.max(rf, mouthK * 0.9);
    if (k < 0.25) continue;
    const [dx, dz] = along(i), hb = creekHalfBed(s), surf = s >= C.mouthS - 2 ? WATER.lakeLevel : C.bed[i] + WATER.creekDepth;
    for (let n = 0, m = Math.round(k * (mouthK > 0.3 ? 5 : 3)); n < m; n++) {
      const off = (rand() * 2 - 1) * hb * 0.9, x = P[i].x - dz * off + dx * (rand() - 0.5), z = P[i].z + dx * off + dz * (rand() - 0.5);
      flat.push({ x, y: surf + 0.012 + rand() * 0.006, z, ang: Math.atan2(dz, dx), len: 0.5 + rand() * 0.9 * k, wid: 0.25 + rand() * 0.35 });
    }
    if (rf > 0.45 && rand() < 0.6) {   // white water standing up off the stones
      const off = (rand() * 2 - 1) * hb * 0.7, x = P[i].x - dz * off, z = P[i].z + dx * off;
      cards.push({ x, y: surf - 0.03, z, ang: Math.atan2(dz, dx) + Math.PI / 2 + (rand() - 0.5) * 0.6, h: 0.14 + rand() * 0.14 });
    }
  }
  const frames = (make) => [make(0), make(1)];
  const mk = (tex, geo, list, place) => {
    const mat = new THREE.MeshBasicMaterial({ map: tex[0], alphaTest: 0.5, side: THREE.DoubleSide, fog: true, toneMapped: true, color: 0xd8d8d0 });
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((e, k) => { place(e); dummy.updateMatrix(); im.setMatrixAt(k, dummy.matrix); });
    im.count = list.length; im.frustumCulled = false; im.userData.frames = tex;
    g.add(im);
    return im;
  };
  const flatGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const cardGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const foam = mk(frames(foamTexture), flatGeo, flat, (e) => { dummy.position.set(e.x, e.y, e.z); dummy.rotation.set(0, -e.ang, 0); dummy.scale.set(e.len, 1, e.wid); });
  const spl = mk(frames(splashTexture), cardGeo, cards, (e) => { dummy.position.set(e.x, e.y, e.z); dummy.rotation.set(0, -e.ang, 0); dummy.scale.set(e.h * 2.2, e.h, 1); });
  g.userData.count = { foam: flat.length, splash: cards.length };
  let last = -1;
  foam.onBeforeRender = () => {
    const t = performance.now() / 1000, f = Math.floor(t / 0.2) % 2;
    if (f !== last) { last = f; foam.material.map = foam.userData.frames[f]; spl.material.map = spl.userData.frames[1 - f]; }
    foam.userData.frames.forEach((tx) => { tx.offset.x = (t * 0.25) % 1; });   // creeping downstream along each patch
  };
  return g;
}
