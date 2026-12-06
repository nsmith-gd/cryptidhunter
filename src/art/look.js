import * as THREE from 'three';

// The look in code (#180, look bible v1). One module every asset, page and gym uses, so the
// director's look comes from shared code rather than each artist re-deriving it from pictures.
//
//   LOOK.palette   the 32 named colours, exact hexes (bible "Palette")
//   LOOK.values    the value rules the look check measures (bible "Values" and "Checks")
//   LOOK.render    render resolution, integer upscale, letterbox, quantisation, camera (bible "Pixels", "Camera")
//   lookMaterial   roughness/specular rules: rough 0.8-1.0 and metalness 0; wet/metal/glass 0.35-0.6
//   pixelTexture   nearest-filtered texture setup (NearestMipmapNearest), sRGB
//   lightRig       the three-part rig: cold key + hemisphere ambient, warm practicals, haze
//   lightVolume    visible light cone or shaft: additive, unlit, depth-tested, no backface, fading to 0
//   LookPost       scene -> bloom (emitters) -> ACES tone map -> vignette -> 5-bit quantise with a
//                  4x4 Bayer dither -> nearest integer upscale with a #0c0b1e letterbox
// No mesh-outline shader exists or should: outlines are painted into textures (bible "Materials").

const P = (hex, name, use) => Object.freeze({ hex, name, use, color: new THREE.Color(hex) });

export const LOOK = Object.freeze({
  palette: Object.freeze({
    nightFloor: P('#0c0b1e', 'Night floor', 'darkest colour allowed anywhere'),
    ultramarineShadow: P('#141a40', 'Ultramarine shadow', 'default night shadow and ambient tint; night fog'),
    nightSkyLow: P('#0d1a4a', 'Night sky low', 'sky near the zenith'),
    nightSkyHorizon: P('#1f3590', 'Night sky horizon', 'sky band above the treeline, window glass'),
    violetAmbient: P('#2a1a6a', 'Violet ambient', 'moonlit interiors, fill on faces away from the key'),
    moonShaft: P('#5a5ab0', 'Moon shaft', 'moon shafts, moonlit tops'),
    coldFill: P('#8090d0', 'Cold fill light', 'faces under fluorescent or moon, torch-lit haze'),
    fluorescentWhite: P('#d8e4ff', 'Fluorescent white', 'emitters only: tubes, flashlight hotspot, star cores'),
    starBlue: P('#5aa0ff', 'Star blue', 'pixel stars'),
    duskEmber: P('#e07050', 'Dusk horizon ember', 'last-light band, at most 4% of the frame'),
    duskPink: P('#e080a0', 'Dusk pink', 'sky between the ember and the night blue'),
    sodiumDark: P('#8a6010', 'Sodium dark', 'outer band of a warm pool, cone edges'),
    sodiumMid: P('#c89a20', 'Sodium mid', 'middle bands of warm pools, cone bodies'),
    practicalWarm: P('#f0b040', 'Practical warm', 'lantern, fire and lamp cores, warm windows'),
    warmHot: P('#fff2c0', 'Warm hot', 'emitters only: flame cores, filaments'),
    eyeshineAmber: P('#ffb020', 'Eyeshine amber', 'cryptid eyes only (emissive + 1 px halo)'),
    signalRed: P('#7a2018', 'Signal red', 'man-made accents, at most 3% of the frame'),
    bloodDark: P('#4a0e14', 'Blood dark', 'shadow side of red, blood clues'),
    brickRust: P('#6a2a1a', 'Brick and rust', 'rusted metal, old brick, rust drips'),
    umberShadow: P('#3a2a1a', 'Umber in shadow', 'bark, wood and dirt in shadow'),
    beigePainted: P('#c8a888', 'Beige painted surface', 'lit painted or plastic surfaces'),
    lavenderAppliance: P('#b0a8e0', 'Lavender appliance', 'white/grey man-made objects under cold light'),
    concreteCold: P('#8a88a8', 'Concrete cold', 'concrete, granite and asphalt under cold light'),
    swampMoss: P('#8a8a40', 'Swamp moss', 'moss and lichen, lit'),
    dryReed: P('#c8a868', 'Dry reed', 'reeds, dry grass, straw tips'),
    birchBark: P('#e0dcd0', 'Birch bark', 'birch, bleached deadwood; brightest lit surface'),
    swampWater: P('#8a8a78', 'Swamp water', 'still water by day (night water is ultramarine shadow)'),
    furDark: P('#3a2814', 'Fur dark', 'creature fur in shadow, between strand clumps'),
    furMid: P('#6a4a28', 'Fur mid', 'creature fur body'),
    furTip: P('#a07a48', 'Fur tip', 'strand tips in a rim or flashlight'),
    cryptidFacePale: P('#d0b098', 'Cryptid face pale', 'lit brow, cheekbone, nose bridge'),
    cryptidFaceCrease: P('#5a3a2a', 'Cryptid face crease', 'brow furrows, sockets, folds, lips'),
  }),
  values: Object.freeze({
    nightDarkShare: [0.60, 0.75],   // luminance < 64
    nightMidShare: [0.10, 0.20],
    nightLightMax: 0.08,            // luminance > 191
    floor: { maxChannelMin: 12, blueMin: 30 },
    whiteMaxShare: 0.01,            // min(R,G,B) >= 240
    coolShadowShare: 0.80,          // of pixels with luminance < 64, B > R and B > G
    warmMinShare: 0.02, coldMinShare: 0.30,
    accentMaxShare: 0.06,           // HSV sat > 0.7 and value > 0.5
    litSurfaceMax: 0.85,
  }),
  render: Object.freeze({
    rows: 540, aspect: 16 / 9, letterbox: '#0c0b1e',
    // #329 Lighter post: the textures now sit near 1 texel per screen pixel and carry the pixel look themselves, so
    // the final quantise steps 6 bits per channel (64 levels, was 5) with a gentler Bayer dither (+-0.35 level, was
    // 0.5). Light pools, cones and the sky still band, in finer steps; flat painted texels no longer crawl with dither.
    quantBits: 6, ditherLevel: 0.35,
    exposure: 3.2,                 // pre-tone-map exposure: night frames land in the bible's value bands
    saturation: 1.15,              // night grade saturation (bible: 1.0-1.15; the wallpapers are saturated)
    fov: 70, near: 0.1, eye: 1.65, eyeCrouch: 1.0,
    bloom: { threshold: 0.75, radius: 3, intensity: 0.4 },   // #248: 0.75 linear (about 90% perceived): a tube that lands on #d8e4ff still blooms
    vignette: { start: 0.6, corner: 0.82 },
    // The darkest value the post pass lets through, on the 5-bit grid. #234 (look critic): (8, 8, 32) put red
    // and green under the bible's "every channel >= 10"; (16, 16, 32) is the nearest grid value to #0c0b1e
    // that passes (every channel >= 10, blue >= 30, blue >= red).
    floorRGB: [16, 16, 32],
  }),
  light: Object.freeze({
    // Intensities in three.js physical units, tuned in the look-dev scene so night frames meet the
    // bible's value bands (its 0.6-0.9 key and 0.4-0.6 ambient are relative: key 1.1 and ambient 0.7 here).
    key: { color: '#8090d0', intensity: 1.1, elevationDeg: 25, shadowMap: 2048 },
    hemisphere: { sky: '#2a1a6a', ground: '#141a40', intensity: 0.7 },
    practical: { color: '#f0b040', distance: 10, decay: 2, intensity: 14 },
    fog: { color: '#141a40', density: 0.04 },
    flashlight: { color: '#fff2c0', outerDeg: 22, innerDeg: 12, range: 25 },
    volume: { opacityAtSource: 0.18, bands: 4 },
  }),
});

/** Palette as an array of { key, hex, name, use } in bible order. */
export const PALETTE_LIST = Object.freeze(Object.entries(LOOK.palette).map(([key, v]) => ({ key, ...v })));

/** Nearest-filter a texture the bible's way (NearestMipmapNearest, sRGB). */
export function pixelTexture(tex) {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapNearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** #263 An emitter colour run backwards through the look post (exposure 3.2, ACES, sRGB), so it lands on `hex`
 *  on screen instead of clipping. Linear RGB, for MeshBasicMaterial with toneMapped false. */
export function emitterLinear(hex, exposure = 3.2) {
  const acesInv = (y) => { let lo = 0, hi = 16; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, a = (m * (2.51 * m + 0.03)) / (m * (2.43 * m + 0.59) + 0.14); if (a < y) lo = m; else hi = m; } return (lo + hi) / 2; };
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const n = parseInt(String(hex).replace('#', ''), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((v) => acesInv(lin(Math.min(v, 247) / 255)) / exposure);
}

/**
 * Material by kind. 'rough' (default; everything organic, stone, wood, fabric): roughness 0.9,
 * metalness 0. 'wet' / 'metal' / 'glass': roughness 0.45 for a hard small highlight, metalness 0.
 * 'emitter': unlit at full colour (bulbs, tubes, eyes). 'probe-chrome' is for the look-dev chrome
 * ball only (reads the light rig's reflections).
 */
export function lookMaterial({ kind = 'rough', color = '#8a88a8', map = null, emissive = null } = {}) {
  // #263 (look critic: the lamp head blew out to near-white): the look's post multiplies by its exposure and runs
  // ACES, so an emitter's colour is run backwards through that chain and lands on its hex (#fff2c0, never white).
  if (kind === 'emitter') { const m = new THREE.MeshBasicMaterial({ map, toneMapped: false }); m.color.setRGB(...emitterLinear(color)); return m; }
  if (kind === 'probe-chrome') return new THREE.MeshStandardMaterial({ color: '#e0dcd0', roughness: 0.12, metalness: 1 });
  const roughness = { rough: 0.9, wet: 0.45, metal: 0.4, glass: 0.35 }[kind] ?? 0.9;
  return new THREE.MeshStandardMaterial({ color, map, roughness, metalness: 0, flatShading: true,
    ...(emissive ? { emissive, emissiveIntensity: 1 } : {}) });
}

/**
 * The three-part rig on a scene. Returns { key, hemi, addPractical(pos, opts) }.
 * Cold key: low (25 deg) moon/fluorescent with hard 2048 px PCF shadows. Hemisphere ambient
 * violet over ultramarine. Exponential haze in the shadow colour.
 */
export function lightRig(scene, { keyAzimuthDeg = -35, fog = true, background = true } = {}) {
  const L = LOOK.light;
  const hemi = new THREE.HemisphereLight(L.hemisphere.sky, L.hemisphere.ground, L.hemisphere.intensity);
  const key = new THREE.DirectionalLight(L.key.color, L.key.intensity);
  const el = THREE.MathUtils.degToRad(L.key.elevationDeg), az = THREE.MathUtils.degToRad(keyAzimuthDeg);
  key.position.set(Math.cos(el) * Math.sin(az) * 20, Math.sin(el) * 20, Math.cos(el) * Math.cos(az) * 20);
  key.castShadow = true;
  key.shadow.mapSize.set(L.key.shadowMap, L.key.shadowMap);
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 0.5, far: 60 });
  key.shadow.bias = -0.0005;
  scene.add(hemi, key, key.target);
  if (fog) scene.fog = new THREE.FogExp2(L.fog.color, L.fog.density);
  if (background) scene.background = new THREE.Color(LOOK.palette.ultramarineShadow.hex);
  // A practical: a point light (lantern, fire) or, with `spot`, a lamp head throwing a pool below it
  // (sodium lamp, ceiling bulb with a shade): the pool reads as an ellipse that the dither bands.
  const addPractical = (pos, { color = L.practical.color, intensity = L.practical.intensity, distance = L.practical.distance, castShadow = false, spot = null } = {}) => {
    const p = spot
      ? new THREE.SpotLight(color, intensity, distance, THREE.MathUtils.degToRad(spot.angleDeg ?? 32), spot.penumbra ?? 0.25, L.practical.decay)
      : new THREE.PointLight(color, intensity, distance, L.practical.decay);
    p.position.copy(pos); p.castShadow = castShadow;
    if (spot) { p.target.position.copy(pos).add(new THREE.Vector3(0, -1, 0)); scene.add(p.target); }
    if (castShadow) p.shadow.mapSize.set(1024, 1024);
    scene.add(p);
    return p;
  };
  return { key, hemi, addPractical };
}

/**
 * A visible light volume: a straight-sided cone (lamp head, torch beam) or, with radiusTop ===
 * radiusBottom, a shaft (window, canopy gap). Additive, unlit, depth-tested, front faces only,
 * opacity from `opacity` at the source fading to 0 at the far end. The final dither bands it.
 * The volume hangs down from its origin (rotate it to aim).
 */
export function lightVolume({ color = LOOK.light.practical.color, length = 4, radiusTop = 0.15, radiusBottom = 1.4, opacity = LOOK.light.volume.opacityAtSource, sides = 12 } = {}) {
  const g = new THREE.CylinderGeometry(radiusTop, radiusBottom, length, sides, 1, true);
  g.translate(0, -length / 2, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uLength: { value: length } },
    vertexShader: 'varying float vT; uniform float uLength; void main() { vT = clamp(-position.y / uLength, 0.0, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uColor; uniform float uOpacity; varying float vT; void main() { gl_FragColor = vec4(uColor * uOpacity * (1.0 - vT), 1.0); }',
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, side: THREE.FrontSide,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'light-volume';
  return mesh;
}

/**
 * The post chain at render resolution, then a nearest integer upscale with a coloured letterbox.
 * Usage: const post = new LookPost(renderer); post.render(scene, camera);  (call post.resize() on resize)
 */
export class LookPost {
  /**
   * managed: false when another component (e.g. render/pixelPipeline.js) already sizes the canvas and
   * snaps the camera; then call setSize(w, h) with its render size. exposure overrides the bible default
   * for scenes whose lights were authored at a different level.
   */
  constructor(renderer, { rows = LOOK.render.rows, canvasSize = null, managed = true, exposure = LOOK.render.exposure } = {}) {
    this.renderer = renderer;
    this.rows = rows;
    this.managed = managed;
    this.canvasSize = canvasSize;            // { width, height } device px to fit, or null for the window
    this.target = new THREE.WebGLRenderTarget(1, 1, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, type: THREE.HalfFloatType, samples: 0 });
    const R = LOOK.render, f = R.floorRGB.map((v) => v / 255);
    // #238: the bloom's box gather is separable (the emitter mask is per sample), so it runs as a
    // horizontal pass into bloomTarget (7 masked taps) and a vertical one in the final pass (7 taps):
    // 15 texture reads a pixel instead of 49, the same picture.
    this.bloomTarget = new THREE.WebGLRenderTarget(1, 1, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, type: THREE.HalfFloatType, samples: 0, depthBuffer: false });
    this.bloomMaterial = new THREE.ShaderMaterial({
      uniforms: { tScene: { value: this.target.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uBloom: { value: new THREE.Vector3(R.bloom.threshold, R.bloom.radius, R.bloom.intensity) }, uExposure: { value: exposure } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D tScene; uniform vec2 uRes; uniform vec3 uBloom; uniform float uExposure; varying vec2 vUv;
        vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
        float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
        void main() {
          vec3 b = vec3(0.0); float r = uBloom.y;
          for (float dx = -3.0; dx <= 3.0; dx += 1.0) {
            if (abs(dx) > r) continue;
            vec3 s = texture2D(tScene, vUv + vec2(dx, 0.0) / uRes).rgb * uExposure;
            b += s * step(uBloom.x, lum(aces(s)));
          }
          gl_FragColor = vec4(b, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.target.texture }, tBloom: { value: this.bloomTarget.texture }, uRes: { value: new THREE.Vector2(1, 1) },
        uBloom: { value: new THREE.Vector3(R.bloom.threshold, R.bloom.radius, R.bloom.intensity) },
        uVig: { value: new THREE.Vector2(R.vignette.start, R.vignette.corner) },
        uVigTint: { value: new THREE.Color(LOOK.palette.nightFloor.hex) },
        uStep: { value: (1 << (8 - R.quantBits)) / 255 }, uMax: { value: (((1 << R.quantBits) - 1) << (8 - R.quantBits)) / 255 }, uDither: { value: R.ditherLevel }, uExposure: { value: exposure }, uSat: { value: R.saturation },
        uFloor: { value: new THREE.Vector3(...f) }, uQuant: { value: 1 },
        uShadow: { value: new THREE.Vector4(0, 0, 0, 0) },   // #244 shadow tint: rgb, strength (0 = off); darks lean to rgb
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D tScene; uniform sampler2D tBloom; uniform vec2 uRes; uniform vec3 uBloom; uniform vec2 uVig; uniform vec3 uVigTint;
        uniform float uStep; uniform float uMax; uniform float uDither; uniform float uExposure; uniform float uSat; uniform vec3 uFloor; uniform float uQuant; uniform vec4 uShadow; varying vec2 vUv;
        vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
        vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
        float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
        float bayer(vec2 p) {
          int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0)), i = x + y * 4;
          int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
          return (float(m[i]) + 0.5) / 16.0 - 0.5;
        }
        void main() {
          vec3 c = texture2D(tScene, vUv).rgb * uExposure;
          // Bloom: emitters only (above the threshold), a small box gather at render resolution.
          vec3 b = vec3(0.0); float r = uBloom.y;
          for (float dy = -3.0; dy <= 3.0; dy += 1.0) {   // vertical half; the horizontal half is tBloom
            if (abs(dy) > r) continue;
            b += texture2D(tBloom, vUv + vec2(0.0, dy) / uRes).rgb;
          }
          // #248 (look critic: a soft 10-15 px halo round the tubes): the halo steps in three hard rings, snapped
          // before the tone curve and the quantise, so it reads as pixel bands 2-4 render px out, not a glow.
          vec3 bb = b / ((2.0 * r + 1.0) * (2.0 * r + 1.0)) * uBloom.z;
          float bl = lum(bb), bq = bl >= 0.25 ? 0.25 : bl >= 0.12 ? 0.12 : bl >= 0.05 ? 0.05 : 0.0;
          c += bl > 0.0 ? bb * (bq / bl) : vec3(0.0);
          c = toSRGB(aces(c));
          c = clamp(mix(vec3(lum(c)), c, uSat), 0.0, 1.0);   // grade: night saturation
          // Shadow tint (#244): the darkest values lean to the night's shadow colour (blue above red and green).
          c += uShadow.rgb * uShadow.a * (1.0 - smoothstep(0.0, 0.16, lum(c)));
          // Vignette: corners to ~82%, from 60% of the radius, tinted night floor.
          float d = length((vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0)) / length(vec2(uRes.x / uRes.y, 1.0) * 0.5);
          float v = mix(1.0, uVig.y, smoothstep(uVig.x, 1.0, d));
          c = mix(uVigTint, c, v);
          // Quantise to 5 bits per channel (multiples of 8, 0..248: never #ffffff) with a
          // screen-locked 4x4 Bayer dither (+-0.5 level), then hold the coloured night floor.
          // (uQuant 0: comparison only, e.g. the tunnel look gym #205 - full 8-bit, no dither, same floor.)
          if (uQuant > 0.5) {
            c = floor(c / uStep + 0.5 + bayer(gl_FragCoord.xy) * 2.0 * uDither) * uStep;
            c = clamp(c, uFloor, vec3(uMax));
          } else c = max(c, uFloor);
          gl_FragColor = vec4(c, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.qScene = new THREE.Scene(); this.qScene.add(this.quad);
    this.qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    // Share the uniforms, so code that sets exposure or bloom on .material reaches both passes.
    for (const k of ['uRes', 'uBloom', 'uExposure']) this.bloomMaterial.uniforms[k] = this.material.uniforms[k];
    this.bloomQuad = new THREE.Mesh(this.quad.geometry, this.bloomMaterial);
    this.bScene = new THREE.Scene(); this.bScene.add(this.bloomQuad);
    if (managed) this.resize();
  }

  /** Palette quantise + dither on (the look) or off (8-bit, for before/after comparisons only). */
  get quantise() { return this.material.uniforms.uQuant.value > 0.5; }
  set quantise(on) { this.material.uniforms.uQuant.value = on ? 1 : 0; }
  /** #329 Colour quantise depth (bits per channel) and Bayer dither strength (in quantise levels), for tuning. */
  set quantBits(b) { const u = this.material.uniforms; u.uStep.value = (1 << (8 - b)) / 255; u.uMax.value = (((1 << b) - 1) << (8 - b)) / 255; }
  set ditherLevel(d) { this.material.uniforms.uDither.value = d; }

  /** Size the post chain to an externally managed render size (managed: false). */
  setSize(w, h) {
    this.width = w; this.height = h;
    this.target.setSize(w, h); this.bloomTarget.setSize(w, h);
    this.material.uniforms.uRes.value.set(w, h);
  }

  set exposure(v) { this.material.uniforms.uExposure.value = v; }
  get exposure() { return this.material.uniforms.uExposure.value; }

  /** Low-res size from the canvas/window height and an exact integer upscale; letterbox in night floor. */
  resize(camera = null) {
    const dpr = window.devicePixelRatio || 1;
    const dw = Math.round((this.canvasSize?.width ?? innerWidth) * dpr), dh = Math.round((this.canvasSize?.height ?? innerHeight) * dpr);
    const scale = Math.max(1, Math.floor(dh / this.rows) || 1);
    const h = this.rows, w = Math.max(1, Math.round(Math.min(dw / scale, h * LOOK.render.aspect)));
    this.width = w; this.height = h; this.scale = scale;
    this.target.setSize(w, h); this.bloomTarget.setSize(w, h);
    this.material.uniforms.uRes.value.set(w, h);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    const c = this.renderer.domElement;
    Object.assign(c.style, { imageRendering: 'pixelated', width: `${(w * scale) / dpr}px`, height: `${(h * scale) / dpr}px`,
      position: 'absolute', left: `${Math.floor((dw - w * scale) / 2) / dpr}px`, top: `${Math.floor((dh - h * scale) / 2) / dpr}px` });
    document.body.style.background = LOOK.render.letterbox;
    if (camera) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
  }

  render(scene, camera) {
    const r = this.renderer;
    if (r.xr?.isPresenting) { r.render(scene, camera); return; }   // headsets draw straight (no screen-space post in VR)
    const tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping;   // tone mapping happens in the post pass
    r.setRenderTarget(this.target); r.render(scene, camera);
    if (this.material.uniforms.uBloom.value.z > 0) { r.setRenderTarget(this.bloomTarget); r.render(this.bScene, this.qCam); }
    r.setRenderTarget(null); r.render(this.qScene, this.qCam);
    r.toneMapping = tm;
  }

  /** #284 The frame last drawn, shrunk to w x h and read back without stalling (a fenced, asynchronous read of a small
   *  target, never of the canvas): the final pass is drawn once more into that target from the frame's own inputs,
   *  which stay put until the next frame (its shader variant differs from the canvas's: warm it up with one grab at
   *  load). Resolves to { data (RGBA rows, top row first), width, height }; null where
   *  that read isn't available (WebGL 1, a headset). */
  grabAsync(w, h) {
    const r = this.renderer;
    if (r.xr?.isPresenting || !r.capabilities?.isWebGL2 || !r.readRenderTargetPixelsAsync) return null;
    let rt = this.grabTarget;
    if (!rt || rt.width !== w || rt.height !== h) {
      rt?.dispose();
      rt = this.grabTarget = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      // Untagged: the bytes the pass writes come back as written (an sRGB-tagged target is encoded again by the GPU).
    }
    const prev = r.getRenderTarget(), tm = r.toneMapping;
    r.toneMapping = THREE.NoToneMapping;
    try { r.setRenderTarget(rt); r.render(this.qScene, this.qCam); } finally { r.setRenderTarget(prev); r.toneMapping = tm; }
    const buf = new Uint8Array(w * h * 4), row = w * 4;
    return r.readRenderTargetPixelsAsync(rt, 0, 0, w, h, buf).then(() => {
      const data = new Uint8ClampedArray(w * h * 4);   // GL rows run bottom-up
      for (let y = 0; y < h; y++) data.set(buf.subarray((h - 1 - y) * row, (h - y) * row), y * row);
      return { data, width: w, height: h };
    });
  }
}
