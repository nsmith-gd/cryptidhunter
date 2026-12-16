import * as THREE from 'three';
import { LADDER } from '../cryptids/dangerLadder.js';

// #434 What the Gouger's attack does to you. Its charge connects: you're thrown a few metres down the slope (the body is
// moved for you, along the ground, stopped by anything solid), lose health, your ankle is sprained (you limp until you
// strap it, X), and the camera flies out of your hand and lands nearby. Find it and press E to pick it back up; until
// then key 1 only tells you where it went (#458; was 2). It also keeps a short memory of sprinting, for the photo grade's hand shake.
//   const hit = new GougerHit({ player, hands, health, scene, notify, floorAt })
//   hit.hit({ downX, downZ, fromX, fromZ })   hit.update(dt)   hit.override(dt) inside player.motionOverride
export const HIT = { throwTime: 0.7, pickReach: 2.2, promptReach: 5, landing: [1.5, 3], sprintMemory: 1.5 };

export class GougerHit {
  constructor({ player, hands = null, health = null, scene = null, notify = () => {}, floorAt = null, rand = Math.random, cfg = LADDER.hit }) {
    Object.assign(this, { player, hands, health, scene, notify, floorAt, rand, cfg });
    this.throwT = 0; this.throwDir = null; this.thrown = 0;
    this.dropped = null;      // { x, z, mesh } while the camera lies on the ground
    this.hits = 0; this.sprintT = 0; this.log = [];
    this.prompt = typeof document !== 'undefined' ? Object.assign(document.createElement('div'), { id: 'camera-pickup' }) : null;
    if (this.prompt) {
      Object.assign(this.prompt.style, { position: 'fixed', left: '50%', top: '58%', transform: 'translateX(-50%)', padding: '3px 8px', background: '#000a', color: '#ffe7a8', font: '13px monospace', display: 'none', zIndex: 20, pointerEvents: 'none' });
      document.body.append(this.prompt);
    }
  }

  /** Hand shake for a photo right now: sprinting, or within a moment of it. */
  get shaky() { return this.player.sprinting || this.sprintT > 0; }

  /** The charge connected. down: unit downslope at you (or the way it was going if the ground is flat). */
  hit({ downX = 0, downZ = 0, fromX = 0, fromZ = 1, slope = 0 } = {}) {
    let dx = downX, dz = downZ;
    if (!(Math.hypot(dx, dz) > 0.1) || slope < 0.03) { dx = fromX; dz = fromZ; }   // flat: it bowls you on the way it ran
    const l = Math.hypot(dx, dz) || 1;
    this.throwDir = { x: dx / l, z: dz / l }; this.throwT = HIT.throwTime; this.thrown = 0; this.hits++;
    const from = { x: this.player.position.x, z: this.player.position.z };
    this.health?.injure({ cause: 'Sidehill Gouger', damage: this.cfg.damage, wound: 'sprain', severity: 'light' });
    this.player.jolt?.(); this.player.stumble?.(this.cfg.down);
    const lost = this.dropCamera(from);
    this.log.push({ at: from, dir: this.throwDir, camera: lost });
    this.notify(`The Gouger slams into you and throws you down the slope (−${this.cfg.damage} health). Your ankle is sprained${lost ? ' and the camera flew out of your hand: find it and press E' : ''}.`);
    return this.throwDir;
  }

  /** The camera leaves your hand and lands a little way off (beside where you were hit). */
  dropCamera(from) {
    const h = this.hands;
    if (!h || this.dropped) return false;
    if (h.right === 'camera') h.set('right', null, 'dropped camera');
    h.lost = h.lost ?? new Set(); h.lost.add('camera');
    const a = this.rand() * Math.PI * 2, r = HIT.landing[0] + this.rand() * (HIT.landing[1] - HIT.landing[0]);
    const x = from.x + Math.cos(a) * r, z = from.z + Math.sin(a) * r;
    this.dropped = { x, z, mesh: this.cameraMesh(x, z, a) };
    return true;
  }

  cameraMesh(x, z, a) {
    if (!this.scene) return null;
    const g = new THREE.Group(); g.name = 'dropped-camera';
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.07), new THREE.MeshLambertMaterial({ color: 0x1d1d20 }));
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 10), new THREE.MeshLambertMaterial({ color: 0x3a3a40 }));
    lens.rotation.x = Math.PI / 2; lens.position.set(0, 0, 0.06);
    // the strap and the lens ring catch the eye in the dusk (unlit colours), so you can find it in the litter
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 4, 12), new THREE.MeshBasicMaterial({ color: 0xd8642a }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.007, 4, 12), new THREE.MeshBasicMaterial({ color: 0xc8c8c0 }));
    ring.position.set(0, 0, 0.09);
    strap.rotation.x = Math.PI / 2; strap.position.set(0.05, -0.04, -0.08);
    g.add(body, lens, strap, ring); g.scale.setScalar(1.3);
    g.rotation.set(0.2, a, Math.PI / 2 * 0.9);   // on its side in the litter
    g.position.set(x, (this.floorAt?.(x, z) ?? 0) + 0.05, z);
    this.scene.add(g);
    return g;
  }

  /** E near the camera: pick it up (into your right hand). Returns true if it did. */
  pickUp() {
    const d = this.dropped; if (!d) return false;
    const p = this.player.position;
    if (Math.hypot(p.x - d.x, p.z - d.z) > HIT.pickReach) return false;
    if (d.mesh) { d.mesh.removeFromParent(); d.mesh.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); }
    this.dropped = null;
    this.hands?.lost?.delete('camera');
    if (this.hands && !this.hands.right) this.hands.set('right', 'camera', 'picked up camera');
    this.notify('You pick the camera back up. It still works.');
    if (this.prompt) this.prompt.style.display = 'none';
    return true;
  }

  /** player.motionOverride: the throw down the slope (along the ground, stopped by anything solid). */
  override(dt) {
    if (this.throwT <= 0) return false;
    const T = HIT.throwTime, before = this.throwT; this.throwT = Math.max(0, this.throwT - dt);
    const ease = (t) => 1 - (1 - t) ** 2, step = (ease(1 - this.throwT / T) - ease(1 - before / T)) * this.cfg.throw;
    const p = this.player;
    if (p.moveAxis) { p.moveAxis('x', this.throwDir.x * step); p.moveAxis('z', this.throwDir.z * step); }
    else { p.position.x += this.throwDir.x * step; p.position.z += this.throwDir.z * step; }
    if (this.floorAt) p.position.y = this.floorAt(p.position.x, p.position.z);
    this.thrown += step;
    return true;
  }

  update(dt) {
    this.sprintT = this.player.sprinting ? HIT.sprintMemory : Math.max(0, this.sprintT - dt);
    if (!this.prompt) return;
    const d = this.dropped, p = this.player.position, r = d ? Math.hypot(p.x - d.x, p.z - d.z) : Infinity;
    const show = r < HIT.promptReach;
    if (show) this.prompt.textContent = r <= HIT.pickReach ? 'E: pick up your camera' : 'Your camera is lying here somewhere';
    this.prompt.style.display = show ? 'block' : 'none';
  }
}
