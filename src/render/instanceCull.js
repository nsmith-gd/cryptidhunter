import * as THREE from 'three';

// #420 Distance and view culling for the big instanced kits (Oro-Medonte's forest kit and flora).
// An InstancedMesh draws every instance, and its one bounding sphere spans the whole map, so three.js can never cull
// it: every tree, fern and bush on the 720 m map was drawn every frame (about 9.4 M triangles at the meadow), most of
// them lost in the fog or behind you. Each source mesh gets a render-only twin that shares its geometry and material
// and holds only the instances that can be seen: within `radius` of the camera, and either within `near` metres or
// inside a wide cone round the view direction. The twin is rebuilt when the camera moves a few metres or turns, or
// when the source's instances change (trample, the gym hiding plants). The source keeps every instance, unchanged,
// for raycasts and anything that reads it; it just isn't drawn (visible = false).
export const CULL = { step: 4, turn: 0.2, near: 40, coneCos: 0.26, enabled: true };

export class InstanceCull {
  constructor(camera) { this.camera = camera; this.items = []; this.at = null; this.yaw = 0; this.stats = { instances: 0, drawn: 0, tris: 0 }; }

  /** Cull `im` (an InstancedMesh) to `radius` metres. Returns the twin. */
  add(im, radius) {
    const twin = new THREE.InstancedMesh(im.geometry, im.material, im.count);
    twin.name = `${im.name}~near`; twin.castShadow = im.castShadow; twin.receiveShadow = im.receiveShadow;
    twin.onBeforeRender = im.onBeforeRender; twin.renderOrder = im.renderOrder;
    if (im.instanceColor) twin.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(im.instanceColor.array.length), 3);
    twin.raycast = () => {};   // the source answers raycasts
    twin.position.copy(im.position); twin.quaternion.copy(im.quaternion); twin.scale.copy(im.scale);
    im.parent.add(twin);
    const tris = (im.geometry.index ? im.geometry.index.count : im.geometry.attributes.position.count) / 3;
    this.items.push({ im, twin, radius, tris, ver: -1, cver: -1 });
    this.setEnabled(CULL.enabled);
    return twin;
  }

  setEnabled(on) {
    CULL.enabled = on;
    for (const it of this.items) { it.im.visible = !on; it.twin.visible = on && it.twin.count > 0; }
    this.at = null;
  }

  /** Call once a frame (cheap unless the camera moved or turned, or a source changed). */
  update(force = false) {
    if (!CULL.enabled || !this.items.length) return;
    const c = this.camera, p = new THREE.Vector3(), d = new THREE.Vector3();
    c.getWorldPosition(p); c.getWorldDirection(d);
    const yaw = Math.atan2(d.x, d.z), turned = Math.abs(Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)));
    const changed = this.items.some((it) => it.im.instanceMatrix.version !== it.ver);
    if (!force && !changed && this.at && Math.hypot(p.x - this.at.x, p.z - this.at.z) < CULL.step && turned < CULL.turn) return;
    this.at = { x: p.x, z: p.z }; this.yaw = yaw;
    const fl = Math.hypot(d.x, d.z) || 1, fx = d.x / fl, fz = d.z / fl;
    let instances = 0, drawn = 0, tris = 0;
    for (const it of this.items) {
      const { im, twin, radius } = it, a = im.instanceMatrix.array, out = twin.instanceMatrix.array;
      const ca = im.instanceColor?.array, co = twin.instanceColor?.array;
      const e = im.matrixWorld.elements, ox = e[12], oz = e[14], R2 = radius * radius, N2 = CULL.near * CULL.near;
      let j = 0;
      for (let i = 0; i < im.count; i++) {
        const o = i * 16;
        if (a[o] === 0 && a[o + 1] === 0 && a[o + 2] === 0) continue;   // a hidden (zero-scaled) instance
        const dx = a[o + 12] + ox - p.x, dz = a[o + 14] + oz - p.z, d2 = dx * dx + dz * dz;
        if (d2 > R2) continue;
        if (d2 > N2 && dx * fx + dz * fz < CULL.coneCos * Math.sqrt(d2)) continue;   // well off to the side or behind
        for (let k = 0; k < 16; k++) out[j * 16 + k] = a[o + k];
        if (ca) { co[j * 3] = ca[i * 3]; co[j * 3 + 1] = ca[i * 3 + 1]; co[j * 3 + 2] = ca[i * 3 + 2]; }
        j++;
      }
      twin.count = j; twin.visible = j > 0; twin.instanceMatrix.needsUpdate = true; if (co) twin.instanceColor.needsUpdate = true;
      twin.boundingSphere = null; if (j) twin.computeBoundingSphere();
      it.ver = im.instanceMatrix.version;
      instances += im.count; drawn += j; tris += j * it.tris;
    }
    this.stats = { instances, drawn, tris: Math.round(tris) };
  }
}

/** #420 Oro-Medonte's ranges: trees, rocks and logs to the fog's end; small ground cover to its own fade distance. */
const NEAR_KIT = /^kit-(fern|fernClump|bush|sapling|grass|cobble|slab|litter|riverStone|reeds|broadLeaf|stump|branch|twig|windthrowPit)(:|$)/;
export function cullOroKits(scene, camera, { trees = 260, cover = 80, floraFade = null } = {}) {
  const cull = new InstanceCull(camera), list = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isInstancedMesh || /~near$/.test(o.name)) return;
    const g = o.parent?.name;
    if (g === 'forest-kit') list.push([o, NEAR_KIT.test(o.name) ? cover : trees]);
    else if (g === 'oro-flora') { const k = o.name.replace(/^flora-/, '').split(':')[0]; list.push([o, (floraFade?.[k]?.[1] ?? cover) + 6]); }
  });
  for (const [o, r] of list) cull.add(o, r);
  return cull;
}
