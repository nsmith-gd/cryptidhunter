// #354 Ledges: the high-drop warning and climbing down.
// Standing at an edge facing out, it measures the drop just ahead (the ground, or the top of a rock or box below your
// feet). A drop you can climb down (LEDGE.minDrop .. LEDGE.maxDrop) shows "Hold C to climb down"; holding C for
// LEDGE.hold seconds lowers you down the face (about a second, no fall, no injury). A drop that a jump would turn into
// a hurting landing (drop + the jump's height over FALLS.stumble) also shows the high-drop warning first, so you know
// before you jump. Anything taller than maxDrop only warns.
//   new LedgeDown({ player, input, colliders (array or () => array), groundAt, isBusy, prompt })   update(dt) each tick; override(dt) moves the body
import { FALLS } from './survival/terrainInjury.js';
import { JUMP } from './player.js';

export const LEDGE = {
  minDrop: 0.9,     // lower than this you just step down
  maxDrop: 3.6,     // tallest drop you can climb down (the scramble rocks are up to 3 m, plus a slope at the foot)
  probe: [0.55, 0.85, 1.2],   // metres ahead of your feet where the drop is measured (you must be at the edge)
  hold: 0.35,       // seconds of holding C at the edge before you start down
  time: 1.1,        // seconds to climb down a 3 m face (scales with the drop)
};

export class LedgeDown {
  constructor({ player, input, colliders = [], groundAt, isBusy = () => false, prompt = true }) {
    Object.assign(this, { player, input, colliders, groundAt, isBusy });
    this.probeResult = null;  // { drop, at: {x, y, z}, climb, warn }
    this.held = 0;
    this.active = null;       // the climb-down under way
    this.count = 0;
    if (prompt && typeof document !== 'undefined') {
      this.el = Object.assign(document.createElement('div'), { id: 'ledge-prompt' });
      this.el.style.cssText = 'position:fixed;left:50%;bottom:132px;transform:translateX(-50%);font:13px monospace;color:#ffe9c0;background:#2a1a10d8;'
        + 'border:1px solid #c07030;padding:3px 10px;display:none;pointer-events:none;z-index:20;letter-spacing:1px;text-align:center;white-space:nowrap';
      document.body.append(this.el);
    }
  }

  /** The top of whatever is under (x, z) at or below `y` (+ a step): the ground, or a rock / box top. */
  surfaceAt(x, z, y) {
    let s = this.groundAt(x, z);
    for (const c of (typeof this.colliders === 'function' ? this.colliders() : this.colliders)) {
      if (x < c.min.x || x > c.max.x || z < c.min.z || z > c.max.z) continue;
      if (c.max.y <= y + 0.3) s = Math.max(s, c.max.y);
      else if (c.min.y < y + 1.6) return null;   // a wall or a tree in the way: not a ledge
    }
    return s;
  }

  /** What's in front of you: null (no edge) or { drop, at, climb, warn }. */
  look() {
    const p = this.player, pos = p.position, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    let drop = Infinity, at = null;
    for (const d of LEDGE.probe) {
      const x = pos.x + fx * d, z = pos.z + fz * d, s = this.surfaceAt(x, z, pos.y);
      if (s == null) return null;
      const dd = pos.y - s;
      if (d === LEDGE.probe[0] && dd < LEDGE.minDrop) return null;   // not at the edge yet
      if (dd < drop) { drop = dd; at = { x, y: s, z }; }
    }
    // Land where the body clears the face: the last probe point (furthest out), on whatever is there.
    const d = LEDGE.probe.at(-1), x = pos.x + fx * d, z = pos.z + fz * d;
    at = { x, y: this.surfaceAt(x, z, pos.y) ?? at.y, z };
    drop = Math.min(drop, pos.y - at.y);
    if (!(drop >= LEDGE.minDrop)) return null;
    return { drop, at, climb: drop <= LEDGE.maxDrop, warn: drop + JUMP.height > FALLS.stumble, hurtWalking: drop > FALLS.sprain };
  }

  update(dt) {
    const p = this.player;
    if (this.active) { this.show(''); return; }
    const free = p.grounded && !p.airborne && !this.isBusy();
    this.probeResult = free ? this.look() : null;
    const L = this.probeResult;
    if (L?.climb && (this.input.down('ControlLeft', 'ControlRight') || p.crouchLatched)) {
      this.held += dt;
      if (this.held >= LEDGE.hold) { this.start(L); this.held = 0; }
    } else this.held = 0;
    let t = '';
    if (L) {
      const m = `${L.drop.toFixed(1)} m`;
      const warn = L.hurtWalking ? `High drop (${m}): a fall from here will hurt` : L.warn ? `High drop (${m}): jumping down will hurt your ankle` : '';
      t = [warn, L.climb ? `Hold C to climb down${warn ? '' : ` (${m})`}` : ''].filter(Boolean).join(' · ');
    }
    this.show(t, !!L?.warn);
  }

  show(t, warn = false) {
    if (!this.el || t === this.shown) return;
    this.shown = t; this.el.textContent = t; this.el.style.display = t ? 'block' : 'none';
    this.el.style.borderColor = warn ? '#e04030' : '#c07030';
  }

  start(L) {
    const p = this.player, from = p.position.clone();
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    // Over the lip first (a short shuffle out), then down the face, then step back onto your feet at the foot.
    this.active = { t: 0, T: LEDGE.time * (0.6 + 0.4 * L.drop / 3), from, lip: { x: from.x + fx * 0.35, z: from.z + fz * 0.35 }, to: L.at, drop: L.drop };
    p.velocity.set(0, 0, 0);
    this.count++;
  }

  /** Player hook: true while the climb-down owns the body this tick. */
  override(dt) {
    const a = this.active; if (!a) return false;
    const p = this.player;
    a.t += dt;
    const u = Math.min(1, a.t / a.T);
    if (u < 0.2) {   // shuffle to the lip, turning to face the rock as you go over
      const k = u / 0.2;
      p.position.set(a.from.x + (a.lip.x - a.from.x) * k, a.from.y, a.from.z + (a.lip.z - a.from.z) * k);
      p.eyeOverride = 1.6 - 0.5 * k;
    } else {         // lowered down the face, hands on the lip, feet finding the holds
      const k = (u - 0.2) / 0.8, e = k * k * (3 - 2 * k);
      p.position.set(a.lip.x + (a.to.x - a.lip.x) * e, a.from.y + (a.to.y - a.from.y) * e, a.lip.z + (a.to.z - a.lip.z) * e);
      p.eyeOverride = 1.1 + 0.5 * k;
    }
    if (u >= 1) {
      this.active = null; p.eyeOverride = null; p.position.set(a.to.x, a.to.y, a.to.z);
      p.airborne = false; p.jumped = false; p.peakY = a.to.y;   // you climbed down: no fall to judge
      return false;
    }
    return true;
  }
}
