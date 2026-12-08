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
  // #385 A pool-riffle creek: it meanders (amp m either side of its line, one bend every wave/2 m); knee-deep pools sit
  // at the bends, shallow riffles over stones at the crossings between them (setupCreek replaces `riffles` with those),
  // and a last riffle where it spills into the lake over a gravel fan.
  meander: { amp: 3.4, wave: 64 },
  poolDepth: 0.56, riffleDepth: 0.09, runDepth: 0.3,
  fan: { len: 18, half0: 3.2, spread: 0.5 },   // the mouth's gravel fan out into the lake (m)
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
export function setupCreek(poly, groundAt, { avoid = () => false } = {}) {
  const raw = [];
  let s = 0;
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1], b = poly[i], L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(L / 2));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) { const t = k / n; raw.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, s: s + L * t }); }
    s += L;
  }
  // #385 The meander: each point pushed sideways (normals smoothed over +-8 m so the line's corners stay round), fading in
  // over the first 20 m and out before the delta, so the mouth keeps its straight fan.
  let mouth0 = raw.findIndex((p) => lakeSD(p.x, p.z) < 0); if (mouth0 < 0) mouth0 = raw.length - 1;
  const M = WATER.meander, end = raw[mouth0].s - 34, sm = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const wig = (q) => Math.sin((q / M.wave) * Math.PI * 2) * M.amp * sm(0, 20, q) * (1 - sm(end - 30, end, q));
  const pts = raw.map((p, i) => {
    const a = raw[Math.max(0, i - 4)], b = raw[Math.min(raw.length - 1, i + 4)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, o = wig(p.s);
    return { x: p.x - ((b.z - a.z) / L) * o, z: p.z + ((b.x - a.x) / L) * o, s0: p.s };
  });
  s = 0; pts.forEach((p, i) => { if (i) s += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z); p.s = s; });
  // The mouth: where the creek reaches the shoreline; the lake reaches 10 m up it (a cove for the delta).
  let mouth = pts.findIndex((p) => lakeSD(p.x, p.z) < 0);
  if (mouth < 0) mouth = pts.length - 1;
  const mp = pts[mouth], tm = Math.atan2(mp.z - LAKE.z, mp.x - LAKE.x);
  cove = (t) => 7 * Math.exp(-((angDiff(t, tm) / 0.09) ** 2));
  // Riffles at the meander's crossings (where it runs straight between bends), pools at the bends; a last riffle at the
  // head of the delta. A bend beside the trail or a game path keeps run depth (no deep pool at a crossing).
  const sAt = (q0) => { const j = pts.findIndex((p) => p.s0 >= q0); return pts[j < 0 ? pts.length - 1 : j]; };
  const riff = [], pools = [];
  for (let q = M.wave / 2; q < end - 6; q += M.wave / 2) riff.push(sAt(q).s);
  riff.push(pts[mouth].s - 27);
  for (let q = M.wave / 4; q < end - 10; q += M.wave / 2) { const p = sAt(q); if (!avoid(p.x, p.z)) pools.push({ s: p.s, side: Math.sign(Math.sin((q / M.wave) * Math.PI * 2)), k: 0.9 + 0.1 * Math.sin(q * 1.7) }); }
  WATER.riffles.length = 0; WATER.riffles.push(...riff);
  // The water line: built from the mouth upstream, it meets the lake's, then climbs a gentle grade plus a step at each
  // riffle; never higher than minCut below the ground, and only ever downhill.
  const surf = new Float32Array(pts.length), floor = WATER.lakeLevel - WATER.creekDepth;
  for (let i = 0; i < pts.length; i++) {
    const up = Math.max(0, pts[mouth].s - pts[i].s);
    const steps = riff.reduce((h, r) => h + WATER.riffleDrop * Math.max(0, Math.min(1, (r - pts[i].s) / 3 + 1)), 0);
    // the lowest ground across the channel (so the water line always sits below both banks)
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L;
    let g = Infinity;
    for (const o of [0, -2.5, 2.5, -5, 5]) { const x = pts[i].x + nx * o, z = pts[i].z + nz * o, sd = lakeSD(x, z); g = Math.min(g, sd < 0 ? lakeBed(sd) : groundAt(x, z)); }
    if (lakeSD(pts[i].x, pts[i].z) < 0) g = Math.min(g, lakeBed(lakeSD(pts[i].x, pts[i].z)));
    surf[i] = Math.min(floor + WATER.creekGrade * up + steps, g - WATER.minCut) + WATER.creekDepth;
  }
  for (let i = 1; i < pts.length; i++) surf[i] = Math.min(surf[i], surf[i - 1] - 0.0005);   // downhill all the way
  for (let i = 0; i < pts.length; i++) surf[i] = Math.max(surf[i], i >= mouth ? -99 : WATER.lakeLevel);   // never below the lake upstream of the mouth
  // Depth over the bed: run depth, knee-deep in the pools (deepest toward the outside of the bend), shallow at riffles.
  const depth = new Float32Array(pts.length), poolK = new Float32Array(pts.length), poolSide = new Float32Array(pts.length), riffK = new Float32Array(pts.length);
  for (let i = 0; i < pts.length; i++) {
    const q = pts[i].s;
    let pk = 0, side = 0; for (const p of pools) { const k = p.k * Math.exp(-(((q - p.s) / 7) ** 2)); if (k > pk) { pk = k; side = p.side; } }
    const rk = riff.reduce((m, r) => Math.max(m, Math.exp(-(((q - r) / 3.5) ** 2))), 0);
    poolK[i] = pk; poolSide[i] = side; riffK[i] = rk;
    depth[i] = WATER.runDepth + (WATER.poolDepth - WATER.runDepth) * pk - (WATER.runDepth - WATER.riffleDepth) * rk;
  }
  const bed = surf.map((v, i) => v - depth[i]);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  const mouthS = pts[mouth].s;
  // the outflow's direction into the lake (for the gravel fan and the current seam)
  const ma = pts[Math.max(0, mouth - 6)], dl = Math.hypot(mp.x - ma.x, mp.z - ma.z) || 1;
  C = { pts, bed, surf, depth, poolK, poolSide, riffK, pools, len: s, box: [x0 - 16, z0 - 16, x1 + 16, z1 + 16], mouthS, mouth: { x: mp.x, z: mp.z, dx: (mp.x - ma.x) / dl, dz: (mp.z - ma.z) / dl } };
  return C;
}
export const creekInfo = () => C;
/** #385 A per-point creek value at s metres along it (linear between points). */
function alongS(arr, s) {
  const P = C.pts; let lo = 0, hi = P.length - 1;
  if (s <= P[0].s) return arr[0]; if (s >= P[hi].s) return arr[hi];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].s <= s) lo = m; else hi = m; }
  const t = (s - P[lo].s) / ((P[hi].s - P[lo].s) || 1);
  return arr[lo] + (arr[hi] - arr[lo]) * t;
}
/** #385 Water depth over the creek's bed at s (pools ~0.56 m, runs 0.3, riffles ~0.1). */
export const creekDepthAt = (s) => (C ? alongS(C.depth, s) : WATER.creekDepth);
/** #385 Metres to the creek's (meandering) line, or Infinity more than 16 m off. */
export function creekDist(x, z) { const c = creekAt(x, z); return c ? c.d : Infinity; }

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
  const i = best.i, t = best.t, bed = C.bed[i - 1] + (C.bed[i] - C.bed[i - 1]) * t, s = P[i - 1].s + (P[i].s - P[i - 1].s) * t;
  const surface = C.surf[i - 1] + (C.surf[i] - C.surf[i - 1]) * t;
  return { d: best.d, s, side: best.side, bed, surface, i, halfBed: creekHalfBed(s) };
}
/** The bed widens into a fan over the last 26 m before the mouth (the delta). */
export function creekHalfBed(s) {
  if (!C) return WATER.creekBed;
  const k = Math.max(0, Math.min(1, (s - (C.mouthS - 26)) / 26));
  return WATER.creekBed * (1 + 0.3 * alongS(C.poolK, s) - 0.1 * alongS(C.riffK, s)) + k * k * 4.2;   // #385 pools a little wider
}
// Sand bars splitting the delta: (metres before the mouth, metres to the side, length, width).
const BARS = [[9, 2.3, 4.2, 1.3], [4, -2.9, 3.6, 1.2], [1, 1.2, 2.8, 0.9]];
/** Ground with the creek's channel cut in (only ever lowers it, except the delta's sand bars). */
export function carveCreek(x, z, h) {
  const c = creekAt(x, z);
  if (!c) return h;
  const hb = c.halfBed, ps = alongS(C.poolSide, c.s) * alongS(C.poolK, c.s);
  // #385 in a pool the deepest line swings toward the outside of the bend (a cut bank there, a gravel slope inside)
  const dd = Math.abs(c.d * c.side + ps * hb * 0.35) / (1 + Math.abs(ps) * 0.2);
  const prof = c.d < hb ? 0.12 * (dd / hb) ** 2 : 0.12 + (c.d - hb) * WATER.creekBank;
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

/**
 * #385 The mouth's gravel fan: the lake bed lifted into a shallow lobe that widens out from the creek's mouth, the
 * creek's gravel spread over it, deepening to the lake's own bed by its tip. Only ever raises the lake bed.
 */
export function fanLift(x, z, h) {
  if (!C || h >= WATER.lakeLevel - 0.04) return h;
  const m = C.mouth, F = WATER.fan, ox = x - m.x, oz = z - m.z, al = ox * m.dx + oz * m.dz;
  if (al < -6 || al > F.len) return h;
  const ac = Math.abs(-ox * m.dz + oz * m.dx), w = F.half0 + Math.max(0, al) * F.spread;
  if (ac > w * 1.5) return h;
  const top = WATER.lakeLevel - 0.07 - Math.max(0, al) * 0.03 - 0.04 * Math.sin(ac * 2.1 + al * 0.9);   // rippled gravel
  const k = Math.min(1, Math.max(0, (w * 1.5 - ac) / (w * 0.6))) * Math.min(1, Math.max(0, (F.len - al) / 6));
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
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: kind === 'creek' ? 0.7 : 0.42, metalness: 0, transparent: kind === 'creek', opacity: kind === 'creek' ? 0.92 : 1 });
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
      uFoam: { value: col('#e0dcd0') }, uLine: { value: col('#b8bca8') },
      uMouth: { value: new THREE.Vector4(C ? C.mouth.x : 0, C ? C.mouth.z : 0, C ? C.mouth.dx : 1, C ? C.mouth.dz : 0) }, uPlume: { value: col('#8a8a6c') } },
    fHead: `uniform sampler2D uDepth; uniform vec3 uBox; uniform vec3 uCols[6]; uniform vec3 uFoam; uniform vec3 uLine; uniform vec4 uMouth; uniform vec3 uPlume;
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
      // #385 Bass Creek's outflow: a plume of silty, moving water fanning out from the mouth, edged by a broken pale
      // current seam where it meets the still lake, flecks drifting out along it, white churn at the lip. It fades out
      // in 3 posterised steps over ~34 m.
      vec2 mo = floor(vWPos.xz * 4.0) / 4.0 - uMouth.xy;
      float al = dot(mo, uMouth.zw), ac = dot(mo, vec2(-uMouth.w, uMouth.z));
      float fade = floor(clamp(1.0 - al / 34.0, 0.0, 1.0) * 3.0 + 0.999) / 3.0 * step(-4.0, al);
      float pw = 2.4 + max(al, 0.0) * 0.3 + 0.45 * sin(al * 0.35 - uTime * 0.6) * min(1.0, max(al, 0.0) / 6.0);
      float inPlume = step(abs(ac), pw) * fade;
      c = mix(c, uPlume, inPlume * 0.45 * step(0.2, dep));
      float drift = al - uTime * 0.8;
      float seam = step(abs(abs(ac) - pw), 0.26) * step(0.4, fract(sin(floor(drift * 2.0) * 12.9 + sign(ac) * 7.3) * 437.5)) * fade;
      float fleck = inPlume * step(0.94, fract(sin(dot(floor(vec2(drift, ac) * 2.0), vec2(12.9, 78.2))) * 437.5));
      float churn = step(al, 3.5) * step(abs(ac), pw) * step(-4.0, al) * step(0.55, fract(sin(dot(floor(vec2(al * 2.0 - uTime * 3.0, ac * 2.0)), vec2(39.3, 11.7))) * 437.5));
      c = mix(c, uLine, max(seam, fleck) * 0.8);
      c = mix(c, uFoam, churn * 0.85);
      diffuseColor.rgb = c;`,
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
export function buildCreekMesh(groundAt = null) {
  // #385 five vertices across (was three), each carrying the water's depth there, so pools read dark and riffles pale
  const P = C.pts, n = P.length, pos = [], uv = [], riff = [], dep = [], idx = [], ACROSS = [-1, -0.5, 0, 0.5, 1], W = ACROSS.length;
  for (let i = 0; i < n; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / L, dz = (b.z - a.z) / L;
    const surf = C.surf[i], hw = creekWaterHalf(P[i].s);
    const drop = (C.surf[Math.max(0, i - 2)] - C.surf[Math.min(n - 1, i + 2)]) / 8;   // the water line's fall
    for (const sd of ACROSS) {
      const x = P[i].x - dz * hw * sd, z = P[i].z + dx * hw * sd;
      pos.push(x, surf + 0.01, z); uv.push(P[i].s, sd * hw); riff.push(riffleAt(P[i].s, drop));
      dep.push(groundAt ? Math.max(0, surf - groundAt(x, z)) : C.depth[i] * (1 - sd * sd));
    }
    if (i < n - 1) for (let j = 0; j < W - 1; j++) { const k = i * W + j; idx.push(k, k + 1, k + W, k + 1, k + W + 1, k + W); }   // facing up
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('flow', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('riffle', new THREE.Float32BufferAttribute(riff, 1));
  geo.setAttribute('wdepth', new THREE.Float32BufferAttribute(dep, 1));
  geo.setIndex(idx); geo.computeVertexNormals();
  const mat = waterMaterial('creek', {
    uniforms: { uDeep: { value: col('#2c4a4b') }, uMid: { value: col('#4a6a66') }, uFoam: { value: col('#e0dcd0') }, uShal: { value: col('#7f8670') },
      uPool: { value: col('#1d3639') }, uGravel: { value: col('#8e8a6c') } },
    vHead: 'attribute float riffle; attribute vec2 flow; attribute float wdepth; varying float vRiff; varying vec2 vFlow; varying float vDep;',
    vBody: 'vRiff = riffle; vFlow = flow; vDep = wdepth;',
    fHead: 'uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uFoam; uniform vec3 uShal; uniform vec3 uPool; uniform vec3 uGravel; varying float vRiff; varying vec2 vFlow; varying float vDep;',
    fColor: `
      // flow: streaks carried downstream (along s), faster through the riffles and slow in the pools; 4 texels per metre
      vec2 q = floor(vec2(vFlow.x, vFlow.y) * 4.0) / 4.0;
      float speed = (0.9 + 1.6 * vRiff) * clamp(0.3 / max(vDep, 0.12), 0.5, 1.4), s = q.x - uTime * speed;
      float streak = step(0.72, fract(s * 0.45 + 0.37 * sin(q.y * 2.3 + floor(s * 0.45) * 1.7)));
      // #385 depth in 4 posterised bands (gravel showing through the riffles' film, olive shallows, the run, the dark
      // pools), with a world-texel ordered break at each band edge, as the lake does
      float bay = fract(dot(q * 4.0, vec2(0.5, 0.25)) + 0.125 * mod(q.x * 4.0, 2.0));
      float d = vDep + (bay - 0.5) * 0.05;
      vec3 c = d < 0.12 && vRiff > 0.35 ? uGravel : d < 0.16 ? uShal : d < 0.4 ? uDeep : uPool;   // gravel shows only on the riffles
      c = mix(c, uMid, streak * (d < 0.4 ? 0.6 : 0.3));
      // riffles: broken white water where the bed shoals and the line drops: flecks, plus standing-wave bars across the
      // creek (a pixel-wide line every ~0.75 m, broken, marching downstream); the spill into the lake churns hardest
      float r = vRiff;
      float foam = step(0.9 - 0.32 * r, fract(sin(dot(floor(vec2(s * 1.5, q.y * 2.0)), vec2(12.9, 78.2))) * 437.5)) * step(0.25, r);
      float bars = step(0.8, fract((q.x - uTime * 0.35) * 1.33)) * step(0.45, fract(sin(floor(q.y * 2.0) * 17.1 + floor((q.x - uTime * 0.35) * 1.33) * 3.7) * 91.3)) * step(0.55, r);
      c = mix(c, uFoam, max(foam * 0.85, bars * 0.75) * step(abs(vFlow.y), 1.6));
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

/** 0..1: how broken the water is here (the listed riffles, and anywhere the bed drops). */
export function riffleAt(s, drop = 0) {
  const r = WATER.riffles.reduce((m, q) => Math.max(m, Math.exp(-(((s - q) / 3.2) ** 2))), 0);
  const lip = C ? Math.exp(-(((s - C.mouthS + 1) / 3) ** 2)) : 0;   // #385 white water where it spills into the lake
  return Math.min(1, Math.max(r, lip, (drop - 0.03) * 12));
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
    // a stony bar at each riffle, the cobbles breaking the surface (#385: more of them, bigger); the pools stay clear
    const rf = riffleAt(P[i].s), pool = C.poolK[i], hb = creekHalfBed(P[i].s), nStones = 1 + Math.floor(rand() * 3) + Math.round(rf * 4), nBar = Math.round(rf * 6 * Math.min(1, 2.2 / hb));
    for (let k = 0; k < nStones + nBar; k++) {
      const off = (rand() * 2 - 1) * (k < nStones ? hb + 1.6 : hb * 0.9), x = P[i].x - dz * off, z = P[i].z + dx * off;
      const inBed = Math.abs(off) < hb;
      if (inBed && pool > 0.4 && rand() < 0.8) continue;
      const r = inBed ? 0.12 + rand() * (0.22 + rf * 0.24) : 0.15 + rand() * 0.35;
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
