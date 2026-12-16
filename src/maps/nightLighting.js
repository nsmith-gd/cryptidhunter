import * as THREE from 'three';

// Night lighting baseline for outdoor maps (L1): cool moonlight with soft shadows, a blue night
// ambient, haze that's lighter than the trees (so near shapes read as silhouettes against it),
// and a sky that glows toward the moon on the horizon. The flashlight is still needed for detail
// (tracks, faces), but trails and landmark shapes are readable without it.
export const NIGHT_DEFAULTS = Object.freeze({
  moonColor: 0x9db4e8,
  moonIntensity: 0.9,
  moonDir: [0.25, 0.42, -1],       // toward the moon from the ground (here: low in the north)
  ambientSky: 0x34476a,
  ambientGround: 0x0b100c,
  ambientIntensity: 0.75,
  fogColor: 0x162231,
  fogDensity: 0.02,
  skyHorizon: 0x1e2c40,            // matches the haze so the far forest melts into the sky
  skyZenith: 0x04060b,
  moonGlow: 0x5a6f96,
  shadowSize: 70,                  // metres of moon shadow around the player
  flashlightBoost: 2.5,            // the torch must still clearly beat the moon on dark forest materials
  starColor: 0xaab8d8,             // #368 maps may set their own (Oro-Medonte: the bible's #5aa0ff)
  starSize: 1.2,
  starOpacity: 0.7,
});

export class NightLighting {
  constructor({ scene, camera, hemi, moon, flashlight = null, config = {} }) {
    const c = this.cfg = { ...NIGHT_DEFAULTS, ...config };
    this.scene = scene;
    this.camera = camera;
    this.moon = moon;
    this.moonDir = new THREE.Vector3(...c.moonDir).normalize();

    hemi.color.set(c.ambientSky);
    hemi.groundColor.set(c.ambientGround);
    hemi.intensity = c.ambientIntensity;

    moon.color.set(c.moonColor);
    moon.intensity = c.moonIntensity;
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    const s = c.shadowSize / 2;
    Object.assign(moon.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 220 });
    moon.shadow.bias = -0.0008;
    moon.shadow.normalBias = 0.04;
    // The moon's shadows come from things that don't move (trees, rocks, buildings), so the
    // shadow map is only re-rendered when the player has moved a few metres (or every 2 s).
    moon.shadow.autoUpdate = false;
    moon.shadow.needsUpdate = true;
    // #469 The light follows the sun every frame (its shading, colour and intensity never step), while its shadow map is
    // still drawn from the stepped aim (aimDir, daylight.js): a redraw takes its matrices from that aim, so the shadows
    // creep and hold texel-steady between redraws, and the light on the ground never waits for them.
    const shadow = moon.shadow, drawShadow = shadow.updateMatrices.bind(shadow);
    shadow.updateMatrices = (light, ...rest) => {
      const aim = this.aimDir;
      if (!aim || light !== moon) return drawShadow(light, ...rest);
      const keep = light.position.clone(), t = light.target.position;
      light.position.set(t.x + aim.x * 100, aim.y * 100, t.z + aim.z * 100); light.updateMatrixWorld();
      drawShadow(light, ...rest);
      light.position.copy(keep); light.updateMatrixWorld();
    };
    this.shadowAt = null;
    this.shadowAge = 0;
    scene.add(moon.target);

    if (flashlight) flashlight.baseIntensity *= c.flashlightBoost;
    scene.fog = new THREE.FogExp2(c.fogColor, c.fogDensity);
    scene.background = new THREE.Color(c.fogColor);
    this.sky = this.buildSky();
    scene.add(this.sky);

  }

  buildSky() {
    const c = this.cfg;
    const g = new THREE.Group();
    g.name = 'night-sky';
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(180, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: {
          horizon: { value: new THREE.Color(c.skyHorizon) },
          zenith: { value: new THREE.Color(c.skyZenith) },
          glow: { value: new THREE.Color(c.moonGlow) },
          moonDir: { value: this.moonDir },
          band: { value: new THREE.Color(c.skyBand ?? 0x000000) },   // #415 the dusk ember band at the horizon (black: none)
        },
        vertexShader: `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform vec3 horizon, zenith, glow, moonDir, band; varying vec3 vDir;
          void main() {
            // #431 a smooth max(y, 0): the gradient eases into the horizon instead of a crease (seen from up the fire
            // tower, where the fogged-out edge of the world sits just under the horizon line)
            float h = max(vDir.y, 0.0), hs = 0.5 * (vDir.y + sqrt(vDir.y * vDir.y + 0.0016));
            vec3 col = mix(horizon, zenith, pow(hs, 0.45));
            float m = max(dot(vDir, moonDir), 0.0);
            col += glow * (pow(m, 6.0) * 0.55 + pow(m, 60.0) * 0.6);   // haze glow around the moon
            col += vec3(0.85, 0.9, 1.0) * smoothstep(0.99955, 0.9997, m); // the moon disc
            // #415 a thin ember band along the horizon, strongest under the sun (the dither bands it)
            vec2 az = normalize(vDir.xz + 1e-5), saz = normalize(moonDir.xz + 1e-5);
            col += band * (1.0 - smoothstep(0.0, 0.08, h)) * (0.25 + 0.75 * pow(max(dot(az, saz), 0.0), 2.0));
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            // #462 a sub-level screen noise: the slow, dark gradient would otherwise break into 8-bit bands
            gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
          }`,
      }),
    );
    dome.renderOrder = -10;
    // Sparse stars, brighter toward the zenith; hidden near the horizon by the haze colour.
    const n = 500, pos = new Float32Array(n * 3);
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < n; i++) {
      const y = 0.2 + rnd() * 0.8, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(a) * r * 170, y * 170, Math.sin(a) * r * 170], i * 3);
    }
    const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)),
      new THREE.PointsMaterial({ color: c.starColor, size: c.starSize, sizeAttenuation: false, fog: false, depthWrite: false, transparent: true, opacity: c.starOpacity }));
    stars.renderOrder = -9;
    g.add(dome, stars);
    return g;
  }

  /** Keep the sky centred on the camera and the moon's shadow box around the player. */
  update(focus, dt = 0) {
    this.sky.position.copy(this.camera.position);
    this.shadowAge += dt;
    const moved = !this.shadowAt || Math.hypot(focus.x - this.shadowAt.x, focus.z - this.shadowAt.z) > 4;
    if (!moved && this.shadowAge < 2) { this.aimLight(); return; }
    // Re-centre the shadow box on the player, snapped to a grid so the shadows don't swim. #462 the grid is a whole number
    // of shadow texels, so a re-centre lands the shadows on the same texels (no flicker of every edge as the box moves).
    const tx = (this.moon.shadow.camera.right - this.moon.shadow.camera.left) / this.moon.shadow.mapSize.x, snap = tx * Math.max(1, Math.round(2 / tx)), fx = Math.round(focus.x / snap) * snap, fz = Math.round(focus.z / snap) * snap;
    this.moon.target.position.set(fx, 0, fz);
    this.moon.target.updateMatrixWorld();
    this.aimLight();
    this.moon.shadow.needsUpdate = true;   // drawn from the stepped aim (#438, see the constructor)
    this.shadowAt = { x: focus.x, z: focus.z };
    this.shadowAge = 0;
  }

  /** #469 The light points along the live sun (moonDir) every frame: no step in its direction between shadow redraws. */
  aimLight() {
    const s = this.moonDir, t = this.moon.target.position;
    this.moon.position.set(t.x + s.x * 100, s.y * 100, t.z + s.z * 100);
  }
}
