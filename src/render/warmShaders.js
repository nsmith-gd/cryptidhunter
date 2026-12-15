// #433 Shader warm-up. Every material/object combination three.js hasn't drawn before compiles its shader the first time
// it comes into view (and again for the shadow pass): on Oro-Medonte about 30 programs compiled during play (49 at load,
// 79 by the meadow), each a stall of tens of milliseconds on a Windows browser: the frame-time spikes walking from the
// car to the meadow. This draws one frame at load with everything in the scene shown and nothing culled, through the
// game's real render path (its target, fog, lights and shadow pass), so those compiles happen behind the briefing.
// Everything is put back exactly as it was afterwards.
export function warmShaders(scene, renderer, draw) {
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
  return { programs: (renderer.info.programs?.length ?? 0) - before, ms: Math.round(performance.now() - t0) };
}
