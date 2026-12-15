// #431 Ladders: walk up to the foot of one (the fire tower's), face it and press E or Space to get on; W climbs, S climbs
// down. At the top W steps you over onto the deck; on the deck, face the ladder's gate and press E or Space to get back
// on. It needs both hands free (the same rule as scrambling and mantling: player.handsFree), and while you're on it your
// hands stay stowed (main.js: hands.climbing). Climbing costs a little stamina; with none left you hang on and rest.
//   new Ladders({ player, input, ladders, notify, handsFree })
//   ladders: [{ bottom: Vector3 (the foot, on the ground), top: Vector3 (the top rung, deck height), out: { x, z } (unit,
//              from the ladder toward the climber's back), exit: Vector3 (where you stand on the deck), name }]
//   player.motionOverride chains ladders.override(dt): true while you're on a ladder (it owns the body).
import * as THREE from 'three';

export const LADDER = {
  reach: 1.2,        // how close to the foot (or the deck's gate) you must stand to get on
  facing: 0.45,      // cos of the angle you may look away from the ladder and still get on
  speed: 1.5,        // metres a second up or down
  stand: 0.42,       // the body hangs this far out from the ladder's line
  stamina: 0.012,    // stamina per metre climbed (× load); none left: you hang on until it's back
  over: 0.8,         // seconds to step over the top onto the deck (and back)
};

const _v = new THREE.Vector3();

export class Ladders {
  constructor({ player, input, ladders = [], notify = () => {}, handsFree = () => player.handsFree?.() ?? true, prompt = true, keys = true }) {
    Object.assign(this, { player, input, ladders, notify, handsFree });
    this.active = null;      // { l, s (metres up the ladder), over: null | { t, from, to, dir: 'off' | 'on' } }
    this.offer = null;       // what E/Space would do right now: { l, at: 'foot' | 'top' }
    this.count = 0; this.tops = 0;
    this.clock = 0; this.saidAt = -9;
    if (prompt && typeof document !== 'undefined') {
      this.el = Object.assign(document.createElement('div'), { id: 'ladder-prompt' });
      this.el.style.cssText = 'position:fixed;left:50%;top:62%;transform:translateX(-50%);font:13px monospace;color:#fff2c0;background:rgba(12,11,30,.72);'
        + 'border:1px solid #8a6010;padding:3px 10px;display:none;pointer-events:none;z-index:20;letter-spacing:1px';
      document.body.append(this.el);
    }
    if (keys && typeof addEventListener !== 'undefined') addEventListener('keydown', (e) => {
      if ((e.code === 'Space' || e.code === 'KeyE') && !e.repeat && (input?.locked ?? true) && this.offer) { e.preventDefault?.(); this.mount(); }
    });
  }

  len(l) { return l.top.y - l.bottom.y; }
  /** Feet position on ladder l at s metres up. */
  at(l, s, out = new THREE.Vector3()) {
    const u = Math.max(0, Math.min(1, s / this.len(l)));
    return out.lerpVectors(l.bottom, l.top, u).add(_v.set(l.out.x * LADDER.stand, 0, l.out.z * LADDER.stand));
  }

  /** The ladder you could get on from where you stand, or null. */
  look() {
    const p = this.player, pos = p.position;
    if (this.active || p.readingMap || p.eyeOverride != null || p.sitting) return null;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    for (const l of this.ladders) {
      // at the foot: standing by it, roughly level with its foot, facing in (against l.out)
      const fd = Math.hypot(pos.x - (l.bottom.x + l.out.x * LADDER.stand), pos.z - (l.bottom.z + l.out.z * LADDER.stand));
      if (fd < LADDER.reach && pos.y < l.bottom.y + 1.6 && pos.y > l.bottom.y - 1 && -(fx * l.out.x + fz * l.out.z) > LADDER.facing) return { l, at: 'foot' };
      // on the deck at the gate, facing out (along l.out)
      const td = Math.hypot(pos.x - l.exit.x, pos.z - l.exit.z);
      if (td < LADDER.reach && Math.abs(pos.y - l.exit.y) < 0.4 && fx * l.out.x + fz * l.out.z > LADDER.facing) return { l, at: 'top' };
    }
    return null;
  }

  /** Get on the offered ladder (E / Space). */
  mount(o = this.offer ?? this.look()) {
    const p = this.player;
    if (!o || this.active) return false;
    if (!this.handsFree()) { this.say('Both hands full: put something away to climb'); return false; }
    this.count++;
    if (o.at === 'foot') this.active = { l: o.l, s: Math.max(0, p.position.y - o.l.bottom.y), over: null };
    else this.active = { l: o.l, s: this.len(o.l), over: { t: 0, from: p.position.clone(), to: this.at(o.l, this.len(o.l)), dir: 'on' } };
    this.offer = null;
    p.velocity.set(0, 0, 0);
    return true;
  }

  /** Per frame (after the player moved): the prompt. */
  update() {
    this.offer = this.active ? null : this.look();
    const t = this.active ? (this.active.over ? '' : 'W: climb up   S: climb down') : this.offer ? (this.offer.at === 'foot' ? 'E: climb the ladder' : 'E: climb down the ladder') : '';
    if (this.el && t !== this.shown) { this.shown = t; this.el.textContent = t; this.el.style.display = t ? 'block' : 'none'; }
  }

  /** Player hook: true while on a ladder. */
  override(dt) {
    this.clock += dt;
    const a = this.active, p = this.player;
    if (!a) return false;
    p.jumpHeld = true;
    const l = a.l, L = this.len(l);
    if (a.over) {   // stepping over the top: a rise and a step in (or out)
      a.over.t += dt;
      const k = Math.min(1, a.over.t / LADDER.over), e = k * k * (3 - 2 * k);
      p.position.lerpVectors(a.over.from, a.over.to, e);
      p.position.y += Math.sin(k * Math.PI) * 0.25;
      if (k >= 1) {
        if (a.over.dir === 'off') { p.position.copy(a.over.to); this.active = null; this.tops++; p.velocity.set(0, 0, 0); return false; }
        a.over = null;
      }
      return true;
    }
    const f = (this.input.down('KeyW', 'ArrowUp') ? 1 : 0) - (this.input.down('KeyS', 'ArrowDown') ? 1 : 0);
    let ds = f * LADDER.speed * dt;
    if (ds > 0) {
      const cost = LADDER.stamina * ds * (p.loadFactor ?? 1);
      if (p.stamina != null && (p.exhausted || p.stamina < cost)) { ds = 0; this.say('Too tired: hang on a moment'); }
      else if (p.stamina != null) { p.stamina -= cost; p.sinceSprint = 0; }
    }
    a.s += ds;
    if (a.s >= L && f > 0) {   // over the top onto the deck
      a.s = L;
      a.over = { t: 0, from: this.at(l, L), to: l.exit.clone(), dir: 'off' };
    } else if (a.s <= 0 && f < 0) {   // stepped off at the foot
      this.at(l, 0, p.position);
      this.active = null; p.velocity.set(0, 0, 0);
      return false;
    }
    a.s = Math.max(0, Math.min(L, a.s));
    this.at(l, a.s, p.position);
    return true;
  }

  /** Standing on a ladder's deck (for the map's "you are here"): that ladder's tower, or null. */
  onDeck() {
    const p = this.player.position;
    for (const l of this.ladders) {
      const d = l.deck;
      if (d && p.y > d.y - 0.3 && p.y < d.y + 2.5 && Math.abs(p.x - d.x) < d.half + 0.2 && Math.abs(p.z - d.z) < d.half + 0.2) return l;
    }
    if (this.active?.over) return this.active.l;
    return null;
  }

  say(m) { if (this.clock - this.saidAt > 2) { this.saidAt = this.clock; this.notify(m); } }
}
