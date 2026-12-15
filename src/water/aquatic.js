// S13 Aquatic traversal (GDD 1.2 S13, 2.3 D04, 13.1; task #139). Owns the player's traversal state in
// water and the breath reserve. Reads the surface under the player, whether they're aboard a boat,
// their dive intent (crouch while swimming) and stamina; writes only its own state. Harm goes through
// health (S08, `health.exposure('Drowning', ...)`); wetness and cold stay thermoregulation's (it reads
// `submerged` from here so going under soaks you through and chills you faster).
//
//   dry       on land (or the dock)
//   wading    shallow water: slow, soaking your legs
//   swimming  deep water at the surface: tiring (stamina), soaking, cold; no breath meter
//   under     submerged: hold your breath (D04, 0-100). Surfacing refills it. Out of breath:
//             drowning damage through health until you surface.
//   aboard    in a boat: dry, the boat moves you
//
// #380 How deep you are is continuous: your eyes ride at the waterline while you swim; hold crouch to dive (you sink as
// long as you hold it), hold Space to kick back up (#429: Space wins over crouch, and works spent, slower) and stay at the surface; let go of Space and your head slowly goes under (director, on #380). "Under" means your eyes are below the
// surface, and the view, the breath bar and the air drain switch on that same tick. Run out of stamina without a
// flotation device and you're spent: you sink slowly and stay spent until you reach water you can stand in. A PFD keeps
// your head up (it does nothing for the cold). Breath exists only while your head is under: no oxygen meter on land.

export const AQUA = {
  breathMax: 100,
  breathDrain: 100 / 25,      // a calm breath-hold of ~25 s
  breathDrainExhausted: 100 / 10,   // slipping under spent: ~10 s
  breathRefill: 50,           // per second at the surface (two gasps and you're back)
  drownDamage: 6,             // health per second with no breath left
  // In deep water this owns stamina (the controller's normal regen doesn't apply while you swim):
  treadStamina: 0.01,         // per second treading water in place
  strokeStamina: 0.032,       // per second while swimming somewhere (a full bar is ~30 m of swimming)
  kickStamina: 0.02,          // per second extra while you kick up with Space
  eye: { swimming: 0.3, aboard: 0.75 },   // eye height over your feet (at the surface) swimming, seated in the boat
  diveRate: 1.5,              // m/s down while you hold crouch
  floatRate: 2,               // m/s back up with a flotation vest on
  driftRate: 0.2,             // m/s down while you don't hold Space (director: hold Space to stay up)
  kickRate: 3,                // m/s up with Space
  spentKickRate: 1.2,         // #429 m/s up with Space even when you're spent: you can always fight your way up for air
  sinkRate: 0.25,             // m/s down when you're spent (no PFD)
  maxDepth: 2.5,              // how far below the surface your eyes can go where the map doesn't say how deep it is
};

export class Aquatic {
  /**
   * surfaceAt(x, z, y) -> 'dry' | 'shallow' | 'deep'. health: { exposure(cause, rate, dt, active) }.
   * isAboard() -> bool. hasPfd() -> bool. trace(type, data) and notify(text) are optional.
   */
  constructor({ player, surfaceAt, health, isAboard = () => false, hasPfd = () => false, depthAt = null, trace = () => {}, notify = () => {} }) {
    Object.assign(this, { player, surfaceAt, health, isAboard, hasPfd, depthAt, trace, notify });
    this.mode = 'dry';
    this.breath = AQUA.breathMax;
    this.sink = 0;              // #380 metres your eyes are below their swimming height (0: at the surface)
    this.spent = false;         // ran out of stamina in deep water: you sink until you can stand again
    this.drowning = false;
    this.timeIn = 0;            // seconds in deep water this time
    this.log = [];              // { mode } transitions, for tests and the gym trace
  }

  get submerged() { return this.mode === 'under'; }
  /** The HUD shows breath only while you're under (GDD 13.1: contextual breath underwater). */
  get showBreath() { return this.mode === 'under'; }
  get inDeep() { return this.mode === 'swimming' || this.mode === 'under'; }
  /** #380 Spent with no vest: going down. */
  get sinking() { return this.spent && !this.hasPfd(); }
  /** Your eye height over your feet while in deep water (the feet ride at the surface): below 0 is under. */
  get eye() { return AQUA.eye.swimming - this.sink; }

  /** Speed multiplier for the player controller in each mode. */
  speedFactor() { return { dry: 1, wading: 0.6, swimming: 0.4, under: 0.3, aboard: 0 }[this.mode] ?? 1; }

  set(mode, why) {
    if (mode === this.mode) return;
    const from = this.mode;
    this.mode = mode;
    this.log.push({ from, to: mode, why });
    this.trace('mode', { from, to: mode, why, breath: Math.round(this.breath) });
    if (mode === 'swimming' && from !== 'under') this.notify(this.hasPfd() ? 'Deep water. Your flotation vest holds your head up; get out before the cold does.' : 'Deep water: you\'re swimming. It\'s cold and tiring; make for the shore.');
    if (from === 'under' && mode === 'swimming') this.notify(this.breath < 30 ? 'You break the surface, gasping.' : 'You surface.');
  }

  /** #380 Put the eyes at this height now (no easing), so the underwater view switches the tick they cross the surface. */
  setEye(h) {
    const pl = this.player;
    pl.eyeOverride = h;
    if (h == null) return;
    if (pl.camera && pl.eyeHeight != null) pl.camera.position.y += h - pl.eyeHeight;
    pl.eyeHeight = h;
  }

  update(dt) {
    const p = this.player.position;
    if (this.isAboard()) { this.set('aboard', 'boat'); this.player.eyeOverride = AQUA.eye.aboard; this.refill(dt); this.drown(dt, false); this.timeIn = 0; this.sink = 0; this.spent = false; this.lastStamina = null; return; }
    const surface = this.surfaceAt?.(p.x, p.z, p.y) ?? 'dry';
    if (surface !== 'deep') {
      if (this.inDeep) this.player.eyeOverride = null;   // standing again: the controller eases your eyes back up
      else if (this.mode === 'aboard') this.player.eyeOverride = null;
      this.set(surface === 'shallow' ? 'wading' : 'dry', 'surface');
      this.sink = 0; this.spent = false; this.timeIn = 0; this.lastStamina = null;
      this.refill(dt); this.drown(dt, false);
      return;
    }
    this.timeIn += dt;
    // Deep water. Swimming costs stamina; run out (no PFD) and you sink until you're back where you can stand.
    const pl = this.player, moving = Math.hypot(pl.velocity?.x ?? 0, pl.velocity?.z ?? 0) > 0.2;
    const kick = !!(pl.input?.down?.('Space') ?? pl.jumpHeld), pfd = this.hasPfd();
    if (pl.stamina != null) {
      const before = Math.min(pl.stamina, this.lastStamina ?? pl.stamina);   // undo the controller's land regen
      let st = before;
      if (this.mode !== 'under' && !this.spent) st -= ((moving ? this.stroke ?? AQUA.strokeStamina : this.tread ?? AQUA.treadStamina) + (kick && this.sink > 0 ? AQUA.kickStamina : 0)) * dt;   // #358 a map can make swimming harder
      pl.stamina = Math.max(0, Math.min(1, st));
      if (pl.stamina <= 0 && !this.spent) { this.spent = true; this.trace('spent', {}); this.notify(pfd ? 'Exhausted. Your vest keeps your head up: swim for the shallows.' : 'Too tired to stay up: you\'re sinking. Swim for the shallows!'); }
    }
    // #429 Space always kicks you up, even from the bed past the weed line: it beats crouch (a latched crouch, the toggle
    // setting, is let go) and it works when you're spent, only slower.
    if (kick && pl.crouchLatched) pl.crouchLatched = false;
    const dive = !!pl.crouching && !this.spent && !kick;
    const floor = Math.max(0.3, this.depthAt?.(p.x, p.z) ?? AQUA.maxDepth);   // eyes no lower than the bed
    if (dive) this.sink += AQUA.diveRate * dt;
    else if (kick && this.spent && !pfd) this.sink -= AQUA.spentKickRate * dt;
    else if (this.spent && !pfd) this.sink += AQUA.sinkRate * dt;
    else if (pfd) this.sink -= (kick ? AQUA.kickRate : AQUA.floatRate) * dt;   // the vest floats you
    else if (kick) this.sink -= AQUA.kickRate * dt;   // #mmxf9ax2k hold Space to stay at the surface (director)
    else this.sink += AQUA.driftRate * dt;            // let go and your head slowly goes under
    this.sink = Math.max(0, Math.min(floor, this.sink));
    this.setEye(this.eye);
    const under = this.eye < 0;
    this.set(under ? 'under' : 'swimming', this.spent && !pfd ? 'exhausted' : dive ? 'dive' : 'surface');
    if (under) this.breath = Math.max(0, this.breath - (this.spent ? AQUA.breathDrainExhausted : AQUA.breathDrain) * dt);
    else this.refill(dt);
    this.drown(dt, under && this.breath <= 0);
    this.lastStamina = pl.stamina;
  }

  refill(dt) { this.breath = Math.min(AQUA.breathMax, this.breath + AQUA.breathRefill * dt); if (AQUA.breathMax - this.breath < 1e-6) this.breath = AQUA.breathMax; }

  drown(dt, active) {
    if (active !== this.drowning) {
      this.drowning = active;
      this.trace(active ? 'drowning' : 'breathing', { breath: Math.round(this.breath) });
      if (active) this.notify(this.spent ? 'No air left: you\'re drowning. Get to the shallows!' : 'No air left: you\'re drowning. Surface now: hold Space.');
    }
    this.health?.exposure('Drowning', AQUA.drownDamage, dt, active);
  }
}
