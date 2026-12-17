// #492 Fish rising in the shallows (Lake Simcoe): every few seconds a small pale ring spreads where a fish took
// something off the surface, scattered over each fish spot. Small (a metre at most), bright and brief, and never a swell
// or a wake, so it can't be mistaken for the Igopogo's tell (a broad V-wake and a low swell, out past the shallows).
import * as THREE from 'three';

export const RISES = { every: [1.5, 4.5], life: 1.6, size: [0.2, 1.0], color: 0xc8d4e8, opacity: 0.85, pool: 24 };

export class FishRises {
  constructor({ scene, spots, waterY = 0, seed = 1, cfg = RISES }) {
    Object.assign(this, { spots, waterY, cfg });
    let a = (seed * 9301 + 492) | 0;
    this.rand = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    this.group = new THREE.Group(); this.group.name = 'fish-rises'; scene?.add(this.group);
    const geo = new THREE.RingGeometry(0.6, 1, 16);
    this.rings = Array.from({ length: cfg.pool }, () => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: cfg.color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2; m.visible = false; this.group.add(m); return { m, age: 0 };
    });
    this.next = spots.map(() => this.rand() * cfg.every[1]);
    this.count = 0;
  }

  update(dt) {
    const C = this.cfg;
    this.spots.forEach((s, i) => {
      if ((this.next[i] -= dt) > 0) return;
      this.next[i] = C.every[0] + this.rand() * (C.every[1] - C.every[0]);
      const r = this.rings.find((q) => !q.m.visible); if (!r) return;
      const a = this.rand() * Math.PI * 2, d = Math.sqrt(this.rand()) * s.r;
      r.m.position.set(s.x + Math.cos(a) * d, this.waterY + 0.03, s.z + Math.sin(a) * d); r.age = 0; r.m.visible = true; this.count++;
    });
    for (const r of this.rings) {
      if (!r.m.visible) continue;
      r.age += dt; const k = r.age / C.life;
      if (k >= 1) { r.m.visible = false; continue; }
      const sc = C.size[0] + (C.size[1] - C.size[0]) * Math.sqrt(k); r.m.scale.set(sc, sc, sc);
      r.m.material.opacity = C.opacity * (1 - k);
    }
  }

  /** A ring where a fish takes the float (the bite), wherever the line is. */
  splash(x, z) {
    const r = this.rings.find((q) => !q.m.visible); if (!r) return;
    r.m.position.set(x, this.waterY + 0.03, z); r.age = 0; r.m.visible = true;
  }

  get live() { return this.rings.filter((r) => r.m.visible); }
}
