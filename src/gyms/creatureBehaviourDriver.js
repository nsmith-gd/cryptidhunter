// Tunnel creature gym (#202): a greybox driver for the L01 creature's new behaviours, so each one can be
// forced, tuned and watched: STALK, the four SCARE EVENTS (lamp out, debris, crossing, growl), the
// WARNING (rear-up) and the bluff CHARGE (pull up short, or swipe for capped damage).
//
// While one of these runs, the driver moves the creature itself and the usual brain (stare, lure,
// flinch) is paused; when it ends, the creature drops back into its den and the brain takes over.
// With "plan" on, it also schedules behaviours on its own: a scare event every scareInterval seconds,
// stalks in between, and a charge once your fear reaches chargeFear (if a swipe is off cooldown).
// All numbers live in CREATURE_BEHAVIOUR (src/l01/creatureBehaviourTuning.js), read every tick.
import { CREATURE_BEHAVIOUR as T, planNext, swipeHealth } from '../l01/creatureBehaviourTuning.js';

// The creature brain's own events worth seeing in the gym's list (#198 stalking, the director's lunge).
const BRAIN_EVENTS = new Set(['stalk', 'stalk-glimpse', 'stalk-end', 'lunge-start', 'lunge', 'startled', 'showing', 'lured']);

export class BehaviourDriver {
  constructor(L, { rand = Math.random } = {}) {
    this.L = L; this.THREE = L.THREE; this.rand = rand;
    this.creature = L.creature; this.ai = L.creature.ai;
    this.events = [];
    this.active = null;
    this.auto = true;
    this.cooldownLeft = 0;
    this.last = null;
    this.next = planNext({ fear: 0, rand });
    this.nextIn = T.scareInterval;
    this.clock = 0;
    this.debris = [];
    this.audio = null;
    // The flash when a swipe lands.
    this.flash = document.createElement('div');
    Object.assign(this.flash.style, { position: 'fixed', inset: '0', background: '#c02020', opacity: '0', pointerEvents: 'none', zIndex: 55, transition: 'opacity 0.5s' });
    document.body.append(this.flash);
    // Take over creature.update while a behaviour runs (sim time: it pauses with the game).
    const orig = this.creature.update.bind(this.creature);
    this.creature.update = (dt) => { this.tick(dt); if (!this.active) orig(dt); else this.sense(); };
  }

  log(type, data = {}) {
    const e = { t: +this.clock.toFixed(1), type, ...data };
    this.events.push(e); if (this.events.length > 10) this.events.shift();
    this.L.trace?.push({ ...e, t: +(this.L.simTime ?? 0).toFixed(2), type: `gym-${type}` });
  }

  // ---- geometry helpers ----------------------------------------------------------------------------
  get p() { return this.L.player.position; }
  get m() { return this.ai.mesh.position; }
  forward() { const d = this.L.camera.getWorldDirection(new this.THREE.Vector3()); d.y = 0; return d.lengthSq() ? d.normalize() : new this.THREE.Vector3(0, 0, -1); }
  dist() { return Math.hypot(this.m.x - this.p.x, this.m.z - this.p.z); }
  walk(x, z) { return this.creature.grid.isWalkable(x, z); }
  seen() { return this.creature.lookingAt(this.m) && this.ai.perception.clearLine(this.m.x, this.m.z, this.p); }
  lit() { return this.L.flashlight.on && this.seen(); }
  /** A walkable spot along dir from you, as near `want` metres as the tunnel allows (and in sight if asked). */
  spotAlong(dir, want, { sight = false, min = 2 } = {}) {
    for (let d = want; d >= min; d -= 0.5) {
      const x = this.p.x + dir.x * d, z = this.p.z + dir.z * d;
      if (this.walk(x, z) && (!sight || this.ai.perception.clearLine(x, z, this.p))) return { x, z };
    }
    return null;
  }
  place(x, z) { this.m.set(x, 0, z); this.ai.agent.x = x; this.ai.agent.z = z; this.ai.agent.path = null; this.ai.agent.stop?.(); this.ai.mesh.visible = true; }
  face(x, z) { this.ai.mesh.rotation.y = Math.atan2(-(x - this.m.x), -(z - this.m.z)); }
  /** Move toward (x, z) at speed; walls stop it (it slides along the free axis). Returns the distance left. */
  moveTo(x, z, speed, dt, { walls = true } = {}) {
    const dx = x - this.m.x, dz = z - this.m.z, d = Math.hypot(dx, dz);
    if (d < 1e-3) return 0;
    const s = Math.min(d, speed * dt), nx = this.m.x + (dx / d) * s, nz = this.m.z + (dz / d) * s;
    if (!walls || this.walk(nx, nz)) this.place(nx, nz);
    else if (this.walk(nx, this.m.z)) this.place(nx, this.m.z);
    else if (this.walk(this.m.x, nz)) this.place(this.m.x, nz);
    return d - s;
  }
  pose(dt, speed, state) { this.ai.mesh.userData.animate?.(dt, speed, state); }

  /** Keep the gym readout's senses live while the brain is paused. */
  sense() {
    const c = this.creature, vis = this.ai.mesh.visible;
    this.ai.playerDistance = vis ? this.dist() : Infinity;
    c.inView = vis && this.seen();
    c.watching = false;
  }

  // ---- forcing -------------------------------------------------------------------------------------
  /** kind: stalk | lamp-out | debris | crossing | growl | warning | charge; variant for charge: pull-up | swipe. */
  force(kind, variant = null, { forced = true } = {}) {
    if (this.active) this.end('interrupted');
    const make = { stalk: () => this.stalk(), 'lamp-out': () => this.lampOut(), debris: () => this.throwDebris(), crossing: () => this.crossing(),
      growl: () => this.growl(), warning: () => this.warning(null, forced), charge: () => this.warning(variant ?? 'swipe', forced) }[kind];
    if (!make) return false;
    const b = make();
    if (!b) { this.log('no-room', { kind }); return false; }
    if (b.handOff) { this.log(kind, { ...(forced ? { forced: true } : {}), by: 'creature brain' }); this.last = kind; return true; }
    this.active = { kind, variant, phase: b.phase ?? kind, t: 0, forced, ...b };
    this.log(kind, { ...(variant ? { variant } : {}), ...(forced ? { forced: true } : {}) });
    this.last = kind;
    return true;
  }

  end(why = 'done') {
    const a = this.active; if (!a) return;
    a.cleanup?.();
    this.active = null;
    if (this.ai.mesh.visible || a.usesBody) {
      // Back to the den. #227: in sight it runs there (hidden once a wall or the fog is between you), never blinks out.
      const ai = this.ai, den = [...this.creature.dens].sort((p, q) => Math.hypot(p.x - ai.agent.x, p.z - ai.agent.z) - Math.hypot(q.x - ai.agent.x, q.z - ai.agent.z))[0];
      if (ai.mesh.visible && den) { ai.setState('withdraw', `after ${a.kind}`); ai.agent.speed = ai.profile.fleeSpeed; ai.goal = den; ai.agent.setDestination(den.x, den.z); }
      else { ai.mesh.visible = false; ai.setState('den', `after ${a.kind}`); }
      ai.restLeft = 5;
    }
    if (why !== 'done') this.log('ended', { kind: a.kind, why });
  }

  tick(dt) {
    this.clock += dt;
    const ev = this.ai.events ?? [];
    for (let i = this.seenEvents ?? ev.length; i < ev.length; i++) if (BRAIN_EVENTS.has(ev[i].type)) { const { t, type, ...d } = ev[i]; this.log(type, d); }
    this.seenEvents = ev.length;
    this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);
    for (const d of this.debris) this.stepDebris(d, dt);
    this.debris = this.debris.filter((d) => d.life > 0 || (d.mesh.removeFromParent(), false));
    if (this.active) {
      this.active.t += dt;
      if (this.active.update(dt) === 'done') this.end();
    }
    if (!this.auto || this.active) return;
    const fear = this.L.fear.value;
    if (fear >= T.chargeFear && this.cooldownLeft <= 0 && this.next.kind !== 'charge') { this.next = planNext({ fear, cooldownLeft: 0, last: this.last, rand: this.rand }); this.nextIn = Math.min(this.nextIn, 3); }
    this.nextIn -= dt;
    if (this.nextIn <= 0) {
      const n = this.next;
      this.force(n.kind, n.variant ?? null, { forced: false });
      this.next = planNext({ fear, cooldownLeft: this.cooldownLeft, last: n.kind, rand: this.rand });
      this.nextIn = T.scareInterval;
    }
  }

  // ---- STALK: it follows behind you at stalkDistance and ducks away when you turn to it -------------
  stalk() {
    const S = this.L.TUNNEL_MONSTER?.stalk;
    if (S) {   // #198 is in: put it behind you and let the real brain stalk (footsteps, breathing, duck-away)
      const at = this.spotAlong(this.forward().negate(), Math.max(S.follow[0], T.stalkDistance), { min: 3 });
      if (!at) return null;
      this.place(at.x, at.z); this.face(this.p.x, this.p.z);
      Object.assign(this.ai, { stalkLeft: S.length[1], stalkGoalAt: -1, stalkFor: 0, revealed: true });
      this.ai.setState('stalk', 'gym: forced stalk');
      return { handOff: true };
    }
    const back = this.forward().negate();
    const at = this.spotAlong(back, T.stalkDistance, { min: 3 });
    if (!at) return null;
    this.place(at.x, at.z); this.face(this.p.x, this.p.z);
    this.ai.setState('stalk', 'gym: stalking you');
    let duck = 0;
    return {
      usesBody: true, phase: 'following',
      update: (dt) => {
        const a = this.active;
        if (duck > 0) {   // ducking away: off into the dark, then gone
          duck -= dt; const d = this.dist() || 1;
          this.moveTo(this.m.x + ((this.m.x - this.p.x) / d) * 3, this.m.z + ((this.m.z - this.p.z) / d) * 3, 6, dt);
          this.pose(dt, 6, 'flee');
          return duck <= 0 ? 'done' : null;
        }
        if (this.seen()) { duck = 0.7; a.phase = 'ducking away'; this.log('duck-away', { distance: +this.dist().toFixed(1) }); return null; }
        if (a.t > T.stalkTime) { this.log('slipped-off'); return 'done'; }
        const b = this.forward().negate();
        const want = { x: this.p.x + b.x * T.stalkDistance, z: this.p.z + b.z * T.stalkDistance };
        const left = this.moveTo(want.x, want.z, 3, dt);
        this.face(this.p.x, this.p.z);
        this.pose(dt, left > 0.2 ? 2 : 0, 'creep');
        this.L.fear.value = Math.min(100, this.L.fear.value + 2 * dt);   // something is behind you
        return null;
      },
    };
  }

  // ---- SCARE EVENTS --------------------------------------------------------------------------------
  lampOut() {
    const fwd = this.forward(), lights = [];
    this.L.scene.traverse((o) => { if ((o.isPointLight || o.isSpotLight) && o.intensity > 0 && !o.parent?.isCamera) lights.push(o); });
    const w = new this.THREE.Vector3();
    const cands = lights.map((l) => { l.getWorldPosition(w); const dx = w.x - this.p.x, dz = w.z - this.p.z, d = Math.hypot(dx, dz); return { l, d, ahead: (dx * fwd.x + dz * fwd.z) / (d || 1) }; })
      .filter((c) => c.d < 30).sort((a, b) => (b.ahead > 0.3) - (a.ahead > 0.3) || a.d - b.d);
    const c = cands[0];
    if (!c) return null;
    const L0 = c.l.intensity, glow = c.l.parent?.children.filter((k) => k.isMesh && k.material?.isMeshBasicMaterial) ?? [];
    const cols = glow.map((g) => g.material.color.clone());
    const restore = () => { c.l.intensity = L0; glow.forEach((g, i) => g.material.color.copy(cols[i])); };
    this.L.fear.scare(10, 'a lamp died');
    return {
      phase: `killing ${c.l.name || 'a lamp'}`, cleanup: restore,
      update: () => {
        const t = this.active.t;
        const on = t < 0.8 ? Math.sin(t * 40) > 0.2 : t > 8;   // a stutter, then dark for 8 s
        c.l.intensity = on ? L0 : 0;
        glow.forEach((g, i) => g.material.color.copy(cols[i]).multiplyScalar(on ? 1 : 0.08));
        return t > 8 ? 'done' : null;
      },
    };
  }

  throwDebris() {
    const at = this.spotAlong(this.forward(), 5, { min: 2.5 });
    if (!at) return null;
    const mat = new this.THREE.MeshStandardMaterial({ color: 0x6a5048, roughness: 0.9 });
    for (let k = 0; k < 6; k++) {
      const s = 0.12 + this.rand() * 0.18;
      const mesh = new this.THREE.Mesh(new this.THREE.BoxGeometry(s, s * 0.7, s * 1.3), mat);
      mesh.position.set(at.x + (this.rand() - 0.5) * 1.2, 2.4 + this.rand() * 0.4, at.z + (this.rand() - 0.5) * 1.2);
      this.L.scene.add(mesh);
      this.debris.push({ mesh, vy: -this.rand() * 2, vx: (this.rand() - 0.5) * 2, vz: (this.rand() - 0.5) * 2, spin: (this.rand() - 0.5) * 10, life: 10 });
    }
    this.L.fear.scare(12, 'debris came down');
    return { phase: 'debris falling', update: () => (this.active.t > 1.5 ? 'done' : null) };
  }

  stepDebris(d, dt) {
    d.life -= dt;
    if (d.mesh.position.y > 0.08) {
      d.vy -= 9.8 * dt;
      d.mesh.position.x += d.vx * dt; d.mesh.position.y = Math.max(0.08, d.mesh.position.y + d.vy * dt); d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.spin * dt; d.mesh.rotation.z += d.spin * 0.7 * dt;
    }
  }

  crossing() {
    const fwd = this.forward();
    const at = this.spotAlong(fwd, 11, { sight: true, min: 5 });
    if (!at) return null;
    const right = { x: -fwd.z, z: fwd.x };
    const from = { x: at.x - right.x * 2.5, z: at.z - right.z * 2.5 }, to = { x: at.x + right.x * 2.5, z: at.z + right.z * 2.5 };
    this.place(from.x, from.z); this.face(to.x, to.z);
    this.ai.setState('crossing', 'gym: crossing the tunnel');
    this.L.fear.scare(15, 'it crossed the tunnel');
    return {
      usesBody: true, phase: 'crossing',
      update: (dt) => { const left = this.moveTo(to.x, to.z, 5, dt, { walls: false }); this.pose(dt, 5, 'flee'); return left <= 0.05 ? 'done' : null; },
    };
  }

  growl() {
    const side = this.rand() < 0.5 ? 'left' : 'right';
    try {
      const ctx = this.audio ??= new AudioContext(); ctx.resume?.();
      const t0 = ctx.currentTime, dur = 1.6;
      const out = ctx.createGain(); out.gain.setValueAtTime(0, t0); out.gain.linearRampToValueAtTime(0.5, t0 + 0.25); out.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      const pan = ctx.createStereoPanner(); pan.pan.value = side === 'left' ? -0.85 : 0.85;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
      const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.setValueAtTime(62, t0); osc.frequency.linearRampToValueAtTime(48, t0 + dur);
      const wob = ctx.createOscillator(); wob.frequency.value = 23; const wg = ctx.createGain(); wg.gain.value = 9; wob.connect(wg).connect(osc.frequency);
      const n = ctx.createBufferSource(), buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate), ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * 0.35;
      n.buffer = buf;
      osc.connect(lp); n.connect(lp); lp.connect(out).connect(pan).connect(ctx.destination);
      for (const s of [osc, wob, n]) { s.start(t0); s.stop(t0 + dur); }
    } catch { /* no audio: the log and the fear still show it */ }
    this.L.fear.scare(10, `a growl from the ${side}`);
    this.L.toast?.(`A growl, off to your ${side}.`, 2);
    return { phase: `growl (${side})`, side, update: () => (this.active.t > 1.6 ? 'done' : null) };
  }

  // ---- WARNING and CHARGE --------------------------------------------------------------------------
  /** The rear-up. variant null: a warning only. 'pull-up' | 'swipe': a charge follows unless you back off
   *  or put your light on it (a forced charge skips that check, so the gym can test the swipe). */
  warning(variant, forced) {
    let at = this.ai.mesh.visible && this.dist() < 12 && this.dist() > 4 ? { x: this.m.x, z: this.m.z } : this.spotAlong(this.forward(), 7, { sight: true, min: 4 });
    if (!at) return null;
    this.place(at.x, at.z); this.face(this.p.x, this.p.z);
    this.ai.setState('warn', 'gym: rearing up');
    const startD = this.dist();
    let phase = 'warning', hold = 0, retreat = 0, outcome = null;
    const b = {
      usesBody: true, phase: 'warning',
      update: (dt) => {
        const a = this.active;
        if (phase === 'warning') {
          this.face(this.p.x, this.p.z); this.pose(dt, 0, 'flinch');   // reared up
          if (!(forced && variant) && variant) {
            if (this.dist() > startD + 1) outcome = 'you backed off';
            else if (this.lit()) outcome = 'your light';
            if (outcome) { this.log('avoided', { by: outcome }); phase = 'retreat'; retreat = 1.5; a.phase = `avoided: ${outcome}`; return null; }
          }
          if (a.t >= T.warningLength) {
            if (!variant) { phase = 'retreat'; retreat = 1.2; a.phase = 'retreat'; return null; }
            const v = variant === 'swipe' && this.cooldownLeft > 0 ? 'pull-up' : variant;
            if (v !== variant) this.log('swipe-on-cooldown', { left: +this.cooldownLeft.toFixed(1) });
            phase = v; a.phase = `charge (${v})`; this.ai.setState('charge', `gym: charge, ${v}`);
            this.L.fear.scare(15, 'it charged');
          }
          return null;
        }
        if (phase === 'pull-up' || phase === 'swipe') {
          const stopAt = phase === 'swipe' ? T.swipeReach : T.pullUpAt;
          const d = this.dist();
          if (d > stopAt) {
            const k = (d - stopAt) / d;
            this.moveTo(this.m.x + (this.p.x - this.m.x) * k, this.m.z + (this.p.z - this.m.z) * k, T.chargeSpeed, dt);
            this.face(this.p.x, this.p.z); this.pose(dt, T.chargeSpeed, 'flee');
            if (a.t > T.warningLength + 4) { phase = 'retreat'; retreat = 1.5; a.phase = 'retreat'; }   // blocked: give up
            return null;
          }
          if (phase === 'swipe') {
            const before = this.L.health, after = swipeHealth(before, T.swipeDamage, T.healthFloor);
            this.L.health = after; this.cooldownLeft = T.swipeCooldown;
            this.log('swipe', { damage: +(before - after).toFixed(1), health: Math.round(after), floor: T.healthFloor });
            this.flash.style.transition = 'none'; this.flash.style.opacity = '0.45';
            requestAnimationFrame(() => { this.flash.style.transition = 'opacity 0.6s'; this.flash.style.opacity = '0'; });
            this.L.fear.scare(20, 'it swiped you');
            phase = 'retreat'; retreat = 1.6; a.phase = 'retreat';
          } else { hold += dt; this.pose(dt, 0, 'flinch'); if (hold > 0.7) { this.log('pulled-up', { at: +d.toFixed(1) }); phase = 'retreat'; retreat = 1.6; a.phase = 'retreat'; } }
          return null;
        }
        // retreat: away from you, then gone
        retreat -= dt; const d = this.dist() || 1;
        this.moveTo(this.m.x + ((this.m.x - this.p.x) / d) * 3, this.m.z + ((this.m.z - this.p.z) / d) * 3, 5, dt);
        this.pose(dt, 5, 'flee');
        return retreat <= 0 ? 'done' : null;
      },
    };
    return b;
  }
}
