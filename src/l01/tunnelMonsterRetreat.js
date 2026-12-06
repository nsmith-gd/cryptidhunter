import * as THREE from 'three';

// #334 A weighted retreat. Laid over the planted gait (#302, tunnelMonsterMotion.js), so it doesn't slide or sink
// when it flees or slinks off:
//   gather + launch  from a standstill into a fast move it drops into a crouch (hips down, chest over its hands),
//                    then speeds up over about 0.4 s (the nav agent's `weighted` ramp; NavAgent.weightedSpeed)
//   lean             it banks into a turn, by how hard it's turning at the speed it's going (a = yaw rate * speed)
//   head, tail       the head lags the body's turns and its bob a moment, the tail more, segment by segment,
//                    and the tail swings with the stride
//   brake            it slows before a bend in its way and before it stops (a drain, a den): the agent again
//   floor            nothing it plants ever goes under the floor: if a foot or knuckle would, the hips lift
// The approach and the lamp lure use the same layer at walking speed (the lean and lag just come out smaller).
export const RETREAT = {
  gather: 0.12,      // s crouched before it pushes off (agent)
  launch: 0.4,       // s from the push-off to full speed (agent)
  launchFrom: 2.5,   // m/s: a move this fast or faster starts with the gather (agent)
  brake: 5,          // m/s² slowing before a bend or its stop (agent)
  cornerLook: 4,     // m ahead it looks for a bend (agent)
  cornerMin: 1.5,    // m/s round a right angle (agent)
  crouch: 0.13,      // m the hips drop in the gather
  lean: 0.45,        // how far it banks: this times the angle a runner would lean (atan of the sideways pull over g)
  leanMax: 0.5,      // rad
  headLag: 0.12,     // s the head trails the body's turns and bob
  tailLag: 0.3,      // s the tail trails them (shared down its segments)
  tailSwing: 0.22,   // rad the tail swings side to side per stride at a run
  lock: true,        // planted feet held on their marks through turns and the push-off
  lockReach: 0.25,   // m: how far a planted contact can be held off where the stride would put it before it gives
};

const LIMBS = [['hip1', 'knee1', 'ankle1', 0.06], ['hip-1', 'knee-1', 'ankle-1', 0.06], ['shoulder1', 'elbow1', 'wrist1', 0.14], ['shoulder-1', 'elbow-1', 'wrist-1', 0.14]];
const NO_FLOOR = new Set(['pop', 'rise', 'drain']);
const NO_IK = new Set(['duck']);   // twisted down and away: the limb angles can't steer its contacts, so only the hips lift it off the floor   // in or squeezing through a grate: the floor isn't under it
const wrap = (a) => ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _m = new THREE.Matrix4();
/** Where a limb meets the floor, in world space, from its three joints' local transforms (parents' world matrices current). */
function contact(l, out) {
  // As the gait (#302) plants it: the ankle or wrist, less the foot's depth straight down in the knee's or elbow's frame.
  l.root.updateMatrix(); l.mid.updateMatrix();
  _m.multiplyMatrices(l.root.parent.matrixWorld, l.root.matrix).multiply(l.mid.matrix);
  return out.copy(l.end.position).setY(l.end.position.y - l.foot).applyMatrix4(_m);
}
/** Least squares for two joint angles moving a point by (e1, e2): J columns a = (a1, a2), b = (b1, b2), damped. */
function solve2(a1, a2, b1, b2, e1, e2, lam = 0.02) {
  const A = a1 * a1 + a2 * a2 + lam, B = a1 * b1 + a2 * b2, D = b1 * b1 + b2 * b2 + lam, r1 = a1 * e1 + a2 * e2, r2 = b1 * e1 + b2 * e2, det = A * D - B * B;
  return det > 1e-9 ? [(D * r1 - B * r2) / det, (A * r2 - B * r1) / det] : [0, 0];
}

/** The layer for one creature model (the Knuckler). undo() before the model's own animate(), apply() after it. */
export function retreatLayer(m, R = RETREAT) {
  const J = (n) => m.getObjectByName(n);
  const hips = J('hips'), chest = J('chest'), neck = J('neck'), head = J('head');
  const tail = [0, 1, 2, 3].map((i) => J(`tail${i}`)).filter(Boolean);
  const limbs = LIMBS.map(([r, mi, e, foot]) => ({ name: r, root: J(r), mid: J(mi), end: J(e), foot, lock: null })).filter((l) => l.root && l.mid?.parent === l.root && l.end?.parent === l.mid);
  let added = [], last = null, travel = null, vel = null, yaw = null, yawRate = 0, roll = 0, headYaw = null, headBob = null, tailYaw = tail.map(() => null), tailBob = null, swing = 0, lastV = 0, accel = 0;
  const add = (o, key, ax, v) => { if (o && v) { o[key][ax] += v; added.push([o, key, ax, v]); } };
  const state = { roll: 0, gather: 0, lift: 0, headLag: 0, tailLag: 0, accel: 0 };
  return {
    R, state,
    undo() { for (let i = added.length - 1; i >= 0; i--) { const [o, key, ax, v] = added[i]; o[key][ax] -= v; } added = []; },
    /** dt, the AI state, its ground speed (m/s), and the agent's gather (0..1). */
    apply(dt, st, speed, gather = 0) {
      if (dt <= 0) return;
      const y = m.rotation.y;
      if (yaw == null) { yaw = y; headYaw = y; tailYaw = tail.map(() => y); }
      // How hard its path curves: the turn of its (smoothed) velocity, not of its facing (turning on the spot banks
      // nothing, and the corners of its path line are rounded off the way a body would take them).
      const px = m.position.x, pz = m.position.z, moved = last ? Math.hypot(px - last.x, pz - last.z) : 0;
      if (moved >= 1.5) { vel = null; travel = null; }   // a teleport or respawn
      else if (last) {
        const k = Math.min(1, dt / 0.12), ivx = (px - last.x) / dt, ivz = (pz - last.z) / dt;
        vel = vel ? { x: vel.x + (ivx - vel.x) * k, z: vel.z + (ivz - vel.z) * k } : { x: ivx, z: ivz };
      }
      last = { x: px, z: pz }; yaw = y;
      let rate = 0;
      if (vel && Math.hypot(vel.x, vel.z) > 0.5) { const h = Math.atan2(-vel.x, -vel.z); if (travel != null) rate = wrap(h - travel) / dt; travel = h; } else travel = null;
      yawRate += (Math.abs(rate) > 40 ? 0 : rate - yawRate) * Math.min(1, dt * 12);
      accel += ((speed - lastV) / dt - accel) * Math.min(1, dt * 10); lastV = speed;
      // Lean into the turn: turning left (yaw rising) it banks left (+z roll), by the sideways pull at this speed.
      const sp = vel ? Math.hypot(vel.x, vel.z) : 0, want = Math.max(-R.leanMax, Math.min(R.leanMax, R.lean * Math.atan((yawRate * sp) / 9.8)));
      roll += (want - roll) * Math.min(1, dt * 10);
      add(hips, 'rotation', 'z', roll);
      add(chest, 'rotation', 'z', roll * 0.4);
      // The gather: hips down, chest over its hands, head low; pushing off, it pitches into the speed.
      add(hips, 'position', 'y', -R.crouch * gather);
      add(chest, 'rotation', 'x', -0.3 * gather - Math.max(-0.12, Math.min(0.12, accel * 0.015)));
      add(head, 'rotation', 'x', 0.25 * gather);
      // The head trails the body's turn and bob.
      const kh = 1 - Math.exp(-dt / Math.max(0.01, R.headLag));
      headYaw += wrap(y - headYaw) * kh;
      const hy = Math.max(-0.6, Math.min(0.6, wrap(headYaw - y)));
      add(neck, 'rotation', 'y', hy * 0.4); add(head, 'rotation', 'y', hy * 0.6);
      const hipY = hips?.position.y ?? 0;
      headBob = headBob == null ? hipY : headBob + (hipY - headBob) * kh;
      add(head, 'rotation', 'x', Math.max(-0.2, Math.min(0.2, (hipY - headBob) * 3)));
      // The tail: each segment trails the one before it; it swings with the stride and lifts out behind at a run.
      const kt = 1 - Math.exp(-dt / Math.max(0.01, R.tailLag / Math.max(1, tail.length)));
      tailBob = tailBob == null ? hipY : tailBob + (hipY - tailBob) * kt;
      swing += dt * (speed > 0.2 ? speed / Math.min(2.6, Math.max(0.45, 0.45 + 0.4 * speed)) : 0) * Math.PI * 2;
      const run = Math.min(1, speed / 5.5);
      let prev = y;
      tail.forEach((seg, i) => {
        tailYaw[i] += wrap(prev - tailYaw[i]) * kt;
        const lag = Math.max(-0.45, Math.min(0.45, wrap(tailYaw[i] - prev)));
        prev = tailYaw[i];
        add(seg, 'rotation', 'z', -lag * 0.9 + Math.sin(swing - i * 0.7) * R.tailSwing * run * (0.5 + i * 0.25));
        add(seg, 'rotation', 'x', (i === 0 ? -0.5 * run : -0.08 * run) + Math.max(-0.3, Math.min(0.3, (hipY - tailBob) * (2 + i))));
      });
      state.roll = +roll.toFixed(3); state.gather = +gather.toFixed(3); state.headLag = +hy.toFixed(3); state.accel = +accel.toFixed(2);
      state.tailLag = tail.length ? +wrap(tailYaw[tail.length - 1] - y).toFixed(3) : 0;
      // The feet. A planted foot or knuckle stays where it landed while the body turns, leans and pushes off over it
      // (the gait already sweeps it back at the body's speed in a straight line; this takes up the rest): its hip or
      // shoulder swings to hold the contact on its mark. Then nothing goes under the floor: a limb that would is
      // folded (knee or elbow bent, the contact kept where it is), and only if that isn't enough do the hips lift.
      state.lift = 0; state.locked = 0; state.folded = 0;
      if (!hips || m.visible === false) return;
      m.updateMatrixWorld(true);
      const gait = m.userData.motion?.gait, moving = (gait?.weight ?? 0) > 0.3, ground = m.position.y, floor = !NO_FLOOR.has(st);
      const d = 0.01, DOF = ['x', 'z', 'x'];
      let under = 0;
      for (const l of limbs) {
        const s0 = moving ? gait.stance?.[l.name] ?? -1 : -1;
        const C0 = contact(l, _p).clone();   // its own copy: contact() reuses _p
        if (s0 < 0 || !R.lock) l.lock = null;
        else if (!l.lock) l.lock = { x: C0.x, z: C0.z };   // landed
        else {   // past what the limb can reach to hold it, the mark gives (the least slide there can be, never a jump)
          const ex = l.lock.x - C0.x, ez = l.lock.z - C0.z, e = Math.hypot(ex, ez);
          if (e > R.lockReach) { l.lock.x = C0.x + ex * R.lockReach / e; l.lock.z = C0.z + ez * R.lockReach / e; }
        }
        const w = l.lock ? Math.min(1, s0 / 0.08, (1 - s0) / 0.12) : 0;              // eased in as it lands, out as it lifts
        const tx = C0.x + ((l.lock?.x ?? C0.x) - C0.x) * w, tz = C0.z + ((l.lock?.z ?? C0.z) - C0.z) * w;
        const ty = floor ? Math.max(C0.y, ground) : C0.y;
        if (NO_IK.has(st)) { l.lock = null; if (floor) under = Math.max(under, ground - C0.y); continue; }
        if (Math.hypot(tx - C0.x, tz - C0.z) < 0.002 && ty - C0.y < 0.002) continue;
        // Hold the contact at (tx, ty, tz) with three angles: the hip or shoulder's two, and the knee or elbow.
        const js = [l.root, l.root, l.mid], acc = [0, 0, 0], LIM = l.foot > 0.1 ? [0.9, 0.7, 1.5] : [0.5, 0.5, 0.9];   // the long arms reach further
        for (let it = 0; it < 4; it++) {
          const C = contact(l, _p), e = [tx - C.x, ty - C.y, tz - C.z], cx = C.x, cy = C.y, cz = C.z;
          if (Math.hypot(e[0], e[1], e[2]) < 0.002) break;
          const Jc = js.map((j, k) => { j.rotation[DOF[k]] += d; const A = contact(l, _q); const col = [(A.x - cx) / d, (A.y - cy) / d, (A.z - cz) / d]; j.rotation[DOF[k]] -= d; return col; });
          // (JᵀJ + λI) Δ = Jᵀe, 3x3, by Cramer's rule.
          const M = [0, 1, 2].map((r) => [0, 1, 2].map((c) => Jc[r][0] * Jc[c][0] + Jc[r][1] * Jc[c][1] + Jc[r][2] * Jc[c][2] + (r === c ? 0.003 : 0)));
          const g = [0, 1, 2].map((r) => Jc[r][0] * e[0] + Jc[r][1] * e[1] + Jc[r][2] * e[2]);
          const det3 = (A) => A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
          const D = det3(M); if (Math.abs(D) < 1e-12) break;
          for (let k = 0; k < 3; k++) {
            const Mk = M.map((row, r) => row.map((v, c) => (c === k ? g[r] : v)));
            const step = det3(Mk) / D, nv = Math.max(-LIM[k], Math.min(LIM[k], acc[k] + step)) - acc[k];
            js[k].rotation[DOF[k]] += nv; acc[k] += nv;
          }
        }
        // Didn't get it much nearer (a twisted pose those angles can't steer): leave the gait's own stride, re-mark.
        const Cf = contact(l, _p), e0 = Math.hypot(tx - C0.x, ty - C0.y, tz - C0.z), e1 = Math.hypot(tx - Cf.x, ty - Cf.y, tz - Cf.z);
        if (e1 > 0.6 * e0 && e0 > 0.01) { js.forEach((j, k) => { j.rotation[DOF[k]] -= acc[k]; }); if (l.lock) { l.lock.x = C0.x; l.lock.z = C0.z; } if (floor) under = Math.max(under, ground - C0.y); continue; }
        js.forEach((j, k) => { j.rotation[DOF[k]] -= acc[k]; add(j, 'rotation', DOF[k], acc[k]); });
        if (l.lock) state.locked++;
        if (ty > C0.y + 0.002) state.folded++;
        if (floor) under = Math.max(under, ground - contact(l, _p).y);
      }
      if (!floor) return;
      if (under > 0.002) { add(hips, 'position', 'y', under / Math.max(0.2, m.scale.y)); state.lift = +under.toFixed(3); }
    },
  };
}
