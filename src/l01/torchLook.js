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
  // #258: the ONE torch look, read by Level 1 (tunnelAtmosphere's draw) and the tunnel look gym alike, so they can't
  // drift apart. An old handheld torch: a warm hot spot, a dark gap and a dim spill ring off a cheap reflector, a
  // soft ragged edge, and dust caught in the beam.
  beam: { cookie: 'oldtorch', outerDeg: 24, innerDeg: 11, color: '#fff2c0', intensity: 46, distance: 25, decay: 1.6,
    dust: { count: 90, near: 0.5, far: 6, size: 2, color: '#f0d8a0', opacity: 0.55, drift: 0.05 } },
};

/** #258 Give a spotlight the torch's draw look: cone, colour, reach and pattern (TORCH_LOOK.beam). The gym calls it
 *  once; Level 1 calls it around each draw (the sim keeps its own wider gameplay cone). Returns the light. */
export function torchDrawLook(light, { outerDeg = TORCH_LOOK.beam.outerDeg } = {}) {
  const B = TORCH_LOOK.beam;
  light.angle = THREE.MathUtils.degToRad(outerDeg);
  light.penumbra = light.map ? 0 : 1 - B.innerDeg / B.outerDeg;   // with a cookie the cookie shapes the edge
  light.color.set(B.color);
  light.distance = B.distance; light.decay = B.decay;
  return light;
}

/** #258 The old handheld torch, 48 x 48: a warm hot spot with lens smudges, the reflector's bright ring and the dark
 *  gap a cheap reflector leaves, a dim warm spill ring, then a soft ragged edge: the spill steps down in three hard
 *  bands whose radius wanders with angle (a dented reflector), Bayer-dithered where they meet. Warmer outward. */
function oldTorchCookie() {
  return pixelTexture('torch-cookie-oldtorch', 48, 48, (g, px, r, w, h) => {
    const c = (w - 1) / 2, B = TORCH_LOOK.beam;
    const inner = Math.tan(THREE.MathUtils.degToRad(B.innerDeg)) / Math.tan(THREE.MathUtils.degToRad(B.outerDeg));
    const col = (k, warm = 0) => { const R = Math.round(255 * k), G = Math.round(255 * k * (1 - 0.14 * warm)), B2 = Math.round(255 * k * (1 - 0.4 * warm)); return `rgb(${R},${G},${B2})`; };
    const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const ph = [r() * 6, r() * 6, r() * 6];
    const dent = (a) => 0.045 * Math.sin(a * 3 + ph[0]) + 0.03 * Math.sin(a * 7 + ph[1]) + 0.02 * Math.sin(a * 13 + ph[2]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - c, y - c) / (w / 2), a = Math.atan2(y - c, x - c), t = (bayer[(x & 3) + (y & 3) * 4] + 0.5) / 16;
      const e = d - dent(a) + (t - 0.5) * 0.05;               // the ragged, dithered edge
      let k, warm;
      if (d < inner * 0.35) { k = 0.95; warm = 0.15; }         // the hot core
      else if (d < inner * 0.78) { k = 0.66; warm = 0.3; }     // hot spot
      else if (d < inner * 0.96) { k = 0.76; warm = 0.3; }     // the reflector's ring
      else if (d < inner * 1.18) { k = 0.2; warm = 0.6; }      // the dark gap
      else if (e < 0.66) { k = 0.32; warm = 1; }               // the dim spill ring
      else if (e < 0.76) { k = 0.2; warm = 1; }                // the soft edge, three hard steps
      else if (e < 0.86) { k = 0.11; warm = 1; }
      else if (e < 0.94) { k = 0.05; warm = 1; }
      else k = 0, warm = 1;
      px(x, y, col(k, warm));
    }
    // Lens smudges in the hot spot, and dents in the spill.
    for (let i = 0; i < 5; i++) { const a = r() * 6.28, d = r() * inner * 0.7, x = Math.round(c + Math.cos(a) * d * w / 2), y = Math.round(c + Math.sin(a) * d * h / 2); px(x, y, col(0.52, 0.3)); }
    for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = 0.5 + r() * 0.22, x = Math.round(c + Math.cos(a) * d * w / 2), y = Math.round(c + Math.sin(a) * d * h / 2); px(x, y, col(0.2, 1)); if (r() < 0.5) px(x + 1, y, col(0.2, 1)); }
  }, { seed: 2581 });
}

/** #258 Dust caught in the torch beam: 1-2 render-pixel motes drifting in the cone in front of the lens, warm,
 *  brightest near the beam's axis and close in, hidden behind walls (depth-tested) and when the torch is off.
 *  Parented to the camera like the torch. Look only. Returns { points, update(dt, lit) }. */
export function buildTorchDust(camera, { rand = Math.random } = {}) {
  const D = TORCH_LOOK.beam.dust, n = D.count, tanA = Math.tan(THREE.MathUtils.degToRad(TORCH_LOOK.beam.outerDeg)) * 0.85;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), vel = new Float32Array(n * 3), base = new THREE.Color(D.color);
  const place = (i, anyDepth = true) => {
    const z = anyDepth ? D.near + rand() * (D.far - D.near) : D.far - rand() * 0.5;
    const rr = Math.sqrt(rand()) * tanA * z, a = rand() * Math.PI * 2;
    pos[i * 3] = Math.cos(a) * rr + 0.18; pos[i * 3 + 1] = Math.sin(a) * rr - 0.15; pos[i * 3 + 2] = -z;   // from the torch's offset (flashlight.js)
    for (let k = 0; k < 3; k++) vel[i * 3 + k] = (rand() - 0.5) * D.drift;
    const lum = (1 - rr / (tanA * z)) * 0.7 + 0.3, far = 1 - (z - D.near) / (D.far - D.near) * 0.6;
    col[i * 3] = base.r * lum * far; col[i * 3 + 1] = base.g * lum * far; col[i * 3 + 2] = base.b * lum * far;
  };
  for (let i = 0; i < n; i++) place(i);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size: D.size, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: D.opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
  const points = new THREE.Points(geo, mat); points.name = 'torch:dust'; points.frustumCulled = false; points.renderOrder = 3;
  camera.add(points);
  return {
    points,
    update(dt, lit) {
      points.visible = !!lit;
      if (!lit) return;
      for (let i = 0; i < n; i++) {
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += (vel[i * 3 + 1] - 0.012) * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;   // drifting, settling slowly
        const z = -pos[i * 3 + 2], rr = Math.hypot(pos[i * 3] - 0.18, pos[i * 3 + 1] + 0.15);
        if (z < D.near || z > D.far || rr > tanA * z) place(i);
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

/** The beam cookie, 32 x 32. Values are linear multipliers on the torch's colour (the spot map isn't decoded). */
export function torchCookie(kind = 'reflector') {
  if (kind === 'plain') return null;
  if (kind === 'oldtorch') return oldTorchCookie();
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
