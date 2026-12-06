// Moves a body along NavGrid paths: accelerates toward its speed, turns to face where it's going,
// slows into the final waypoint. Position is the feet (y = 0 on the ground).

export class NavAgent {
  constructor(grid, x, z, { speed = 2, acceleration = 12, turnRate = 8, stoppingDistance = 0.3 } = {}) {
    this.grid = grid;
    this.x = x;
    this.z = z;
    this.heading = 0; // radians, 0 = facing -Z (matches three.js forward)
    this.speed = speed;
    this.acceleration = acceleration;
    this.turnRate = turnRate;
    this.stoppingDistance = stoppingDistance;
    this.currentSpeed = 0;
    this.path = null;
    this.index = 0;
  }

  /** Path to a world point. Returns false if unreachable. */
  setDestination(x, z) {
    const path = this.grid.findPath(this.x, this.z, x, z);
    if (!path) return false;
    this.path = path;
    this.index = 1;
    return true;
  }

  stop() { this.path = null; }

  /** #334 A body with weight (opt in: agent.weighted = { gather, launch, brake, cornerLook, cornerMin, launchFrom }):
   *  from (near) a standstill into a fast move it gathers in a crouch for `gather` s, then speeds up over `launch` s
   *  (eased, not a linear shove); it slows to `brake` m/s² ahead of its stop (a drain, a den) and ahead of every
   *  bend in its path, to the speed that bend allows (cornerMin at a right angle or sharper). */
  weightedSpeed(dt, remaining) {
    const W = this.weighted;
    if (this.currentSpeed < 0.6 && this.speed >= W.launchFrom && this.launchT == null) this.launchT = 0;
    let cap = this.speed;
    if (this.launchT != null) {
      this.launchT += dt;
      const k = clamp((this.launchT - W.gather) / W.launch, 0, 1);
      cap = this.speed * k * k * (3 - 2 * k);
      if (k >= 1 || this.speed < W.launchFrom) this.launchT = null;
    }
    // Ahead of a bend: the speed it can carry round it, plus what braking at `brake` sheds on the way there.
    const bend = this.bendAhead(W.cornerLook);
    if (bend) {
      const cs = Math.max(0, Math.cos(Math.min(Math.PI / 2, bend.angle))), vc = W.cornerMin + (Math.max(this.speed, W.cornerMin) - W.cornerMin) * cs * cs;
      cap = Math.min(cap, Math.sqrt(vc * vc + 2 * W.brake * Math.max(0, bend.at - 0.3)));
    }
    cap = Math.min(cap, Math.sqrt(2 * W.brake * Math.max(0, remaining - this.stoppingDistance)));
    const up = (this.launchT != null ? 60 : this.acceleration) * dt, down = Math.max(W.brake, this.acceleration) * dt;
    this.currentSpeed += clamp(cap - this.currentSpeed, -down, up);
  }

  /** #334 The sharpest bend in the path within `look` m: how far ahead it is and how much it turns (rad). */
  bendAhead(look) {
    if (!this.hasPath) return null;
    const pts = [{ x: this.x, z: this.z }, ...this.path.slice(this.index)];
    // Resample the path every 0.5 m, then compare the heading over the metre before and after each point.
    const s = [pts[0]]; let acc = 0;
    for (let i = 1; i < pts.length && acc < look + 1.5; i++) {
      const a = pts[i - 1], b = pts[i], L = Math.hypot(b.x - a.x, b.z - a.z);
      for (let d = 0.5 - (acc % 0.5 || 0); d <= L; d += 0.5) s.push({ x: a.x + (b.x - a.x) * d / L, z: a.z + (b.z - a.z) * d / L });
      acc += L;
    }
    let best = null;
    for (let i = 2; i < s.length - 2 && (i * 0.5) <= look; i++) {
      const h1 = Math.atan2(s[i].x - s[i - 2].x, s[i].z - s[i - 2].z), h2 = Math.atan2(s[i + 2].x - s[i].x, s[i + 2].z - s[i].z);
      const angle = Math.abs(((h2 - h1 + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI);
      if (angle > 0.35 && (!best || angle > best.angle)) best = { at: i * 0.5, angle };
    }
    return best;
  }

  /** #334 0 standing .. 1 gathered in the crouch before a launch, easing out as it gets going (for the body). */
  get gather() {
    const W = this.weighted; if (!W || this.launchT == null) return 0;
    const t = this.launchT; return t < W.gather ? Math.min(1, t / (W.gather * 0.6)) : Math.max(0, 1 - (t - W.gather) / (W.launch * 0.7));
  }

  get hasPath() { return !!this.path && this.index < this.path.length; }

  get destination() { return this.path ? this.path[this.path.length - 1] : null; }

  get remainingDistance() {
    if (!this.hasPath) return 0;
    let d = Math.hypot(this.path[this.index].x - this.x, this.path[this.index].z - this.z);
    for (let i = this.index; i < this.path.length - 1; i++)
      d += Math.hypot(this.path[i + 1].x - this.path[i].x, this.path[i + 1].z - this.path[i].z);
    return d;
  }

  update(dt) {
    if (!this.hasPath) {
      this.currentSpeed = Math.max(0, this.currentSpeed - this.acceleration * dt);
      return;
    }
    let wp = this.path[this.index];
    let dx = wp.x - this.x, dz = wp.z - this.z;
    let dist = Math.hypot(dx, dz);
    const last = this.index === this.path.length - 1;
    if (dist < (last ? this.stoppingDistance : 0.4)) {
      this.index++;
      if (!this.hasPath) { this.path = null; return; }
      wp = this.path[this.index];
      dx = wp.x - this.x; dz = wp.z - this.z;
      dist = Math.hypot(dx, dz);
    }

    // Brake into the final point, otherwise accelerate to cruise speed.
    const remaining = this.remainingDistance;
    const W = this.weighted;
    if (W) this.weightedSpeed(dt, remaining);
    else {
      const brakeSpeed = Math.sqrt(2 * this.acceleration * Math.max(0, remaining - this.stoppingDistance));
      const target = Math.min(this.speed, brakeSpeed);
      const k = this.acceleration * dt;
      this.currentSpeed += clamp(target - this.currentSpeed, -k, k);
    }

    // Turn toward the waypoint; move along the facing so turns read as turns.
    const want = Math.atan2(-dx, -dz);
    let diff = ((want - this.heading + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    this.heading += clamp(diff, -this.turnRate * dt, this.turnRate * dt);
    // Don't run full speed while facing the wrong way.
    const align = Math.max(0.15, Math.cos(diff));
    const step = Math.min(dist, this.currentSpeed * align * dt);
    if (dist > 1e-4) {
      const nx = this.x + (dx / dist) * step, nz = this.z + (dz / dist) * step;
      if (this.grid.isWalkable(nx, nz)) { this.x = nx; this.z = nz; this.sidestep = 0; return; }
      // A smoothed path line can clip the corner of a blocked cell (common among dense trees).
      // Side-step along the obstacle's edge (perpendicular to the way ahead, keeping one side once
      // chosen) until the straight line is clear again; plain axis slides can stall on the corner.
      const px = -dz / dist, pz = dx / dist;
      for (const side of this.sidestep ? [this.sidestep] : [1, -1]) {
        const sx = this.x + px * step * side, sz = this.z + pz * step * side;
        if (this.grid.isWalkable(sx, sz)) { this.x = sx; this.z = sz; this.sidestep = side; return; }
      }
      this.sidestep = 0;
      if (this.grid.isWalkable(nx, this.z)) this.x = nx;
      else if (this.grid.isWalkable(this.x, nz)) this.z = nz;
      else this.path = null; // map changed under us; AI will re-plan
    }
  }
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
