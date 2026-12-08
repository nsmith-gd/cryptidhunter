import * as THREE from 'three';
import { emitterLinear } from '../art/look.js';

// #372 The Sidehill Gouger's light pass (look critic, round 5; the bible's creature lighting and TorontoTunnel4's
// glowing fur halo), after the Tunnel Monster's rim (l01/tunnelMonsterRim.js), on its own uniforms:
//   ramp  the coat's colour is locked to the fur ramp by brightness (#0c0b1e > #3a2814 > #6a4a28 > #a07a48), so a
//         warm lamp or the low sun can no longer push the flank to saturated rust-orange: lit fur tops out at
//         #a07a48, the body sits on #6a4a28 and the partings on #3a2814.
//   fill  the side turned away from the key takes the violet hemisphere (#2a1a6a from above, #141a40 from below)
//         in one hard step, so the far flank and the belly are modelled in violet instead of dying into navy.
//   rim   a hard 1-2 render-pixel band on the silhouette (worked out on smooth normals so it follows the outline,
//         never lighting a facet mid-body): #a07a48 strand tips on the key side, a cold #5a5ab0 line on the far side
//         (back, mane, tusks), so the silhouette glows off a dark or lit background alike.
// The key is the nearest warm practical within 16 m (a lantern, the yard light, the look-dev lamp), else the
// strongest directional light (the sun or the moon); the player's torch never counts.

const lin = (hex) => new THREE.Color().setRGB(...emitterLinear(hex));
const uniforms = {
  uKey: { value: new THREE.Vector4(0.5, 0.8, 0.4, 0) },   // xyz: world position (w 1) or direction to the light (w 0)
  uRimWarm: { value: lin('#a07a48') },
  uRimCold: { value: lin('#5a5ab0') },
  uFillSky: { value: lin('#2a1a6a') },
  uFillGround: { value: lin('#141a40') },
  uFillK: { value: 1.1 },
  uRimOn: { value: 1 },
  uRampGain: { value: 0.9 },
};
export const GOUGER_FUR_RAMP = ['#0c0b1e', '#3a2814', '#6a4a28', '#a07a48'];
GOUGER_FUR_RAMP.forEach((hex, i) => { uniforms[`uRamp${i}`] = { value: lin(hex) }; });
export const gougerLightUniforms = uniforms;

/** Give a MeshStandardMaterial the pass. ramp: lock the coat to the fur ramp; fill: the violet away side;
 *  rim: the silhouette band (cold: far-side line only, for ivory and the face). */
export function withGougerLight(m, { ramp = false, fill = true, rim = true, warmRim = true } = {}) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'varying vec3 vGRimN;\nvoid main() {')
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n  vGRimN = normalize(transformedNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `uniform vec4 uKey; uniform vec3 uRimWarm; uniform vec3 uRimCold; uniform vec3 uFillSky; uniform vec3 uFillGround;
        uniform float uFillK; uniform float uRimOn; uniform float uRampGain; uniform vec3 uRamp0; uniform vec3 uRamp1; uniform vec3 uRamp2; uniform vec3 uRamp3;
        varying vec3 vGRimN;\nvoid main() {`)
      .replace('#include <opaque_fragment>', `{
        vec3 keyL = uKey.w > 0.5 ? normalize((viewMatrix * vec4(uKey.xyz, 1.0)).xyz + vViewPosition) : normalize((viewMatrix * vec4(uKey.xyz, 0.0)).xyz);
        vec3 sn = normalize(vGRimN); if (!gl_FrontFacing) sn = -sn;
        float facing = dot(sn, keyL);
        ${ramp ? `{
          const vec3 W = vec3(0.2126, 0.7152, 0.0722);
          float l = dot(outgoingLight, W) * uRampGain, l0 = dot(uRamp0, W), l1 = dot(uRamp1, W), l2 = dot(uRamp2, W), l3 = dot(uRamp3, W);
          vec3 c = mix(uRamp0, uRamp1, clamp((l - l0) / (l1 - l0), 0.0, 1.0));
          c = mix(c, uRamp2, clamp((l - l1) / (l2 - l1), 0.0, 1.0));
          outgoingLight = mix(c, uRamp3, clamp((l - l2) / (l3 - l2), 0.0, 1.0));
        }` : ''}
        ${fill ? `{
          vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          vec3 fillC = mix(uFillGround, uFillSky, 0.5 + 0.5 * dot(sn, upV));
          // three steps across the terminator (lit, half, away), the fill keeping the strands: scaled by the albedo
          float away = 0.5 * (1.0 - step(0.15, facing)) + 0.5 * (1.0 - step(-0.2, facing));
          float tex = 0.55 + 4.0 * dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          outgoingLight = mix(outgoingLight, max(outgoingLight * 0.45, fillC * uFillK * tex), away);
        }` : ''}
        ${rim ? `{
          float edge = 1.0 - abs(dot(sn, normalize(vViewPosition)));
          float band = step(0.7, edge) * uRimOn;
          ${warmRim ? 'float warm = step(0.05, facing);' : 'float warm = 0.0;'}
          float cold = 1.0 - step(-0.05, facing);
          outgoingLight = mix(outgoingLight, max(outgoingLight, uRimWarm), band * warm);
          outgoingLight = mix(outgoingLight, max(outgoingLight, uRimCold), band * cold);
        }` : ''}
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `gouger-light-r1-${ramp}-${fill}-${rim}-${warmRim}`;
  return m;
}

const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _t = new THREE.Vector3();
/** Aim the pass at the creature's key before it draws (every mesh carries the hook; the first drawn each frame aims). */
export function trackGougerKey(root, { reach = 16 } = {}) {
  const cache = new WeakMap();
  let lastFrame = -1, lastScene = null;
  const hook = function (renderer, scene) {
    if (!scene?.traverse) return;
    const f = renderer.info.render.frame;
    if (f === lastFrame && scene === lastScene) return;
    lastFrame = f; lastScene = scene;
    let c = cache.get(scene);
    if (!c || c.frame++ % 30 === 0) {
      const warm = [], dirs = [];
      scene.traverse((o) => {
        if ((o.isPointLight || o.isSpotLight) && o.color.r > o.color.b * 1.6) warm.push(o);
        if (o.isDirectionalLight) dirs.push(o);
      });
      c = { warm, dirs, frame: (c?.frame ?? 0) + 1 }; cache.set(scene, c);
    }
    root.getWorldPosition(_p);
    let best = null, bd = reach;
    for (const l of c.warm) {
      if (!l.visible || l.intensity <= 0) continue;
      const d = l.getWorldPosition(_q).distanceTo(_p);
      if (d < bd) { bd = d; best = l; }
    }
    const K = uniforms.uKey.value;
    if (best) { best.getWorldPosition(_q); K.set(_q.x, _q.y, _q.z, 1); return; }
    let sun = null;
    for (const l of c.dirs) if (l.visible && l.intensity > 0 && (!sun || l.intensity > sun.intensity)) sun = l;
    if (sun) { sun.getWorldPosition(_q); sun.target.getWorldPosition(_t); _q.sub(_t).normalize(); K.set(_q.x, _q.y, _q.z, 0); }
  };
  root.traverse((o) => { if (o.isMesh && o.onBeforeRender === THREE.Object3D.prototype.onBeforeRender) o.onBeforeRender = hook; });
}
