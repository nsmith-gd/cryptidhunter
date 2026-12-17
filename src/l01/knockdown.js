// The tunnel creature's charge connects (Level 2's Gouger hit, in the tunnels): it runs you down and you go over.
// You're thrown a few metres back the way it was running (the body is moved for you, stopped by the walls), the view
// drops to the floor and you're slow getting up (player.stumble), with the jolt of being hurt. The page adds the
// rest: the hit to health (floored), the torch knocked out, the fear jump (or the faint).
//   const kd = new Knockdown({ player, floorAt })
//   kd.hit({ dirX, dirZ })    player.motionOverride = (dt) => kd.override(dt) || ...
export const KNOCKDOWN = { throw: 3, throwTime: 0.6, down: 2.4 };

export class Knockdown {
  constructor({ player, floorAt = null, cfg = KNOCKDOWN }) {
    Object.assign(this, { player, floorAt, cfg });
    this.t = 0; this.dir = null; this.thrown = 0; this.hits = 0;
  }

  get active() { return this.t > 0; }

  /** It hit you running along (dirX, dirZ): over you go, that way. */
  hit({ dirX = 0, dirZ = 1 } = {}) {
    const l = Math.hypot(dirX, dirZ) || 1;
    this.dir = { x: dirX / l, z: dirZ / l }; this.t = this.cfg.throwTime; this.thrown = 0; this.hits++;
    this.player.jolt?.(); this.player.stumble?.(this.cfg.down);
    return this.dir;
  }

  /** player.motionOverride: the throw along the floor (eased out), stopped by anything solid. */
  override(dt) {
    if (this.t <= 0) return false;
    const T = this.cfg.throwTime, before = this.t; this.t = Math.max(0, this.t - dt);
    const ease = (t) => 1 - (1 - t) ** 2, step = (ease(1 - this.t / T) - ease(1 - before / T)) * this.cfg.throw;
    const p = this.player;
    if (p.moveAxis) { p.moveAxis('x', this.dir.x * step); p.moveAxis('z', this.dir.z * step); }
    else { p.position.x += this.dir.x * step; p.position.z += this.dir.z * step; }
    if (this.floorAt) { const y = this.floorAt(p.position.x, p.position.z); if (Number.isFinite(y)) p.position.y = y; }
    this.thrown += step;
    return true;
  }
}
