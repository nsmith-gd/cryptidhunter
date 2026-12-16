import * as THREE from 'three';
import { DECAL_OFFSET } from '../maps/terrainPainter.js';

// #445 Your own boot prints: a faint print every stride on soft ground (soil, leaf litter, mud; never on rock or the
// gravel road), left and right in turn, laid flat on the slope. One instanced mesh, a capped ring buffer (the oldest
// print is reused), each print fading out over `life` seconds of play. They darken the ground under them (multiply), faint:
// easiest to read in torchlight (the lit ground round them brightens, they stay dark) and when crouched (they come up).
export const PRINTS = {
  max: 600,          // ring buffer: ~420 m of walking
  stride: 0.72,      // m between prints (alternate feet)
  side: 0.11,        // m each foot sits off your line
  life: 900,         // s a print takes to fade out (most of a 20-minute trip)
  alpha: 0.55,       // standing: how much of the tint a fresh print takes
  crouchAlpha: 0.9,  // crouched: you're looking for them
  soft: new Set(['soil', 'leaf', 'mud']),
};

function soleTexture() {
  const c = document.createElement('canvas'); c.width = 16; c.height = 32;
  const g = c.getContext('2d'); g.fillStyle = '#fff';
  g.beginPath(); g.ellipse(8, 10, 6, 9, 0, 0, Math.PI * 2); g.fill();     // the forefoot
  g.beginPath(); g.ellipse(8, 25, 4.5, 5.5, 0, 0, Math.PI * 2); g.fill();  // the heel
  g.fillStyle = '#000'; for (let y = 3; y < 30; y += 4) if (y < 19 || y > 21) g.fillRect(3, y, 10, 1);   // lug bars
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  return t;
}

export class PlayerPrints {
  /** heightAt(x, z) -> ground y; groundAt(x, z, feetY) -> 'soil' | 'leaf' | 'mud' | 'rock' | ... */
  constructor(scene, { heightAt, groundAt, grid = null, skip = null }) {
    this.heightAt = heightAt; this.groundAt = groundAt; this.grid = grid; this.skip = skip;   // skip(x, z): no prints (the gravel road)   // grid: { cell, origin } of the drawn terrain
    this.time = 0; this.next = 0; this.count = 0; this.foot = 1; this.walked = 0; this.last = null;
    const geo = new THREE.PlaneGeometry(0.13, 0.29).rotateX(-Math.PI / 2);
    const born = new THREE.InstancedBufferAttribute(new Float32Array(PRINTS.max).fill(-1e9), 1);
    geo.setAttribute('aBorn', born); this.born = born;
    this.uni = { uTime: { value: 0 }, uLife: { value: PRINTS.life }, uAlpha: { value: PRINTS.alpha } };
    // Multiply blending: a print darkens whatever ground it is on by a fraction (the pressed-in soil), so it reads on
    // pale soil and dark litter alike, follows the light, and in torchlight the lit ground brightens round it.
    this.uni.uTint = { value: new THREE.Color(0.38, 0.33, 0.3) };
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, alphaMap: soleTexture(), transparent: true, depthWrite: false,
      blending: THREE.MultiplyBlending, premultipliedAlpha: true, fog: false, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: DECAL_OFFSET.factor, polygonOffsetUnits: DECAL_OFFSET.units });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uni);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aBorn; uniform float uTime, uLife; varying float vFade;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = clamp(1.0 - (uTime - aBorn) / uLife, 0.0, 1.0);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uAlpha; uniform vec3 uTint; varying float vFade;')
        .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= uAlpha * vFade;')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor = vec4(mix(vec3(1.0), uTint, diffuseColor.a), 1.0);');
    };
    mat.customProgramCacheKey = () => 'player-prints-2';
    this.mesh = new THREE.InstancedMesh(geo, mat, PRINTS.max);
    this.mesh.name = 'player-prints'; this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.n = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0);
    this.yawQ = new THREE.Quaternion(); this.pos = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1);
  }

  /** Call each tick with the player's feet position; grounded = on the ground (not jumping, not swimming). */
  update(dt, feet, { grounded = true, crouching = false } = {}) {
    this.time += dt; this.uni.uTime.value = this.time;
    const want = crouching ? PRINTS.crouchAlpha : PRINTS.alpha;
    this.uni.uAlpha.value += (want - this.uni.uAlpha.value) * Math.min(1, dt * 4);
    if (!this.last) { this.last = { x: feet.x, z: feet.z }; return; }
    const dx = feet.x - this.last.x, dz = feet.z - this.last.z, d = Math.hypot(dx, dz);
    if (d > 6) { this.last = { x: feet.x, z: feet.z }; this.walked = 0; return; }   // a teleport: no trail across it
    if (d < 1e-4) return;
    this.walked += d; this.heading = Math.atan2(dx, dz); this.last = { x: feet.x, z: feet.z };
    if (this.walked < PRINTS.stride) return;
    this.walked = Math.min(this.walked - PRINTS.stride, PRINTS.stride); this.foot = -this.foot;
    if (!grounded) return;
    const s = this.foot * PRINTS.side, h = this.heading, x = feet.x + Math.cos(h) * s, z = feet.z - Math.sin(h) * s;
    if (!PRINTS.soft.has(this.groundAt(x, z, feet.y)) || this.skip?.(x, z)) return;
    this.place(x, z, h);
  }

  /** The drawn ground's height: the terrain is a grid of flat triangles, so between its vertices it can sit a few cm
   *  off heightAt. The higher of the two ways a cell can be split (and heightAt itself), so a print is never buried. */
  surfaceY(x, z) {
    const h = this.heightAt(x, z), G = this.grid; if (!G) return h;
    const u = (x - G.origin) / G.cell, v = (z - G.origin) / G.cell, i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j;
    const X = (k) => G.origin + k * G.cell, H = (a, b) => this.heightAt(X(a), X(b));
    const h00 = H(i, j), h10 = H(i + 1, j), h01 = H(i, j + 1), h11 = H(i + 1, j + 1);
    const a = fx > fz ? h00 + fx * (h10 - h00) + fz * (h11 - h10) : h00 + fz * (h01 - h00) + fx * (h11 - h01);
    const b = fx + fz < 1 ? h00 + fx * (h10 - h00) + fz * (h01 - h00) : h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
    return Math.max(h, a, b);
  }

  place(x, z, heading) {
    const y = this.surfaceY(x, z), e = 0.25;
    this.n.set(this.heightAt(x - e, z) - this.heightAt(x + e, z), 2 * e, this.heightAt(x, z - e) - this.heightAt(x, z + e)).normalize();
    this.q.setFromUnitVectors(this.up, this.n).multiply(this.yawQ.setFromAxisAngle(this.up, heading));
    this.m.compose(this.pos.set(x, y + 0.03, z), this.q, this.one);
    const i = this.next; this.next = (i + 1) % PRINTS.max; this.count = Math.min(PRINTS.max, this.count + 1);
    this.mesh.setMatrixAt(i, this.m); this.born.setX(i, this.time);
    this.mesh.count = this.count; this.mesh.instanceMatrix.needsUpdate = true; this.born.needsUpdate = true;
    return i;
  }
}
