import * as THREE from 'three';
import { lightVolume } from './look.js';

// Hard light bands (#196, look bible v1 "Light"): pools under lamps and torches read as 3-4 posterised
// rings (practical warm -> sodium mid -> sodium dark -> umber), and visible cones as 3-5 hard bands,
// rather than smooth falloffs that the dither turns to mush.
//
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

export function bandSpotFalloff(bands = 4) {
  if (!ORIGINAL.includes(SMOOTH)) { console.warn('bandSpotFalloff: three.js spot falloff changed; pools stay smooth'); return false; }
  const n = Math.max(2, Math.round(bands)).toFixed(1);
  THREE.ShaderChunk.lights_pars_begin = ORIGINAL.replace(SMOOTH,
    `float s = smoothstep( coneCosine, penumbraCosine, angleCosine ); return s <= 0.0 ? 0.0 : ceil( s * ${n} ) / ${n};`);
  return true;
}

export function bandedVolume(opts = {}, bands = 4) {
  const mesh = lightVolume(opts);
  const n = Math.max(2, Math.round(bands)).toFixed(1);
  mesh.material.fragmentShader = mesh.material.fragmentShader.replace('(1.0 - vT)', `(1.0 - floor(vT * ${n}) / ${n})`);
  mesh.material.needsUpdate = true;
  return mesh;
}
