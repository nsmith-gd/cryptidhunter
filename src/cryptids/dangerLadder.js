// #434 The Gouger's danger ladder. Four stages, one step at a time:
//   0 unaware  grazes the contour (its usual roam, feed, stalk...)
//   1 alert    freezes, head up, ears flick: it has you and is deciding
//   2 display  side-on, rears on its long downhill legs, huffs and stamps (~3 s)
//   3 attack   charges along the slope and hits you; then it flees
// A threat meter (0..1+) drives it. What you do pushes it up: noise it hears, staring at it while it sees you, closing
// in, standing close, and standing on its downslope escape line (the way it runs). Backing off, crouching and looking
// away calm it. The stage climbs when the meter crosses a step (alert, display, attack) and comes back down a step when
// it falls a margin under the one it's on. A display that runs its course without you pushing it over the top ends
// with it bolting (the old #345 huff-and-run). Nothing here moves the creature: the brain acts on the stage.
export const LADDER = {
  reach: 32,              // m: past this nothing you do reaches it (and the meter only drains)
  noise: 0.6,             // per s, times what it hears of you (0..1)
  stare: 0.1,             // per s while you look at it and it can see you
  close: 0.07,            // per s per m/s you close in (inside closeWithin m)
  closeWithin: 22,
  near: [14, 0.12],       // inside 14 m, up to +0.12 per s at your feet
  personal: [5, 0.2],     // inside its personal space (#345's 5 m) +0.2 per s, crouched or not
  escape: 0.16,           // per s while you stand on its escape line (downslope of it, inside escapeAngle and escapeWithin)
  escapeAngle: 35, escapeWithin: 18,
  decay: 0.05,            // per s, always
  back: 0.08,             // per s per m/s you back away
  crouch: 0.05,           // per s while you're crouched
  away: 0.05,             // per s while you're not looking at it
  steps: [0.25, 0.6, 1.0],    // the meter at which it climbs to alert, display, attack
  margin: 0.1,            // it steps down when the meter falls this far under the stage's own step
  alertMin: 0.8,          // s at least on alert before it can climb to the display (so you see it freeze)
  displayTime: 3,         // s of huffing and stamping, then (not pushed over) it bolts
  displayMin: 1.0,        // s of display at least before it can attack (you get your warning)
  max: 1.2,
  // The attack: a charge straight at you at `speed` for up to `maxTime` s; inside `hitWithin` m it connects.
  charge: { speed: 8, maxTime: 2.4, hitWithin: 1.3 },
  // The hit (the level applies it): thrown `throw` m downslope, `damage` health, a sprained ankle, the camera dropped.
  hit: { damage: 25, throw: 4, down: 2.4 },
};
export const STAGES = ['unaware', 'alert', 'display', 'attack'];

/** Is p on the downslope escape line of a creature at a, given the uphill unit vector (ux, uz) there? */
export function onEscapeLine(a, p, up, L = LADDER) {
  const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz);
  if (d > L.escapeWithin || d < 0.01 || !(up.slope > 0.05)) return false;
  const cos = (-up.ux * dx - up.uz * dz) / d;   // downhill is -up
  return cos >= Math.cos(L.escapeAngle * Math.PI / 180);
}

export class DangerLadder {
  constructor(cfg = LADDER) { this.cfg = cfg; this.threat = 0; this.stage = 0; this.stageTime = 0; this.why = []; this.log = []; this.cooldown = 0; }

  /** #442 After a hit connects: for `sec` s it can't attack again (the ladder tops out at the display). */
  startCooldown(sec) { this.cooldown = Math.max(this.cooldown, sec || 0); }
  /** #442 Run the cooldown down (every tick, fleeing or not). */
  cool(dt) { if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt); }
  /** The highest stage it can reach now: 'display' while the post-hit cooldown runs, else 'attack'. */
  get cap() { return this.cooldown > 0 ? 2 : 3; }
  get name() { return STAGES[this.stage]; }

  /**
   * s: { distance, hear (0..1), sees (it can see you), observed (you're looking at it), closing (m/s toward it,
   * negative = backing off), crouching, onEscape, still (#442 you've gone still: it lost you), stillDrain (per s) }. Returns the stage (0..3). `why` lists what moved it this tick.
   */
  update(dt, s) {
    const L = this.cfg, why = [];
    let rise = 0, calm = L.decay;
    if (s.still) { calm += s.stillDrain ?? 0.5; why.push('you went still'); }   // #442 it has lost you: nothing you do (but noise) pushes it
    else if (s.distance < L.reach) {
      const add = (v, k) => { if (v > 0.001) { rise += v; why.push(k); } };
      add(L.noise * (s.hear ?? 0), 'noise');
      if (s.observed && s.sees) add(L.stare, 'stare');
      if (s.distance < L.closeWithin && s.closing > 0.3) add(L.close * s.closing, 'closing');
      if (s.distance < L.near[0]) add(L.near[1] * (1 - s.distance / L.near[0]), 'near');
      if (s.distance < L.personal[0]) add(L.personal[1], 'too close');
      if (s.onEscape) add(L.escape, 'escape line');
      if (s.closing < -0.3) { calm += L.back * -s.closing; why.push('backing off'); }
      if (s.crouching) { calm += L.crouch; why.push('crouched'); }
      if (!s.observed) { calm += L.away; why.push('looking away'); }
    }
    // the meter holds at the top while it attacks (the charge is committed)
    if (this.stage < 3) this.threat = Math.max(0, Math.min(L.max, this.threat + (rise - calm) * dt));
    this.why = why;
    this.stageTime += dt;
    const st = this.stage, next = L.steps[st];
    if (st < this.cap && this.threat >= next && this.stageTime >= (st === 1 ? L.alertMin : st === 2 ? L.displayMin : 0)) this.set(st + 1, why);
    else if (st > 0 && st < 3 && this.threat < L.steps[st - 1] - L.margin) this.set(st - 1, ['calmed']);
    return this.stage;
  }

  set(stage, why = []) {
    if (stage === this.stage) return;
    this.log.push({ from: this.stage, to: stage, threat: +this.threat.toFixed(2), why: [...why] });
    this.stage = stage; this.stageTime = 0;
  }

  /** After the attack, or when it bolts: back to the bottom, the meter emptied part way. */
  reset(threat = 0) { this.threat = threat; this.set(0, ['reset']); }
}

/**
 * #434 The Gouger photo grade, on top of the frame's own quality: closer scores higher, shaking hands (exhausted or
 * sprinting) score lower, and the warning display is the pose bonus. Returns { mul, bonus, notes } where notes are the
 * reasons in player words, signed (+ helped, - cost it).
 */
export const GOUGER_PHOTO = { close: [4, 25], closeMul: [1.15, 0.7], shakyMul: 0.7, poseBonus: 20 };
export function gougerPhotoGrade({ distance, sprinting = false, exhausted = false, stage = 0 }, P = GOUGER_PHOTO) {
  const [n, f] = P.close, u = Math.max(0, Math.min(1, (distance - n) / (f - n)));
  const closeMul = P.closeMul[0] + (P.closeMul[1] - P.closeMul[0]) * u;
  const notes = [];
  notes.push(closeMul >= 1 ? `+ close: ~${Math.round(distance)} m` : `- far: ~${Math.round(distance)} m (closer scores higher)`);
  let mul = closeMul;
  if (sprinting || exhausted) { mul *= P.shakyMul; notes.push(`- hand shake: you were ${exhausted ? 'exhausted' : 'sprinting'}`); }
  const pose = stage === 2;
  if (pose) notes.push('+ top pose: its warning display');
  return { mul: +mul.toFixed(3), bonus: pose ? P.poseBonus : 0, notes, pose };
}
