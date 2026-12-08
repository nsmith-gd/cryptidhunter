import * as THREE from 'three';
import { terrainTextures, TERRAIN_TEX } from './oroTerrainTex.js';

// #362 The Oro-Medonte ground material: a splat of the six ground textures (oroTerrainTex.js), driven by per-vertex
// weights that the map's colour rules set (oroMedonte.js decides each vertex: litter, sod, granite, mud, sand, tread).
//   aSplatA  (litter, sod, granite)   aSplatB  (mud, sand, tread)   one-hot per vertex, interpolated across each cell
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

export function oroTerrainMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true });
  m.name = 'oro-terrain-splat';
  m.onBeforeCompile = (sh) => {
    const tex = terrainTextures();   // painted on first compile (needs a canvas; the map also builds headless in tests)
    m.userData.textures = tex;
    tex.forEach((t, i) => { sh.uniforms[`uT${i}`] = { value: t }; });
    sh.uniforms.uTile = { value: 1 / TERRAIN_TEX.metres };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 aSplatA; attribute vec3 aSplatB; attribute float aTrail; attribute vec2 aTrailDir;
varying vec3 vSplatA; varying vec3 vSplatB; varying vec3 vTerrW; varying float vTrail; varying vec2 vTrailDir;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vSplatA = aSplatA; vSplatB = aSplatB; vTrail = aTrail; vTrailDir = aTrailDir; vTerrW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uT0; uniform sampler2D uT1; uniform sampler2D uT2; uniform sampler2D uT3; uniform sampler2D uT4; uniform sampler2D uT5;
uniform float uTile;
varying vec3 vSplatA; varying vec3 vSplatB; varying vec3 vTerrW; varying float vTrail; varying vec2 vTrailDir;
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
  vec3 s = k == 0 ? texture2D(uT0, uv).rgb : k == 1 ? texture2D(uT1, uv).rgb : k == 2 ? texture2D(uT2, uvG).rgb
    : k == 3 ? texture2D(uT3, uv).rgb : k == 4 ? texture2D(uT4, uv).rgb : texture2D(uT5, uv).rgb;
  // #383 the trail, drawn as a worn line, not a laid path. vTrail is signed metres across the trail's line (the walkable
  // corridor is unchanged). Inside it the tread wanders up to 0.55 m off the line and is 0.6-1.6 m wide; its edges are
  // trampled out into the litter or grass over 0.3-1.2 m of dithered texels; leaves drift over it in the woods; roots
  // cross it now and then; and short side braids split off round rocks. No edging stones: the edges are uneven.
  if (abs(vTrail) < 3.2 && w[0] + w[1] > 0.5 * sum) {
    vec2 P = vTerrW.xz;
    bool woods = w[0] >= w[1];
    vec3 off = woods ? texture2D(uT0, uv).rgb : texture2D(uT1, uv).rgb;
    vec3 tread = texture2D(uT5, uv).rgb;
    float centre = (terrNoise(P / 9.0 + 3.1) - 0.5) * 1.1;              // the worn line wanders
    float hw = 0.3 + 0.5 * terrNoise(P / 6.5 + 17.0);                  // 0.6-1.6 m wide
    float rel = vTrail - centre, e = abs(rel) - hw;
    float fade = 0.3 + 0.9 * terrNoise(P / 2.7 + 5.0);                  // trampled edge, uneven
    float wear = e < 0.0 ? 1.0 : e < fade ? pow(1.0 - e / fade, 1.6) * 0.75 : 0.0;
    // a side braid: a narrow second line 0.6-1.2 m out, over short stretches
    float bn = terrNoise(P / 13.0 + 41.0);
    if (bn > 0.64) {
      float side = terrNoise(P / 31.0 + 7.0) > 0.5 ? 1.0 : -1.0;
      float be = abs(rel - side * (hw + 0.65 + 0.5 * terrNoise(P / 4.0))) - 0.18;
      wear = max(wear, be < 0.0 ? 0.7 * smoothstep(0.64, 0.72, bn) : 0.0);
    }
    vec3 g = th < wear ? tread : off * (wear > 0.0 ? 0.88 : 1.0);       // trampled litter a shade darker
    // leaves drifting over the tread in the woods: patches of litter texels, thicker towards the edges
    if (woods && th < wear) {
      float drift = terrNoise(P * 1.3 + 9.0) * 0.7 + clamp(1.0 + e / max(hw, 0.01), 0.0, 1.0) * 0.35;
      if (drift > 0.62 + th * 0.2) g = off;
    }
    // roots across the tread (woods only): every 2.5 m along the trail a cell may hold one, slanted and wiggling
    vec2 D = normalize(vTrailDir + vec2(1e-4, 0.0));
    float along = dot(P, D), cell = floor(along / 2.5), h = terrHash(vec2(cell, floor(centre * 3.0 + 50.0)));
    if (woods && h > 0.55 && abs(rel) < hw + 0.5 + fract(h * 11.0) * 0.7) {
      float a0 = cell * 2.5 + 0.5 + fract(h * 7.3) * 1.5 + rel * (fract(h * 3.1) - 0.5) * 0.9 + sin(rel * 4.0 + h * 20.0) * 0.06;
      float r = abs(along - a0), thick = 0.045 + 0.03 * fract(h * 5.7);
      if (r < thick + 0.032) g = r < thick * 0.45 ? vec3(0.36, 0.23, 0.12) : r < thick ? vec3(0.22, 0.13, 0.07) : vec3(0.07, 0.05, 0.08);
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
