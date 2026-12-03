import * as THREE from 'three';
import { lightVolume } from './look.js';

// Hard light bands (#196, look bible v1 "Light"): pools under lamps and torches read as 3-4 posterised
// rings (practical warm -> sodium mid -> sodium dark -> umber), and visible cones as 3-5 hard bands,
// rather than smooth falloffs that the dither turns to mush.
//
//   bandLights({ spot, point }) also steps point and spot distance falloff (rings round a bulb).
//   bandSpotFalloff(bands)  patch three's spot cone falloff for every material compiled afterwards on
//                           this page: the cone's angular falloff steps in `bands` hard rings. Give the
//                           spot penumbra 1 (falloff from the axis) for evenly spaced rings; a smaller
//                           penumbra puts all the rings near the rim (the torch's 12/22 deg hotspot).
//   bandedVolume(opts, n)   lightVolume() with its source-to-tip fade stepped in `n` hard bands.
//
// Call bandSpotFalloff before the first render. It changes the shared shader chunk, so use it on
// pages whose spots should all band (look-dev, gyms, capture scenes).

const ORIGINAL = THREE.ShaderChunk.lights_pars_begin;
const SMOOTH = 'return smoothstep( coneCosine, penumbraCosine, angleCosine );';
const DIST = 'return distanceFalloff;';

/**
 * Band every light's falloff on this page (materials compiled afterwards):
 *   spot   angular cone falloff in `spot` hard rings (null: leave smooth)
 *   point  distance falloff (point and spot lights) stepped in log2 space, `point` steps per halving
 *          of brightness (null: leave smooth). 1 = a ring wherever the light halves: a pool falls off
 *          in 3-4 posterised rings before it meets the ambient.
 */
export function bandLights({ spot = 4, point = null } = {}) {
  if (!ORIGINAL.includes(SMOOTH) || !ORIGINAL.includes(DIST)) { console.warn('bandLights: three.js light falloff changed; pools stay smooth'); return false; }
  let chunk = ORIGINAL;
  if (spot) {
    const n = Math.max(2, Math.round(spot)).toFixed(1);
    chunk = chunk.replace(SMOOTH, `float s = smoothstep( coneCosine, penumbraCosine, angleCosine ); return s <= 0.0 ? 0.0 : ceil( s * ${n} ) / ${n};`);
  }
  if (point) {
    const k = Math.max(0.25, point).toFixed(2);
    chunk = chunk.replace(DIST, `return distanceFalloff <= 0.0 ? 0.0 : exp2( ceil( log2( distanceFalloff ) * ${k} ) / ${k} );`);
  }
  THREE.ShaderChunk.lights_pars_begin = chunk;
  return true;
}

/** Spot cones only, in `bands` hard rings (see bandLights). */
export function bandSpotFalloff(bands = 4) { return bandLights({ spot: bands }); }

export function bandedVolume(opts = {}, bands = 4) {
  const mesh = lightVolume(opts);
  const n = Math.max(2, Math.round(bands)).toFixed(1);
  mesh.material.fragmentShader = mesh.material.fragmentShader.replace('(1.0 - vT)', `(1.0 - floor(vT * ${n}) / ${n})`);
  mesh.material.needsUpdate = true;
  return mesh;
}

/** A banded light cone that really fades out (#219): `bands` hard steps from `opacity` at the source to 0
 *  at the tip (the last band is empty, so the cone dies before the floor), and its colour steps from
 *  `color` at the source to `colorEnd` (the Zellers lamp: sodium mid in the throat, sodium dark at the
 *  edges of the pool). Built on the look kit's lightVolume; same options plus colorEnd. */
export function fadingBandedVolume({ colorEnd = null, ...opts } = {}, bands = 5) {
  const mesh = lightVolume(opts);
  const n = Math.max(3, Math.round(bands)).toFixed(1);
  const m = mesh.material;
  m.uniforms.uColorEnd = { value: new THREE.Color(colorEnd ?? opts.color) };
  m.fragmentShader = m.fragmentShader
    .replace('uniform vec3 uColor;', 'uniform vec3 uColor; uniform vec3 uColorEnd;')
    .replace('gl_FragColor = vec4(uColor * uOpacity * (1.0 - vT), 1.0);',
      `float b = min(floor(vT * ${n}) / (${n} - 1.0), 1.0); gl_FragColor = vec4(mix(uColor, uColorEnd, b) * uOpacity * (1.0 - b), 1.0);`);
  if (!m.fragmentShader.includes('uColorEnd, b')) console.warn('fadingBandedVolume: lightVolume shader changed; cone not banded');
  m.needsUpdate = true;
  return mesh;
}

/** Linear pre-exposure colour that lands on `hex` on screen through the look post (exposure, ACES, sRGB). */
export function preExposure(hex, exposure = 2.8) {
  const acesInv = (y) => { let lo = 0, hi = 16; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, a = (m * (2.51 * m + 0.03)) / (m * (2.43 * m + 0.59) + 0.14); if (a < y) lo = m; else hi = m; } return (lo + hi) / 2; };
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const n = parseInt(String(hex).replace('#', ''), 16);
  return new THREE.Color().setRGB(...[n >> 16, (n >> 8) & 255, n & 255].map((v) => acesInv(lin(v / 255)) / exposure));
}

/** A haze volume set by its look ON SCREEN (#236): over a black background its source band shows as
 *  `alpha` x `color` (sRGB, after exposure and tone map), stepping down to nothing at the far end in
 *  `bands` hard bands. Additive, unlit, front faces only, no depth write: the wall behind shows through.
 *  lightVolume's opacity is pre-exposure, which is why a "0.06" cone read as a solid at 2.8 exposure. */
export function hazeVolume({ color = '#c89a20', alpha = 0.16, exposure = 2.8, ...opts } = {}, bands = 4) {
  const n = parseInt(String(color).replace('#', ''), 16);
  const s = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * alpha));
  const c = preExposure('#' + s.map((v) => v.toString(16).padStart(2, '0')).join(''), exposure);
  return fadingBandedVolume({ ...opts, color: c, colorEnd: c, opacity: 1 }, bands + 1);
}
