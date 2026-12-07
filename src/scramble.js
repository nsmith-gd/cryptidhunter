// #351 Scrambling: walk into a marked climbable rock (a boulder face, ledge or rock step 1.2-3 m tall: lighter rock with
// darker hand-hold notches) holding W, press Space or E, and you pull yourself up over about 1-1.5 s. It costs a lot of
// stamina (more with a heavy pack, like the slope cost #338). Under slipBelow stamina there's a chance you slip part way
// up and fall from the height you reached (fall rules: falls.js). Anything else in reach - the 6-10 m cliff bands, a rock
// too tall - refuses ("Too high to climb"). A prompt shows "Space: climb" while you face a climbable edge.
//   new Scramble({ player, input, climbables: Box3[], refuse: Box3[], colliders, notify, sprain, rand })
//   map.climbables: the climbable boxes (also in colliders); map.unclimbable: boxes that say so when you try.
import * as THREE from 'three';
import { FALL, fallOutcome } from './falls.js';

export const SCRAMBLE = {
  climbTime: 1.3,     // seconds for a full 3 m climb (a 1.2 m rock is ~1.1 s)
  staminaCost: 0.35,  // stamina (0..1) a 3 m climb costs on a light pack; scales with height and load
  slipBelow: 0.25,    // stamina under which a climb can slip
  slipChance: 0.5,    // chance of a slip at empty stamina (half that at slipBelow)
  maxHeight: 3.0,     // tallest climbable step (metres above your feet)
  minHeight: 0.5,     // lower than this you just step up
  reach: 0.75,        // metres in front of you a face must be
};

const _box = new THREE.Box3(), _v = new THREE.Vector3();

export class Scramble {
  constructor({ player, input, climbables = [], refuse = [], colliders = [], notify = () => {}, sprain = null, rand = Math.random, prompt = true }) {
    Object.assign(this, { player, input, climbables, refuse, colliders, notify, sprain, rand });
    this.active = null;       // the climb under way
    this.falling = null;      // after a slip: where you came off, until you land
    this.stumble = 0;         // seconds left on your knees
    this.probe = null;        // what's in front of you right now
    this.count = 0; this.slips = 0;
    this.log = [];
    player.motionOverride = (dt) => this.override(dt);
    if (prompt && typeof document !== 'undefined') {
      this.el = Object.assign(document.createElement('div'), { id: 'scramble-prompt' });
      this.el.style.cssText = 'position:fixed;left:50%;top:58%;transform:translateX(-50%);font:13px monospace;color:#fff2c0;background:rgba(12,11,30,.72);'
        + 'border:1px solid #8a6010;padding:3px 10px;display:none;pointer-events:none;z-index:20;letter-spacing:1px';
      document.body.append(this.el);
    }
    if (typeof addEventListener !== 'undefined') addEventListener('keydown', (e) => {
      if ((e.code === 'Space' || e.code === 'KeyE') && !e.repeat && (input?.locked ?? true)) this.tryClimb(e);
    });
  }

  /** What you face: { climb: true, box, height, target } | { climb: false, height, why } | null. */
  look() {
    const p = this.player, pos = p.position, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const qx = pos.x + fx * (0.45 + SCRAMBLE.reach), qz = pos.z + fz * (0.45 + SCRAMBLE.reach), qy = pos.y + 0.3;
    const hit = (list) => {
      let best = null;
      for (const b of list) {
        if (qx < b.min.x || qx > b.max.x || qz < b.min.z || qz > b.max.z || b.min.y > qy || b.max.y < pos.y + SCRAMBLE.minHeight) continue;
        if (!best || b.max.y < best.max.y) best = b;
      }
      return best;
    };
    const c = hit(this.climbables);
    if (c) {
      const height = c.max.y - pos.y;
      if (height > SCRAMBLE.maxHeight) return { climb: false, height, why: 'Too high to climb' };
      // Land 0.35 m past the edge, kept 0.3 m inside the top.
      const tx = THREE.MathUtils.clamp(qx + fx * 0.35, c.min.x + 0.3, c.max.x - 0.3), tz = THREE.MathUtils.clamp(qz + fz * 0.35, c.min.z + 0.3, c.max.z - 0.3);
      const target = new THREE.Vector3(tx, c.max.y + 0.02, tz);
      // Room to stand up there?
      _box.min.set(tx - 0.3, target.y + 0.05, tz - 0.3); _box.max.set(tx + 0.3, target.y + 1.7, tz + 0.3);
      if (this.colliders.some((o) => o !== c && o.intersectsBox(_box))) return { climb: false, height, why: 'No room up there' };
      return { climb: true, box: c, height, target };
    }
    const r = hit(this.refuse);
    if (r) return { climb: false, height: r.max.y - pos.y, why: 'Too high to climb' };
    return null;
  }

  tryClimb(e) {
    const p = this.player;
    if (this.active || this.falling || this.stumble > 0 || !p.grounded) return false;
    if (!(this.input?.down?.('KeyW', 'ArrowUp') ?? true)) return false;
    const L = this.look();
    if (!L) return false;
    e?.preventDefault?.();
    if (!L.climb) { this.notify(L.why); return false; }
    const before = p.stamina;
    const T = SCRAMBLE.climbTime * (0.75 + 0.25 * L.height / 3);
    let slipAt = null;
    if (before < SCRAMBLE.slipBelow) {
      const chance = SCRAMBLE.slipChance * (1 - 0.5 * before / SCRAMBLE.slipBelow);
      if (this.rand() < chance) slipAt = 0.35 + this.rand() * 0.6;   // how far up the rise you get before your hands go
    }
    p.stamina = Math.max(0, p.stamina - SCRAMBLE.staminaCost * (L.height / 3) * (p.loadFactor ?? 1));
    if (p.stamina <= 0) p.exhausted = true;
    p.sinceSprint = 0;   // no refill during the effort
    const from = p.position.clone(), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    // Up against the face first: its edge along your facing, 0.3 m short.
    const face = from.clone(); for (let d = 0; d < 1.5; d += 0.05) { _v.set(from.x + fx * d, from.y + 0.3, from.z + fz * d); if (L.box.containsPoint(_v)) { face.set(from.x + fx * Math.max(0, d - 0.3), from.y, from.z + fz * Math.max(0, d - 0.3)); break; } }
    this.active = { t: 0, T, from, face, target: L.target, height: L.height, slipAt, fx, fz, stamina: before };
    this.count++;
    this.log.push({ height: +L.height.toFixed(2), stamina: +before.toFixed(2), slip: slipAt != null });
    return true;
  }

  /** Player hook: true while the climb (or a stumble) owns the body this tick. */
  override(dt) {
    const p = this.player;
    if (this.stumble > 0) { this.stumble -= dt; p.eyeOverride = this.stumble > 0 ? 0.75 : null; return this.stumble > 0; }
    const a = this.active; if (!a) return false;
    a.t += dt;
    const u = Math.min(1, a.t / a.T), RISE = 0.72;
    if (u < RISE) {
      const k = u / RISE, e = k * k * (3 - 2 * k);
      if (a.slipAt != null && k >= a.slipAt) return this.slip();
      p.position.set(a.from.x + (a.face.x - a.from.x) * Math.min(1, k * 3), a.from.y + (a.target.y - a.from.y) * e, a.from.z + (a.face.z - a.from.z) * Math.min(1, k * 3));
      p.eyeOverride = 1.35;   // hunched against the rock
    } else {
      const k = (u - RISE) / (1 - RISE);
      p.position.set(a.face.x + (a.target.x - a.face.x) * k, a.target.y, a.face.z + (a.target.z - a.face.z) * k);
      p.eyeOverride = 1.35 + 0.25 * k;
    }
    if (u >= 1) { this.active = null; p.eyeOverride = null; p.position.copy(a.target); return false; }
    return true;
  }

  slip() {
    const p = this.player, a = this.active;
    this.active = null; p.eyeOverride = null;
    // Your hands go: you drop from where you got to, pushed back off the face.
    p.position.x -= a.fx * 0.45; p.position.z -= a.fz * 0.45;
    this.falling = { fromY: p.position.y, reached: p.position.y - a.from.y };
    this.slips++;
    this.notify('Your grip goes: you slip off the rock!');
    return false;   // the body is free: it falls under gravity
  }

  update() {
    const p = this.player;
    if (this.falling && p.grounded && !this.active) {
      const drop = this.falling.fromY - p.position.y, out = fallOutcome(drop);
      this.lastFall = { drop: +drop.toFixed(2), out };
      this.falling = null;
      if (out === 'stumble') { this.stumble = FALL.stumbleTime; this.notify(`You land hard from ${drop.toFixed(1)} m and stumble.`); }
      if (out === 'sprain') { this.stumble = FALL.stumbleTime * 1.5; this.sprain?.('You came off the rock and landed badly'); }
    }
    this.probe = this.active || this.falling ? null : this.look();
    if (this.el) {
      const t = this.probe ? (this.probe.climb ? `Space: climb (${this.probe.height.toFixed(1)} m)` : this.probe.why) : '';
      if (t !== this.shown) { this.shown = t; this.el.textContent = t; this.el.style.display = t ? 'block' : 'none'; }
    }
  }
}
