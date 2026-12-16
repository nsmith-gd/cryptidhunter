import * as THREE from 'three';
import { terrainTextures, terrainFeatureTextures, TERRAIN_TEX } from './oroTerrainTex.js';

// #362 The Oro-Medonte ground material: a splat of the six ground textures (oroTerrainTex.js), driven by per-vertex
// weights that the map's colour rules set (oroMedonte.js decides each vertex: litter, sod, granite, mud, sand, tread).
//   aSplatA  (litter, sod, granite)   aSplatB  (mud, sand, tread)   one-hot per vertex, interpolated across each cell;
//            #401 a vertex on a moderate slope carries a fractional granite weight (setSplatMix / rockShare)
//   color    a tint: the old vertex colour over its material's reference colour (keeps the strata bands, the moss
//            speckle, the litter's soil and moss spots), so the texture carries the look and the rules still show
//   aTrail   (#362 step 3) metres from the trail's edge: negative on the tread. Drives the edging and the verges.
// Where materials meet, the fragment picks one texture per world texel against a 4x4 Bayer threshold, so a boundary is
// a crisp, dithered pixel edge one cell wide, never a smooth blend. Low-frequency macro variation breaks the tiling:
// a brightness swell in three posterised steps, and the tile swapped for a turned, shifted copy in 20 m patches.
// Textures are world-projected at 32 texels a metre (a 64 px tile is 2 m); granite on steep faces is projected
// from the side, so ledge faces aren't stretched.

export const SPLAT = { litter: 0, sod: 1, granite: 2, mud: 3, sand: 4, tread: 5 };

/** Set vertex i's weights for material k on the two splat arrays (Float32Array(n * 3) each). */
export function setSplat(a, b, i, k) {
  a[i * 3] = k === 0 ? 1 : 0; a[i * 3 + 1] = k === 1 ? 1 : 0; a[i * 3 + 2] = k === 2 ? 1 : 0;
  b[i * 3] = k === 3 ? 1 : 0; b[i * 3 + 1] = k === 4 ? 1 : 0; b[i * 3 + 2] = k === 5 ? 1 : 0;
}

/** #401 A two-material blend at vertex i: k0 with weight 1 - w, k1 with weight w (continuous, not one-hot). */
export function setSplatMix(a, b, i, k0, k1, w) {
  setSplat(a, b, i, k0);
  const arr = (k) => (k < 3 ? a : b), j = (k) => i * 3 + (k % 3);
  arr(k0)[j(k0)] = 1 - w; arr(k1)[j(k1)] += w;
}

/** #401 How much bare rock shows at a slope (rise per metre): none below 0.35, a soft band of thin soil breaking into
 *  rock to 0.6 (half rock), and full rock only on real faces (0.9+). */
export function rockShare(slope) {
  const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  return 0.5 * ss(0.35, 0.6, slope) + 0.5 * ss(0.6, 0.9, slope);
}

export function oroTerrainMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true });
  m.name = 'oro-terrain-splat';
  m.onBeforeCompile = (sh) => {
    const tex = terrainTextures();   // painted on first compile (needs a canvas; the map also builds headless in tests)
    m.userData.textures = tex;
    tex.forEach((t, i) => { sh.uniforms[`uT${i}`] = { value: t }; });
    terrainFeatureTextures().forEach((t, i) => { sh.uniforms[`uF${i}`] = { value: t }; });   // #384 needles, moss, roots
    sh.uniforms.uTile = { value: 1 / TERRAIN_TEX.metres };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 aSplatA; attribute vec3 aSplatB; attribute float aTrail; attribute vec2 aTrailDir; attribute vec3 aFeat; attribute float aBank; attribute float aLitter;
varying float vBank; varying vec3 vSplatA; varying vec3 vSplatB; varying vec3 vTerrW; varying float vTrail; varying vec2 vTrailDir; varying vec3 vFeat; varying float vLitter;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vSplatA = aSplatA; vSplatB = aSplatB; vTrail = aTrail; vTrailDir = aTrailDir; vFeat = aFeat; vBank = aBank; vLitter = aLitter; vTerrW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uT0; uniform sampler2D uT1; uniform sampler2D uT2; uniform sampler2D uT3; uniform sampler2D uT4; uniform sampler2D uT5;
uniform sampler2D uF0; uniform sampler2D uF1; uniform sampler2D uF2; uniform sampler2D uF3;
uniform float uTile;
varying vec3 vSplatA; varying vec3 vSplatB; varying vec3 vTerrW; varying float vTrail; varying vec2 vTrailDir; varying vec3 vFeat; varying float vBank; varying float vLitter;
float terrBayer(vec2 p) {   // 4x4 ordered threshold, 0..1
  const float B[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
  ivec2 q = ivec2(mod(floor(p), 4.0));
  return (B[q.x + q.y * 4] + 0.5) / 16.0;
}
float terrHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float terrNoise(vec2 p) {   // smooth value noise
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(terrHash(i), terrHash(i + vec2(1, 0)), f.x), mix(terrHash(i + vec2(0, 1)), terrHash(i + vec2(1, 1)), f.x), f.y);
}`)
      .replace('#include <color_fragment>', `
{
  vec2 texel = vTerrW.xz * 32.0;                          // the world texel grid (32 a metre)
  float th = terrBayer(texel);
  // macro: 20 m patches use the tile turned a quarter and shifted, so the 2 m repeat doesn't line up across the woods
  float swap = terrNoise(vTerrW.xz / 20.0 + 7.3);
  vec2 uv = vTerrW.xz * uTile;
  if (swap > 0.5 + (th - 0.5) * 0.08) uv = vec2(-uv.y, uv.x) + vec2(0.37, 0.61);
  vec3 nW = normalize(cross(dFdx(vTerrW), dFdy(vTerrW)));
  vec2 uvG = abs(nW.y) < 0.6 ? (abs(nW.x) > abs(nW.z) ? vTerrW.zy : vTerrW.xy) * uTile : uv;   // ledge faces from the side
  float w[6]; w[0] = vSplatA.x; w[1] = vSplatA.y; w[2] = vSplatA.z; w[3] = vSplatB.x; w[4] = vSplatB.y; w[5] = vSplatB.z;
  // one material per texel: the first whose running weight passes the dither threshold
  float sum = w[0] + w[1] + w[2] + w[3] + w[4] + w[5], t = th * max(sum, 1e-4), run = 0.0; int k = 5;
  for (int i = 0; i < 6; i++) { run += w[i]; if (run > t) { k = i; break; } }
  // #401 thin soil over rock on moderate slopes: a partial granite weight picks rock in noise-shaped patches with a
  // ragged dithered edge (not an all-over Bayer mesh of single texels)
  float gShare = w[2] / max(sum, 1e-4);
  if (gShare > 0.0 && gShare < 0.999 && w[0] + w[1] > 0.0) {
    float pn = terrNoise(vTerrW.xz / 1.8 + 5.0) * 0.7 + terrNoise(vTerrW.xz / 0.6 + 9.0) * 0.3 + (th - 0.5) * 0.12;
    k = pn < gShare ? 2 : (w[0] >= w[1] ? 0 : 1);
  }
  bool thinRock = gShare < 0.999;   // #401 rock through thin soil: the crack-free stone (cracks only on real faces)
  vec3 s = k == 0 ? texture2D(uT0, uv).rgb : k == 1 ? texture2D(uT1, uv).rgb : k == 2 ? (thinRock ? texture2D(uF3, uvG).rgb : texture2D(uT2, uvG).rgb)
    : k == 3 ? texture2D(uT3, uv).rgb : k == 4 ? texture2D(uT4, uv).rgb : texture2D(uT5, uv).rgb;
  // #384 large features over the woods floor and the meadow, 3-10 m across, each edge a dithered ragged pixel line:
  // needle carpets under the conifers, root mats round the big trees, moss mats, damp hollows, and rock breaking
  // through on the slopes. Feature weights come from the map (vFeat); noise shapes the patches so none is a circle.
  if (k <= 1) {
    vec2 P = vTerrW.xz;
    float rag = (terrNoise(P / 1.7 + 31.0) - 0.5) * 0.5 + (th - 0.5) * 0.25;
    float slopeT = 1.0 - nW.y;                                          // 0 flat; 0.03 ~ a 1:4 slope
    if (k == 0 && vFeat.z + rag > 0.45) s = mix(texture2D(uT3, uv).rgb, texture2D(uT0, uv).rgb, 0.35) * 0.9;   // a damp hollow: dark wet litter
    if (k == 0 && terrNoise(P / 8.0 + 61.0) * 0.8 + terrNoise(P / 2.5) * 0.3 + rag * 0.4 > 0.64) s = texture2D(uF1, uv).rgb * vec3(0.78, 0.74, 0.8);   // a moss mat
    // #437 a hardwood's own leaf fall round its foot: on sod, leaves over the grass; on the woods floor, fresher and
    // warmer leaves than the old litter (the tile turned, so the ring doesn't repeat the floor's pattern)
    float lit = vLitter + rag * 0.8 + (terrNoise(P / 0.8 + 3.0) - 0.5) * 0.25;
    if (lit > 0.5) s = k == 1 ? texture2D(uT0, uv).rgb * vec3(1.02, 0.97, 0.92) : texture2D(uT0, vec2(uv.y, -uv.x) + 0.29).rgb * (lit > 0.85 ? vec3(1.1, 0.93, 0.82) : vec3(1.04, 0.95, 0.88));
    if (vFeat.x + rag > 0.45) s = texture2D(uF0, uv).rgb;              // the needle carpet under a pine or hemlock
    if (k == 0 && vFeat.y + rag > 0.5) s = texture2D(uF2, uv).rgb;     // the root mat round a big trunk
    if (vBank + rag * 0.4 < 0.5 && slopeT > 0.055 && terrNoise(P / 5.5 + 77.0) + rag * 0.5 + slopeT * 4.0 > 0.85) s = texture2D(uF3, uvG).rgb;   // rock poking through (#401 from slope 0.35, where the rock band starts)
    // #400 the creek banks: sod with moss mats, no rock through it
    else if (vBank + rag * 0.4 > 0.5 && terrNoise(P / 4.0 + 13.0) * 0.8 + terrNoise(P / 1.6) * 0.3 + rag * 0.4 > 0.55) s = texture2D(uF1, uv).rgb * vec3(0.8, 0.78, 0.78);
  }
  // #383 the trail as a worn line, not a laid path. vTrail is metres outside the tread's edge (#379: the trail wanders
  // and its width varies). The edge itself is ragged; it is trampled out into the litter or grass over 0.3-1.2 m of
  // dithered texels; leaves drift over the tread in the woods; roots cross it now and then. (#401 the side braids are gone.)
  // No edging stones.
  if (vTrail < 2.5 && w[0] + w[1] > 0.5 * sum) {
    vec2 P = vTerrW.xz;
    bool woods = w[0] >= w[1];
    vec3 off = woods ? texture2D(uT0, uv).rgb : texture2D(uT1, uv).rgb;
    vec3 tread = texture2D(uT5, uv).rgb * 1.2;                           // #424 packed earth, a step paler than the litter
    vec2 D = normalize(vTrailDir + vec2(1e-4, 0.0)), N = vec2(-D.y, D.x);
    float along = dot(P, D), across = dot(P, N);
    // a ragged edge (#437 broken at two scales), and tongues of litter or trampled grass reaching in onto the tread,
    // drawn out along the trail the way feet leave them
    float e = vTrail + (terrNoise(P / 1.9 + 2.0) - 0.5) * 0.45 + (terrNoise(P / 0.45 + 8.0) - 0.5) * 0.2;
    float tongue = terrNoise(vec2(along / 1.3, across / 0.3) + 21.0) * 0.75 + terrNoise(P / 0.7 + 4.0) * 0.25;
    if (tongue > 0.55 && e > -0.7) e += (tongue - 0.55) * 2.6;   // up to ~0.6 m in, the middle of the tread stays bare
    float fade = 0.5 + 0.9 * terrNoise(P / 2.7 + 5.0);                  // trampled out unevenly (#424 wider: litter thins off the edge)
    float wear = e < 0.0 ? 1.0 : e < fade ? pow(1.0 - e / fade, 1.6) * 0.75 : 0.0;
    // #401 no side braids: a wobbly worn band 0.5-1 m off the trail read as a squiggle across open ground
    vec3 g = th < wear ? tread : off * (wear > 0.0 ? 0.88 : 1.0);       // trampled litter a shade darker
    if (woods && th < wear) {                                            // leaves drifting over the tread
      float drift = terrNoise(P * 1.3 + 9.0) * 0.7 + clamp(1.0 + e / 0.6, 0.0, 1.0) * 0.35;
      if (drift > 0.78 + th * 0.2) g = off;                              // #424 fewer: the tread stays readable
    }
    // roots across the tread (woods only): every 2.5 m along the trail a cell may hold one, slanted and wiggling
    float cell = floor(along / 2.5), h = terrHash(vec2(cell, 17.0));
    // #401 fewer and dark (the lit orange core read as long scratch lines across open ground); #437 they run on out of
    // the tread into the litter, so a root crosses the trail from the trees instead of stopping at the edge
    if (woods && h > 0.62 && e < 0.35 + fract(h * 11.0) * 0.5) {      // #424 more of them (was 0.78)
      float a0 = cell * 2.5 + 0.5 + fract(h * 7.3) * 1.5 + sin(across * 2.3 + h * 20.0) * 0.12 + sin(across * 7.0) * 0.03;
      float r = abs(along - a0), thick = 0.045 + 0.03 * fract(h * 5.7);
      if (r < thick + 0.032) g = r < thick * 0.45 ? vec3(0.26, 0.17, 0.10) : r < thick ? vec3(0.18, 0.11, 0.07) : vec3(0.09, 0.06, 0.08);
    }
    // #424 stones worn out of the tread: one cell in three along the trail, a grey knob 0.12-0.24 m with a dark rim and a
    // lit top edge, set off the centre line
    float c2 = floor(along / 1.7), h2 = terrHash(vec2(c2, 41.0));
    if (h2 > 0.62 && e < -0.15) {
      // along the trail one per cell; across, the shader can't see the centre line, so one per 1 m strip (rad < 0.5 keeps
      // each whole) and the tread mask (e) keeps them on the tread
      vec2 q = vec2(along - (c2 * 1.7 + 0.35 + fract(h2 * 9.1) * 1.0), fract(across + fract(h2 * 5.3)) - 0.5);
      float rad = 0.12 + fract(h2 * 3.7) * 0.12, dd = length(q * vec2(1.0, 1.3));
      if (dd < rad) g = dd > rad - 0.035 ? vec3(0.16, 0.14, 0.13) : (q.y > rad * 0.35 ? vec3(0.62, 0.6, 0.56) : vec3(0.44, 0.42, 0.40));
    }
    // #437 stones half sunk along the edge itself: every 2.3 m a cell may hold one, breaking the line of the edge
    float c3 = floor(along / 2.3), h3 = terrHash(vec2(c3, 59.0));
    if (h3 > 0.6 && e > -0.2 && e < 0.3) {
      vec2 q = vec2(along - (c3 * 2.3 + 0.4 + fract(h3 * 6.1) * 1.4), fract(across * 0.8 + fract(h3 * 4.7)) - 0.5);
      float rad = 0.1 + fract(h3 * 2.9) * 0.1, dd = length(q * vec2(0.8, 1.4));
      if (dd < rad) g = dd > rad - 0.03 ? vec3(0.15, 0.13, 0.12) : (q.y > rad * 0.3 ? vec3(0.58, 0.56, 0.52) : vec3(0.4, 0.38, 0.37));
    }
    s = g;
  }
  // macro brightness: three posterised steps (0.88, 1.0, 1.1), dithered at the step edges
  float mac = terrNoise(vTerrW.xz / 37.0) * 0.6 + terrNoise(vTerrW.xz / 11.0) * 0.4;
  float st = floor(clamp(mac * 3.0 + (th - 0.5) * 0.35, 0.0, 2.999));
  float macro = st < 0.5 ? 0.88 : st < 1.5 ? 1.0 : 1.1;
  diffuseColor.rgb *= s * clamp(vColor, vec3(0.6), vec3(1.5)) * macro;
}`);
  };
  return m;
}
