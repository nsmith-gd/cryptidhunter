// #433 Shader warm-up. Every material/object combination three.js hasn't drawn before compiles its shader the first time
// it comes into view (and again for the shadow pass): on Oro-Medonte about 30 programs compiled during play (49 at load,
// 79 by the meadow), each a stall of tens of milliseconds on a Windows browser: the frame-time spikes walking from the
// car to the meadow. This draws one frame at load with everything in the scene shown and nothing culled, through the
// game's real render path (its target, fog, lights and shadow pass), so those compiles happen behind the briefing.
// Everything is put back exactly as it was afterwards.
// #446 That frame's shadow pass still left some shadow variants for later: the near-tier twins' alpha-cut moss caps
// (instanced, alpha-tested, back faces) compiled their shadow shader on the trail toward the lower campsite (a stall on
// the way in). So every shadow caster's shadow material is also compiled directly (warmShadowDepth), the way three.js
// builds it for the shadow pass, whatever that frame did or didn't draw.
import * as THREE from 'three';

export function warmShaders(scene, renderer, draw, camera = null) {
  const saved = [];
  scene.traverse((o) => {
    if (o.isLight || o.isCamera || o === scene) return;
    saved.push([o, o.visible, o.frustumCulled, o.isInstancedMesh ? o.count : null]);
    o.visible = true; o.frustumCulled = false;
    if (o.isInstancedMesh && o.count === 0 && o.instanceMatrix.count > 0) o.count = 1;
  });
  const before = renderer.info.programs?.length ?? 0, t0 = performance.now();
  const shadowAuto = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.needsUpdate = true;
  try { draw(); } finally {
    for (const [o, v, f, c] of saved) { o.visible = v; o.frustumCulled = f; if (c != null) o.count = c; }
    renderer.shadowMap.autoUpdate = shadowAuto; renderer.shadowMap.needsUpdate = true;
  }
  const shadows = camera ? warmShadowDepth(scene, renderer, camera) : 0;
  return { programs: (renderer.info.programs?.length ?? 0) - before, shadows, ms: Math.round(performance.now() - t0) };
}

const SHADOW_SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };

/**
 * #446 Compile the shadow pass's depth shader for every kind of shadow caster in the scene: for each caster (mesh or
 * instanced mesh, with or without instance colours) and each of its materials, a stand-in with the depth material
 * three.js's shadow map would draw it with (its map, alpha map, alpha test, displacement and shadow side copied, RGBA
 * depth packing), compiled with the scene's lights into a render target like the shadow map's. The stand-ins' materials
 * are kept (not disposed) so their programs stay cached for the real shadow pass to pick up. Returns how many kinds.
 */
export function warmShadowDepth(scene, renderer, camera) {
  if (!renderer.compile || !renderer.shadowMap?.enabled) return 0;
  const target = new THREE.Scene(), seen = new Set();
  scene.traverse((o) => {
    if (!o.isMesh || !o.castShadow || o.isSkinnedMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || m.visible === false) continue;
      const side = m.shadowSide ?? SHADOW_SIDE[m.side];
      const key = [o.isInstancedMesh, !!o.instanceColor, m.map?.uuid ?? '', m.alphaMap?.uuid ?? '', m.alphaTest > 0, side, !!m.displacementMap,
        o.geometry.morphAttributes?.position?.length ?? 0, Object.keys(o.geometry.attributes).join()].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      Object.assign(d, { map: m.map ?? null, alphaMap: m.alphaMap ?? null, alphaTest: m.alphaTest, side,
        displacementMap: m.displacementMap ?? null, displacementScale: m.displacementScale ?? 1, displacementBias: m.displacementBias ?? 0 });
      const proxy = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, d, 1) : new THREE.Mesh(o.geometry, d);
      if (o.isInstancedMesh && o.instanceColor) proxy.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3);
      if (o.morphTargetInfluences) proxy.morphTargetInfluences = o.morphTargetInfluences.slice();
      proxy.frustumCulled = false;
      target.add(proxy);
    }
  });
  // compile(objects, camera, lightsFrom): the stand-ins with the scene's lights; no fog or environment (the shadow pass
  // draws with an empty scene) and into a render target (no tone mapping, linear output), so the cache keys match
  const rt = new THREE.WebGLRenderTarget(4, 4), prev = renderer.getRenderTarget(), fog = scene.fog, env = scene.environment;
  try { scene.fog = null; scene.environment = null; renderer.setRenderTarget(rt); renderer.compile(target, camera, scene); }
  finally { scene.fog = fog; scene.environment = env; renderer.setRenderTarget(prev); rt.dispose(); }
  warmShadowDepth.kept = target;   // the stand-ins' materials hold the programs
  return seen.size;
}
