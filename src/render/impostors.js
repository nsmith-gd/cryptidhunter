import * as THREE from 'three';
import { lodFadeMaterial, NO_FADE } from './lodFade.js';

// #428 Mid and far level of detail for Oro-Medonte's trees and shrubs: impostors. At load every tree and shrub
// prototype is drawn once from 4 sides (flat, unlit: its own colours) into one texture atlas, and the far trees are
// drawn as crossed cards showing those pictures. Every species shares the atlas, so each tier is one draw call for the
// whole map (batched by material). Mid tier: 4 crossed cards (16 triangles), far tier: 2 (8 triangles), against about
// 600-1150 for a full tree. Tiers crossfade by distance through the screen-door dither of lodFade.js: no pops.
// The cards are lit like the near leaves (Lambert, with normals bent up and out, so a card shades like a round crown,
// not a flat board), so they follow the day and the night. Each instance's colour carries its atlas cell and its tint.

export const LOD = {
  tree: { mid: [60, 75], far: [130, 150], cull: 260 },    // full tree -> 4 cards over 60-75 m, 4 -> 2 cards over 130-150 m
  shrub: { mid: [38, 48], far: [60, 70], cull: 260 },     // bushes and saplings
  margin: 6,                                   // the cull hands an instance to both tiers this far round a band
  // #473 the far cards no longer stop dead at the cull's reach (which moves: the fog, and the fire tower's deck stretches
  // it 1.8x as you step off the ladder): they dissolve through the same ordered dither over their last `end` metres
  end: 40,
  // #473 on the fire tower deck the bands move out with the reach: at the deck's full lift (1.8x) by `deck` (1.5x), so the
  // hand-over is 90-110 m and 195-225 m, out where a tree is a few render pixels across (at 60-75 m it was a ring right
  // under the deck where the dither read as a hatch). On the ground they stay put (the 1 M triangle budget).
  deck: 1.5, deckLift: 1.8,
};
/** #473 How far the bands are stretched at a cull lift (1 on the ground .. LOD.deck at the deck's full lift). */
export function bandScale(lift = 1) { return 1 + (LOD.deck - 1) * Math.min(1, Math.max(0, (lift - 1) / (LOD.deckLift - 1))); }

/**
 * #473 The tiers of one class as drawn: for each, its fade (lod: [lo0, lo1, hi0, hi1] metres) and the cull's window
 * (from, r: the instances it is sent). `reach`: the cull's live reach for the far tier (its cull x the deck's lift,
 * capped by the fog). The far tier's dissolve ends `margin` short of it, so a tree the cull hasn't re-sent yet (it
 * rebuilds every few metres) has already faded. The same numbers drive the shaders, the cull and the tests.
 */
export function tierPlan(cls, reach = LOD[cls].cull, scale = 1) {
  const c = LOD[cls], b = { mid: c.mid.map((v) => v * scale), far: c.far.map((v) => v * scale) }, M = LOD.margin, endHi = Math.max(b.far[1] + 1, reach - M), endLo = Math.max(b.far[1], endHi - LOD.end);
  return {
    full: { lod: [-2, -1, b.mid[0], b.mid[1]], from: 0, r: b.mid[1] + M },
    mid: { lod: [b.mid[0], b.mid[1], b.far[0], b.far[1]], from: Math.max(0, b.mid[0] - M), r: b.far[1] + M },
    far: { lod: [b.far[0], b.far[1], endLo, endHi], from: Math.max(0, b.far[0] - M), r: reach },
  };
}
export const TREE_KIT = /^kit-(maple|oak|beech|whitePine|hemlock|birch|aspen|cedar|pine|snag|youngPine)(:|$)/;
export const SHRUB_KIT = /^kit-(bush|sapling)(:|$)/;
export const ATLAS = { cell: [64, 128], cols: 20 };
/** #473 the card's soft edge: atlas alpha below [0] is cut, above [1] kept, between dithered (see impostorMaterial). */
export const IMP_EDGE = [0.25, 0.75];
export const VIEWS = 4;   // pictures per prototype, every 45 degrees round it
export const TIER_VIEWS = { mid: [0, 1, 2, 3], far: [0, 2] };

/** The card set for a tier: per view a front and a back quad (single-sided, so each side shades with its own normal),
 *  unit size: across [-0.5, 0.5] along the view's right, up [0, 1]. Attributes: position, normal, uv, aView. */
export function impostorGeometry(views) {
  const pos = [], nor = [], uv = [], view = [], idx = [];
  for (const k of views) {
    const a = k * Math.PI / VIEWS, dir = [Math.sin(a), 0, Math.cos(a)], right = [Math.cos(a), 0, -Math.sin(a)];
    for (const side of [1, -1]) {
      const base = pos.length / 3;
      for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
        pos.push(right[0] * x, y, right[2] * x);
        const n = [right[0] * x * 1.1 + dir[0] * 0.5 * side, 0.35 + 0.65 * y, right[2] * x * 1.1 + dir[2] * 0.5 * side], l = Math.hypot(...n);
        nor.push(n[0] / l, n[1] / l, n[2] / l); uv.push(x + 0.5, y); view.push(k);
      }
      if (side > 0) idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      else idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aView', new THREE.Float32BufferAttribute(view, 1));
  g.setIndex(idx);
  return g;
}

/** Bounds of a prototype about its own trunk axis: r (furthest reach sideways), y0, y1. */
export function protoBounds(parts) {
  let r = 0.1, y0 = Infinity, y1 = -Infinity;
  for (const { geo } of parts) {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); r = Math.max(r, Math.hypot(x, z)); if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return { r: r * 1.02, y0, y1: y1 + 0.05 };
}

/**
 * Draw each prototype from its VIEWS sides into one atlas. protos: [{ key, parts: [{ geo, mat }] }].
 * Returns { texture, cols, rows, cell: Map key -> index, bounds: Map key -> { r, y0, y1 } }.
 */
export function bakeImpostors(renderer, protos) {
  const [cw, ch] = ATLAS.cell, cols = ATLAS.cols, n = protos.length * VIEWS, rows = Math.max(1, Math.ceil(n / cols));
  const rt = new THREE.WebGLRenderTarget(cols * cw, rows * ch, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.NearestFilter });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(), basics = new Map();
  const flat = (m) => {
    if (!basics.has(m)) basics.set(m, new THREE.MeshBasicMaterial({ map: m.map ?? null, color: m.color ?? 0xffffff, alphaTest: m.alphaTest || 0, side: THREE.DoubleSide, vertexColors: !!m.vertexColors, fog: false }));
    return basics.get(m);
  };
  const was = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear, shadows: renderer.shadowMap.autoUpdate };
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
  rt.scissorTest = false; rt.viewport.set(0, 0, cols * cw, rows * ch); renderer.setRenderTarget(rt); renderer.clear();
  const cell = new Map(), bounds = new Map();
  protos.forEach(({ key, parts }, p) => {
    const b = protoBounds(parts); bounds.set(key, b); cell.set(key, p);
    scene.clear();
    for (const { geo, mat } of parts) scene.add(new THREE.Mesh(geo, flat(Array.isArray(mat) ? mat[0] : mat)));
    for (let k = 0; k < VIEWS; k++) {
      const c = p * VIEWS + k, x = (c % cols) * cw, y = Math.floor(c / cols) * ch, a = k * Math.PI / VIEWS;
      cam.left = -b.r; cam.right = b.r; cam.top = b.y1; cam.bottom = b.y0; cam.near = 0.1; cam.far = 4 * b.r + 10;
      cam.position.set(Math.sin(a) * (2 * b.r + 5), 0, Math.cos(a) * (2 * b.r + 5)); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0);
      cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      rt.viewport.set(x, y, cw, ch); rt.scissor.set(x, y, cw, ch); rt.scissorTest = true;
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
    }
  });
  rt.scissorTest = false;
  renderer.setRenderTarget(was.target); renderer.setClearColor(was.color, was.alpha); renderer.autoClear = was.auto; renderer.shadowMap.autoUpdate = was.shadows;
  for (const m of basics.values()) m.dispose();
  return { texture: rt.texture, target: rt, cols, rows, cell, bounds };
}

/** The impostor material: Lambert-lit atlas cards; each instance's colour is (cell + 0.999 * tint.r, tint.g, tint.b). */
export function impostorMaterial(atlas) {
  const mat = new THREE.MeshLambertMaterial({ map: atlas.texture, alphaTest: 0.5, side: THREE.FrontSide });
  mat.onBeforeCompile = (sh) => {
    // #473 a soft silhouette without blending: the atlas is mipmapped, so a crown's edge carries part alpha; it is cut by
    // the screen-locked 4x4 ordered dither (the look's own) instead of one hard 0.5 step, so far crowns stay feathery
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        float impBayer(vec2 p) { ivec2 q = ivec2(mod(p, 4.0)); int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[q.x + q.y * 4]) + 0.5) / 16.0; }`)
      .replace('#include <alphatest_fragment>', `if (clamp((diffuseColor.a - ${IMP_EDGE[0].toFixed(2)}) / ${(IMP_EDGE[1] - IMP_EDGE[0]).toFixed(2)}, 0.0, 1.0) <= impBayer(gl_FragCoord.xy)) discard;`);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aView;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        #if defined(USE_INSTANCING_COLOR) && defined(USE_MAP)
          float impCell = floor(instanceColor.r) * ${VIEWS.toFixed(1)} + aView;
          vMapUv = (vec2(mod(impCell, ${atlas.cols.toFixed(1)}), floor(impCell / ${atlas.cols.toFixed(1)})) + uv) / vec2(${atlas.cols.toFixed(1)}, ${atlas.rows.toFixed(1)});
        #endif`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.xyz = vec3(fract(instanceColor.r) / 0.999, instanceColor.g, instanceColor.b);
        #endif`);
  };
  mat.customProgramCacheKey = () => `oroImpostor${atlas.cols}x${atlas.rows}|soft`;
  return mat;
}

/** Pack an atlas cell and a tint into an instance colour (see impostorMaterial). */
export function packCell(cell, tint) { return new THREE.Color(cell + 0.999 * Math.min(1, Math.max(0, tint.r)), tint.g, tint.b); }

/**
 * Build the mid and far tiers for one class ('tree' or 'shrub') from the kit's instanced meshes (one per prototype
 * part; parts of a prototype share their instances). Returns [{ mesh, lod, from, tier }] for the cull.
 */
export function buildImpostorTiers(atlas, sources, cls, parent) {
  const base = impostorMaterial(atlas), list = [];
  const m = new THREE.Matrix4(), t = new THREE.Matrix4(), c = new THREE.Color(), white = new THREE.Color(1, 1, 1);
  for (const tier of ['mid', 'far']) {
    let n = 0; for (const im of sources) n += im.count;
    const mesh = new THREE.InstancedMesh(impostorGeometry(TIER_VIEWS[tier]), null, Math.max(1, n));
    let j = 0;
    for (const im of sources) {
      const key = im.name.replace(/^kit-/, ''), b = atlas.bounds.get(key), cell = atlas.cell.get(key);
      if (!b) continue;
      t.makeScale(2 * b.r, b.y1 - b.y0, 2 * b.r).setPosition(0, b.y0, 0);
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m); m.multiply(t); mesh.setMatrixAt(j, m);
        if (im.instanceColor) im.getColorAt(i, c); else c.copy(white);
        mesh.setColorAt(j, packCell(cell, c)); j++;
      }
    }
    mesh.count = j;
    const plan = tierPlan(cls), lod = plan[tier].lod;
    mesh.material = lodFadeMaterial(base, lod);
    mesh.name = `lod-${cls}-${tier}`; mesh.castShadow = false; mesh.receiveShadow = true;
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    // #465 Drawing only: the kit's own trees answer sight lines. These cards are each tree's whole crown wide (10-17 m),
    // so with the hidden sources counted as solid (#434) the card of a tree beside you blocked every photo past it.
    mesh.raycast = () => {};
    parent.add(mesh);
    list.push({ mesh, lod, from: plan[tier].from, tier, cls });
  }
  return list;
}
export { NO_FADE };

/**
 * #473 How close each species' impostor comes to its model, lit by the map's own lights (`lights`: the scene's
 * hemisphere / ambient / directional lights, cloned here). Each prototype is drawn alone at `dist` metres, once as the
 * real model (its kit material, one instance) and once as its mid-tier card, into a small target; the mean colour
 * (0..255) of the covered pixels of each is compared. Returns [{ key, model, card, diff, cover }] (diff: the largest
 * channel difference; cover: the card's covered pixels over the model's, its silhouette area ratio).
 */
export function impostorColourCheck(renderer, atlas, protos, lights, { dist = 70, size = 96 } = {}) {
  const rt = new THREE.WebGLRenderTarget(size, size), scene = new THREE.Scene(), buf = new Uint8Array(size * size * 4);
  for (const l of lights) {
    const c = l.clone();
    if (l.isDirectionalLight) { const dir = new THREE.Vector3().subVectors(l.getWorldPosition(new THREE.Vector3()), l.target.getWorldPosition(new THREE.Vector3())).normalize(); c.position.copy(dir.multiplyScalar(100)); c.castShadow = false; scene.add(c.target); c.target.position.set(0, 0, 0); }
    scene.add(c);
  }
  const was = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
  const cardMat = impostorMaterial(atlas), cam = new THREE.PerspectiveCamera(20, 1, 1, dist * 3), id = new THREE.Matrix4(), white = new THREE.Color(1, 1, 1);
  const mean = (obj) => {
    scene.add(obj); renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, size, size, buf); scene.remove(obj);
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < buf.length; i += 4) if (buf[i + 3] > 0) { r += buf[i]; g += buf[i + 1]; b += buf[i + 2]; n++; }
    return n ? { rgb: [r / n, g / n, b / n], n } : { rgb: [0, 0, 0], n: 0 };
  };
  const out = [];
  for (const { key, parts } of protos) {
    const bnd = atlas.bounds.get(key), cell = atlas.cell.get(key);
    if (!bnd || cell == null) { out.push({ key, missing: true }); continue; }
    const h = bnd.y1 - bnd.y0, cy = (bnd.y0 + bnd.y1) / 2, fov = 2 * Math.atan(Math.max(h, 2 * bnd.r) * 0.55 / dist) * 180 / Math.PI;
    cam.fov = fov; cam.position.set(0, cy, dist); cam.lookAt(0, cy, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const model = new THREE.Group();
    for (const { geo, mat } of parts) { const im = new THREE.InstancedMesh(geo, mat, 1); im.setMatrixAt(0, id); im.setColorAt(0, white); model.add(im); }
    const card = new THREE.InstancedMesh(impostorGeometry(TIER_VIEWS.mid), cardMat, 1);
    card.setMatrixAt(0, new THREE.Matrix4().makeScale(2 * bnd.r, h, 2 * bnd.r).setPosition(0, bnd.y0, 0)); card.setColorAt(0, packCell(cell, white));
    const a = mean(model), c = mean(card);
    card.geometry.dispose(); card.dispose();
    out.push({ key, model: a.rgb.map(Math.round), card: c.rgb.map(Math.round), diff: Math.round(Math.max(...a.rgb.map((v, i) => Math.abs(v - c.rgb[i])))), cover: a.n ? +(c.n / a.n).toFixed(2) : 0 });
  }
  renderer.setRenderTarget(was.target); renderer.setClearColor(was.color, was.alpha);
  rt.dispose(); cardMat.dispose();
  return out;
}
