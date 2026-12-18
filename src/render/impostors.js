import * as THREE from 'three';
import { lodFadeMaterial, NO_FADE } from './lodFade.js';
import { CROWN_FLOOR } from '../art/oroTreeKit.js';   // #473 the cards shade as the near crowns do

// #428 Mid and far level of detail for Oro-Medonte's trees and shrubs: impostors. At load every tree and shrub
// prototype is drawn once from 4 sides (flat, unlit: its own colours) into one texture atlas, and the far trees are
// drawn as crossed cards showing those pictures. Every species shares the atlas, so each tier is one draw call for the
// whole map (batched by material). Mid tier: 4 crossed cards (16 triangles), far tier: 2 (8 triangles), against about
// 600-1150 for a full tree. Tiers crossfade by distance through the screen-door dither of lodFade.js: no pops.
// The cards are lit like the near leaves (Lambert, with normals bent up and out, so a card shades like a round crown,
// not a flat board), so they follow the day and the night. Each instance's colour carries its atlas cell and its tint.
// #473 From the fire lookout's deck you look down on the far trees, where crossed upright cards thin to a cross: each
// prototype is also drawn from straight above, and every tier carries that top-down picture as a flat card across the
// crown (seen from the ground it is edge-on and drops out; from above it fills the crown). The cards take the near
// crowns' own shading steps (a lit top, a darker underside, the evening's floor), so a tree keeps its colour as it
// hands over; the bands and the far tier's fade into the haze are tuned from the deck (no tree changes form there).

export const LOD = {
  tree: { mid: [58, 78], far: [130, 160] },    // full tree -> 4 cards over 58-78 m, 4 -> 2 cards over 130-160 m (#473 wider bands)
  shrub: { mid: [38, 48], far: [60, 70] },     // bushes and saplings (gone by the cover reach, 80 m)
  margin: 6,                                   // the cull hands an instance to both tiers this far round a band
  endFade: 40,                                 // #473 the far tier dissolves over its last 40 m (into the haze), never a hard edge
};
export const TREE_KIT = /^kit-(maple|oak|beech|whitePine|hemlock|birch|aspen|cedar|pine|snag|youngPine)(:|$)/;
export const SHRUB_KIT = /^kit-(bush|sapling)(:|$)/;
export const ATLAS = { cell: [64, 128], cols: 20 };
export const VIEWS = 4;   // pictures per prototype, every 45 degrees round it
export const SLOTS = VIEWS + 1;   // #473 plus one from straight above (atlas slot VIEWS)
export const TOP = { y: 0.62 };   // #473 the top card's height up the tree (a share of its bounds)
export const TIER_VIEWS = { mid: [0, 1, 2, 3], far: [0, 2] };

/** The card set for a tier: per view a front and a back quad (single-sided, so each side shades with its own normal),
 *  unit size: across [-0.5, 0.5] along the view's right, up [0, 1]. Attributes: position, normal, uv, aView. */
export function impostorGeometry(views, top = true) {
  const pos = [], nor = [], uv = [], view = [], idx = [];
  if (top) {   // #473 a flat card across the crown, facing up, showing the top-down picture (u along +x, v up the -z way)
    for (const [x, z] of [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]]) { pos.push(x, TOP.y, z); nor.push(0, 1, 0); uv.push(x + 0.5, 0.5 - z); view.push(VIEWS); }
    idx.push(0, 1, 2, 0, 2, 3);
  }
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
  const [cw, ch] = ATLAS.cell, cols = ATLAS.cols, n = protos.length * SLOTS, rows = Math.max(1, Math.ceil(n / cols));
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
    for (let k = 0; k < SLOTS; k++) {
      const c = p * SLOTS + k, x = (c % cols) * cw, y = Math.floor(c / cols) * ch, a = k * Math.PI / VIEWS;
      if (k === VIEWS) {   // #473 from straight above: screen right is +x, screen up is -z (the cell stretches it; the card's UVs undo that)
        cam.left = -b.r; cam.right = b.r; cam.top = b.r; cam.bottom = -b.r; cam.near = 0.1; cam.far = b.y1 - b.y0 + 20;
        cam.position.set(0, b.y1 + 10, 0); cam.up.set(0, 0, -1); cam.lookAt(0, b.y0, 0);
      } else {
      cam.left = -b.r; cam.right = b.r; cam.top = b.y1; cam.bottom = b.y0; cam.near = 0.1; cam.far = 4 * b.r + 10;
      cam.position.set(Math.sin(a) * (2 * b.r + 5), 0, Math.cos(a) * (2 * b.r + 5)); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0);
      }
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
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aView;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        #if defined(USE_INSTANCING_COLOR) && defined(USE_MAP)
          float impCell = floor(instanceColor.r) * ${SLOTS.toFixed(1)} + aView;
          vMapUv = (vec2(mod(impCell, ${atlas.cols.toFixed(1)}), floor(impCell / ${atlas.cols.toFixed(1)})) + uv) / vec2(${atlas.cols.toFixed(1)}, ${atlas.rows.toFixed(1)});
        #endif`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.xyz = vec3(fract(instanceColor.r) / 0.999, instanceColor.g, instanceColor.b);
        #endif`);
    // #473 the near crowns' shading steps (oroTreeKit crownSteps): a lit top, a darker underside, the evening's floor
    sh.uniforms.uCrownFloor = CROWN_FLOOR;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uCrownFloor;').replace('#include <opaque_fragment>', `{
      float up = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
      float k = up > 0.45 ? 1.3 : up > -0.15 ? 1.0 : 0.8;
      outgoingLight = max(outgoingLight * k, diffuseColor.rgb * uCrownFloor);
    }
    #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `oroImpostor2-${atlas.cols}x${atlas.rows}`;
  return mat;
}

/** Pack an atlas cell and a tint into an instance colour (see impostorMaterial). */
export function packCell(cell, tint) { return new THREE.Color(cell + 0.999 * Math.min(1, Math.max(0, tint.r)), tint.g, tint.b); }

/**
 * Build the mid and far tiers for one class ('tree' or 'shrub') from the kit's instanced meshes (one per prototype
 * part; parts of a prototype share their instances). Returns [{ mesh, lod, from, tier }] for the cull.
 */
export function buildImpostorTiers(atlas, sources, cls, parent) {
  const band = LOD[cls], base = impostorMaterial(atlas), list = [];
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
    const lod = tier === 'mid' ? [band.mid[0], band.mid[1], band.far[0], band.far[1]] : [band.far[0], band.far[1], 1e5, 1e5 + 1];   // the far tier's end fade is set live by the cull (#473)
    mesh.material = lodFadeMaterial(base, lod);
    mesh.name = `lod-${cls}-${tier}`; mesh.castShadow = false; mesh.receiveShadow = true;
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    // #465 Drawing only: the kit's own trees answer sight lines. These cards are each tree's whole crown wide (10-17 m),
    // so with the hidden sources counted as solid (#434) the card of a tree beside you blocked every photo past it.
    mesh.raycast = () => {};
    parent.add(mesh);
    list.push({ mesh, lod, from: (tier === 'mid' ? band.mid[0] : band.far[0]) - LOD.margin, tier });
  }
  return list;
}
export { NO_FADE };
