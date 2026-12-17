// S09 Sleep & fatigue (GDD 1.2, 2.2 P06, 2.8; task #104). Owns fatigue: sleep debt, 0-100, low is
// good. It builds with time awake and faster with sustained exertion; only sleep at a valid camp
// brings it down (short rests can't replace sleep). It never writes anyone else's state: the player
// reads `penalty` to cap stamina capacity (GDD 2.8: base × max(0.50, 1 − fatigue − injury)).
//   below 40 comfortable · 40–70 tired (strained) · above 70 exhausted (impaired)

export const FATIGUE = {
  start: 30,              // you arrive after a working day
  // #488 slower build: an ordinary walk up the trail to Oro-Medonte's upper campsite (with stops to read signs) now ends
  // around 50 from the 30 you start at, not 77. Standing and walking build half as fast as before; sprinting and wading
  // still add the same 0.05 a second on top (drainMul rose to keep it), and walking uphill adds that in proportion to the
  // grade, all of it from `climbFull` (a real climb), so a gentle trail rise costs little and a scramble costs a lot.
  awake: 0.025,           // per second awake (1.5 per minute; was 3)
  drainMul: 3,            // #377 while stamina is draining (sprint, uphill, wading) fatigue builds this many times the walking rate
  climbFull: 0.35,        // #488 uphill grade at which walking up counts as fully exerting (less in proportion below it)
  load: 0.02,             // extra per second per unit of load ratio while moving (was 0.04)
  sleep: 1.0,             // per second of good sleep (quality 1); poorer sleep recovers less
  strained: 40, impaired: 70,
  maxPenalty: 0.5,        // at 100 fatigue the stamina cap reaches the 0.50 floor
  // #482 pacing the chase: fear and exertion add to fatigue, but never in a jump. Fear (0..100, the game's fear meter) adds
  // up to `fear` a second at full fright; sprinting / uphill / wading add (drainMul - 1) × the walking rate (a heavy pack's
  // share of that stays on top, as #377 set it); and the extra
  // owed for running the bar flat while exhausted (exhaustion.js `push`) seeps in instead of landing at once. All of that
  // together is capped at `extraCap` a second, so 50 → 100 at a flat-out run with full fear (a normal pack) takes at least
  // 50 / (awake + extraCap) = 333 s (about 5.5 minutes, more than the 4 asked).
  fear: 0.03,
  extraCap: 0.1,
};

export class Fatigue {
  constructor({ player, start = FATIGUE.start } = {}) {
    this.player = player;
    this.value = start;
    this.asleep = false;
    this.quality = 0;       // 0..1 sleep quality while asleep (set by the field camp)
    this.rate = 0;          // last per-second change (gym readout)
    this.resting = 0;       // #396 fatigue per second off while sitting (exhaustion.js sets it)
    this.hold = false;      // #396 coffee: no build while it lasts
    this.fearLevel = () => 0;   // #482 the game's fear meter, 0..100 (main wires it)
    this.owed = 0;          // #482 fatigue still to seep in (pushed by exhaustion.js), under the extra cap
    this.drivers = { awake: 0, load: 0, sprint: 0, fear: 0, owed: 0, capped: false };   // #482 per-second shares (F4 readout)
  }

  /** #482 Add fatigue gradually: it seeps in under `extraCap` instead of jumping. */
  push(n) { if (n > 0) this.owed += n; }

  get band() { return this.value >= 99.5 ? 'spent' : this.value > FATIGUE.impaired ? 'exhausted' : this.value >= FATIGUE.strained ? 'tired' : 'rested'; }

  /** Stamina-capacity penalty (0 .. 0.5): nothing while comfortable, rising past the strained line. */
  get penalty() { return Math.max(0, Math.min(1, (this.value - FATIGUE.strained) / (100 - FATIGUE.strained))) * FATIGUE.maxPenalty; }

  /** Per-second build while walking (awake + carrying a load); #377 draining stamina multiplies this by drainMul. */
  walkRate(moving = true) { return FATIGUE.awake + (moving ? FATIGUE.load * Math.max(0, (this.player?.loadFactor ?? 1) - 1) * 10 : 0); }

  update(dt) {
    if (this.asleep) {
      this.rate = -FATIGUE.sleep * this.quality;
      this.value += this.rate * dt;
    } else if (this.resting) {   // #396 sitting down to rest (exhaustion.js): falls fast while the clock races
      this.rate = -this.resting;
      this.value += this.rate * dt;
    } else if (this.hold) {      // #396 coffee: fatigue holds still while it lasts
      this.rate = 0;
    } else {
      const p = this.player;
      const moving = Math.hypot(p?.velocity?.x ?? 0, p?.velocity?.z ?? 0) > 0.3;
      const base = this.walkRate(moving), load = base - FATIGUE.awake;
      // #488 a walk uphill exerts in proportion to the grade (a scramble fully); sprinting and wading fully
      const climb = p?.staminaDraining === 'uphill' && !p?.sprinting ? Math.max(0, Math.min(1, (p.grade ?? FATIGUE.climbFull) / FATIGUE.climbFull)) : 1;
      const exert = p?.staminaDraining || p?.sprinting ? (FATIGUE.drainMul - 1) * climb : 0;
      const sprint = FATIGUE.awake * exert, pack = load * (1 + exert);   // #482 the pack's share of exertion (#377) stays outside the cap
      const fear = FATIGUE.fear * Math.max(0, Math.min(100, this.fearLevel() ?? 0)) / 100;
      // #482 sprint and fear first, then whatever room is left under the cap lets the owed extra seep in
      const room = Math.max(0, FATIGUE.extraCap - sprint - fear);
      const owed = dt > 0 ? Math.min(this.owed / dt, room) : 0;
      const extra = Math.min(FATIGUE.extraCap, sprint + fear) + owed;
      this.owed = Math.max(0, this.owed - owed * dt);
      const k = sprint + fear > FATIGUE.extraCap ? FATIGUE.extraCap / (sprint + fear) : 1;
      this.drivers = { awake: FATIGUE.awake, load: pack, sprint: sprint * k, fear: fear * k, owed, capped: extra >= FATIGUE.extraCap - 1e-9 };
      this.rate = FATIGUE.awake + pack + extra;
      this.value += this.rate * dt;
    }
    this.value = Math.max(0, Math.min(100, this.value));
    if (this.asleep || this.resting) this.owed = 0;   // #482 a rest or sleep clears what was still to come
  }

  /** #482 One line for the F4 readout: what is building fatigue right now, per minute. */
  driverText() {
    const d = this.drivers, m = (x) => (x * 60).toFixed(1);
    if (this.asleep || this.resting) return `FATIGUE ${this.value.toFixed(1)}  ${(this.rate * 60).toFixed(1)}/min (${this.asleep ? 'asleep' : 'resting'})`;
    if (this.hold) return `FATIGUE ${this.value.toFixed(1)}  holding (coffee)`;
    return `FATIGUE ${this.value.toFixed(1)}  +${m(this.rate)}/min = awake ${m(d.awake)} + pack ${m(d.load)} + exertion ${m(d.sprint)} + fear ${m(d.fear)}`
      + ` + flat bar ${m(d.owed)}${this.owed > 0.05 ? ` (${this.owed.toFixed(1)} to come)` : ''}${d.capped ? `  [capped at +${m(FATIGUE.extraCap)}/min extra]` : ''}`;
  }

  warnings() {
    if (this.value >= 99.5) return [{ id: 'fatigue', level: 2, text: 'Spent: no sprint, slow legs, shaky camera, rock can turn an ankle. Rest (hold N) or coffee (3)' }];
    if (this.value > FATIGUE.impaired) return [{ id: 'fatigue', level: 2, text: 'Exhausted: heavy eyes, stamina capped. Rest (hold N), coffee (3) or sleep at camp' }];
    if (this.value >= FATIGUE.strained) return [{ id: 'fatigue', level: 1, text: 'Tired: stamina capped lower. Sleep in a tent at camp' }];
    return [];
  }
}
