import * as THREE from 'three';
import { preExposure } from '../art/bandedLights.js';

// #241 Puddles that sit in the floor. Each puddle is one disc drawn in three rings, outside in:
//   wet ring   the floor around it darkened in 2-3 hard, dithered steps, so it fades into dry concrete
//   lip        a dark band just inside the waterline, so the water reads sunk below the floor
//   water      dark ultramarine (#141a40) that mirrors the lamps and the torch: a fake reflection (each
//              light's mirror image, banded hard), hard 1-texel glints where the torch falls, and ripple
//              rings when you step in it or a drip lands
// Everything is snapped to 32 texels per metre, so rings and glints stair-step like the rest of the floor.
// Look only: no lights, no colliders; puddles don't change the sim (thermo still reads the floor's own wet map).

export const PUDDLES = {
  wetness: 1.0,      // how dark and wide the wet ring is (0 = no ring)
  reflect: 1.0,      // strength of the lamp and torch reflections (0 = none)
  ripple: 1.0,       // ripple strength (0 = still water)
  ring: 1.45,        // the wet ring's outer edge, as a multiple of the water's radius
  maxLights: 8,      // lights mirrored at once (the nearest to the camera)
  maxRipples: 12,
  rippleLife: 1.6,   // seconds a ring lives
  rippleSpeed: 0.55, // m/s the ring spreads
  dripGap: [2.5, 7], // seconds between drips into each puddle
  stepGap: 0.32,     // seconds between ripples while you wade through
};

const VERT = /* glsl */`
  varying vec3 vWorld; varying vec2 vLocal;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vLocal = position.xz;
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const FRAG = /* glsl */`
  #define NL ${PUDDLES.maxLights}
  #define NR ${PUDDLES.maxRipples}
  uniform vec3 uCam; uniform float uTime; uniform float uWet; uniform float uReflect; uniform float uRipple; uniform float uRing;
  uniform vec3 uWater; uniform vec3 uLip; uniform vec3 uWetTint; uniform vec3 uGlint;
  uniform vec4 uLights[NL]; uniform vec3 uLightCol[NL]; uniform int uLightN;
  uniform vec3 uTorchPos; uniform vec3 uTorchDir; uniform float uTorchCos; uniform vec3 uTorchCol; uniform float uTorchOn;
  uniform vec4 uRipples[NR];
  varying vec3 vWorld; varying vec2 vLocal;
  #include <common>
  #include <fog_pars_fragment>
  float bayer4(vec2 p) { int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0)), i = x + y * 4;
    int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5); return (float(m[i]) + 0.5) / 16.0; }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    float r = length(vLocal) * uRing;          // 0 at the centre, 1 at the waterline, uRing at the wet ring's edge
    vec2 tex = floor(vWorld.xz * 32.0);        // 32 texels per metre
    vec2 P = (tex + 0.5) / 32.0;
    float d = bayer4(tex);
    // Wet ring: 3 hard steps out from the waterline, the step edges dithered texel by texel.
    if (r > 1.0) {
      float k = (r - 1.0) / max(uRing - 1.0, 1e-3);          // 0 at the waterline, 1 at the ring's edge
      float step3 = floor((1.0 - k) * 3.0 + (d - 0.5) * 1.4);
      if (step3 < 0.0 || uWet <= 0.0) discard;
      gl_FragColor = vec4(uWetTint, clamp(uWet * (step3 < 0.5 ? 0.1 : step3 < 1.5 ? 0.24 : 0.4), 0.0, 0.85));   // soft at the dry edge, darkest at the water
      #include <fog_fragment>
      return;
    }
    // Ripples: rings spreading from where a foot or a drip broke the surface. They tilt the mirror.
    vec2 tilt = vec2(0.0); float ring = 0.0;
    for (int i = 0; i < NR; i++) {
      vec4 q = uRipples[i]; float age = uTime - q.z;
      if (q.w <= 0.0 || age < 0.0 || age > ${PUDDLES.rippleLife.toFixed(2)}) continue;
      vec2 o = P - q.xy; float dist = length(o), rad = age * ${PUDDLES.rippleSpeed.toFixed(2)};
      float fade = q.w * (1.0 - age / ${PUDDLES.rippleLife.toFixed(2)});
      for (int j = 0; j < 2; j++) {                          // two rings, the second trailing
        float w = abs(dist - rad + float(j) * 0.09);
        if (w < 0.045) { float a = fade * (1.0 - float(j) * 0.45) * (w < 0.02 ? 1.0 : 0.45); ring = max(ring, a); tilt += o / max(dist, 1e-3) * a * 0.18; }
      }
    }
    ring *= uRipple; tilt *= uRipple;
    vec3 N = normalize(vec3(-tilt.x, 1.0, -tilt.y));
    vec3 V = normalize(vec3(P.x, vWorld.y, P.y) - uCam);
    vec3 R = reflect(V, N);
    vec3 col = uWater;
    // The lamps' mirror images: where the reflected ray points at a light, its colour in 2 hard bands.
    vec3 refl = vec3(0.0);
    for (int i = 0; i < NL; i++) {
      if (i >= uLightN) break;
      vec3 L = uLights[i].xyz - vec3(P.x, vWorld.y, P.y); float ld = length(L);
      float s = dot(R, L / ld), size = clamp(0.25 / ld, 0.02, 0.12);   // a nearer lamp reflects bigger
      float band = s > 1.0 - size * size * 0.25 ? 1.0 : s > 1.0 - size * size ? 0.45 : 0.0;
      refl += uLightCol[i] * band * uLights[i].w;
    }
    // The torch: a hard sheen where its cone lands on the water (strongest at a glance), and 1-texel glints.
    vec3 T = vec3(P.x, vWorld.y, P.y) - uTorchPos; float td = length(T);
    float ca = dot(T / td, uTorchDir), fall = 1.0 / max(1.0, td * td * 0.12);
    float inCone = uTorchOn * step(uTorchCos, ca) * fall;
    // the beam's own spot on the water: a small hard ellipse of 2 bands round the cone's axis, faint sheen elsewhere
    float hot = uTorchOn * fall * (ca > 1.0 - (1.0 - uTorchCos) * 0.006 ? 0.55 : ca > 1.0 - (1.0 - uTorchCos) * 0.02 ? 0.18 : 0.0);
    refl += uTorchCol * (hot + inCone * 0.02);
    float g = hash(tex + floor(uTime * 3.0) * 0.37);
    if (g > 0.996 - inCone * 0.012 - ring * 0.2) refl += uGlint * (0.5 + 0.5 * inCone);
    col += refl * uReflect + uGlint * ring * 0.9;
    // The lip: just inside the waterline the water sits in the floor's shadow.
    if (r > 0.86 + (d - 0.5) * 0.06) col = mix(uLip, col, 0.35);
    gl_FragColor = vec4(col, 0.96);
    #include <fog_fragment>
  }`;

/** Look-only randomness with its own seed (never the game's streams). */
const seeded = (n) => () => ((n = (n * 1664525 + 1013904223) >>> 0) / 4294967296);

/** A shared puddle material (one per scene). Colours are on-screen targets, pre-exposure-corrected by the caller. */
export function puddleMaterial({ water = '#06081a', lip = '#020309', wetTint = '#03040c', glint = '#8090d0' } = {}) {
  const C = (c) => new THREE.Color(c);
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uCam: { value: new THREE.Vector3() }, uTime: { value: 0 },
      uWet: { value: PUDDLES.wetness }, uReflect: { value: PUDDLES.reflect }, uRipple: { value: PUDDLES.ripple }, uRing: { value: PUDDLES.ring },
      uWater: { value: C(water) }, uLip: { value: C(lip) }, uWetTint: { value: C(wetTint) }, uGlint: { value: C(glint) },
      uLights: { value: Array.from({ length: PUDDLES.maxLights }, () => new THREE.Vector4()) },
      uLightCol: { value: Array.from({ length: PUDDLES.maxLights }, () => new THREE.Color()) }, uLightN: { value: 0 },
      uTorchPos: { value: new THREE.Vector3() }, uTorchDir: { value: new THREE.Vector3(0, -1, 0) }, uTorchCos: { value: Math.cos(0.4) },
      uTorchCol: { value: C('#fff2c0') }, uTorchOn: { value: 0 },
      uRipples: { value: Array.from({ length: PUDDLES.maxRipples }, () => new THREE.Vector4()) },
    }]),
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: true,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
}

/**
 * Build the puddles. spots: [{ x, z, y, rx, rz, rot }] water radii in metres. Returns
 * { mesh, spots, inside(x, z), splash(x, z, amp), update(dt, { camera, torch, lights }), set({ wetness, reflect, ripple }) }.
 * lights: [{ position: Vector3, color: Color|hex, k }] - candidates to mirror (the nearest PUDDLES.maxLights are used).
 */
export function buildPuddles(scene, spots, { rand = Math.random, material = puddleMaterial() } = {}) {
  const geo = new THREE.CircleGeometry(1, 16); geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, spots.length)); mesh.name = 'l01:puddles';
  mesh.count = spots.length; mesh.renderOrder = 1; mesh.frustumCulled = false;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  const inv = [];
  spots.forEach((s, i) => {
    m4.compose(new THREE.Vector3(s.x, (s.y ?? 0) + 0.006, s.z), q.setFromAxisAngle(Y, s.rot ?? 0), new THREE.Vector3(s.rx * PUDDLES.ring, 1, s.rz * PUDDLES.ring));
    mesh.setMatrixAt(i, m4); inv.push(m4.clone().invert());
    s.dripIn = PUDDLES.dripGap[0] + rand() * (PUDDLES.dripGap[1] - PUDDLES.dripGap[0]);
  });
  mesh.instanceMatrix.needsUpdate = true;
  scene.add(mesh);
  const U = material.uniforms;
  let t = 0, next = 0;
  const v = new THREE.Vector3(), dir = new THREE.Vector3();
  /** Which puddle (index) the point (x, z) is in the water of, or -1. */
  const inside = (x, z) => {
    for (let i = 0; i < inv.length; i++) { v.set(x, spots[i].y ?? 0, z).applyMatrix4(inv[i]); if (Math.hypot(v.x, v.z) * PUDDLES.ring < 1) return i; }
    return -1;
  };
  const splash = (x, z, amp = 1) => { U.uRipples.value[next].set(x, z, t, amp); next = (next + 1) % PUDDLES.maxRipples; };
  return {
    mesh, spots, inside, splash,
    get time() { return t; },
    set({ wetness, reflect, ripple } = {}) {
      if (wetness != null) U.uWet.value = wetness;
      if (reflect != null) U.uReflect.value = reflect;
      if (ripple != null) U.uRipple.value = ripple;
    },
    /** Once a frame before the draw: time, drips, the camera, the torch and the nearest lights to mirror. */
    update(dt, { camera, torch = null, torchOn = null, lights = [] } = {}) {
      t += dt; U.uTime.value = t;
      for (const s of spots) if ((s.dripIn -= dt) <= 0) {
        s.dripIn = PUDDLES.dripGap[0] + rand() * (PUDDLES.dripGap[1] - PUDDLES.dripGap[0]);
        const a = rand() * Math.PI * 2, rr = Math.sqrt(rand()) * 0.7;
        splash(s.x + Math.cos(a) * s.rx * rr, s.z + Math.sin(a) * s.rz * rr, 0.6);
      }
      if (camera) camera.getWorldPosition(U.uCam.value);
      if (torch) {
        torch.getWorldPosition(U.uTorchPos.value);
        dir.copy(torch.target.getWorldPosition(v)).sub(U.uTorchPos.value).normalize(); U.uTorchDir.value.copy(dir);
        U.uTorchCos.value = Math.cos(torch.angle); U.uTorchOn.value = (torchOn ?? (torch.visible && torch.intensity > 0)) ? 1 : 0;
      } else U.uTorchOn.value = 0;
      const cp = U.uCam.value;
      const near = lights.map((l) => [l, l.position.distanceToSquared(cp)]).sort((a, b) => a[1] - b[1]).slice(0, PUDDLES.maxLights);
      near.forEach(([l], i) => { U.uLights.value[i].set(l.position.x, l.position.y, l.position.z, l.k ?? 1); U.uLightCol.value[i].set(l.color); });
      U.uLightN.value = near.length;
    },
  };
}

/** Wet streaks down a wall above a water source (#241): a dark, damp run with 1-texel cold glints. 0.6 x h m. */
export function wetStreaks(h = 1.6, { seed = 241 } = {}) {
  const W = 20, H = Math.round(h * 32);
  const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  let tex = null;
  if (c) {
    c.width = W; c.height = H; const g = c.getContext('2d');
    let s = seed; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let k = 0; k < 6; k++) {
      const x = Math.floor(r() * (W - 2)) + 1, w = 1 + Math.floor(r() * 3), len = Math.floor(H * (0.45 + r() * 0.55));
      for (let y = 0; y < len; y++) {
        const fade = y / len;
        g.fillStyle = fade > 0.8 && (x + y) % 2 ? 'rgba(0,0,0,0)' : `rgba(4,5,14,${fade > 0.55 ? 0.45 : 0.7})`;
        g.fillRect(x, y, w, 1);
        if (r() < 0.07) { g.fillStyle = '#8090d0'; g.fillRect(x + Math.floor(r() * w), y, 1, 1); }
      }
    }
    tex = new THREE.CanvasTexture(c); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W / 32, H / 32), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  m.name = 'water:wet-streaks';
  return m;
}

/**
 * The level's puddles as spots, read from the dressing (#216's 'sewer:puddle' instances, the same positions as
 * before, so before/after compare the same water) plus any loose puddle meshes (the standpipe's and the tap's).
 * The old meshes are hidden unless keepOld. Water radius = the old disc's radius (sunk in; the wet ring is extra).
 */
export function puddleSpotsFrom(scene, { extraMeshes = [], keepOld = false } = {}) {
  const spots = [], m4 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const old = scene.getObjectByName('sewer:puddle');
  if (old?.isInstancedMesh) {
    old.updateWorldMatrix(true, false);
    for (let i = 0; i < old.count; i++) {
      old.getMatrixAt(i, m4); m4.premultiply(old.matrixWorld).decompose(p, q, s);
      const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
      spots.push({ x: p.x, y: p.y - 0.006, z: p.z, rx: s.x, rz: s.z, rot: e.y });
    }
    old.visible = keepOld;
  }
  for (const m of extraMeshes) {
    if (!m) continue;
    m.updateWorldMatrix(true, false); m.getWorldPosition(p);
    const r = m.geometry?.parameters?.radius ?? 0.35;
    spots.push({ x: p.x, y: p.y - 0.012, z: p.z, rx: r * 1.15, rz: r * 0.95, rot: 0, source: m.name || 'source' });
    m.visible = keepOld;
  }
  return spots;
}

/**
 * Level 1's puddles, ready to go: the dressing's puddles plus the two water sources' (sunk, ringed, mirrored),
 * mirroring the lamp row's lamps (warm sodium / cold tube) and the given three.js lights. Colours are set by how
 * they read on screen after the look's exposure. Returns the buildPuddles handle plus
 * step(dt, { camera, flashlight, player }): call once a frame; wading through a puddle ripples it.
 */
export function buildLevelPuddles(scene, { lampRow = null, lights = [], water = null, exposure = 2.8, keepOld = false, rand = seeded(241) } = {}) {
  const X = (h) => preExposure(h, exposure);
  const spots = puddleSpotsFrom(scene, { extraMeshes: water?.puddles ?? [], keepOld });
  const material = puddleMaterial();
  const U = material.uniforms;
  U.uWater.value.copy(X('#141a40')); U.uLip.value.copy(X('#0c0b1e')); U.uWetTint.value.copy(X('#0c0b1e')); U.uGlint.value.copy(X('#8090d0'));
  U.uTorchCol.value.copy(X('#f0d890'));
  const p = buildPuddles(scene, spots, { rand, material });
  if (keepOld) p.mesh.visible = false;
  const mirror = [];
  for (const l of lampRow?.lamps ?? []) if (l.on) mirror.push({ position: new THREE.Vector3(l.x, l.y ?? 2.3, l.z), color: X(l.cold ? '#d8e4ff' : '#f0b040'), k: 1 });
  for (const l of lights) if (l?.color) mirror.push({ position: l.getWorldPosition(new THREE.Vector3()), color: X('#' + l.color.getHexString()), k: 0.8 });
  if (water) water.onDrip = (x, z) => p.splash(x, z, 0.8);
  let wade = 0;
  p.mirror = mirror;
  p.step = (dt, { camera, flashlight = null, player = null } = {}) => {
    if (player) {
      const sp = Math.hypot(player.velocity?.x ?? 0, player.velocity?.z ?? 0);
      wade -= dt;
      if (sp > 0.4 && wade <= 0 && p.inside(player.position.x, player.position.z) >= 0) { p.splash(player.position.x, player.position.z, 1); wade = PUDDLES.stepGap; }
    }
    p.update(dt, { camera, torch: flashlight?.light ?? null, torchOn: flashlight ? !!flashlight.on : false, lights: mirror });
  };
  return p;
}
