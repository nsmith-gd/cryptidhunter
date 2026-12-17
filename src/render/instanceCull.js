import * as THREE from 'three';
import { lodFadeMaterial, lodHash, thinAt, NO_FADE } from './lodFade.js';
import { bakeImpostors, buildImpostorTiers, impostorColourCheck, tierPlan, bandScale, LOD, TREE_KIT, SHRUB_KIT } from './impostors.js';

// #420 Distance and view culling for the big instanced kits (Oro-Medonte's forest kit and flora).
// An InstancedMesh draws every instance, and its one bounding sphere spans the whole map, so three.js can never cull
// it: every tree, fern and bush on the 720 m map was drawn every frame (about 9.4 M triangles at the meadow), most of
// them lost in the fog or behind you. Each source mesh gets a render-only twin that shares its geometry and material
// and holds only the instances that can be seen: within `radius` of the camera, and either within `near` metres or
// inside a wide cone round the view direction. The twin is rebuilt when the camera moves a few metres or turns, or
// when the source's instances change (trample, the gym hiding plants). The source keeps every instance, unchanged,
// for raycasts and anything that reads it; it just isn't drawn (visible = false).
export const CULL = { step: 4, turn: 0.2, near: 40, coneCos: 0.26, enabled: true,
  // #416 (1) nothing is drawn past where the fog has swallowed it (FogExp2 at 99.5 %: 2.3 / density; the day fog of
  // 0.009 still reaches the 255 m of #420, last light's 0.019 stops at 120 m). (2) Only instances inside the shadow
  // box cast shadows (the moon's 70 m box round the player, the 30 m torch); past shadowR a second twin draws them
  // shadowless. (3) Ground cover thins with distance: from thin[0] m out to its range, up to thin[1] of the instances
  // drop (the same ones every time, so nothing flickers); in the fog the far cover reads as a texture, not as plants.
  fogReach: 2.3, shadowR: 52, thin: [28, 0.6] };

const GRID = 24;   // #433 metres per bucket cell
/** #433 Bucket a source's visible instances into map cells (rebuilt only when its instances change). */
function bucket(it, a, ox, oz) {
  const n = it.im.count; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity, ms = 0;
  const live = [];
  for (let i = 0; i < n; i++) {
    const o = i * 16;
    if (a[o] === 0 && a[o + 1] === 0 && a[o + 2] === 0) continue;   // a hidden (zero-scaled) instance
    live.push(i);
    const x = a[o + 12] + ox, z = a[o + 14] + oz, y = a[o + 13];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; if (y < y0) y0 = y; if (y > y1) y1 = y;
    const s = Math.max(Math.hypot(a[o], a[o + 1], a[o + 2]), Math.hypot(a[o + 4], a[o + 5], a[o + 6]), Math.hypot(a[o + 8], a[o + 9], a[o + 10]));
    if (s > ms) ms = s;
  }
  if (!live.length) { x0 = z0 = x1 = z1 = y0 = y1 = 0; }
  const nx = Math.max(1, Math.ceil((x1 - x0) / GRID) + 1), nz = Math.max(1, Math.ceil((z1 - z0) / GRID) + 1), lists = new Array(nx * nz);
  for (const i of live) {
    const o = i * 16, k = Math.floor((a[o + 12] + ox - x0) / GRID) * nz + Math.floor((a[o + 14] + oz - z0) / GRID);
    (lists[k] ||= []).push(i);
  }
  it.grid = { x0, z0, nx, nz, cells: lists.map((l) => l && Int32Array.from(l)) };
  it.gridOf = n; it.maxScale = ms || 1; it.yRange = Math.max(Math.abs(y0), Math.abs(y1)) || 0;
}

export class InstanceCull {
  constructor(camera, scene = null) { this.camera = camera; this.scene = scene; this.items = []; this.at = null; this.yaw = 0; this.reach = Infinity; this.lift = 1; this.liftAt = 1; this.stats = { instances: 0, drawn: 0, tris: 0, shadowed: 0 }; }

  /** Cull `im` (an InstancedMesh) to `radius` metres; `cover` thins it with distance (#416). Returns the twin.
   *  #428 `from`: nothing nearer than this (an impostor tier); `lift`: false keeps the reach on the fire tower (the
   *  faded tiers end where their fade ends). Thinning matches the material's dissolve (lodFade.js), with a margin. */
  add(im, radius, { cover = false, from = 0, lift = true, endFade = null } = {}) {
    const twin = this.twin(im, '~near', im.castShadow);
    const far = im.castShadow ? this.twin(im, '~far', false) : null;   // #416 the shadowless tier past CULL.shadowR
    const tris = (im.geometry.index ? im.geometry.index.count : im.geometry.attributes.position.count) / 3;
    this.items.push({ im, twin, far, radius, cover, from, lift, endFade, tris, ver: -1, cver: -1 });
    im.userData.drawnByTwins = true;   // #434 hidden but still solid: photo and trail-camera sight lines test it
    this.setEnabled(CULL.enabled);
    return twin;
  }

  twin(im, tag, castShadow) {
    const twin = new THREE.InstancedMesh(im.geometry, im.material, im.count);
    twin.name = `${im.name}${tag}`; twin.castShadow = castShadow; twin.receiveShadow = im.receiveShadow;
    twin.onBeforeRender = im.onBeforeRender; twin.renderOrder = im.renderOrder;
    if (im.instanceColor) twin.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(im.instanceColor.array.length), 3);
    twin.raycast = () => {};   // the source answers raycasts
    twin.position.copy(im.position); twin.quaternion.copy(im.quaternion); twin.scale.copy(im.scale);
    im.parent.add(twin);
    return twin;
  }

  setEnabled(on) {
    CULL.enabled = on;
    for (const it of this.items) { it.im.visible = !on; it.twin.visible = on && it.twin.count > 0; if (it.far) it.far.visible = on && it.far.count > 0; }
    this.at = null;
  }

  /** Call once a frame (cheap unless the camera moved or turned, or a source changed). */
  update(force = false) {
    if (!CULL.enabled || !this.items.length) return;
    const c = this.camera, p = new THREE.Vector3(), d = new THREE.Vector3();
    c.getWorldPosition(p); c.getWorldDirection(d);
    const yaw = Math.atan2(d.x, d.z), turned = Math.abs(Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)));
    const changed = this.items.some((it) => it.im.instanceMatrix.version !== it.ver);
    const fog = this.scene?.fog, reach = fog?.isFogExp2 && fog.density > 0 ? CULL.fogReach / fog.density : Infinity;   // #416
    const fogMoved = Math.abs(Math.min(reach, 1e4) - Math.min(this.reach, 1e4)) > 6;
    const lifted = Math.abs(this.lift - this.liftAt) > 0.05;   // #431 the fire tower's deck stretches the reach
    if (!force && !changed && !fogMoved && !lifted && this.at && Math.hypot(p.x - this.at.x, p.z - this.at.z) < CULL.step && turned < CULL.turn) return;
    this.at = { x: p.x, z: p.z }; this.yaw = yaw; this.reach = reach; this.liftAt = this.lift;
    if (lifted || force) this.onLift?.(this.lift);   // #473 the LOD bands follow the deck's lift
    const fl = Math.hypot(d.x, d.z) || 1, fx = d.x / fl, fz = d.z / fl;
    let instances = 0, drawn = 0, tris = 0, shadowed = 0;
    const S2 = CULL.shadowR * CULL.shadowR, [t0, tk] = CULL.thin;
    for (const it of this.items) {
      const { im, twin, far, cover } = it, a = im.instanceMatrix.array, out = twin.instanceMatrix.array, outF = far?.instanceMatrix.array;
      const ca = im.instanceColor?.array, co = twin.instanceColor?.array, cf = far?.instanceColor?.array;
      const radius = Math.min(it.radius * (it.lift ? this.lift : 1), reach), F2 = it.from * it.from, M = CULL.step + 2;
      const e = im.matrixWorld.elements, ox = e[12], oz = e[14], R2 = radius * radius, N2 = CULL.near * CULL.near;
      if (it.endFade) { const l = tierPlan(it.endFade, radius, this.scale ?? 1).far.lod, u = im.material.userData.lod; if (u) { u.z = l[2]; u.w = l[3]; } }   // #473 the far cards dissolve before the reach
      let j = 0, jf = 0, m = 0;
      if (!it.pick || it.pick.length < im.count) it.pick = new Int32Array(im.count);
      const pick = it.pick;
      // #433 Only the map cells within reach are visited (a rebuild walked all ~100k instances: a 4 ms hitch every 4 m).
      if (it.ver !== im.instanceMatrix.version || it.gridOf !== im.count) bucket(it, a, ox, oz);
      const g = it.grid, cx0 = Math.floor((p.x - radius - g.x0) / GRID), cx1 = Math.floor((p.x + radius - g.x0) / GRID);
      const cz0 = Math.floor((p.z - radius - g.z0) / GRID), cz1 = Math.floor((p.z + radius - g.z0) / GRID);
      for (let gx = Math.max(0, cx0); gx <= Math.min(g.nx - 1, cx1); gx++) for (let gz = Math.max(0, cz0); gz <= Math.min(g.nz - 1, cz1); gz++) {
      const cell = g.cells[gx * g.nz + gz]; if (!cell) continue;
      for (let ci = 0; ci < cell.length; ci++) {
        const i = cell[ci], o = i * 16;
        const dx = a[o + 12] + ox - p.x, dz = a[o + 14] + oz - p.z, d2 = dx * dx + dz * dz;
        if (d2 > R2 || d2 < F2) continue;
        if (d2 > N2 && dx * fx + dz * fz < CULL.coneCos * Math.sqrt(d2)) continue;   // well off to the side or behind
        if (cover && d2 > t0 * t0) {   // #416 thin far ground cover; #428 each plant dissolves at its own distance (lodFade)
          const td = thinAt(lodHash(a[o + 12], a[o + 14]), [t0, tk], it.radius) + M;
          if (d2 > td * td) continue;
        }
        pick[m++] = i * 2 + (far && d2 > S2 ? 1 : 0);
      }
      }
      // Copy in the source's own order (the same draw order as before the cells).
      const picked = pick.subarray(0, m).sort();
      for (let q = 0; q < m; q++) {
        const v = picked[q], i = v >> 1, o = i * 16;
        let dst = out, cd = co, n = j;
        if (v & 1) { dst = outF; cd = cf; n = jf++; } else j++;
        for (let k = 0; k < 16; k++) dst[n * 16 + k] = a[o + k];
        if (ca) { cd[n * 3] = ca[i * 3]; cd[n * 3 + 1] = ca[i * 3 + 1]; cd[n * 3 + 2] = ca[i * 3 + 2]; }
      }
      // #433 Upload only the instances in use, and bound the twin by its reach instead of walking every instance.
      if (!im.geometry.boundingSphere) im.geometry.computeBoundingSphere();
      const gr = im.geometry.boundingSphere.radius * it.maxScale, plain = e[0] === 1 && e[5] === 1 && e[10] === 1 && e[1] === 0 && e[2] === 0 && e[4] === 0;
      for (const [tw, n] of [[twin, j], [far, jf]]) {
        if (!tw) continue;
        tw.count = n; tw.visible = n > 0;
        if (n) {
          tw.instanceMatrix.clearUpdateRanges(); tw.instanceMatrix.addUpdateRange(0, n * 16); tw.instanceMatrix.needsUpdate = true;
          if (tw.instanceColor) { tw.instanceColor.clearUpdateRanges(); tw.instanceColor.addUpdateRange(0, n * 3); tw.instanceColor.needsUpdate = true; }
        }
        if (!plain) { tw.boundingSphere = null; if (n) tw.computeBoundingSphere(); continue; }   // rotated or scaled parent
        if (!tw.boundingSphere) tw.boundingSphere = new THREE.Sphere();
        tw.boundingSphere.center.set(p.x - ox, 0, p.z - oz); tw.boundingSphere.radius = Math.hypot(radius + gr, it.yRange + gr);
      }
      it.ver = im.instanceMatrix.version;
      instances += im.count; drawn += j + jf; tris += (j + jf) * it.tris; if (im.castShadow) shadowed += j;
    }
    this.stats = { instances, drawn, shadowed, tris: Math.round(tris), reach: Math.round(Math.min(reach, 9999)) };
  }
}

/** #420 Oro-Medonte's ranges: trees, rocks and logs to the fog's end; small ground cover to its own fade distance. */
const NEAR_KIT = /^kit-(fern|fernClump|bush|sapling|grass|cobble|slab|litter|riverStone|reeds|broadLeaf|stump|branch|twig|windthrowPit)(:|$)/;
/** #416 ground cover that thins with distance (not rocks, stumps or logs: those are landmarks and cover). */
const THIN_KIT = /^kit-(fern|fernClump|bush|sapling|grass|litter|reeds|broadLeaf|branch|twig)(:|$)/;
/** #428 the small near kit fades out over its last END metres instead of stopping dead at its reach. */
export const END_FADE = 10;
/**
 * #428 renderer: bake the tree and shrub impostors (the mid and far tiers) and crossfade every tier by distance.
 * Without a renderer (tests) the kits are culled as before, with the soft fades but no impostors.
 */
export function cullOroKits(scene, camera, { trees = LOD.tree.cull, cover = 80, floraFade = null, renderer = null } = {}) {
  const cull = new InstanceCull(camera, scene), list = [];
  scene.updateMatrixWorld(true);
  let kitGroup = null;
  scene.traverse((o) => {
    if (!o.isInstancedMesh || /~(near|far)$/.test(o.name)) return;
    const g = o.parent?.name;
    if (g === 'forest-kit') {
      kitGroup = o.parent;
      const c = NEAR_KIT.test(o.name), cls = TREE_KIT.test(o.name) ? 'tree' : SHRUB_KIT.test(o.name) ? 'shrub' : null;
      list.push({ o, r: c ? cover : trees, thin: c && THIN_KIT.test(o.name) && cls !== 'shrub', near: c, cls });
    } else if (g === 'oro-flora') { const k = o.name.replace(/^flora-/, '').split(':')[0]; list.push({ o, r: (floraFade?.[k]?.[1] ?? cover) + 6, thin: true, flora: true }); }
  });
  // the impostor tiers: one atlas for every tree and shrub prototype, the full meshes fade out as the cards fade in
  const tiers = [];
  if (renderer && kitGroup) {
    const byKey = new Map();
    for (const it of list) if (it.cls && it.o.count) { const k = it.o.name.replace(/^kit-/, ''); if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(it.o); }
    const protos = [...byKey].map(([key, ims]) => ({ key, parts: ims.map((im) => ({ geo: im.geometry, mat: im.material })) }));
    const atlas = bakeImpostors(renderer, protos);
    cull.protos = protos;   // #473 kept for the colour check (impostorColourCheck)
    cull.colourCheck = (opts) => { const lights = []; scene.traverse((o) => { if (o.isHemisphereLight || o.isAmbientLight || o.isDirectionalLight) lights.push(o); }); return impostorColourCheck(renderer, atlas, protos, lights, opts); };
    for (const cls of ['tree', 'shrub']) {
      const firsts = [...byKey].filter(([, ims]) => (cls === 'tree' ? TREE_KIT : SHRUB_KIT).test(ims[0].name)).map(([, ims]) => ims[0]);
      if (firsts.length) tiers.push(...buildImpostorTiers(atlas, firsts, cls, kitGroup));
    }
    cull.atlas = atlas;
  }
  const [t0, tk] = CULL.thin, fades = new Map();
  const fade = (mat, lod, thin) => {
    if (Array.isArray(mat)) return mat.map((m) => fade(m, lod, thin));
    const k = `${mat.uuid}|${lod}|${thin}`;
    if (!fades.has(k)) fades.set(k, lodFadeMaterial(mat, lod, thin));
    return fades.get(k);
  };
  for (const it of list) {
    const { o } = it;
    let lod = NO_FADE, r = it.r, lift = true;
    if (it.cls && tiers.length) { const f = tierPlan(it.cls).full; lod = f.lod; r = f.r; lift = false; }
    else if (it.near) { lod = [-2, -1, it.r - END_FADE, it.r]; lift = false; }
    if (it.flora) lift = false;
    const thin = it.thin ? [t0, tk, it.flora ? it.r - 6 : r] : null;
    if (lod !== NO_FADE || thin) o.material = fade(o.material, lod, thin);
    cull.add(o, it.flora ? it.r : r, { cover: it.thin, lift });
  }
  for (const t of tiers) { const pl = tierPlan(t.cls)[t.tier]; cull.add(t.mesh, t.tier === 'mid' ? pl.r : LOD[t.cls].cull, { from: pl.from, lift: t.tier === 'far', endFade: t.tier === 'far' ? t.cls : null }); }
  cull.tiers = tiers;
  // #473 live LOD distances (the gym's Forest LOD panel): near end (where full trees start handing over), band width (each
  // crossfade's length), mid->far start, far cull (the far cards' reach before the deck's lift). Every faded material and
  // cull window is reset from tierPlan.
  const fullMats = [];
  for (const it of list) if (it.cls && tiers.length) for (const m of [it.o.material].flat()) fullMats.push({ m, cls: it.cls, it });
  cull.lodConfig = () => ({ near: LOD.tree.mid[0], band: LOD.tree.mid[1] - LOD.tree.mid[0], far: LOD.tree.far[0], cull: LOD.tree.cull, end: LOD.end });
  cull.setLod = ({ near = LOD.tree.mid[0], band = LOD.tree.mid[1] - LOD.tree.mid[0], far = LOD.tree.far[0], cull: reach = LOD.tree.cull, end = LOD.end } = {}) => {
    band = Math.max(1, band); far = Math.max(near + band + 1, far); reach = Math.max(far + band + end + LOD.margin + 1, reach);
    Object.assign(LOD.tree, { mid: [near, near + band], far: [far, far + band], cull: reach }); LOD.end = Math.max(1, end);
    applyPlan();
    cull.update(true);
    return cull.lodConfig();
  };
  // every faded material and cull window from tierPlan at the current band scale (the deck's lift stretches it)
  const applyPlan = () => {
    const sc = cull.scale ?? 1;
    for (const { m, cls } of fullMats) m.userData.lod?.set(...tierPlan(cls, undefined, sc).full.lod);
    for (const it of cull.items) {
      const fm = fullMats.find((f) => f.it.o === it.im);
      if (fm) { it.radius = tierPlan(fm.cls, undefined, sc).full.r; continue; }
      const t = tiers.find((x) => x.mesh === it.im);
      if (!t) continue;
      const pl = tierPlan(t.cls, undefined, sc)[t.tier];
      it.from = pl.from; it.radius = t.tier === 'mid' ? pl.r : LOD[t.cls].cull;
      if (t.tier === 'mid') t.mesh.material.userData.lod?.set(...pl.lod);
      else { const u = t.mesh.material.userData.lod; if (u) { u.x = pl.lod[0]; u.y = pl.lod[1]; } }   // its dissolve end is set per update
    }
  };
  cull.scale = 1;
  cull.onLift = (lift) => { const sc = bandScale(lift); if (Math.abs(sc - cull.scale) < 1e-3) return; cull.scale = sc; applyPlan(); };
  // #473 tint each tier (the gym's check): full trees warm, mid cards blue, far cards pink; off restores their colours
  const TINT = { full: 0xffb060, mid: 0x60a0ff, far: 0xff70c0 }, tinted = new Map();
  cull.setTint = (on) => {
    const set = (m, c) => { if (!m?.color) return; if (!tinted.has(m)) tinted.set(m, m.color.getHex()); m.color.setHex(on ? c : tinted.get(m)); };
    for (const { m } of fullMats) set(m, TINT.full);
    for (const t of tiers) set(t.mesh.material, TINT[t.tier]);
    cull.tinted = on;
  };
  return cull;
}
