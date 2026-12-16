// #461 Self-care calms fear (Level 2's counter to Level 1's lesson that fear held too high for too long knocks you out):
// crouch, keep still and eat (Z) or drink (Q), and you steady yourself, even just after an attack. Over the 3 s of eating
// or drinking fear comes down by about 18 and dread (the heartbeat and breathing under it) by about 8. Standing or
// walking while you eat or drink only takes the edge off (about a quarter as much). It doesn't work while the Gouger is
// in view or charging: you can't settle with it right there, so calming down costs time and food or water while it hunts.

export const STEADY = {
  seconds: 3,          // the eat / drink action
  fear: 18,            // fear off over those seconds, crouched and still
  dread: 8,            // dread off (the heartbeat and breathing ease)
  standing: 0.25,      // the share you get standing or walking
  stillSpeed: 0.2,     // m/s: slower than this is still
};

export class SteadySelf {
  /** fear, dread: { value }. player: { crouching, velocity }. threat(): a reason you can't settle (in view, charging) or null. */
  constructor({ fear, dread = null, player, threat = () => null, notify = () => {}, cfg = STEADY }) {
    Object.assign(this, { fear, dread, player, threat, notify, cfg });
    this.left = 0; this.log = [];
  }

  get settled() { const p = this.player; return !!p.crouching && Math.hypot(p.velocity?.x ?? 0, p.velocity?.z ?? 0) < this.cfg.stillSpeed; }

  /** You just ate or drank (what: 'eat' | 'drink'). Starts the calming, or says why it can't. */
  start(what) {
    const why = this.threat();
    if (why) { this.notify(`You can't settle: ${why}`); this.log.push({ what, blocked: why }); return false; }
    const full = this.settled;
    this.left = this.cfg.seconds; this.what = what; this.full = full;
    this.notify(full ? 'You steady yourself' : 'It takes the edge off (crouch and keep still to steady yourself)');
    this.log.push({ what, full, fearBefore: +this.fear.value.toFixed(1) });
    return true;
  }

  get active() { return this.left > 0; }

  update(dt) {
    if (this.left <= 0) return;
    const C = this.cfg, why = this.threat();
    if (why) { this.left = 0; this.notify(`You can't settle: ${why}`); return; }
    const k = Math.min(dt, this.left) / C.seconds * (this.settled ? 1 : C.standing);
    this.fear.value = Math.max(0, this.fear.value - C.fear * k);
    if (this.dread) this.dread.value = Math.max(0, this.dread.value - C.dread * k);
    this.left -= dt;
    if (this.left <= 0) { const last = this.log.at(-1); if (last) last.fearAfter = +this.fear.value.toFixed(1); }
  }
}
