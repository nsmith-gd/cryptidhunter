// #260 Kickable litter. The tins, cans, bottles and light litter on the tunnel floor are no longer stuck
// down: walk or run into them and they tip, roll, skid and settle against the walls, with a hit you hear
// scaled to how fast they went. Crouch-walking still nudges them, quietly, and the creature doesn't hear
// it. Pieces stay where they land (nothing resets). A draught gust (draughtGust.js) blows the paper about.
//
// Each piece is one instance of an InstancedMesh the dressing already built (sewerArt.js, livedIn.js);
// only moving pieces are touched each frame, so a still tunnel costs nothing.
// The pure part (stepPiece, kickPiece) has no three.js scene and is unit-tested.

export const KICK = {
  // name -> how the piece behaves. shape: 'can' (a cylinder: tips, then rolls across its axis), 'ball'
  // (balled paper: tumbles any way), 'sheet' (flat paper: skids and flutters). r: reach (m), h: half its
  // length (m), mass: how hard it is to shove (1 = an empty can), snd: which hit sound.
  names: {
    'sewer:tin':           { shape: 'can', r: 0.06, h: 0.055, mass: 1.2, snd: 'tin' },
    'sewer:pool-tin':      { shape: 'can', r: 0.1, h: 0.09, mass: 1.7, snd: 'paint' },
    'lived:litter-can':    { shape: 'can', r: 0.05, h: 0.03, mass: 0.7, snd: 'tin' },
    'lived:litter-redcan': { shape: 'can', r: 0.05, h: 0.055, mass: 0.8, snd: 'tin' },
    'lived:litter-bottle': { shape: 'can', r: 0.05, h: 0.11, mass: 1.4, snd: 'glass' },
    'lived:litter-paper':  { shape: 'ball', r: 0.06, h: 0.045, mass: 0.35, snd: 'paper' },
    'lived:litter-sheet':  { shape: 'sheet', r: 0.14, h: 0.004, mass: 0.25, snd: 'paper' },
    'sewer:newspaper':     { shape: 'sheet', r: 0.2, h: 0.008, mass: 0.4, snd: 'paper' },
    'lived:gust-paper':    { shape: 'sheet', r: 0.18, h: 0.006, mass: 0.25, snd: 'paper' },
  },
  body: 0.3,          // m: half your body width (you touch a piece when within its r + this)
  minSpeed: 1.0,      // m/s: walking pace; slower than this (or crouched) only nudges
  kick: 1.0,          // kick speed per m/s of your speed, for mass 1
  shapeKick: { can: 1, ball: 0.6, sheet: 0.35 },   // paper drags under your foot more than it flies
  nudge: 0.35,        // m/s a crouched step gives an empty can
  tipSpeed: 0.7,      // m/s: an upright tin hit harder than this tips over
  hop: 0.09,          // upward kick (m/s) per m/s of your speed, for light pieces
  rollDecel: 1.3,     // m/s^2 a can rolling across its axis loses (it rolls a long way)
  skidDecel: 3.0,     // m/s^2 sliding along its axis or upright
  ballDecel: 1.6,     // m/s^2 balled paper
  sheetDecel: 3.2,    // m/s^2 flat paper on the floor
  wetDrag: 6,         // 1/s extra drag in water
  wallBounce: 0.35,   // fraction of speed kept off a wall
  gravity: 9.8,
  again: 0.35,        // s before you can shove the same piece again
  loudHit: 1.6,       // m/s: a wall hit faster than this is loud enough for the creature
};

const TAU = Math.PI * 2;

/**
 * Shove a piece. pc: piece state ({ x, z, vx, vz, vy, lying, ... , shape, mass }). dir: unit {x, z} push
 * direction. speed: your speed (m/s). crouching: a quiet nudge. rand: () => [0,1). Returns the piece's new
 * speed (m/s) and whether it tipped.
 */
export function kickPiece(pc, dir, speed, crouching, rand = Math.random, cfg = KICK) {
  const soft = crouching || speed < cfg.minSpeed;
  const base = (soft ? cfg.nudge * (0.7 + 0.3 * rand()) : speed * cfg.kick * (0.8 + 0.4 * rand())) * (cfg.shapeKick[pc.shape] ?? 1);
  const v = base / Math.sqrt(pc.mass);
  const side = (rand() - 0.5) * (soft ? 0.2 : 0.5);   // never dead straight
  const dx = dir.x - dir.z * side, dz = dir.z + dir.x * side, n = Math.hypot(dx, dz) || 1;
  pc.vx += (dx / n) * v; pc.vz += (dz / n) * v;
  if (!soft && pc.mass < 1.6) pc.vy = Math.max(pc.vy, speed * cfg.hop / pc.mass * (0.5 + rand()));
  pc.spin += (rand() - 0.5) * (soft ? 1 : 6) / pc.mass;
  let tipped = false;
  if (pc.shape === 'can' && !pc.lying && Math.hypot(pc.vx, pc.vz) > cfg.tipSpeed) {
    pc.lying = true; pc.tipping = 0; tipped = true;
    pc.yaw = Math.atan2(pc.vx, pc.vz);   // the top falls the way it was pushed: its axis lies along the push
  }
  if (pc.shape === 'sheet' && !soft) pc.flutter = Math.min(1, pc.flutter + speed * 0.25);
  pc.moving = true;
  return { speed: Math.hypot(pc.vx, pc.vz), tipped, soft };
}

/**
 * Advance one piece by dt. env: { wall(x, z, r) -> null | { nx, nz, depth }, floor(x, z) -> y, wet(x, z) -> bool }.
 * Returns { hit, wallHit } speeds (m/s) of any floor landing / wall strike this step (0 if none).
 */
export function stepPiece(pc, dt, env, cfg = KICK) {
  let hit = 0, wallHit = 0;
  // Fall and bounce.
  const fy = env.floor(pc.x, pc.z);
  if (pc.y > fy + 1e-3 || pc.vy > 0) {
    pc.vy -= cfg.gravity * dt; pc.y += pc.vy * dt;
    if (pc.y <= fy) { pc.y = fy; if (pc.vy < -0.4) { hit = -pc.vy; pc.vy = -pc.vy * 0.3; } else pc.vy = 0; }
  } else { pc.y = fy; pc.vy = 0; }
  const air = pc.y > fy + 0.01;
  // Friction: a lying can rolls freely across its axis and grips along it.
  const sp = Math.hypot(pc.vx, pc.vz);
  if (sp > 0 && !air) {
    if (pc.shape === 'can' && pc.lying) {
      const ax = Math.sin(pc.yaw), az = Math.cos(pc.yaw);   // its axis on the floor
      let along = pc.vx * ax + pc.vz * az, acx = pc.vx - along * ax, acz = pc.vz - along * az;
      const across = Math.hypot(acx, acz);
      along = Math.sign(along) * Math.max(0, Math.abs(along) - cfg.skidDecel * dt);
      const ac2 = Math.max(0, across - cfg.rollDecel * dt), f = across > 0 ? ac2 / across : 0;
      acx *= f; acz *= f;
      pc.vx = along * ax + acx; pc.vz = along * az + acz;
      pc.roll += (ac2 / pc.r) * dt * Math.sign(acx * az - acz * ax || 1);
      // A rolling can on a skew slowly turns to roll square (its axis swings across the motion).
      // A can sliding end-on is unstable: it slews round until it rolls across its axis (the faster, the sooner).
      if (Math.abs(along) > 0.05) {
        const perp = Math.atan2(pc.vx, pc.vz) + Math.PI / 2;   // the yaw at which it would roll square
        let d = ((perp - pc.yaw) % Math.PI + Math.PI * 1.5) % Math.PI - Math.PI / 2;   // nearest way round (axis is two-ended)
        const step = dt * Math.min(5, 1 + Math.abs(along) * 2);
        pc.yaw += Math.abs(d) < step ? d : Math.sign(d) * step;
      }
    } else {
      const d = pc.shape === 'ball' ? cfg.ballDecel : pc.shape === 'sheet' ? cfg.sheetDecel : cfg.skidDecel;
      const s2 = Math.max(0, sp - d * dt), f = s2 / sp; pc.vx *= f; pc.vz *= f;
      if (pc.shape === 'ball') pc.roll += (s2 / pc.r) * dt;
    }
  }
  if (env.wet?.(pc.x, pc.z)) { const f = Math.exp(-cfg.wetDrag * dt); pc.vx *= f; pc.vz *= f; }
  pc.spin *= Math.exp(-(air ? 0.5 : 4) * dt);
  pc.yaw += pc.spin * dt;
  pc.x += pc.vx * dt; pc.z += pc.vz * dt;
  // Walls: push back out and bounce.
  const w = env.wall(pc.x, pc.z, pc.r);
  if (w) {
    pc.x += w.nx * w.depth; pc.z += w.nz * w.depth;
    const vn = pc.vx * w.nx + pc.vz * w.nz;
    if (vn < 0) {
      wallHit = -vn;
      pc.vx -= (1 + cfg.wallBounce) * vn * w.nx; pc.vz -= (1 + cfg.wallBounce) * vn * w.nz;
      pc.vx *= 0.8; pc.vz *= 0.8; pc.spin += (Math.random() - 0.5) * 3;
    }
  }
  // Paper flutters while it moves and lies flat again once it stops.
  if (pc.shape === 'sheet') {
    pc.flutter = Math.max(0, pc.flutter - dt * 0.8);
    pc.phase += dt * (6 + 10 * pc.flutter);
  }
  if (pc.tipping != null) { pc.tipping = Math.min(1, pc.tipping + dt / 0.22); if (pc.tipping >= 1) pc.tipping = null; }
  const still = Math.hypot(pc.vx, pc.vz) < 0.02 && !air && Math.abs(pc.vy) < 0.01 && pc.tipping == null && (pc.shape !== 'sheet' || pc.flutter < 0.02);
  if (still) { pc.vx = pc.vz = pc.vy = 0; pc.spin = 0; pc.moving = false; pc.flutter = 0; }
  pc.roll %= TAU;
  return { hit, wallHit };
}

/**
 * Collect the kickable pieces from root and make them live. THREE: the three.js module. env: { colliders
 * (Box3[]), floorAt(x, z), surfaceAt(x, z) }. sounds: { play(name, { gain, dist }) } (optional). rand: seeded.
 * Returns { pieces, update(dt, ctx), blow(origin, dir, opts), stats() }.
 */
export function buildKickables(root, THREE, { colliders = [], floorAt = () => 0, surfaceAt = () => 'dry', sounds = null, rand = Math.random } = {}) {
  const pieces = [];
  const m = new THREE.Matrix4(), pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), axis = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const k = KICK.names[o.name];
    if (!k || !o.isInstancedMesh) return;
    o.frustumCulled = false;   // pieces roll out of the dressing's original bounds
    const inv = o.parent ? new THREE.Matrix4().copy(o.parent.matrixWorld).invert() : null;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m); m.decompose(pos, q, sc);
      const wp = pos.clone().applyMatrix4(o.matrixWorld);
      axis.copy(Y).applyQuaternion(q);
      const lying = k.shape === 'can' && Math.abs(axis.y) < 0.7;
      const yaw = lying ? Math.atan2(axis.x, axis.z) : 0;
      // What's left of its rotation once the yaw and tip are taken out (a turn about its own axis, or its
      // scatter tilt): kept so the first frame it moves doesn't snap.
      const base = new THREE.Quaternion().setFromAxisAngle(Y, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(X, lying ? Math.PI / 2 : 0));
      const rest = base.clone().invert().multiply(q);
      const fy = floorAt(wp.x, wp.z);
      pieces.push({ mesh: o, i, inv, sc: sc.clone(), rest, lift: wp.y - fy, x: wp.x, y: fy, z: wp.z, vx: 0, vz: 0, vy: 0,
        yaw, roll: 0, spin: 0, lying, tipping: null, flutter: 0, phase: rand() * TAU, moving: false, last: -1e9,
        shape: k.shape, r: k.r, h: k.h, mass: k.mass, snd: k.snd, name: o.name, travelled: 0, x0: wp.x, z0: wp.z });
    }
  });

  // Walls: the map's collider slabs (Box3, world space) bucketed by 4 m cell so a piece checks only its own.
  const buckets = new Map(), key = (cx, cz) => `${cx},${cz}`;
  for (const b of colliders) {
    if (b.max.y < 0.05 || b.min.y > 0.4) continue;
    for (let cx = Math.floor(b.min.x / 4); cx <= Math.floor(b.max.x / 4); cx++) for (let cz = Math.floor(b.min.z / 4); cz <= Math.floor(b.max.z / 4); cz++) {
      const kk = key(cx, cz); (buckets.get(kk) ?? buckets.set(kk, []).get(kk)).push(b);
    }
  }
  const wall = (x, z, r) => {
    const list = buckets.get(key(Math.floor(x / 4), Math.floor(z / 4)));
    if (!list) return null;
    let best = null;
    for (const b of list) {
      if (x + r <= b.min.x || x - r >= b.max.x || z + r <= b.min.z || z - r >= b.max.z) continue;
      const opts = [[-1, 0, x + r - b.min.x], [1, 0, b.max.x - (x - r)], [0, -1, z + r - b.min.z], [0, 1, b.max.z - (z - r)]];
      let o = opts[0]; for (const p of opts) if (p[2] < o[2]) o = p;
      if (!best || o[2] > best.depth) best = { nx: o[0], nz: o[1], depth: o[2] };
    }
    return best;
  };
  const env = { wall, floor: (x, z) => floorAt(x, z), wet: (x, z) => surfaceAt(x, z) !== 'dry' };

  const qy = new THREE.Quaternion(), qt = new THREE.Quaternion(), qr = new THREE.Quaternion(), qf = new THREE.Quaternion(), e = new THREE.Euler();
  const dirty = new Set();
  const write = (pc) => {
    // yaw about up, then the tip (a lying can on its side), then its roll about its own axis, then the rest.
    qy.setFromAxisAngle(Y, pc.yaw);
    const tip = pc.shape === 'can' ? (pc.lying ? (pc.tipping == null ? 1 : Math.sin(pc.tipping * Math.PI / 2)) : 0) * Math.PI / 2 : 0;
    qt.setFromAxisAngle(X, tip);
    if (pc.shape === 'can') qr.setFromAxisAngle(Y, pc.roll);
    else if (pc.shape === 'ball') { const s = Math.hypot(pc.vx, pc.vz); axis.set(pc.vz, 0, -pc.vx); if (s > 1e-4) axis.divideScalar(s); else axis.copy(X); qr.setFromAxisAngle(axis, pc.roll); }
    else { const f = pc.flutter; e.set(Math.sin(pc.phase) * 0.5 * f, 0, Math.sin(pc.phase * 1.37 + 1) * 0.6 * f); qr.setFromEuler(e); }
    qf.copy(qy).multiply(qt).multiply(qr).multiply(pc.rest);
    if (pc.shape === 'can' && pc.tipping == null && pc.lying !== pc.wasLying) { pc.wasLying = pc.lying; }
    // Height: a lying can sits on its radius, an upright one on its half height, paper on the floor.
    const lift = pc.shape === 'can' ? (pc.lying ? pc.r * 0.9 + (pc.h - pc.r * 0.9) * (pc.tipping == null ? 0 : 1 - Math.sin(pc.tipping * Math.PI / 2)) : pc.lift) : pc.lift + pc.flutter * 0.05 * (1 + Math.sin(pc.phase * 0.7));
    pos.set(pc.x, pc.y + lift, pc.z);
    if (pc.inv) pos.applyMatrix4(pc.inv);
    m.compose(pos, qf, pc.sc);
    pc.mesh.setMatrixAt(pc.i, m); dirty.add(pc.mesh);
  };
  // A tin that started upright and has not tipped keeps its own standing height.
  for (const pc of pieces) if (pc.shape === 'can' && pc.lying) pc.lift = pc.r * 0.9;

  const moving = new Set();
  let kicks = 0, wallHits = 0;
  const sound = (name, speed, dist, quiet) => {
    if (!sounds || speed < 0.15) return;
    sounds.play(name, { gain: Math.min(1, (quiet ? 0.12 : 0.25) + speed * 0.22) * (quiet ? 0.5 : 1), dist, speed });
  };
  const near = (pc, p) => Math.hypot(pc.x - p.x, pc.z - p.z);

  return {
    pieces,
    /** Shove this piece from a direction at a speed (also used by the gym and the tests). */
    kick(pc, dir, speed, crouching = false, ctx = {}) {
      const r = kickPiece(pc, dir, speed, crouching, rand); moving.add(pc); kicks++;
      sound(pc.snd, r.speed * (r.tipped ? 1.3 : 1), ctx.dist ?? 0, r.soft);
      return r;
    },
    /**
     * ctx: { pos (you), vel (your velocity), crouching, t (clock s) }. Returns the events this frame:
     * [{ type: 'kick' | 'nudge' | 'wall', pc, speed, loud }] (loud: the creature hears it).
     */
    update(dt, ctx = {}) {
      const ev = [];
      const p = ctx.pos, vel = ctx.vel;
      if (p && vel) {
        const speed = Math.hypot(vel.x, vel.z);
        if (speed > 0.2) for (const pc of pieces) {
          if (Math.abs(pc.x - p.x) > 1 || Math.abs(pc.z - p.z) > 1) continue;
          const d = near(pc, p);
          if (d > pc.r + KICK.body || ctx.t - pc.last < KICK.again) continue;
          // Push it along your motion, and a little away from your shin.
          const ox = (pc.x - p.x) / (d || 1), oz = (pc.z - p.z) / (d || 1);
          const mx = vel.x / speed, mz = vel.z / speed;
          if (ox * mx + oz * mz < -0.2) continue;   // it's behind you
          const dx = mx * 0.7 + ox * 0.3, dz = mz * 0.7 + oz * 0.3, n = Math.hypot(dx, dz) || 1;
          pc.last = ctx.t;
          const r = this.kick(pc, { x: dx / n, z: dz / n }, speed, ctx.crouching, { dist: d });
          ev.push({ type: r.soft ? 'nudge' : 'kick', pc, speed: +r.speed.toFixed(2), loud: !r.soft && pc.snd !== 'paper' });
        }
      }
      for (const pc of moving) {
        const n = Math.max(1, Math.ceil(Math.hypot(pc.vx, pc.vz) * dt / 0.05));   // substeps: no tunnelling through a 0.5 m wall
        for (let s = 0; s < n; s++) {
          const x0 = pc.x, z0 = pc.z;
          const h = stepPiece(pc, dt / n, env);
          pc.travelled += Math.hypot(pc.x - x0, pc.z - z0);
          const dist = p ? near(pc, p) : 0;
          if (h.hit > 0.5) sound(pc.snd, h.hit * 0.6, dist, false);
          if (h.wallHit > 0.25) {
            wallHits++; sound(pc.snd, h.wallHit, dist, false);
            ev.push({ type: 'wall', pc, speed: +h.wallHit.toFixed(2), loud: h.wallHit > KICK.loudHit && pc.snd !== 'paper' });
          }
        }
        // Rolling cans knock others they meet.
        if (pc.shape !== 'sheet' && Math.hypot(pc.vx, pc.vz) > 0.4) for (const o of pieces) {
          if (o === pc || Math.abs(o.x - pc.x) > 0.4 || Math.abs(o.z - pc.z) > 0.4) continue;
          const d = near(o, pc); if (d > o.r + pc.r) continue;
          const sp = Math.hypot(pc.vx, pc.vz), ux = (o.x - pc.x) / (d || 1), uz = (o.z - pc.z) / (d || 1);
          if (pc.vx * ux + pc.vz * uz <= 0) continue;
          const share = pc.mass / (pc.mass + o.mass);
          o.vx += ux * sp * share * 1.2; o.vz += uz * sp * share * 1.2; o.moving = true; moving.add(o);
          pc.vx *= 1 - share * 0.8; pc.vz *= 1 - share * 0.8;
          if (o.shape === 'can' && !o.lying && sp * share > KICK.tipSpeed) { o.lying = true; o.tipping = 0; o.yaw = Math.atan2(ux, uz); }
          sound(o.snd, sp * share, p ? near(o, p) : 0, false);
        }
        write(pc);
        if (!pc.moving) moving.delete(pc);
      }
      for (const im of dirty) im.instanceMatrix.needsUpdate = true;
      dirty.clear();
      return ev;
    },
    /**
     * A draught: pieces within range of origin, in front of it along dir, get blown. Paper lifts and
     * flutters; light cans may roll a little. opts: { range (m), spread (cos of half-angle), power (m/s) }.
     */
    blow(origin, dir, { range = 7, spread = 0.5, power = 2.2 } = {}) {
      let n = 0;
      for (const pc of pieces) {
        const dx = pc.x - origin.x, dz = pc.z - origin.z, d = Math.hypot(dx, dz);
        if (d > range || d < 1e-3) continue;
        const c = (dx * dir.x + dz * dir.z) / d; if (c < spread) continue;
        const f = power * (1 - d / range) * (0.6 + 0.4 * c) / Math.sqrt(pc.mass) * (pc.shape === 'can' ? 0.25 : 1);
        if (f < 0.05) continue;
        const wobble = (rand() - 0.5) * 0.6;
        pc.vx += (dir.x - dir.z * wobble) * f; pc.vz += (dir.z + dir.x * wobble) * f;
        if (pc.shape === 'sheet' || pc.shape === 'ball') { pc.vy = Math.max(pc.vy, f * 0.45); pc.flutter = 1; pc.spin += (rand() - 0.5) * 5; }
        pc.moving = true; moving.add(pc); n++;
      }
      return n;
    },
    stats: () => ({ pieces: pieces.length, moving: moving.size, kicks, wallHits, moved: pieces.filter((p) => p.travelled > 0.05).length }),
  };
}

/** Hit sounds for the pieces: short Web Audio synths on the effects bus, louder the faster the hit. */
export function makeKickSounds({ ctx, dest }) {
  let buf = null;
  const live = () => { const c = ctx?.(); return c && c.state === 'running' ? c : null; };
  const noise = (c) => {
    if (buf?.sampleRate === c.sampleRate) return buf;
    const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return (buf = b);
  };
  const ping = (c, o, t, f, peak, dec, type = 'sine') => {
    const osc = c.createOscillator(), g = c.createGain(); osc.type = type; osc.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    osc.connect(g); g.connect(o); osc.start(t); osc.stop(t + dec + 0.02);
  };
  const hiss = (c, o, t, freq, q, peak, dec, type = 'bandpass') => {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise(c);
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    s.connect(f); f.connect(g); g.connect(o); s.start(t, Math.random() * 0.5); s.stop(t + dec + 0.02);
  };
  const SYN = {
    tin(c, o, t, k, sp) {   // an empty can: a thin bright tonk and a scrape; at speed, a rattle of bounces
      const f = 900 + Math.random() * 500;
      ping(c, o, t, f, 0.3 * k, 0.12, 'triangle'); ping(c, o, t, f * 2.7, 0.12 * k, 0.07);
      hiss(c, o, t, 3500, 1.5, 0.2 * k, 0.06);
      const n = Math.min(4, Math.floor(sp * 1.2));
      for (let i = 1; i <= n; i++) { const tt = t + i * (0.09 - i * 0.012) + Math.random() * 0.02; ping(c, o, tt, f * (1 + Math.random() * 0.2), 0.16 * k / i, 0.06, 'triangle'); }
    },
    paint(c, o, t, k) {   // a part-full paint tin: a duller clonk and a slosh
      ping(c, o, t, 310 + Math.random() * 60, 0.4 * k, 0.25, 'triangle'); ping(c, o, t, 760, 0.15 * k, 0.12);
      hiss(c, o, t + 0.02, 600, 1, 0.12 * k, 0.2, 'lowpass');
    },
    glass(c, o, t, k, sp) {   // a bottle: a high clink, a ring, and a roll
      const f = 2200 + Math.random() * 600;
      ping(c, o, t, f, 0.22 * k, 0.3); ping(c, o, t, f * 1.51, 0.1 * k, 0.2);
      if (sp > 0.6) hiss(c, o, t + 0.05, 1800, 2, 0.05 * k, 0.5);
    },
    paper(c, o, t, k) {   // paper: a soft rustle
      hiss(c, o, t, 2200, 0.7, 0.14 * k, 0.18); hiss(c, o, t + 0.06, 3200, 0.9, 0.08 * k, 0.12);
    },
  };
  const att = (d) => 1 / (1 + (d / 5) ** 2);
  return {
    play(name, { gain = 1, dist = 0, speed = 1 } = {}) {
      const c = live(); if (!c) return;
      try { SYN[name]?.(c, dest(), c.currentTime + 0.005, gain * att(dist), speed); } catch { /* audio is never fatal */ }
    },
  };
}
