// Hard-banded metal for the tunnel pipes and rails (#236, critic round 5): no smooth gradient sheens.
// The direct specular becomes a hard on/off line: where a facet's highlight passes a threshold it shows one
// flat colour (a cold #d8e4ff-ish core, `spec`), elsewhere nothing, so on the flat-shaded pipes it lands as
// a 1-3 texel line along the bevelled top facet. The direct diffuse is stepped in flat bands by brightness
// (hue kept; `bands` steps per 8x of light, so a pipe's lit side reads as 2-3 bands). Roughness 0.45. Look only: a shader patch on materials, no lights touched.
import * as THREE from 'three';

export function hardMetal(mat, { bands = 3, threshold = 0.05, spec = '#d8e4ff', specLevel = 0.22 } = {}) {
  if (mat.userData.hardMetal) return mat;
  mat.userData.hardMetal = true;
  mat.roughness = 0.45; mat.metalness = 0; mat.flatShading = true;
  const c = new THREE.Color(spec);
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uHardSpec = { value: new THREE.Vector3(c.r, c.g, c.b).multiplyScalar(specLevel) };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uHardSpec;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {
        float sl = max(max(reflectedLight.directSpecular.r, reflectedLight.directSpecular.g), reflectedLight.directSpecular.b);
        reflectedLight.directSpecular = vec3(0.0) * sl;   // #244 (critic r5): no lit spec at all; a 4 m facet lit at once read as a white slab. The highlight is painted: 1 texel of #8090d0 on the bevel.
        vec3 dd = reflectedLight.directDiffuse; float dl = max(max(dd.r, dd.g), dd.b);
        if (dl > 1e-5) reflectedLight.directDiffuse = dd * exp2(ceil(log2(dl) * ${(bands / 3).toFixed(2)}) / ${(bands / 3).toFixed(2)}) / dl;   // flat steps, one per ~halving
      }`);
  };
  mat.customProgramCacheKey = () => `hard-metal-${bands}-${threshold}-${spec}`;
  mat.needsUpdate = true;
  return mat;
}
