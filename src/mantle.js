// #357 Mantling: walk into a rock or ledge whose top is above a step (PLAYER.stepHeight) and up to about chest height
// (MANTLE.maxHeight above your feet) holding Space, and you plant both hands and pull yourself up onto it over about
// half a second. Any solid box counts (boulders, rock lips, banks), not only the marked climbing rocks: those, and
// anything taller, stay the scramble's (#351). It needs room to stand on top and both hands free (player.handsFree,
// #355: nothing held in them); a little stamina (× load).
//   new Mantle({ player, input, colliders: () => Box3[], isBusy, notify })
//   player.motionOverride chains mantle.override(dt) first: it starts the pull (Space down, W down, a ledge in reach)
//   and owns the body while it runs.
import * as THREE from 'three';
import { PLAYER } from './player.js';

export const MANTLE = {
  maxHeight: 1.45,     // tallest ledge you can pull onto (metres above your feet: about chest height)
  reach: 0.6,          // the face must be this close in front of your body
  time: 0.45,          // seconds for a knee-high pull ...
  timePerM: 0.3,       // ... plus this per metre of height (a 1.4 m pull is ~0.85 s)
  stamina: 0.05,       // stamina per metre pulled (× load)
  onto: 0.45,          // metres past the edge you end up
  minTop: 0.3,         // the top must be at least this deep to stand on
};

const _v = new THREE.Vector3(), _box = new THREE.Box3();

/**
 * The ledge in front of a body at pos facing yaw: { top, height, target, face } or null / { why }.
 * Stacked boxes (a boulder's collider bands) count as one: the surface is the top of the stack under the reach point.
 */
export function findLedge(pos, yaw, colliders, cfg = MANTLE, stepHeight = PLAYER.stepHeight) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), r = PLAYER.radius;
  // The face: the nearest box in front at knee height, within reach.
  let faceD = null;
  for (let i = 0, n = Math.round(cfg.reach / 0.05); i <= n; i++) {
    const d = r + i * 0.05;
    _v.set(pos.x + fx * d, pos.y + Math.min(0.3, stepHeight * 0.8) + 0.05, pos.z + fz * d);
    if (colliders.some((b) => b.containsPoint(_v))) { faceD = d; break; }
  }
  if (faceD == null) return null;
  const top = (x, z) => {   // top of the stack under (x, z), from the feet up
    const col = colliders.filter((b) => x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z && b.max.y > pos.y + 0.02).sort((a, b) => a.min.y - b.min.y);
    let h = pos.y;
    for (const b of col) if (b.min.y <= h + 0.05) h = Math.max(h, b.max.y);
    return h;
  };
  const ex = pos.x + fx * (faceD + 0.12), ez = pos.z + fz * (faceD + 0.12);
  const t = top(ex, ez), height = t - pos.y;
  if (height <= stepHeight) return null;                       // a step: just walk up
  if (height > cfg.maxHeight) return { why: 'too high', height };
  // Stand-on spot past the edge, on the same top (a thin wall or a sloping rock doesn't take you).
  const tx = pos.x + fx * (faceD + cfg.onto), tz = pos.z + fz * (faceD + cfg.onto);
  if (Math.abs(top(tx, tz) - t) > 0.2 || Math.abs(top(pos.x + fx * (faceD + cfg.minTop), pos.z + fz * (faceD + cfg.minTop)) - t) > 0.2) return { why: 'no footing', height };
  const target = new THREE.Vector3(tx, t + 0.01, tz);
  _box.min.set(tx - r + 0.02, target.y + 0.02, tz - r + 0.02); _box.max.set(tx + r - 0.02, target.y + PLAYER.crouchHeight, tz + r - 0.02);
  if (colliders.some((b) => b.intersectsBox(_box))) return { why: 'no room', height };
  return { top: t, height, target, face: new THREE.Vector3(pos.x + fx * Math.max(0, faceD - r - 0.02), pos.y, pos.z + fz * Math.max(0, faceD - r - 0.02)) };
}

export class Mantle {
  constructor({ player, input, colliders = () => [], isBusy = () => false, notify = () => {}, handsFree = () => player.handsFree?.() ?? true }) {
    Object.assign(this, { player, input, colliders, isBusy, notify, handsFree });
    this.active = null;
    this.count = 0;
    this.saidAt = -9;
    this.clock = 0;
    this.log = [];
  }

  /** Is the player pressing into a mantle-able ledge right now? (for the jump: Space there means pull up, not hop) */
  ready() {
    const p = this.player;
    if (this.active || !p.grounded || p.crouching || p.readingMap || p.eyeOverride != null || this.isBusy()) return null;
    if (!this.input.down('KeyW', 'ArrowUp')) return null;
    const L = findLedge(p.position, p.yaw, this.list());
    return L?.target ? L : null;
  }

  list() { const c = this.colliders(); return Array.isArray(c) ? c : []; }

  /** Player hook: starts a pull when Space is held against a ledge; true while the pull owns the body. */
  override(dt) {
    this.clock += dt;
    const p = this.player;
    if (!this.active) {
      if (!this.input.down('Space')) return false;
      const L = this.ready();
      if (!L) return false;
      if (!this.handsFree()) { this.say('Both hands full: put something away to climb'); return false; }
      const cost = MANTLE.stamina * L.height * (p.loadFactor ?? 1);
      if (p.exhausted || p.stamina < cost) { this.say('Too tired to pull yourself up'); return false; }
      p.stamina -= cost; p.sinceSprint = 0;
      this.active = { t: 0, T: MANTLE.time + MANTLE.timePerM * L.height, from: p.position.clone(), face: L.face, target: L.target, height: L.height };
      this.count++; this.log.push({ height: +L.height.toFixed(2) });
    }
    const a = this.active;
    a.t += dt;
    p.jumpHeld = true;   // Space held through the pull doesn't hop at the end
    const u = Math.min(1, a.t / a.T), RISE = 0.65;
    if (u < RISE) {   // hands on the top, body up the face
      const k = u / RISE, e = k * k * (3 - 2 * k), s = Math.min(1, k * 2.5);
      p.position.set(a.from.x + (a.face.x - a.from.x) * s, a.from.y + (a.target.y - a.from.y) * e, a.from.z + (a.face.z - a.from.z) * s);
      p.eyeOverride = PLAYER.standHeight - PLAYER.eyeOffset - 0.35 * Math.sin(k * Math.PI / 2);   // hunched as you heave
    } else {          // knee over the edge, stand up on top
      const k = (u - RISE) / (1 - RISE);
      p.position.set(a.face.x + (a.target.x - a.face.x) * k, a.target.y, a.face.z + (a.target.z - a.face.z) * k);
      p.eyeOverride = PLAYER.standHeight - PLAYER.eyeOffset - 0.35 * (1 - k);
    }
    if (u >= 1) { this.active = null; p.eyeOverride = null; p.position.copy(a.target); p.velocity.set(0, 0, 0); return false; }
    return true;
  }

  say(m) { if (this.clock - this.saidAt > 2) { this.saidAt = this.clock; this.notify(m); } }
}
