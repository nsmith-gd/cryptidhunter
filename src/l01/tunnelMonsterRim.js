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
export function throughPost(hex, exposure = 3.2) {
  const acesInv = (y) => { let lo = 0, hi = 16; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, a = (m * (2.51 * m + 0.03)) / (m * (2.43 * m + 0.59) + 0.14); if (a < y) lo = m; else hi = m; } return (lo + hi) / 2; };
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((v) => acesInv(lin(v / 255)) / exposure);
}
export const RIM_HEX = '#a07a48';
export const RIM_HOT_HEX = '#a07a48';   // #271: the edge stays on the fur tip, never amber   // #245: the very edge facing the lamp
uniforms.uRimColor.value.setRGB(...throughPost(RIM_HEX));
uniforms.uRimHot = { value: new THREE.Color().setRGB(...throughPost(RIM_HOT_HEX)) };

// #248 cold fill: the side turned away from the warm practical picks up the violet-over-ultramarine hemisphere
// (#2a1a6a from above, #141a40 from below), so inside a warm pool the body splits warm and cold (4:1-8:1)
// instead of going uniform orange-brown.
uniforms.uFillSky = { value: new THREE.Color().setRGB(...throughPost('#2a1a6a')) };
uniforms.uFillGround = { value: new THREE.Color().setRGB(...throughPost('#141a40')) };
export const FILL = { strength: 0.4 };
// #271 (look critic: the body drifted maroon-violet in shadow and saturated orange in the pool): the fur ramp, as
// linear pre-exposure colours that land on the bible's swatches; the brightest a lit lock can get is #a07a48.
export const FUR_RAMP = ['#0c0b1e', '#3a2814', '#6a4a28', '#a07a48'];
uniforms.uRampGain = { value: 1.5 };   // the cold fill alone lands the coat near #3a2814, a lamp lifts it toward #a07a48
FUR_RAMP.forEach((hex, i) => { uniforms[`uRamp${i}`] = { value: new THREE.Color().setRGB(...throughPost(hex)) }; });
uniforms.uFillK = { value: FILL.strength };

/** Give a MeshStandardMaterial the rim term (shared uniforms: one nearest light for the creature).
 *  #245: the rim replaces the lit colour: a facet turned toward the lamp and edge-on to you lands on #a07a48, the
 *  outermost band on #c89a20.
 *  #248 (look critic: the rim broke into slivers over the body): the rim is worked out on the smooth normals, not
 *  the flat facets, so it is one unbroken band 1-2 render px wide that follows the silhouette (crown, shoulders,
 *  forearm tops) and never lights a facet in the middle of the body. `rim: false` gives the cold fill only. */
export function withRim(m, { rim = true, ramp = false } = {}) {
  m.userData.ownRim = true;   // sewerArt's addRimLight leaves it alone
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'varying vec3 vRimN;\nvoid main() {')
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n  vRimN = normalize(transformedNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform vec3 uRimPos; uniform vec3 uRimColor; uniform vec3 uRimHot; uniform float uRimOn; uniform vec3 uFillSky; uniform vec3 uFillGround; uniform float uFillK; uniform vec3 uRamp0; uniform vec3 uRamp1; uniform vec3 uRamp2; uniform vec3 uRamp3; uniform float uRampGain; varying vec3 vRimN;\nvoid main() {')
      .replace('#include <opaque_fragment>', `{
        vec3 rimL = normalize((viewMatrix * vec4(uRimPos, 1.0)).xyz + vViewPosition);   // fragment -> light, view space
        vec3 sn = normalize(vRimN); if (!gl_FrontFacing) sn = -sn;
        float facing = dot(sn, rimL);
        // Cold fill on the side away from the lamp: sky violet from above, ultramarine from below.
        vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        vec3 fill = mix(uFillGround, uFillSky, 0.5 + 0.5 * dot(sn, upV));
        // The away side: the warm light it still gets (bounce, the lamp's wide spill) is cut to a quarter and the cold
        // fill takes over, in one hard step, so warm key to cold fill reads about 4:1-8:1.
        float away = (1.0 - step(0.3, facing)) * uRimOn;   // grazing and away from the lamp (an overhead lamp only warms the tops)
        outgoingLight = mix(outgoingLight, max(outgoingLight * 0.3, fill * uFillK), away);   // a floor, not an add: the coat stays brown-black
        ${ramp ? `{   // #271: the fur's colour locked to its ramp: brightness picks a point on #0c0b1e > #3a2814 > #6a4a28 > #a07a48
          const vec3 W = vec3(0.2126, 0.7152, 0.0722);
          float l = dot(outgoingLight, W) * uRampGain, l0 = dot(uRamp0, W), l1 = dot(uRamp1, W), l2 = dot(uRamp2, W), l3 = dot(uRamp3, W);
          vec3 c = mix(uRamp0, uRamp1, clamp((l - l0) / (l1 - l0), 0.0, 1.0));
          c = mix(c, uRamp2, clamp((l - l1) / (l2 - l1), 0.0, 1.0));
          outgoingLight = mix(c, uRamp3, clamp((l - l2) / (l3 - l2), 0.0, 1.0));
        }` : ''}
        ${rim ? `float edge = 1.0 - abs(dot(sn, normalize(vViewPosition)));
        float rim = step(0.8, edge) * step(0.1, facing) * uRimOn;
        float hot = step(0.93, edge) * step(0.3, facing) * uRimOn;
        outgoingLight = mix(outgoingLight, max(outgoingLight, mix(uRimColor, uRimHot, hot)), rim);` : ''}
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `tunnel-monster-rim-r12-${rim}-${ramp}`;
  return m;
}

const _p = new THREE.Vector3(), _q = new THREE.Vector3();
/** Attach to one creature mesh: before it draws, aim the rim at the nearest warm practical within reach. */
export function trackNearestPractical(root, { reach = 16 } = {}) {   // #248: 16 m (3D): the grate lamp hangs 12 m up the shaft
  // #248: the light list is kept per scene (the creature is also drawn in shadow and helper passes, and one of those
  // used to refresh the list with no lights in it), and every mesh of the creature carries the hook: the first one
  // drawn in a render aims the rim, so the fur drawn before the ribs no longer uses last frame's (or no) light.
  const cache = new WeakMap();
  let lastFrame = -1, lastScene = null;
  const hook = function (renderer, scene) {
    if (!scene?.traverse) return;
    const f = renderer.info.render.frame;
    if (f === lastFrame && scene === lastScene) return;
    lastFrame = f; lastScene = scene;
    let c = cache.get(scene);
    if (!c || c.frame++ % 30 === 0) {
      const lights = []; let any = 0;
      scene.traverse((o) => { if (o.isLight) any++; if ((o.isPointLight || o.isSpotLight) && o.color.r > o.color.b * 1.6) lights.push(o); });
      c = { lights, any, frame: (c?.frame ?? 0) + 1 }; cache.set(scene, c);
    }
    if (!c.any) return;
    root.getWorldPosition(_p);
    let best = null, bd = reach;
    for (const l of c.lights) {
      if (!l.visible || l.intensity <= 0) continue;
      const d = l.getWorldPosition(_q).distanceTo(_p);
      if (d < bd) { bd = d; best = l; }
    }
    uniforms.uRimOn.value = best ? 1 : 0;
    if (best) best.getWorldPosition(uniforms.uRimPos.value);
  };
  root.traverse((o) => { if (o.isMesh && o.onBeforeRender === THREE.Object3D.prototype.onBeforeRender) o.onBeforeRender = hook; });
}
export const rimUniforms = uniforms;
