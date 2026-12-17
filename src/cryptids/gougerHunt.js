// #460 The territorial Gouger: an angry boar rather than a shy grazer. Get inside its territory (about 12 m, or photograph
// it, or push its danger ladder to the display) and it plays a threat display: it stops side-on, drops its head with the
// tusks forward, paws the ground and snorts for ~1.8 s (the best photo it gives). From then it is hostile for the rest of
// the trip. It shadows you toward the car, mostly heard (snapping twigs, rustles, grunts, the woods going quiet), and
// every 40-90 s it closes in, sets up (stops, head down, scrapes: the tell) and charges along a straight line.
//   · Sidestep: it holds its line and thunders past.
//   · Put a trunk or a rock between you: it runs into it and stands dazed for a few seconds (a photo chance).
//   · It reaches you: the hit (the level knocks you downslope and hurts you, as before), then it backs off to shadow.
// Crouched, not moving and out of its sight (behind a trunk or in tall grass) for a few seconds and it loses you for a
// while; then it picks your trail back up. Reaching the car ends it (it gives up and goes).
// Phases: display -> shadow -> approach -> setup -> charge -> (dazed | recover) -> shadow; lost; gone.
// #467 Closing the gap: once it has charged you once (or you photographed it up close) it stops trailing at ~27 m and
// comes in to ~10 m, and whenever it's within the trigger range (~12 m) with a line to you it charges on sight (a few
// seconds' cooldown between charges). Every charge starts with the tell: a snort and a hoof stamp from its direction and
// ~1 s stopped head-down. Hiding (crouched, still, out of its sight) only loses it some of the time. It never steps or
// charges into a lit fire's radius.

export const GOUGER_HUNT = {
  territory: 12,              // m: closer than this, and it knows you're there
  displayTime: 1.8,           // s of the threat display (head down, paw, snort)
  firstCharge: [25, 40],      // s after the display until the first charge
  interval: [40, 90],         // s between charges after that
  shadow: { keep: 27, slide: 6, walk: 2.4, catchUp: 4.5, far: 36, replan: 1.5 },
  approach: { within: 15, speed: 3.6, maxTime: 20, shield: 3.5 },   // it closes to `within` m with a clear line at you; a trunk within `shield` m of you is yours to hide behind
  setup: 1.6,                 // s the tell (#480 the wind-up, at least 1.5): it stops, faces you, drops low with its head down, snorts and stamps before every charge, its line fixed on where you stood when it began
  grace: 9,                   // #480 s after a hit with no second charge (and no hit) while it circles back round you
  charge: { speed: 9, overrun: 6, maxDist: 32, hitWithin: 1.3 },
  daze: 3.5,                  // s dazed after running into a trunk or a rock
  recover: 4,                 // s backing off after a charge before it shadows again
  hideTime: 3,                // s crouched, still and out of its sight before it loses you
  lostTime: 25,               // s it has lost you (it searches where it last had you), then picks your trail up again
  gruntEvery: [9, 16],        // s between grunts while it shadows you
  carRange: 8,                // m from the car: it gives up the hunt
  close: { trigger: 12, keep: 10, cooldown: 6, slide: 3, loseChance: 0.6 },   // #467 after the first charge: shadows at `keep` m, charges on sight within `trigger` m, `cooldown` s apart; a hide loses it `loseChance` of the time
  // #481 Fighting back without a weapon: a camera flash within `startle.within` m while it sets up or charges breaks the
  // charge off (it rears, then backs off for `startle.away` s); bait within `bait.within` m of it while it hunts you
  // draws it off to feed for `bait.feed` s.
  startle: { within: 8, rear: 1, away: [6, 10] },
  bait: { within: 15, feed: 10, speed: 3.2 },
  fireRadius: 12,             // m round a lit fire it never enters (#466 the fire is a safe haven; the hunt gym has a slider)
  // #466 at the fire: it paces round the edge of the light and snorts, waiting for you to leave
  pace: { out: 1.5, step: 0.35, speed: 1.6, snort: [3, 6] },
  hesitate: 0.45,             // #466 your torch on it: its countdown to a charge and its wind-up run at this share (it hesitates, it doesn't stop)
  tellFresh: 6,               // #466 s: a seated player is only hit if the tell (the setup or the display) played within this
};

/** #466 Whether a hit may land on you now: never inside a lit fire's radius, and never on a seated player unless its
 *  warning tell (the setup's snort and stamp, or the display) has just played. c: the CryptidAI; env: its huntEnv. */
export function hitAllowed(c, env = c.huntEnv, cfg = GOUGER_HUNT) {
  const p = c.p; if (!p) return true;
  if ((c.hunt?.grace ?? 0) > 0) return false;   // #480 never two hits back to back
  if (env?.fireAt?.(p.x, p.z, c.hunt?.cfg.fireRadius ?? cfg.fireRadius)) return false;
  if (env?.seated?.() && !((c.clock ?? 0) - (c.tellAt ?? -1e9) <= (c.hunt?.cfg.tellFresh ?? cfg.tellFresh))) return false;
  return true;
}

export class GougerHunt {
  /** c: the CryptidAI. env: { hidden(c) -> you're hidden from it now, atCar() -> you've reached the car }. */
  constructor(c, cfg = GOUGER_HUNT, env = {}) {
    Object.assign(this, { c, cfg, env });
    this.phase = null;          // null (not hostile) | display | shadow | approach | setup | charge | dazed | recover | lost | gone
    this.t = 0; this.next = 0; this.hidden = 0; this.charges = 0; this.dazes = 0; this.hits = 0; this.log = [];
    this.close = false;         // #467 closing the gap: in close, charging on sight
    this.notFooled = 0;
    this.grace = 0;             // #480 s left of the post-hit grace (no charge, no hit)
    this.windup = 0; this.lastWindup = null;   // #480 s into the current wind-up; how long the last one ran
  }

  /** Back to not hostile (the gym's reset). */
  reset() { this.phase = null; this.t = 0; this.hidden = 0; this.grace = 0; this.line = this.lineAt = null; this.grunt = undefined; this.c.selfMove = false; this.close = false; }

  /** #467 It closes the gap from now on (its first charge, or you photographed it up close). */
  closeIn(why) {
    if (this.close) return false;
    this.close = true; this.log.push({ t: +(this.c.clock ?? 0).toFixed(1), from: this.phase, to: this.phase, why: `closing in: ${why}` });
    this.c.emit('gouger-closes-in', { distance: this.c.playerDistance, x: this.c.agent.x, z: this.c.agent.z, why });
    return true;
  }

  /** Inside a lit fire's radius (it never goes there). */
  inFire(x, z) { return !!this.env.fireAt?.(x, z, this.cfg.fireRadius); }

  get active() { return !!this.phase && this.phase !== 'gone'; }
  get over() { return this.phase === 'gone'; }
  /** s until it next sets up a charge (while shadowing), or null. */
  get toCharge() { return this.phase === 'shadow' ? Math.max(0, this.next) : null; }
  /** #467 Can it charge you right now: close, within the trigger range, a clear line, you not hidden or at a fire. */
  canCharge(d) {
    const c = this.c, C = this.cfg.close;
    return d <= C.trigger && this.blockedAt(c.p) == null && !this.env.hidden?.(c) && !this.inFire(c.p.x, c.p.z);
  }

  rand([a, b]) { return a + (this.c.rand?.() ?? Math.random()) * (b - a); }

  set(phase, why = '') {
    this.log.push({ t: +(this.c.clock ?? 0).toFixed(1), from: this.phase, to: phase, why });
    this.phase = phase; this.t = 0;
  }

  /** Into its territory (or photographed it): the threat display, then hostile for the rest of the trip. */
  enter(why = 'too close', { firstCharge = null } = {}) {
    if (this.phase) return false;
    this.firstCharge = firstCharge;   // s to the first charge (the gym's quick one), else firstCharge's range
    const c = this.c;
    c.releaseLure?.(); c.agent.stop(); c.rear = 0; c.selfMove = false;
    const dx = c.p.x - c.agent.x, dz = c.p.z - c.agent.z;
    this.side = Math.sin(c.agent.heading - Math.atan2(-dx, -dz)) >= 0 ? 1 : -1;
    this.set('display', why); this.snort = 0; c.tellAt = c.clock ?? 0;
    c.setState('threat', `threat display: ${why}`);
    c.emit('huff', { distance: c.playerDistance, x: c.agent.x, z: c.agent.z });
    c.emit('gouger-hostile', { distance: c.playerDistance, x: c.agent.x, z: c.agent.z, why });
    return true;
  }

  /** Drives the Gouger while hostile. Returns true while it has control. */
  tick(dt) {
    if (!this.active) return false;
    const c = this.c, C = this.cfg, p = c.p;
    this.t += dt;
    if (this.grace > 0) this.grace = Math.max(0, this.grace - dt);   // #480
    if (!p) return true;
    const dx = p.x - c.agent.x, dz = p.z - c.agent.z, d = Math.hypot(dx, dz) || 1;
    // #466 your torch beam on it: it hesitates (its countdown and its wind-up slow), but it doesn't stop
    this.lit = !!this.env.beamOn?.(c);
    if (this.lit && !this.wasLit) c.emit('gouger-hesitates', { distance: d, x: c.agent.x, z: c.agent.z });
    this.wasLit = this.lit;
    const slow = this.lit ? C.hesitate : 1;
    if (this.env.atCar?.()) {   // you made it back: it gives up
      c.selfMove = false; c.rear = 0; this.set('gone', 'you reached the car');
      c.emit('gouger-gives-up', { distance: d, x: c.agent.x, z: c.agent.z });
      c.enterFlee(p, 'you reached the car: gives up the hunt');
      return false;
    }
    // Lost you: crouched, still and out of its sight for hideTime s (not while it's charging or dazed)
    if (['shadow', 'approach', 'setup', 'recover'].includes(this.phase)) {
      this.hidden = this.env.hidden?.(c) ? this.hidden + dt : 0;
      if (this.hidden >= C.hideTime && this.close && (c.rand?.() ?? Math.random()) >= C.close.loseChance) {
        this.hidden = 0; this.notFooled++;   // #467 not every time: it snuffles about and keeps coming
        c.emit('gouger-not-fooled', { distance: d, x: c.agent.x, z: c.agent.z });
      }
      if (this.hidden >= C.hideTime) {
        this.hidden = 0; this.lastKnown = { x: p.x, z: p.z }; c.agent.stop(); c.selfMove = false;
        this.set('lost', 'you hid'); c.setState('search', 'lost you: searching');
        c.agent.speed = C.shadow.walk; const s = c.agent.grid.sample?.(p.x, p.z, 6); if (s) c.agent.setDestination(s.x, s.z);
        c.emit('gouger-lost', { distance: d, x: c.agent.x, z: c.agent.z });
      }
    }
    // #481 bait within reach of it while it hunts you (not mid-charge): it goes for the bait
    if (['shadow', 'approach', 'setup', 'recover'].includes(this.phase)) {
      const b = (this.env.baits?.() ?? []).find((l) => !l.gone && Math.hypot(l.x - c.agent.x, l.z - c.agent.z) <= C.bait.within);
      if (b) this.goForBait(b);
    }
    switch (this.phase) {
      case 'display': {   // side-on, head down and tusks forward, pawing and snorting
        c.agent.stop(); c.faceToward(c.agent.x - dz * this.side, c.agent.z + dx * this.side, dt, 6);
        if ((this.snort += dt) > 0.6) { this.snort = 0; c.emit('huff', { distance: d, x: c.agent.x, z: c.agent.z, stamp: true }); }
        if (this.t >= C.displayTime) { this.next = this.firstCharge ?? this.rand(C.firstCharge); this.toShadow('display over: hostile'); }
        break;
      }
      case 'shadow': {
        this.next -= dt * slow;
        if (this.inFire(p.x, p.z)) { this.paceFire(dt, d); this.next = Math.max(this.next, 1.5); break; }   // #466 you're at the fire: it waits at the edge
        if (this.pacing) { this.pacing = false; this.replan = 0; c.setState('stalk', 'hunting you: shadowing'); }
        this.follow(dt, d, dx, dz);
        if ((this.grunt -= dt) <= 0) { this.grunt = this.rand(C.gruntEvery); c.emit('gouger-grunt', { distance: d, x: c.agent.x, z: c.agent.z }); }
        if (this.close) { if (this.next <= 0 && this.canCharge(d)) this.startSetup(); break; }   // #467 on sight
        if (this.next <= 0) { this.set('approach', 'time to charge'); c.setState('stalk', 'closing in to charge'); c.agent.speed = C.approach.speed; this.replan = 0; }
        break;
      }
      case 'approach': {
        if (this.inFire(p.x, p.z)) { this.toShadow('you reached the fire'); break; }   // #466
        // A clear line at you, in range: it sets up. A trunk or a rock close in front of you (you've put it between you):
        // it sets up anyway and charges into it. Anything else in the way: it works round to a clear line first.
        const block = this.blockedAt(p), shielded = block != null && block < C.approach.shield;
        if ((d <= C.approach.within && (block == null || shielded)) || this.t > C.approach.maxTime || d < 6) { this.startSetup(); break; }
        if ((this.replan -= dt) <= 0 || !c.agent.hasPath) {
          this.replan = 1;
          let goal = null;
          if (block == null || d > C.approach.within) { const k = Math.max(2, d - C.approach.within + 2); goal = { x: c.agent.x + dx / d * k, z: c.agent.z + dz / d * k }; }
          else for (let i = 0; i < 12 && !goal; i++) {   // round you to a spot with a clear line
            const a = Math.atan2(-dz, -dx) + (i % 2 ? 1 : -1) * (0.35 + Math.floor(i / 2) * 0.3), r = C.approach.within - 2;
            const q = { x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r };
            if (c.agent.grid.isWalkable(q.x, q.z) && (c.agent.grid.lineClear?.(q.x, q.z, p.x, p.z) ?? true)) goal = q;
          }
          const s = goal && c.agent.grid.sample?.(goal.x, goal.z, 4);
          if (s) c.agent.setDestination(s.x, s.z);
        }
        break;
      }
      case 'setup': {   // the tell: stopped square on, head down, scraping
        if (slow < 1) this.t -= dt * (1 - slow);   // #466 held in your beam it takes longer to commit
        // #480 square on to the line it fixed when it began (not tracking you), so stepping off that line makes it miss
        this.line ??= { x: dx / d, z: dz / d }; this.lineAt ??= { x: p.x, z: p.z };
        c.agent.stop(); c.faceToward(c.agent.x + this.line.x, c.agent.z + this.line.z, dt, 8); this.windup += dt;
        if (!this.stamped && this.t >= C.setup * 0.55) { this.stamped = true; c.emit('huff', { distance: d, x: c.agent.x, z: c.agent.z, stamp: true, windup: true }); }
        if (this.t >= C.setup) {
          if (this.inFire(p.x, p.z)) { this.backOff('you are at the fire'); break; }
          this.startCharge(d, dx, dz);
        }
        break;
      }
      case 'charge': {
        const K = C.charge, step = K.speed * dt, nx = c.agent.x + this.dir.x * step, nz = c.agent.z + this.dir.z * step;
        c.agent.heading = Math.atan2(-this.dir.x, -this.dir.z); c.agent.currentSpeed = K.speed;
        // a trunk or a rock in its way stops it first, even with you just the other side of it
        if (this.inFire(nx, nz)) { this.endCharge('blocked', d, dx, dz); break; }   // pulls up short of the fire
        if (!c.agent.grid.isWalkable(nx, nz)) { this.endCharge(this.run > 1.5 ? 'trunk' : 'blocked', d, dx, dz); break; }
        if (d <= K.hitWithin) { this.endCharge('hit', d, dx, dz); break; }
        c.agent.x = nx; c.agent.z = nz; this.run += step;
        const past = (c.agent.x - this.at.x) * this.dir.x + (c.agent.z - this.at.z) * this.dir.z;   // along its line, past where you stood
        if (past > K.overrun || this.run > K.maxDist) this.endCharge('missed', d, dx, dz);
        break;
      }
      case 'dazed': {   // stood stock still, head low, shaking it off
        c.agent.stop(); c.agent.currentSpeed = 0;
        if (this.t >= C.daze) this.backOff('shook it off');
        break;
      }
      case 'recover': {
        if (this.grace > 0) { if (!c.agent.hasPath || this.t > 3) { this.t = 0; this.circle(); } break; }   // #480 it circles back round you
        if (this.t >= C.recover || !c.agent.hasPath) { this.next = this.close ? C.close.cooldown : this.rand(C.interval); this.toShadow('back to shadowing you'); }
        break;
      }
      case 'startled': {   // reared up in the flash, then off away from you, then it comes back to shadowing
        if (this.t < C.startle.rear) { c.agent.stop(); c.selfMove = false; c.setState('display', 'startled by the flash: rears'); break; }
        if (!this.fled) { this.fled = true; c.setState('flee', 'startled by the flash: backing off'); c.agent.speed = C.shadow.catchUp;
          const k = C.shadow.keep, s = c.agent.grid.sample?.(c.agent.x - dx / d * k, c.agent.z - dz / d * k, 6); if (s) c.agent.setDestination(s.x, s.z); }
        if (this.t >= C.startle.rear + this.awayFor) { this.next = Math.max(this.next, C.close.cooldown); this.toShadow('over the flash'); }
        break;
      }
      case 'bait': {   // off to the bait, head down feeding there, then back on your trail
        const b = this.baitAt;
        if (!b || b.gone) { this.next = Math.max(this.next, C.close.cooldown); this.toShadow('the bait is gone'); break; }
        const bd = Math.hypot(b.x - c.agent.x, b.z - c.agent.z);
        if (bd > 1.5 && this.feeding == null) { if (!c.agent.hasPath) { const s = c.agent.grid.sample?.(b.x, b.z, 2); if (s) c.agent.setDestination(s.x, s.z); else this.feeding = 0; } break; }
        if (this.feeding == null) { this.feeding = 0; c.agent.stop(); c.setState('feed', 'feeding on your bait'); c.emit('gouger-feeding', { distance: d, x: c.agent.x, z: c.agent.z }); }
        c.agent.stop(); this.feeding += dt;
        if (this.feeding >= C.bait.feed) { this.env.eatBait?.(b); this.next = Math.max(this.next, C.close.cooldown); this.toShadow('ate the bait'); }
        break;
      }
      case 'lost': {   // it walks to where it last had you and casts about, then picks the trail up again
        if (!c.agent.hasPath && this.lastKnown) {
          const a = (c.rand?.() ?? Math.random()) * Math.PI * 2, s = c.agent.grid.sample?.(this.lastKnown.x + Math.cos(a) * 8, this.lastKnown.z + Math.sin(a) * 8, 4);
          if (s) c.agent.setDestination(s.x, s.z);
        }
        if (this.t >= C.lostTime) { this.next = this.close ? C.close.cooldown : Math.max(this.next, this.rand(C.firstCharge) * 0.5); this.toShadow('picked your trail back up'); c.emit('gouger-found', { distance: d, x: c.agent.x, z: c.agent.z }); }
        break;
      }
    }
    return true;
  }

  /** #481 A camera flash at it: within startle.within m while it sets up or charges, the charge breaks off. True if it did. */
  startle(why = 'camera flash') {
    const c = this.c, C = this.cfg.startle;
    if (!['setup', 'charge'].includes(this.phase) || !c.p) return false;
    const d = Math.hypot(c.p.x - c.agent.x, c.p.z - c.agent.z);
    if (d > C.within) return false;
    c.selfMove = false; c.agent.stop(); c.agent.currentSpeed = 0;
    this.awayFor = this.rand(C.away); this.fled = false; this.startles = (this.startles ?? 0) + 1;
    this.set('startled', why);
    c.emit('gouger-startled', { distance: d, x: c.agent.x, z: c.agent.z });
    return true;
  }

  /** #481 It leaves you for the bait. */
  goForBait(b) {
    const c = this.c; c.selfMove = false; c.agent.stop(); this.pacing = false;
    this.baitAt = b; this.feeding = null; this.baitsTaken = (this.baitsTaken ?? 0) + 1;
    b.claimedBy = c;
    this.set('bait', 'went for the bait'); c.setState('investigate', 'going for your bait');
    c.agent.speed = this.cfg.bait.speed;
    const s = c.agent.grid.sample?.(b.x, b.z, 2); if (s) c.agent.setDestination(s.x, s.z);
    c.emit('gouger-bait', { distance: c.playerDistance, x: c.agent.x, z: c.agent.z });
  }

  toShadow(why) { const c = this.c; this.pacing = false; this.set('shadow', why); c.selfMove = false; c.setState('stalk', 'hunting you: shadowing'); this.replan = 0; this.grunt ??= this.rand(this.cfg.gruntEvery); }

  /** #466 You're at a lit fire: it paces round the edge of the light (a little past fireRadius), facing in, snorting now and then. */
  paceFire(dt, d) {
    const c = this.c, P = this.cfg.pace, f = this.env.fireAt(c.p.x, c.p.z, this.cfg.fireRadius);
    if (!f) return;
    if (!this.pacing) { this.pacing = true; this.snortIn = this.rand(P.snort); c.setState('stalk', 'at the edge of the firelight: waiting'); c.emit('gouger-waits', { distance: d, x: c.agent.x, z: c.agent.z }); }
    c.agent.speed = P.speed;
    if ((this.snortIn -= dt) <= 0) { this.snortIn = this.rand(P.snort); c.emit('huff', { distance: d, x: c.agent.x, z: c.agent.z, stamp: (c.rand?.() ?? Math.random()) < 0.4 }); }
    if ((this.replan -= dt) > 0 && c.agent.hasPath) return;
    this.replan = 1.2;
    const r = this.cfg.fireRadius + P.out, a0 = Math.atan2(c.agent.z - f.z, c.agent.x - f.x), dir = this.paceDir ??= (c.rand?.() ?? 0.5) < 0.5 ? -1 : 1;
    for (let i = 0; i < 6; i++) {   // the next spot round the ring; turn back if the way round is blocked
      const a = a0 + dir * P.step * (1 + i * 0.5), x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r, s = c.agent.grid.sample?.(x, z, 2);
      if (s && !this.inFire(s.x, s.z)) { c.agent.setDestination(s.x, s.z); return; }
    }
    this.paceDir = -dir;
  }

  /** Keep `keep` m off you, a little to one side, faster when it has fallen behind. */
  follow(dt, d, dx, dz) {
    const c = this.c, S = this.cfg.shadow, K = this.close ? this.cfg.close : S;
    c.agent.speed = d > S.far || (this.close && d > K.keep + 6) ? S.catchUp : S.walk;
    if ((this.replan -= dt) > 0 && c.agent.hasPath) return;
    this.replan = this.close ? Math.min(S.replan, 0.8) : S.replan;
    const ux = -dx / d, uz = -dz / d, side = this.slide ??= (c.rand?.() ?? 0.5) < 0.5 ? -1 : 1;
    let want = { x: c.p.x + ux * K.keep - uz * K.slide * side, z: c.p.z + uz * K.keep + ux * K.slide * side };
    if (this.inFire(want.x, want.z)) {   // never into the fire's light: hold off at its edge, on its own side
      const f = this.env.fireAt(want.x, want.z, this.cfg.fireRadius), fd = Math.hypot(c.agent.x - f.x, c.agent.z - f.z) || 1, r = this.cfg.fireRadius + 2;
      want = { x: f.x + (c.agent.x - f.x) / fd * r, z: f.z + (c.agent.z - f.z) / fd * r };
    }
    const s = c.agent.grid.sample?.(want.x, want.z, 5);
    if (s && !this.inFire(s.x, s.z)) c.agent.setDestination(s.x, s.z);
  }

  /** How far from you the first trunk or rock on its line at you is (m), or null for a clear line. */
  blockedAt(p) {
    const c = this.c, g = c.agent.grid, dx = p.x - c.agent.x, dz = p.z - c.agent.z, d = Math.hypot(dx, dz), n = Math.ceil(d / 0.25);
    for (let i = 1; i < n; i++) { const k = i / n; if (!g.isWalkable(c.agent.x + dx * k, c.agent.z + dz * k)) return d * (1 - k); }
    return null;
  }

  startSetup() {
    if (this.grace > 0) return false;   // #480 no charge in the post-hit grace
    const c = this.c, p = c.p; c.agent.stop(); this.set('setup', 'setting up'); this.stamped = false; c.tellAt = c.clock ?? 0;   // #466 the tell played
    // #480 its line is fixed now, on where you stand as the wind-up begins: get off it and it thunders past
    const dx = p.x - c.agent.x, dz = p.z - c.agent.z, d = Math.hypot(dx, dz) || 1;
    this.line = { x: dx / d, z: dz / d }; this.lineAt = { x: p.x, z: p.z }; this.windup = 0;
    c.setState('threat', 'winding up a charge: low, head down, scraping');
    c.emit('huff', { distance: c.playerDistance, x: c.agent.x, z: c.agent.z, stamp: true, windup: true });   // #467 the tell, from its direction
    c.emit('gouger-setup', { distance: c.playerDistance, x: c.agent.x, z: c.agent.z, windup: this.cfg.setup });
    return true;
  }

  startCharge(d, dx, dz) {
    const c = this.c;
    this.lastWindup = this.windup;
    this.dir = this.line ?? { x: dx / d, z: dz / d }; this.at = this.lineAt ?? { x: c.p.x, z: c.p.z }; this.run = 0; this.charges++; c.tellAt = c.clock ?? 0;   // #466 the tell just finished; #480 along the line fixed at the wind-up
    c.agent.stop(); c.selfMove = true; this.set('charge', 'charging');
    c.setState('charge', 'charging: a straight line at you'); c.attacks = (c.attacks ?? 0) + 1;
    c.emit('gouger-charge', { distance: d, x: c.agent.x, z: c.agent.z });
    this.closeIn('it charged you');   // #467 from its first charge on it hunts in close
  }

  endCharge(how, d, dx, dz) {
    const c = this.c; c.selfMove = false; c.agent.currentSpeed = 0;
    if (how === 'hit' && !hitAllowed(c, this.env, this.cfg)) { how = 'pulled up'; c.emit('gouger-pulls-up', { distance: d, x: c.agent.x, z: c.agent.z }); }   // #466
    if (how === 'hit') {
      this.hits++; c.hits = (c.hits ?? 0) + 1;
      const up = c.slopeHere?.(c.p.x, c.p.z) ?? { ux: 0, uz: 0, slope: 0 };
      c.emit('gouger-hit', { distance: d, x: c.agent.x, z: c.agent.z, fromX: dx / d, fromZ: dz / d, downX: -up.ux, downZ: -up.uz, slope: up.slope });
      this.grace = this.cfg.grace; this.next = Math.max(this.next, this.cfg.grace);   // #480 no second charge while it circles back
      this.backOff('hit you'); this.circle();
      c.emit('gouger-circling', { distance: d, x: c.agent.x, z: c.agent.z, grace: this.cfg.grace });
    } else if (how === 'trunk') {
      this.dazes++; this.set('dazed', 'ran into a trunk'); c.setState('dazed', 'ran into it: dazed');
      c.emit('gouger-dazed', { distance: d, x: c.agent.x, z: c.agent.z });
    } else {
      if (how === 'missed') c.emit('gouger-miss', { distance: d, x: c.agent.x, z: c.agent.z });
      this.backOff(how === 'missed' ? 'charged past you' : how === 'pulled up' ? 'pulled up short of you' : 'its line was blocked');
    }
  }

  /** #480 After a hit: round you at shadowing distance, a quarter turn at a time, until its grace is up. */
  circle() {
    const c = this.c, p = c.p, a = Math.atan2(c.agent.z - p.z, c.agent.x - p.x) + (this.slide ?? 1) * 0.9, k = this.cfg.close.keep + 4;
    c.agent.speed = this.cfg.shadow.catchUp; c.setState('stalk', 'circling back round you');
    const s = c.agent.grid.sample?.(p.x + Math.cos(a) * k, p.z + Math.sin(a) * k, 5); if (s) c.agent.setDestination(s.x, s.z);
  }

  /** Away from you to shadowing distance, then shadow again. */
  backOff(why) {
    const c = this.c, p = c.p, dx = c.agent.x - p.x, dz = c.agent.z - p.z, d = Math.hypot(dx, dz) || 1, k = this.cfg.shadow.keep;
    this.set('recover', why); c.setState('stalk', `backing off: ${why}`); c.agent.speed = this.cfg.shadow.catchUp;
    const s = c.agent.grid.sample?.(p.x + dx / d * k, p.z + dz / d * k, 6); if (s) c.agent.setDestination(s.x, s.z);
  }
}
