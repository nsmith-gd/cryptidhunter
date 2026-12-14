// S09 Sleep & fatigue (GDD 1.2, 2.2 P06, 2.8; task #104). Owns fatigue: sleep debt, 0-100, low is
// good. It builds with time awake and faster with sustained exertion; only sleep at a valid camp
// brings it down (short rests can't replace sleep). It never writes anyone else's state: the player
// reads `penalty` to cap stamina capacity (GDD 2.8: base × max(0.50, 1 − fatigue − injury)).
//   below 40 comfortable · 40–70 tired (strained) · above 70 exhausted (impaired)

export const FATIGUE = {
  start: 30,              // you arrive after a working day
  awake: 0.05,            // per second awake (~3 per minute)
  drainMul: 2,            // #377 while stamina is draining (sprint, uphill, wading) fatigue builds this many times the walking rate
  load: 0.04,             // extra per second per unit of load ratio while moving
  sleep: 1.0,             // per second of good sleep (quality 1); poorer sleep recovers less
  strained: 40, impaired: 70,
  maxPenalty: 0.5,        // at 100 fatigue the stamina cap reaches the 0.50 floor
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
  }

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
      this.rate = this.walkRate(moving) * (p?.staminaDraining || p?.sprinting ? FATIGUE.drainMul : 1);
      this.value += this.rate * dt;
    }
    this.value = Math.max(0, Math.min(100, this.value));
  }

  warnings() {
    if (this.value >= 99.5) return [{ id: 'fatigue', level: 2, text: 'Spent: no sprint, slow legs, shaky camera, rock can turn an ankle. Rest (hold N) or coffee (3)' }];
    if (this.value > FATIGUE.impaired) return [{ id: 'fatigue', level: 2, text: 'Exhausted: heavy eyes, stamina capped. Rest (hold N), coffee (3) or sleep at camp' }];
    if (this.value >= FATIGUE.strained) return [{ id: 'fatigue', level: 1, text: 'Tired: stamina capped lower. Sleep in a tent at camp' }];
    return [];
  }
}
