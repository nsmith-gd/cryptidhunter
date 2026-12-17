// #484 The Gouger's tells, in the world rather than on the screen (the director's call on #480: no UI announcing).
//   · The wind-up: its scraping front hoof kicks up puffs of dust, and every snort blows a pale plume of breath from its
//     snout, so you see it lining up as well as hear it.
//   · After a hit, while it circles back round you (its grace): the heavy thud of hooves and a crash of brush from
//     wherever it is every half second or so, and dust thrown up behind it, so you hear and see it going round you.
// Puffs are a small pool of soft sprites in world space; sounds go through the onHoofbeats callback (main pans them).
import * as THREE from 'three';

export const TELLS = {
  dust: { every: 0.16, life: 0.9, rise: 0.5, spread: 0.7, size: [0.25, 0.75], color: 0x8a7256, opacity: 0.55 },
  breath: { every: 0.65, life: 1.1, out: 1.1, size: [0.2, 0.6], color: 0xd8d2c4, opacity: 0.45 },
  circle: { every: 0.55, dustEvery: 0.12 },
  pool: 48,
};

let tex = null;
function puffTexture() {   // a soft round blot (none in node: the sprite is then a plain square)
  if (tex || typeof document === 'undefined' || !document.createElement('canvas').getContext) return tex;
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'); if (!g?.createRadialGradient) return null;
  const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.6, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  tex = new THREE.CanvasTexture(c); return tex;
}

export class GougerTells {
  /** scene: where the puffs go; heightAt(x, z); onHoofbeats({ x, z }): its circling hoofbeats, from there. */
  constructor({ scene, heightAt = () => 0, onHoofbeats = () => {}, cfg = TELLS } = {}) {
    Object.assign(this, { heightAt, onHoofbeats, cfg });
    this.group = new THREE.Group(); this.group.name = 'gouger-tells'; scene?.add(this.group);
    this.puffs = [];
    for (let i = 0; i < cfg.pool; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), transparent: true, depthWrite: false, opacity: 0, fog: true }));
      m.visible = false; this.group.add(m); this.puffs.push({ m, age: 0, life: 0, v: new THREE.Vector3(), s0: 0, s1: 0, a: 0 });
    }
    this.dustT = 0; this.breathT = 0; this.beatT = 0; this.kickT = 0;
    this.stats = { dust: 0, breath: 0, beats: 0 };
    this._v = new THREE.Vector3();
  }

  spawn(kind, x, y, z, vx, vy, vz) {
    const C = this.cfg[kind], p = this.puffs.find((q) => !q.m.visible) ?? this.puffs.reduce((a, b) => (a.age / a.life > b.age / b.life ? a : b));
    p.m.visible = true; p.m.position.set(x, y, z); p.v.set(vx, vy, vz); p.age = 0; p.life = C.life * (0.8 + Math.random() * 0.4);
    p.s0 = C.size[0]; p.s1 = C.size[1]; p.a = C.opacity; p.m.material.color.setHex(C.color);
    this.stats[kind]++;
  }

  /** The hoof (world) the scrape kicks from: its right fore if the model has one, else a little ahead of it. */
  hoofAt(c) {
    const b = c.mesh?.getObjectByName?.('handR');
    if (b) { b.getWorldPosition(this._v); return { x: this._v.x, z: this._v.z }; }
    const h = c.agent.heading; return { x: c.agent.x - Math.sin(h) * 0.6, z: c.agent.z - Math.cos(h) * 0.6 };
  }

  snout(c) {
    const h = c.agent.heading, fx = -Math.sin(h), fz = -Math.cos(h), b = c.mesh?.getObjectByName?.('head');
    if (b) { b.getWorldPosition(this._v); return { x: this._v.x + fx * 0.25, y: this._v.y - 0.05, z: this._v.z + fz * 0.25, fx, fz }; }
    return { x: c.agent.x + fx * 0.9, y: this.heightAt(c.agent.x, c.agent.z) + 0.5, z: c.agent.z + fz * 0.9, fx, fz };
  }

  /** c: the Gouger (its hunt on c.hunt). */
  update(dt, c) {
    const H = c?.hunt, D = this.cfg.dust, B = this.cfg.breath, K = this.cfg.circle;
    if (H?.phase === 'setup') {   // the wind-up: dust from the scraping hoof, breath at each snort
      if ((this.dustT -= dt) <= 0) {
        this.dustT = D.every; const f = this.hoofAt(c), y = this.heightAt(f.x, f.z) + 0.08, a = Math.random() * Math.PI * 2;
        this.spawn('dust', f.x, y, f.z, Math.cos(a) * D.spread, D.rise * (0.6 + Math.random() * 0.6), Math.sin(a) * D.spread);
      }
      if ((this.breathT -= dt) <= 0) {
        this.breathT = B.every; const s = this.snout(c);
        for (let i = 0; i < 2; i++) this.spawn('breath', s.x, s.y, s.z, s.fx * B.out + (Math.random() - 0.5) * 0.3, 0.1 + Math.random() * 0.15, s.fz * B.out + (Math.random() - 0.5) * 0.3);
      }
    } else { this.dustT = 0; this.breathT = 0; }
    if (H?.grace > 0 && H.phase === 'recover') {   // circling round you: hoofbeats from where it is, dust behind it
      if ((this.beatT -= dt) <= 0) { this.beatT = K.every; this.stats.beats++; this.onHoofbeats({ x: c.agent.x, z: c.agent.z }); }
      if ((this.kickT -= dt) <= 0) {
        this.kickT = K.dustEvery; const h = c.agent.heading, x = c.agent.x + Math.sin(h) * 0.5, z = c.agent.z + Math.cos(h) * 0.5;
        this.spawn('dust', x, this.heightAt(x, z) + 0.06, z, Math.sin(h) * 0.6 + (Math.random() - 0.5) * 0.4, D.rise * 0.7, Math.cos(h) * 0.6 + (Math.random() - 0.5) * 0.4);
      }
    } else this.beatT = 0;
    for (const p of this.puffs) {
      if (!p.m.visible) continue;
      p.age += dt; const k = p.age / p.life;
      if (k >= 1) { p.m.visible = false; p.m.material.opacity = 0; continue; }
      p.m.position.addScaledVector(p.v, dt); p.v.multiplyScalar(Math.max(0, 1 - dt * 2.2));
      const sc = p.s0 + (p.s1 - p.s0) * k; p.m.scale.set(sc, sc, sc);
      p.m.material.opacity = p.a * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85);
    }
  }

  get live() { return this.puffs.filter((p) => p.m.visible).length; }
}
