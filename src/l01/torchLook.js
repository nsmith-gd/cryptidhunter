import * as THREE from 'three';
import { pixelTexture } from '../art/pixelTex.js';

// Camera and torch look for Level 1 (#239, look bible "Camera" and "Flashlight"). Visual only: nothing here
// moves the player, changes what the creature senses or how a photo is exposed.
//
//   field of view   70 degrees (settings still expose 60-100; the bible's default)
//   head bob        driven by stride, not by a clock: the eye dips 2.5 cm on every footfall and sways 1 cm
//                   side to side once per two steps, scaled by how fast you're actually moving, so it
//                   fades in as you walk off and settles when you stop. A hint of roll with the sway, and a
//                   nod of pitch with each dip (about 1-2 render pixels), since 2.5 cm of eye drop alone barely
//                   moves anything past arm's length.
//   held torch      the torch model sits low in the lower right of the view and follows the bob only a
//                   little (a third of it, lagged), so it reads as held steady in a hand
//   beam            the light pattern is a 32 x 32 pixel-art cookie projected by the torch's spotlight: a
//                   #fff2c0 core, a hot spot with a bright reflector ring, the dark gap a cheap reflector
//                   leaves, then a dim amber spill fading out in hard steps to a soft edge, with a few
//                   reflector blotches. Nearest-filtered, so on a wall it lands as chunky pixel rings
//                   rather than a smooth gradient. Distance falloff stays the scene's (decay, banded).
//                   The torch model is unlit (it never catches its own beam) and casts no shadow.

export const TORCH_LOOK = {
  fov: 70,
  bob: { amp: 0.025, sway: 0.01, roll: 0.0035, nod: 0.25, stride: 3.2, ease: 8 },   // nod: radians of pitch per metre of dip   // amp/sway in metres; stride: metres per two footfalls (0.5 s a step at walking pace)
  hold: { pos: [0.24, -0.22, -0.4], rot: [0.05, 0.12, 0], follow: 0.35 },  // the torch in the lower right; follow = share of the bob it takes
  beam: { cookie: 'reflector', outerDeg: 22, innerDeg: 12, color: '#fff2c0' },
};

/** The beam cookie, 32 x 32. Values are linear multipliers on the torch's colour (the spot map isn't decoded). */
export function torchCookie(kind = 'reflector') {
  if (kind === 'plain') return null;
  return pixelTexture(`torch-cookie-${kind}`, 32, 32, (g, px, r, w, h) => {
    const c = (w - 1) / 2, inner = Math.tan(THREE.MathUtils.degToRad(TORCH_LOOK.beam.innerDeg)) / Math.tan(THREE.MathUtils.degToRad(TORCH_LOOK.beam.outerDeg));
    const col = (k, warm = 0) => { const R = Math.round(255 * k), G = Math.round(255 * k * (1 - 0.12 * warm)), B = Math.round(255 * k * (1 - 0.34 * warm)); return `rgb(${R},${G},${B})`; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - c, y - c) / (w / 2);           // 0 at the centre, 1 at the cone's edge
      let k, warm = 0;
      if (d < inner * 0.3) k = 0.82;                           // core
      else if (d < inner * 0.8) k = 0.52;                      // hot spot
      else if (d < inner * 0.98) k = 0.64;                     // the reflector's bright ring round the hot spot
      else if (d < inner * 1.14) { k = 0.2; warm = 0.6; }      // the dark gap a cheap reflector leaves
      else if (d < 0.7) { k = 0.28; warm = 1; }                // spill
      else if (d < 0.8) { k = 0.19; warm = 1; }                // spill, fading out in hard steps: the soft edge
      else if (d < 0.89) { k = 0.11; warm = 1; }
      else if (d < 0.97) { k = 0.05; warm = 1; }
      else k = 0;
      px(x, y, col(k, warm));
    }
    // Reflector blotches: a few dents in the spill, a texel or two darker.
    for (let i = 0; i < 7; i++) {
      const a = r() * Math.PI * 2, d = 0.62 + r() * 0.2, x = Math.round(c + Math.cos(a) * d * w / 2), y = Math.round(c + Math.sin(a) * d * h / 2);
      px(x, y, col(0.2, 1)); if (r() < 0.5) px(x + 1, y, col(0.2, 1));
    }
  }, { seed: 2391 });
}

/** Give the torch's spotlight its beam: the cookie (or none) and the bible's cone. Call once at start. */
export function applyTorchBeam(light, { cookie = TORCH_LOOK.beam.cookie } = {}) {
  const map = torchCookie(cookie);
  if (map) { map.colorSpace = THREE.NoColorSpace; map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping; map.minFilter = THREE.NearestFilter; map.needsUpdate = true; }
  light.map = map;
  return light;
}

/** Put the held torch model in the lower right of the view. */
export function holdTorch(model) {
  const H = TORCH_LOOK.hold;
  model.position.set(...H.pos); model.rotation.set(...H.rot);
  model.userData.hold = { pos: new THREE.Vector3(...H.pos) };
  model.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  return model;
}

/**
 * Stride-driven head bob. Call update(dt, { speed, grounded }) after the player has placed the camera this
 * step; it adds the bob to the camera (and, a little, to the held model). speed in m/s.
 */
export function createHeadBob({ camera, model = null, cfg = TORCH_LOOK.bob } = {}) {
  let phase = 0, k = 0, lagY = 0, lagX = 0;
  const right = new THREE.Vector3();
  const state = { cfg, amp: cfg.amp, offset: { y: 0, x: 0, roll: 0 } };
  state.update = (dt, { speed = 0, grounded = true } = {}) => {
    const moving = grounded && speed > 0.3 ? Math.min(1, speed / 3.2) : 0;
    k += (moving - k) * (1 - Math.exp(-cfg.ease * dt));                 // fade in and settle
    if (grounded) phase += (speed * dt / cfg.stride) * Math.PI * 2;      // one full cycle per two footfalls
    const amp = state.amp, s = amp > 0 ? cfg.sway * (amp / cfg.amp) : 0;
    const y = -amp * k * (1 - Math.cos(phase * 2)) * 0.5;                // a dip on every footfall
    const x = s * k * Math.sin(phase);                                   // side to side once per stride
    const roll = cfg.roll * (amp / cfg.amp) * k * Math.sin(phase);
    state.offset = { y, x, roll };
    right.set(1, 0, 0).applyQuaternion(camera.quaternion); right.y = 0;
    camera.position.y += y; camera.position.addScaledVector(right, x);
    camera.rotation.z += roll;
    camera.rotation.x += y * cfg.nod;
    if (model?.userData.hold) {                                          // the torch follows a third of it, lagged
      const f = 1 - TORCH_LOOK.hold.follow;                              // the model rides the camera, so undo the rest
      lagY += (-y * f - lagY) * (1 - Math.exp(-12 * dt)); lagX += (-x * f - lagX) * (1 - Math.exp(-12 * dt));
      model.position.copy(model.userData.hold.pos); model.position.y += lagY; model.position.x += lagX;
    }
    return state.offset;
  };
  return state;
}
