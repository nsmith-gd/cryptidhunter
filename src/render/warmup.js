import * as THREE from 'three';

// Warm-up (#253): build everything the first minutes will draw while the player reads the premise cards
// and the briefing, so nothing is built in the middle of play (the hitches: shaders compiled the first
// time something comes into view, textures and meshes uploaded on first sight, the creature and the
// cave-in rubble built at the moment they appear).
//   const w = warmUp({ renderer, scene, camera, target, before, after, sounds, onProgress });
//   w.done -> Promise; w.progress 0..1; w.report (what it built, how long it took)
// Steps, each its own frame or two so the page stays responsive:
//   1. compile: every material in the scene (hidden ones too: the creature, rubble, scare props, the
//      camera raised) with renderer.compileAsync, in the state the game renders in (into the post chain's
//      target, no tone mapping, the look-only lights shown: before()/after()), so the programs match.
//   2. textures: upload every texture the scene's materials use.
//   3. one full render with everything shown and nothing culled: uploads every mesh and builds the
//      shadow-map shaders for every caster.
//   4. sounds: wait for the clips (sounds(): a list of promises) to load and decode.
// Hidden objects are shown only inside each synchronous step and hidden again before it returns, so
// nothing ever flashes on screen and the game's own visibility changes are never overwritten.

const TEXTURE_KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap', 'bumpMap', 'lightMap', 'envMap', 'specularMap', 'displacementMap'];
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

function texturesOf(root) {
  const set = new Set();
  const add = (t) => { if (t?.isTexture && !t.isRenderTargetTexture) set.add(t); };
  root.traverse((o) => {
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const k of TEXTURE_KEYS) add(m[k]);
      if (m.uniforms) for (const u of Object.values(m.uniforms)) { add(u?.value); if (Array.isArray(u?.value)) u.value.forEach(add); }
    }
  });
  return [...set];
}

/** Show every hidden non-light object and switch culling off; returns undo(). */
function exposeAll(root) {
  const shown = [], culled = [];
  root.traverse((o) => {
    if (!o.visible && !o.isLight) { o.visible = true; shown.push(o); }
    if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); }
  });
  return () => { for (const o of shown) o.visible = false; for (const o of culled) o.frustumCulled = true; };
}

export function warmUp({ renderer, scene, camera, target = null, before = () => {}, after = () => {}, sounds = () => [], onProgress = () => {} }) {
  const w = { progress: 0, report: { shaders: 0, textures: 0, ms: {} }, ready: false };
  const step = (p) => { w.progress = p; try { onProgress(p); } catch { /* the UI line is optional */ } };
  // Render exactly as the post chain does: into its target, with no tone mapping (the post pass does it).
  const asGame = (f) => {
    const rt = renderer.getRenderTarget(), tm = renderer.toneMapping;
    renderer.setRenderTarget(target); renderer.toneMapping = THREE.NoToneMapping; before();
    try { return f(); } finally { after(); renderer.setRenderTarget(rt); renderer.toneMapping = tm; }
  };
  const time = async (name, f) => { const t = performance.now(); await f(); w.report.ms[name] = Math.round(performance.now() - t); };
  w.done = (async () => {
    step(0.02);
    await nextFrame();
    const p0 = renderer.info.programs?.length ?? 0;
    // 1. Shaders. The programs are created synchronously inside compileAsync; it then waits (without
    // blocking) until the driver has linked them all.
    await time('compile', async () => {
      let pending;
      // compile() covers hidden objects by itself but counts only the lights shown right now, so the light
      // stand-ins (keepLightCount) are synced first, as a render would.
      asGame(() => { scene.onBeforeRender?.(renderer, scene, camera, target); pending = renderer.compileAsync(scene, camera, scene); });
      await pending;
    });
    step(0.45);
    // 2. Textures, a few per frame.
    await time('textures', async () => {
      const tex = texturesOf(scene);
      w.report.textures = tex.length;
      for (let i = 0; i < tex.length; i++) {
        renderer.initTexture(tex[i]);
        if (i % 6 === 5) { step(0.45 + 0.25 * (i / tex.length)); await nextFrame(); }
      }
    });
    step(0.7);
    await nextFrame();
    // 3. Render everything once, nothing hidden or culled: every mesh uploaded, every shadow shader built.
    // In slices over several frames (a spare layer picks each slice's meshes; every light stays in the
    // count, so the programs are the game's), so no single frame behind the cards is long.
    await time('render', async () => {
      const draw = [], lights = [], casters = [];
      scene.traverse((o) => { if (o.isLight) lights.push(o); else if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { draw.push(o); if (o.castShadow) casters.push(o); } });
      const SLICES = 8, per = Math.ceil(draw.length / SLICES), L = 31;
      for (let k = 0; k < SLICES; k++) {
        const slice = draw.slice(k * per, (k + 1) * per);
        if (!slice.length) break;
        asGame(() => {
          const undo = exposeAll(scene), camMask = camera.layers.mask, shadowAuto = renderer.shadowMap.autoUpdate;
          // #284 The shadow pass tests each caster's layers against the *camera's* (three r170 WebGLShadowMap), not
          // layer 0: so the slice that draws the shadow maps carries every caster too, or each caster outside it
          // compiled its shadow-depth shader the first time it stood in a shadow in play (the creature's fur at the reveal).
          const masks = new Map([...lights, ...slice, ...(k === 0 ? casters : [])].map((o) => [o, o.layers.mask]));
          try {
            for (const o of masks.keys()) o.layers.enable(L);
            camera.layers.set(L);
            // The shadow maps are drawn on the first slice only (with every caster in it, above).
            if (k === 0) scene.traverse((o) => { if (o.isLight && o.castShadow && o.shadow && o.shadow.autoUpdate === false) o.shadow.needsUpdate = true; });
            else renderer.shadowMap.autoUpdate = false;
            renderer.render(scene, camera);
          } finally {
            for (const [o, m] of masks) o.layers.mask = m;
            camera.layers.mask = camMask; renderer.shadowMap.autoUpdate = shadowAuto; undo();
          }
        });
        step(0.7 + 0.15 * ((k + 1) / SLICES));
        await nextFrame();
      }
      // Static shadow maps were drawn with every hidden thing shown (the creature in its den, the rubble):
      // have the next real frame draw them again with only what is really there.
      scene.traverse((o) => { if (o.isLight && o.castShadow && o.shadow && o.shadow.autoUpdate === false) o.shadow.needsUpdate = true; });
    });
    w.report.shaders = (renderer.info.programs?.length ?? 0) - p0;
    step(0.85);
    // 4. Sounds.
    await time('sounds', async () => {
      const list = sounds();
      let n = 0;
      await Promise.all(list.map((p) => Promise.resolve(p).catch(() => null).then(() => { n++; step(0.85 + 0.15 * (n / list.length)); })));
      w.report.sounds = list.length;
    });
    w.ready = true;
    step(1);
    return w.report;
  })();
  return w;
}

/**
 * Lights inside something that hides and shows (the creature's eye light rides on its head) drop out of the
 * scene's light count while it is hidden, and three.js recompiles every material when that count changes:
 * the hitch the moment it appears. A stand-in light of the same kind (dark) takes its place whenever it
 * is hidden, so the count never changes. Call keepLightCount(scene, lights) once; it hooks the scene's
 * onBeforeRender (before the lights are gathered).
 */
export function keepLightCount(scene, lights) {
  const shown = (o) => { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === scene) return true; } return false; };
  const slots = lights.filter(Boolean).map((l) => {
    const s = l.isSpotLight ? new THREE.SpotLight(0x000000, 0) : new THREE.PointLight(0x000000, 0);
    s.name = `light-slot:${l.name || l.type}`; s.castShadow = false; scene.add(s);
    return { l, s };
  });
  const prev = scene.onBeforeRender;
  scene.onBeforeRender = function (...a) { for (const { l, s } of slots) s.visible = !shown(l); return prev.apply(this, a); };
  return slots.map((x) => x.s);
}
