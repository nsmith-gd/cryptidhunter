import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LOOK, lookMaterial } from '../art/look.js';
import { CELL, cellToWorld, open } from './tunnelLayout.js';

// #260 Why the work lamp swings. A rusted grille low in the wall beside the hanging lamp breathes a
// draught from the street drains. Every so often a gust comes through: you hear it moan up out of the
// grille and its slats rattle, a puff of grit and dust blows out across the floor, the loose paper by it
// lifts and flutters away, and a beat later the gust reaches the lamp and sets it swinging.
// The first gust comes as you walk up to the lamp, so you always see the cause before the swing.

export const GUST = {
  near: 9,            // m: the first gust comes when you first get this close to the lamp
  hear: 14,           // m: later gusts only while you're within this (and so the lamp has a reason to move while you can see it)
  every: [22, 34],    // s between gusts (min, max)
  speed: 5,           // m/s the gust front travels (when it reaches the lamp)
  lampPush: 0.85,     // rad/s given to the lamp
  paper: 3,           // loose sheets on the floor by the grille
  dust: 70,           // dust motes in one puff
  height: 0.45,       // m: the grille's centre above the floor
};

const FACES = [['W', -1, 0], ['E', 1, 0], ['N', 0, -1], ['S', 0, 1]];

/**
 * scene, layout (grid), lamp: livedIn's parts.lamp ({ pivot, push }). getCtx/dest: the effects bus.
 * rand: seeded () => [0,1). Returns { group, grille: {x, z, dir}, update(dt, ctx), fire(), state }.
 * Call kickables' blow through ctx.blow (it's built after this, from the scene).
 */
export function buildDraughtGust(scene, { layout, lamp, cell, getCtx = () => null, dest = () => null, rand = Math.random, cfg = GUST } = {}) {
  const P = LOOK.palette, g = layout.grid;
  const c = cellToWorld(cell), half = CELL / 2;
  // A wall face of the lamp's cell: the first side with no tunnel beyond it.
  const [, fx, fz] = FACES.find(([, dx, dz]) => !open(g, cell.x + dx, cell.y + dz)) ?? FACES[0];
  const dir = { x: -fx, z: -fz };   // the gust blows out of the wall, across the tunnel
  const gx = c.x + fx * (half - 0.02), gz = c.z + fz * (half - 0.02);
  // Slide it along the wall so its blast passes under the lamp.
  const lp = lamp.pivot.position, along = { x: fz ? 1 : 0, z: fx ? 1 : 0 };
  const slide = Math.max(-1.2, Math.min(1.2, (lp.x - gx) * along.x + (lp.z - gz) * along.z));
  const grille = { x: gx + along.x * slide, z: gz + along.z * slide, dir };

  const group = new THREE.Group(); group.name = 'lived:gust';
  scene.add(group);
  // The grille: a dark recess, a rusted frame and six louvre slats that rattle when the gust comes.
  const rot = Math.atan2(dir.x, dir.z);
  const holder = new THREE.Group(); holder.position.set(grille.x, cfg.height, grille.z); holder.rotation.y = rot;
  const rust = lookMaterial({ kind: 'metal', color: P.brickRust.hex });
  const frameGeos = [
    new THREE.BoxGeometry(0.62, 0.05, 0.05).translate(0, 0.2, 0.02), new THREE.BoxGeometry(0.62, 0.05, 0.05).translate(0, -0.2, 0.02),
    new THREE.BoxGeometry(0.05, 0.45, 0.05).translate(-0.29, 0, 0.02), new THREE.BoxGeometry(0.05, 0.45, 0.05).translate(0.29, 0, 0.02),
  ].map((x) => x.toNonIndexed());
  const frame = new THREE.Mesh(mergeGeometries(frameGeos), rust); frame.name = 'lived:gust-grille';
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.38), new THREE.MeshBasicMaterial({ color: P.nightFloor.hex }));
  hole.position.z = 0.005;
  holder.add(hole, frame);
  const slats = [];
  const slatGeo = new THREE.BoxGeometry(0.54, 0.012, 0.055);
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(slatGeo, rust); s.position.set(0, -0.15 + i * 0.06, 0.025); s.rotation.x = -0.6;
    holder.add(s); slats.push(s);
  }
  group.add(holder);

  // Loose paper on the floor between the grille and the lamp (kickables.js picks these up by name).
  {
    const tex = lookMaterial({ color: '#a89878' });
    const geo = new THREE.BoxGeometry(0.24, 0.004, 0.32);
    const im = new THREE.InstancedMesh(geo, tex, cfg.paper); im.name = 'lived:gust-paper';
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < cfg.paper; i++) {
      const d = 0.5 + i * 0.35 + rand() * 0.2, s = (rand() - 0.5) * 0.9;
      v.set(grille.x + dir.x * d + along.x * s, 0.004, grille.z + dir.z * d + along.z * s);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2);
      im.setMatrixAt(i, m.compose(v, q, one));
    }
    im.instanceMatrix.needsUpdate = true; group.add(im);
  }

  // Dust: a puff of 1-2 px motes blown out of the grille.
  const N = cfg.dust, posA = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(posA, 3));
  const dustMat = new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, color: P.concreteCold.hex, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  const dust = new THREE.Points(geo, dustMat); dust.name = 'lived:gust-dust'; dust.frustumCulled = false; dust.visible = false;
  group.add(dust);
  const puff = () => {
    for (let i = 0; i < N; i++) {
      const s = (rand() - 0.5) * 0.5, h = (rand() - 0.5) * 0.35;
      posA[i * 3] = grille.x + along.x * s + dir.x * 0.05; posA[i * 3 + 1] = cfg.height + h; posA[i * 3 + 2] = grille.z + along.z * s + dir.z * 0.05;
      const sp = 1.2 + rand() * 2.2, sd = (rand() - 0.5) * 1.2;
      vel[i * 3] = dir.x * sp + along.x * sd; vel[i * 3 + 1] = (rand() - 0.3) * 0.5; vel[i * 3 + 2] = dir.z * sp + along.z * sd;
      life[i] = -rand() * 0.6;   // staggered: the puff keeps coming for a moment
    }
    dust.visible = true;
  };

  // Sound: the draught moaning up out of the drain, and the slats rattling in their frame.
  let nb = null;
  const live = () => { const a = getCtx(); return a && a.state === 'running' ? a : null; };
  const noise = (a) => { if (nb?.sampleRate === a.sampleRate) return nb; const b = a.createBuffer(1, a.sampleRate * 3, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return (nb = b); };
  const att = (d) => 1 / (1 + (d / 6) ** 2);
  const sound = (dist) => {
    const a = live(); if (!a) return;
    try {
      const t = a.currentTime + 0.01, k = att(dist), out = dest();
      const s = a.createBufferSource(), f = a.createBiquadFilter(), f2 = a.createBiquadFilter(), gn = a.createGain();
      s.buffer = noise(a); f.type = 'lowpass'; f.Q.value = 4; f2.type = 'bandpass'; f2.Q.value = 0.6; f2.frequency.value = 500;
      f.frequency.setValueAtTime(180, t); f.frequency.exponentialRampToValueAtTime(950, t + 0.6); f.frequency.exponentialRampToValueAtTime(260, t + 3.2);
      gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(0.55 * k, t + 0.5); gn.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
      s.connect(f); f.connect(f2); f2.connect(gn); gn.connect(out); s.start(t); s.stop(t + 3.5);
      for (let i = 0; i < 9; i++) {   // the slats clacking
        const tt = t + 0.15 + i * 0.09 + Math.random() * 0.05, o = a.createOscillator(), og = a.createGain();
        o.type = 'square'; o.frequency.value = 520 + Math.random() * 260;
        og.gain.setValueAtTime(0.0001, tt); og.gain.linearRampToValueAtTime(0.09 * k * (1 - i / 11), tt + 0.002); og.gain.exponentialRampToValueAtTime(0.0001, tt + 0.03);
        o.connect(og); og.connect(out); o.start(tt); o.stop(tt + 0.05);
      }
    } catch { /* audio is never fatal */ }
  };

  const state = { t: 0, next: null, seen: false, gusts: 0, phase: null, lampAt: 0, blowAt: 0, lastFire: null };
  const lampDist = Math.hypot(lp.x - grille.x, lp.z - grille.z);
  const fire = (ctx = {}) => {
    state.phase = 0; state.gusts++; state.lastFire = state.t;
    state.blowAt = 0.35; state.lampAt = 0.35 + lampDist / cfg.speed;
    state.blown = false; state.pushed = false;
    puff();
    sound(ctx.pos ? Math.hypot(ctx.pos.x - grille.x, ctx.pos.z - grille.z) : 4);
    state.next = state.t + cfg.every[0] + rand() * (cfg.every[1] - cfg.every[0]);
    ctx.log?.('gust', { n: state.gusts });
  };

  return {
    group, grille, state, slats, dust,
    fire,
    /** ctx: { pos (you), blow(origin, dir, opts) (kickables), log(type, d) }. */
    update(dt, ctx = {}) {
      state.t += dt;
      const p = ctx.pos;
      const dLamp = p ? Math.hypot(p.x - lp.x, p.z - lp.z) : Infinity;
      if (!state.seen && dLamp < cfg.near) { state.seen = true; fire(ctx); }
      else if (state.seen && state.next != null && state.t >= state.next && dLamp < cfg.hear) fire(ctx);
      if (state.phase != null) {
        state.phase += dt;
        const ph = state.phase;
        if (!state.blown && ph >= state.blowAt) { state.blown = true; ctx.blow?.(grille, dir, { range: 6, spread: 0.35, power: 2.6 }); }
        if (!state.pushed && ph >= state.lampAt) { state.pushed = true; lamp.push(dir, cfg.lampPush); ctx.log?.('lamp-swing', { cause: 'gust' }); }
        // The slats chatter in their frame while the gust is strongest.
        const k = ph < 1.6 ? Math.sin(Math.min(1, ph / 0.3) * Math.PI / 2) * (1 - ph / 1.6) : 0;
        slats.forEach((s, i) => { s.rotation.x = -0.6 + k * 0.35 * Math.sin(ph * 38 + i * 1.9); });
        if (ph > 3.5) state.phase = null;
      }
      if (dust.visible) {
        let alive = 0;
        for (let i = 0; i < N; i++) {
          life[i] += dt; if (life[i] < 0) { continue; }
          if (life[i] > 2.6) { posA[i * 3 + 1] = -50; continue; }
          alive++;
          const drag = Math.exp(-0.9 * dt);
          vel[i * 3] *= drag; vel[i * 3 + 2] *= drag; vel[i * 3 + 1] = vel[i * 3 + 1] * drag - 0.15 * dt;
          posA[i * 3] += vel[i * 3] * dt; posA[i * 3 + 1] = Math.max(0.02, posA[i * 3 + 1] + vel[i * 3 + 1] * dt); posA[i * 3 + 2] += vel[i * 3 + 2] * dt;
        }
        dustMat.opacity = 0.55 * Math.max(0, 1 - (state.phase ?? 3) / 3);
        geo.attributes.position.needsUpdate = true;
        if (!alive && state.phase == null) dust.visible = false;
      }
    },
  };
}
