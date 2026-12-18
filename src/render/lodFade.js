import * as THREE from 'three';

// #428 Distance fades without pops. Every instanced kit and flora material gets a screen-door (4x4 ordered dither) fade
// keyed to how far its instance stands from the camera, in the fragment shader, so the fade is exact per frame while the
// cull (instanceCull.js) only decides, every few metres, which instances are worth sending. Two uses:
//  - Level-of-detail crossfades: a tier is drawn where bayer < smoothstep(lo) and bayer >= smoothstep(hi). The next
//    tier's lo band is this tier's hi band, so over the band each screen pixel shows exactly one of the two: no gap, no
//    double, no pop. The full tree hands over to its mid impostor, the mid to the far one.
//  - Ground cover thinning: past `thin[0]` metres a share of the cover dissolves, each plant at its own distance (from a
//    hash of where it stands), so the far cover thins smoothly instead of plants blinking out at once.
// The hash is integer maths on the instance position quantised to 25 cm, so JavaScript (the cull) and the GPU agree
// exactly on every plant's own distance.

/** The 4x4 ordered dither threshold at an integer screen pixel (0..15/16 + 1/32, as the shader's). */
export const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Hash a quantised map position to [0, 1): identical to the shader's lodHash. */
export function lodHash(x, z) {
  const qx = Math.floor(x * 4) >>> 0, qz = Math.floor(z * 4) >>> 0;
  let h = (Math.imul(qx, 1597334677) ^ Math.imul(qz, 3812015801)) >>> 0;
  h = Math.imul(h, 1597334677) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  h = Math.imul(h, 2246822519) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  return (h >>> 8) / 16777216;
}

/** The thinning dissolve band (metres): a thinned plant fades out over this many metres before its own distance. */
export const THIN_BAND = 8;
/** The distance a ground-cover plant has dissolved by, for thin = [start, share] reaching `end` metres (Infinity: kept). */
export function thinAt(h, thin, end) {
  const [t0, tk] = thin;
  if (!(tk > 0) || h >= tk || end <= t0) return Infinity;
  return t0 + THIN_BAND + (end - t0 - THIN_BAND) * h / tk;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** How much of a tier shows at distance d (the share of screen pixels it keeps). */
export function tierShare(d, lod, thinD = Infinity) {
  const lo = smooth(lod[0], lod[1], d), hi = Math.max(smooth(lod[2], lod[3], d), Number.isFinite(thinD) ? smooth(thinD - THIN_BAND, thinD, d) : 0);
  return Math.max(0, lo - hi);
}

/** Always drawn, never faded (the lo band before 0 and the hi band past any reach). */
export const NO_FADE = [-2, -1, 1e5, 1e5 + 1];

const GLSL_COMMON = `
varying float vLodD; varying float vLodH;`;
const GLSL_VERT = `
uint lodHashU(uvec2 v) { uint h = (v.x * 1597334677u) ^ (v.y * 3812015801u); h *= 1597334677u; h ^= h >> 16u; h *= 2246822519u; h ^= h >> 13u; return h; }
float lodHash(vec2 xz) { ivec2 q = ivec2(floor(xz * 4.0)); return float(lodHashU(uvec2(q)) >> 8u) / 16777216.0; }`;

/**
 * A copy of `mat` that fades by instance distance: lod = [lo0, lo1, hi0, hi1] metres, thin = [start, share, end] (or
 * null). The copy keeps the source's own shader hooks (wind sway, crown shading, the flora shrink). Its uniforms can be
 * changed later (mat.userData.lod / .thin are the live vectors).
 */
export function lodFadeMaterial(src, lod = NO_FADE, thin = null) {
  const mat = src.clone();
  const uLod = { value: new THREE.Vector4(...lod) }, uThin = { value: new THREE.Vector3(...(thin ?? [1e5, 0, 1e5])) };
  const uTint = { value: new THREE.Vector4(1, 1, 1, 0) };   // #473 the gym's tier tint (rgb, amount)
  const before = src.onBeforeCompile, key = src.customProgramCacheKey?.bind(src);
  mat.onBeforeCompile = (sh, r) => {
    if (before && before !== THREE.Material.prototype.onBeforeCompile) before.call(src, sh, r);
    if (!sh.vertexShader.includes('#include <project_vertex>') || !sh.fragmentShader.includes('#include <clipping_planes_fragment>')) return;
    sh.uniforms.uLod = uLod; sh.uniforms.uThin = uThin; sh.uniforms.uTint = uTint;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>${GLSL_COMMON}${GLSL_VERT}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
        #ifdef USE_INSTANCING
          vec3 lodO = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vLodH = lodHash((instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz);
        #else
          vec3 lodO = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; vLodH = 0.5;
        #endif
          vLodD = distance(lodO.xz, cameraPosition.xz);
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>${GLSL_COMMON}
        uniform vec4 uLod; uniform vec3 uThin; uniform vec4 uTint;
        float lodBayer(vec2 p) { ivec2 q = ivec2(mod(p, 4.0)); int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[q.x + q.y * 4]) + 0.5) / 16.0; }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        {
          float lodLo = smoothstep(uLod.x, uLod.y, vLodD), lodHi = smoothstep(uLod.z, uLod.w, vLodD);
          if (uThin.y > 0.0 && vLodH < uThin.y && uThin.z > uThin.x + ${THIN_BAND.toFixed(1)}) {
            float tD = uThin.x + ${THIN_BAND.toFixed(1)} + (uThin.z - uThin.x - ${THIN_BAND.toFixed(1)}) * vLodH / uThin.y;
            lodHi = max(lodHi, smoothstep(tD - ${THIN_BAND.toFixed(1)}, tD, vLodD));
          }
          float lodB = lodBayer(gl_FragCoord.xy);
          if (lodB >= lodLo || lodB < lodHi) discard;
        }`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, uTint.rgb, uTint.a);');
  };
  mat.customProgramCacheKey = () => `${key ? key() : ''}|lodFade2`;
  mat.userData = { ...src.userData, lod: uLod.value, thin: uThin.value, tint: uTint.value, lodSource: src };
  return mat;
}
