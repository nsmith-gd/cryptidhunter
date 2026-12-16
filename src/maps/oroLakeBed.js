// #427 Bass Lake past the weed line: the deep bed is dressed so diving off the shelf finds something. Sunken logs and
// one waterlogged fallen tree lying down the drop-off, half-buried granite boulders, mussel and pebble patches, and faint
// light shafts slanting down from the surface (seen only from under the water). The tall pondweed and milfoil stands are
// flora (oroFlora.js, placed by the map). Everything is instanced or merged: one draw call per part.
//   buildLakeBed({ heightAt, lake, waterY, shoreR, lakeSD, from, rand }) -> { group, shafts, stats, logs, boulders }
// `from` is where the Lake shore spot looks out from: the fallen tree and the first boulders lie off it, past the weed line.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pixelTexture, pixelMaterial } from '../art/pixelTex.js';
import { terrainGraniteTexture } from '../art/oroTerrainTex.js';
import { limb } from '../art/oroTreeKit.js';
import { jitterVerts } from '../art/forestKit.js';

export const LAKE_BED = {
  band: [16, 48],     // metres out from the shoreline that the deep dressing covers (the weed line is about 15 m out)
  logs: 14, boulders: 40, patches: 16,
  shafts: 22, shaftDepth: 6.5, shaftStrength: 0.16,   // light shafts: how many, how far down, peak opacity at the surface
};

/** Waterlogged wood, 16 x 32: dark olive-brown bark gone soft, silt settled in the fissures, a green algae skin. */
export function sunkenWoodTexture() {
  return pixelTexture('oroSunkenWood', 16, 32, (g, px, r, w, h) => {
    const P = ['#1a1812', '#2a2618', '#3a3420', '#4e4628', '#6a6234'];
    g.fillStyle = P[2]; g.fillRect(0, 0, w, h);
    for (let s = 0; s < 4; s++) { let x = Math.floor(r() * w); for (let y = 0; y < h; y++) { if (r() < 0.25) x += r() < 0.5 ? -1 : 1; px(x, y, P[0]); if (r() < 0.5) px(x + 1, y, P[1]); } }
    for (let s = 0; s < 3; s++) { let x = Math.floor(r() * w); for (let y = 0; y < h; y++) { if (r() < 0.3) x += r() < 0.5 ? -1 : 1; px(x, y, P[3]); } }
    for (let i = 0; i < 26; i++) { const x = Math.floor(r() * w), y = Math.floor(r() * h); px(x, y, P[4]); if (r() < 0.5) px(x + 1, y, P[3]); }   // algae
    for (let i = 0; i < 3; i++) { const x = Math.floor(r() * (w - 3)), y = Math.floor(r() * (h - 3)); for (let k = 0; k < 3; k++) for (let j = 0; j < 2; j++) px(x + k, y + j, '#5a5040'); }   // silt patches
  }, { seed: 4273 });
}

/** The shaft card: alpha falls from the surface (v = 1) to nothing at its foot (v = 0), soft at the sides, in 4 steps
 *  with an ordered dither between them, additive, never written to depth. Shown only while the camera is under. */
function shaftMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uColor: { value: new THREE.Color('#8a9a58') }, uStrength: { value: LAKE_BED.shaftStrength }, uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uStrength; uniform float uTime; varying vec2 vUv; varying vec3 vW;
      float bayer(vec2 p) { int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0)); int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return float(m[x + y * 4]) / 16.0; }
      void main() {
        float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
        float along = vUv.y * vUv.y;                                  // strongest at the surface, gone at the foot
        float dist = distance(cameraPosition, vW);
        float near = smoothstep(0.8, 3.0, dist) * (1.0 - smoothstep(9.0, 16.0, dist));   // not in your face; lost in the murk
        float flick = 0.85 + 0.15 * sin(uTime * 0.9 + vW.x * 0.4 + vW.z * 0.3);
        float a = across * along * near * flick;
        float q = clamp(floor(a * 4.0 + bayer(gl_FragCoord.xy)), 0.0, 4.0) / 4.0 * uStrength;
        if (q <= 0.0) discard;
        gl_FragColor = vec4(uColor * q, 1.0);
      }`,
  });
}

export function buildLakeBed({ heightAt, lake, waterY, shoreR, lakeSD, from, rand }) {
  const group = new THREE.Group(); group.name = 'oro-lakebed';
  const r = rand, v = (a, b) => a + r() * (b - a), TAU = Math.PI * 2;
  const [o0, o1] = LAKE_BED.band;
  /** a point o metres out from the shoreline at angle a about the lake centre */
  const out = (a, o) => { const d = shoreR(a) - o; return { x: lake.x + Math.cos(a) * d, z: lake.z + Math.sin(a) * d }; };
  const deep = (x, z) => waterY - heightAt(x, z);
  const toL = from ? Math.atan2(from.z - lake.z, from.x - lake.x) : r() * TAU;   // the shore spot's angle about the lake
  const pick = (near) => out(near ? toL + v(-0.35, 0.35) : r() * TAU, near ? v(o0 + 1, o0 + 12) : v(o0, o1));
  const stats = { logs: 0, tree: 0, boulders: 0, pebbles: 0, mussels: 0, shafts: 0 };
  const wood = pixelMaterial(sunkenWoodTexture(), { flatShading: true });

  // --- sunken logs: lying along the bed, sunk a third of their girth into the silt, ends following the slope ---------
  const logs = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const logGeo = new THREE.CylinderGeometry(1, 1, 1, 7, 1); logGeo.rotateZ(Math.PI / 2);   // along x
  const logMesh = new THREE.InstancedMesh(logGeo, wood, LAKE_BED.logs);
  for (let i = 0; i < LAKE_BED.logs; i++) {
    const p = pick(i < 5), len = v(3, 8), rad = v(0.14, 0.32), yaw = r() * TAU;
    const ax = Math.cos(yaw) * len / 2, az = Math.sin(yaw) * len / 2;
    const ha = heightAt(p.x - ax, p.z - az), hb = heightAt(p.x + ax, p.z + az);
    const pitch = Math.atan2(hb - ha, len);
    e.set(0, -yaw, pitch, 'YXZ'); q.setFromEuler(e);
    m4.compose(new THREE.Vector3(p.x, (ha + hb) / 2 + rad * 0.35, p.z), q, new THREE.Vector3(len, rad, rad));
    logMesh.setMatrixAt(i, m4); logs.push({ x: p.x, z: p.z, len, rad, depth: deep(p.x, p.z) });
  }
  logMesh.instanceMatrix.needsUpdate = true; logMesh.computeBoundingSphere(); logMesh.name = 'lakebed-logs';
  group.add(logMesh); stats.logs = logs.length;

  // --- one waterlogged fallen tree, crown first down the drop-off off the shore spot ---------------------------------
  {
    const base = out(toL + 0.12, o0 - 1), tip = out(toL + 0.2, o0 + 13);
    const A = new THREE.Vector3(base.x, heightAt(base.x, base.z) + 0.25, base.z), B = new THREE.Vector3(tip.x, heightAt(tip.x, tip.z) + 0.3, tip.z);
    const parts = [limb(A, A.clone().lerp(B, 0.5), 0.42, 0.3, 8), limb(A.clone().lerp(B, 0.5), B, 0.3, 0.12, 7)];
    const dir = B.clone().sub(A).normalize(), side = new THREE.Vector3(-dir.z, 0, dir.x);
    for (let k = 0; k < 7; k++) {   // bare limbs off the upper trunk, some propped on the bed, some reaching up
      const t = 0.45 + k * 0.075, p = A.clone().lerp(B, t), s = k % 2 ? 1 : -1, L = v(1.4, 3.2);
      const end = p.clone().addScaledVector(side, s * L * 0.8).addScaledVector(dir, L * 0.4).add(new THREE.Vector3(0, k % 3 === 0 ? L * 0.6 : -0.2, 0));
      end.y = Math.max(end.y, heightAt(end.x, end.z) + 0.05);
      parts.push(limb(p, end, 0.1, 0.03, 5));
    }
    const plate = new THREE.CylinderGeometry(1.1, 1.3, 0.35, 9, 1); jitterVerts(plate, 0.12, r);   // the torn root plate, half sunk
    plate.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)); plate.translate(A.x - dir.x * 0.4, A.y + 0.4, A.z - dir.z * 0.4);
    parts.push(plate.index ? plate.toNonIndexed() : plate);
    const tree = new THREE.Mesh(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); g.computeVertexNormals(); return g; })), wood);
    tree.name = 'lakebed-fallen-tree'; group.add(tree); stats.tree = 1;
    group.userData.tree = { from: base, to: tip };
  }

  // --- half-buried granite boulders (the drop-off's lip gets a cluster) -----------------------------------------------
  const bGeo = new THREE.IcosahedronGeometry(1, 0); jitterVerts(bGeo, 0.18, r); bGeo.computeVertexNormals();
  const bMat = pixelMaterial(terrainGraniteTexture({ crack: true }), { flatShading: true, color: 0x9a9a80 });   // an olive film of algae
  const bMesh = new THREE.InstancedMesh(bGeo, bMat, LAKE_BED.boulders);
  const boulders = [];
  for (let i = 0; i < LAKE_BED.boulders; i++) {
    const p = i < 10 ? out(toL + v(-0.3, 0.3), v(o0 + 0.5, o0 + 7)) : pick(i < 16);
    const s = v(0.45, 1.5);
    e.set(r() * TAU, r() * TAU, r() * TAU); q.setFromEuler(e);
    m4.compose(new THREE.Vector3(p.x, heightAt(p.x, p.z) - s * 0.3, p.z), q, new THREE.Vector3(s * v(1, 1.4), s * v(0.6, 0.85), s * v(0.9, 1.3)));
    bMesh.setMatrixAt(i, m4); boulders.push({ x: p.x, z: p.z, s, depth: deep(p.x, p.z) });
  }
  bMesh.instanceMatrix.needsUpdate = true; bMesh.computeBoundingSphere(); bMesh.name = 'lakebed-boulders';
  bMesh.castShadow = false; bMesh.receiveShadow = true;
  group.add(bMesh); stats.boulders = boulders.length;

  // --- mussel and pebble patches (one instanced mesh, coloured per instance) -----------------------------------------
  {
    const peb = new THREE.OctahedronGeometry(1, 0); jitterVerts(peb, 0.15, r);
    const per = 46, n = LAKE_BED.patches * per;
    const pm = new THREE.InstancedMesh(peb, new THREE.MeshLambertMaterial({ flatShading: true }), n);
    const PEB = ['#4a4040', '#605654', '#786c68', '#90847e', '#968670'], MUS = ['#1c1a28', '#2a2030', '#3a3448'];
    const c = new THREE.Color(); let k = 0;
    for (let p = 0; p < LAKE_BED.patches; p++) {
      const at = pick(p < 6), rad = v(0.8, 2.2);
      for (let j = 0; j < per; j++, k++) {
        const a = r() * TAU, d = Math.sqrt(r()) * rad, x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d, mussel = j % 3 === 0;
        const s = mussel ? v(0.05, 0.08) : v(0.04, 0.11);
        e.set(mussel ? v(-0.5, 0.5) : r(), r() * TAU, mussel ? v(0.8, 1.2) : r()); q.setFromEuler(e);   // mussels stand half upright in the silt
        m4.compose(new THREE.Vector3(x, heightAt(x, z) + s * 0.2, z), q, mussel ? new THREE.Vector3(s * 0.55, s * 1.4, s * 0.4) : new THREE.Vector3(s, s * 0.55, s * 0.9));
        pm.setMatrixAt(k, m4); pm.setColorAt(k, c.set(mussel ? MUS[j % MUS.length] : PEB[Math.floor(r() * PEB.length)]));
        if (mussel) stats.mussels++; else stats.pebbles++;
      }
    }
    pm.instanceMatrix.needsUpdate = true; pm.instanceColor.needsUpdate = true; pm.computeBoundingSphere(); pm.name = 'lakebed-patches';
    group.add(pm);
  }

  // --- light shafts from the surface, over the shelf and the drop-off ------------------------------------------------
  const shafts = new THREE.Group(); shafts.name = 'lakebed-shafts'; shafts.visible = false;
  {
    const mat = shaftMaterial(), geos = [], slant = new THREE.Vector3(0.28, -1, 0.12).normalize();
    for (let i = 0; i < LAKE_BED.shafts; i++) {
      const p = out(i < 9 ? toL + v(-0.3, 0.3) : r() * TAU, v(8, 34)), wdt = v(0.6, 1.6), len = LAKE_BED.shaftDepth * v(0.7, 1.1);
      for (let k = 0; k < 2; k++) {   // two crossed planes: a volume from any side
        const g = new THREE.PlaneGeometry(wdt, len); g.translate(0, -len / 2, 0); g.rotateY(k * Math.PI / 2 + r());
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), slant));
        g.translate(p.x, waterY - 0.05, p.z); geos.push(g);
      }
    }
    const m = new THREE.Mesh(mergeGeometries(geos), mat); m.frustumCulled = false; m.renderOrder = 4;
    m.onBeforeRender = () => { mat.uniforms.uTime.value = performance.now() / 1000; };
    shafts.add(m); stats.shafts = LAKE_BED.shafts;
  }
  group.add(shafts);
  group.userData.stats = stats;
  return { group, shafts, stats, logs, boulders };
}
