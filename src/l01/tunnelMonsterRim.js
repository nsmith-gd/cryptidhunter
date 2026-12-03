import * as THREE from 'three';

// Tunnel Monster rim pass (#234, look critic, after Toronto Tunnel 4's backlit mane). The strand tips and the
// shell fringes pick up the nearest warm practical (a sodium lamp, a beat light): fur facets that both face
// that light and turn edge-on to the camera get a hard #a07a48 / #c89a20 rim, so the ragged outline reads on
// the lamp side. A hard step, not a soft fresnel: 1-2 render pixels on the silhouette, no gradient.
// The nearest practical is found in the scene the creature renders in (warm point/spot lights only, so the
// player's torch, which sits at the camera, never rims it), refreshed every few frames.

const uniforms = {
  uRimPos: { value: new THREE.Vector3(0, 1e5, 0) },
  uRimColor: { value: new THREE.Color() },
  uRimOn: { value: 0 },
};

/** Linear pre-exposure colour that lands on `hex` through the look post (exposure, ACES, sRGB). */
function throughPost(hex, exposure = 3.2) {
  const acesInv = (y) => { let lo = 0, hi = 16; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, a = (m * (2.51 * m + 0.03)) / (m * (2.43 * m + 0.59) + 0.14); if (a < y) lo = m; else hi = m; } return (lo + hi) / 2; };
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((v) => acesInv(lin(v / 255)) / exposure);
}
export const RIM_HEX = '#a07a48';
export const RIM_HOT_HEX = '#c89a20';   // #245: the very edge facing the lamp
uniforms.uRimColor.value.setRGB(...throughPost(RIM_HEX));
uniforms.uRimHot = { value: new THREE.Color().setRGB(...throughPost(RIM_HOT_HEX)) };

/** Give a MeshStandardMaterial the rim term (shared uniforms: one nearest light for the creature).
 *  #245 (look critic: no warm rim inside the practical's pool): the rim no longer adds a faint tint on top of the
 *  lit colour, it replaces it: a fur facet turned toward the lamp and edge-on to you lands on #a07a48, and the
 *  outermost band on #c89a20, two hard steps, so the shoulders, crown and forearms separate from the brick. */
export function withRim(m) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform vec3 uRimPos; uniform vec3 uRimColor; uniform vec3 uRimHot; uniform float uRimOn;\nvoid main() {')
      .replace('#include <opaque_fragment>', `{
        vec3 rimL = normalize((viewMatrix * vec4(uRimPos, 1.0)).xyz + vViewPosition);   // fragment -> light, view space
        vec3 rn = gl_FrontFacing ? normal : -normal;
        float edge = 1.0 - abs(dot(rn, normalize(vViewPosition)));
        float facing = dot(rn, rimL);
        float rim = step(0.62, edge) * step(0.15, facing) * uRimOn;
        float hot = step(0.85, edge) * step(0.4, facing) * uRimOn;
        outgoingLight = mix(outgoingLight, max(outgoingLight, mix(uRimColor, uRimHot, hot)), rim);
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'tunnel-monster-rim-r8';
  return m;
}

const _p = new THREE.Vector3(), _q = new THREE.Vector3();
/** Attach to one creature mesh: before it draws, aim the rim at the nearest warm practical within reach. */
export function trackNearestPractical(mesh, { reach = 12 } = {}) {
  let lights = [], frame = 0;
  mesh.onBeforeRender = (renderer, scene) => {
    if (frame++ % 30 === 0) {
      lights = [];
      scene.traverse((o) => { if ((o.isPointLight || o.isSpotLight) && o.color.r > o.color.b * 1.6) lights.push(o); });
    }
    mesh.getWorldPosition(_p);
    let best = null, bd = reach;
    for (const l of lights) {
      if (!l.visible || l.intensity <= 0) continue;
      const d = l.getWorldPosition(_q).distanceTo(_p);
      if (d < bd) { bd = d; best = l; }
    }
    uniforms.uRimOn.value = best ? 1 : 0;
    if (best) best.getWorldPosition(uniforms.uRimPos.value);
  };
}
export const rimUniforms = uniforms;
