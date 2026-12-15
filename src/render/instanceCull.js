import * as THREE from 'three';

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

export class InstanceCull {
  constructor(camera, scene = null) { this.camera = camera; this.scene = scene; this.items = []; this.at = null; this.yaw = 0; this.reach = Infinity; this.lift = 1; this.liftAt = 1; this.stats = { instances: 0, drawn: 0, tris: 0, shadowed: 0 }; }

  /** Cull `im` (an InstancedMesh) to `radius` metres; `cover` thins it with distance (#416). Returns the twin. */
  add(im, radius, { cover = false } = {}) {
    const twin = this.twin(im, '~near', im.castShadow);
    const far = im.castShadow ? this.twin(im, '~far', false) : null;   // #416 the shadowless tier past CULL.shadowR
    const tris = (im.geometry.index ? im.geometry.index.count : im.geometry.attributes.position.count) / 3;
    this.items.push({ im, twin, far, radius, cover, tris, ver: -1, cver: -1 });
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
    const fl = Math.hypot(d.x, d.z) || 1, fx = d.x / fl, fz = d.z / fl;
    let instances = 0, drawn = 0, tris = 0, shadowed = 0;
    const S2 = CULL.shadowR * CULL.shadowR, [t0, tk] = CULL.thin;
    for (const it of this.items) {
      const { im, twin, far, cover } = it, a = im.instanceMatrix.array, out = twin.instanceMatrix.array, outF = far?.instanceMatrix.array;
      const ca = im.instanceColor?.array, co = twin.instanceColor?.array, cf = far?.instanceColor?.array;
      const radius = Math.min(it.radius * this.lift, reach);
      const e = im.matrixWorld.elements, ox = e[12], oz = e[14], R2 = radius * radius, N2 = CULL.near * CULL.near;
      let j = 0, jf = 0;
      for (let i = 0; i < im.count; i++) {
        const o = i * 16;
        if (a[o] === 0 && a[o + 1] === 0 && a[o + 2] === 0) continue;   // a hidden (zero-scaled) instance
        const dx = a[o + 12] + ox - p.x, dz = a[o + 14] + oz - p.z, d2 = dx * dx + dz * dz;
        if (d2 > R2) continue;
        if (d2 > N2 && dx * fx + dz * fz < CULL.coneCos * Math.sqrt(d2)) continue;   // well off to the side or behind
        if (cover && d2 > t0 * t0 && radius > t0) {   // #416 thin far ground cover: a fixed per-instance draw decides
          const h = Math.sin(i * 12.9898 + 4.1) * 43758.5453, r = h - Math.floor(h);
          if (r < tk * Math.min(1, (Math.sqrt(d2) - t0) / (radius - t0))) continue;
        }
        let dst = out, cd = co, n = j;
        if (far && d2 > S2) { dst = outF; cd = cf; n = jf++; } else j++;
        for (let k = 0; k < 16; k++) dst[n * 16 + k] = a[o + k];
        if (ca) { cd[n * 3] = ca[i * 3]; cd[n * 3 + 1] = ca[i * 3 + 1]; cd[n * 3 + 2] = ca[i * 3 + 2]; }
      }
      for (const [tw, n] of [[twin, j], [far, jf]]) {
        if (!tw) continue;
        tw.count = n; tw.visible = n > 0; tw.instanceMatrix.needsUpdate = true; if (tw.instanceColor) tw.instanceColor.needsUpdate = true;
        tw.boundingSphere = null; if (n) tw.computeBoundingSphere();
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
export function cullOroKits(scene, camera, { trees = 260, cover = 80, floraFade = null } = {}) {
  const cull = new InstanceCull(camera, scene), list = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isInstancedMesh || /~near$/.test(o.name)) return;
    const g = o.parent?.name;
    if (g === 'forest-kit') { const c = NEAR_KIT.test(o.name); list.push([o, c ? cover : trees, c && THIN_KIT.test(o.name)]); }
    else if (g === 'oro-flora') { const k = o.name.replace(/^flora-/, '').split(':')[0]; list.push([o, (floraFade?.[k]?.[1] ?? cover) + 6, true]); }
  });
  for (const [o, r, thin] of list) cull.add(o, r, { cover: thin });
  return cull;
}
