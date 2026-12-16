// Placeholder shore fishing (#449, L03 greybox). Next to the lake refill (#406): facing the lake from dry shore or the
// shallows, a tap of E fills the canteen and holding E fishes. Keep holding for `hold` seconds (a progress bar, no rod
// model): it makes a little shore noise the Igopogo hears (heardAt: level 0.2, radius 4), then a seeded roll gives one
// fish (food in the pack, eaten like any other) or 'Nothing biting'. Let go, turn away or wade too deep and the cast is lost.
// Headless: main.js supplies "facing the lake?" each step and shows the prompt and bar.

export const FISH = {
  hold: 8,             // s of holding E for one cast
  tapMax: 0.35,        // E released sooner than this is a tap (fill the canteen); held longer starts fishing
  noise: { level: 0.2, radius: 4 },   // splash and line noise at the shore while a cast is out
  bite: 0.5,           // chance a cast lands a fish (seeded per trip and cast)
  food: 'fish',        // NUTRITION.foods key
  reach: 8,            // m: the view ray must meet lake water within this
};

export const NOTHING_BITING = 'Nothing biting';
export const CAUGHT = 'Caught a fish: it\'s in your pack (eat it like any food)';

function rng(seed) {   // mulberry32
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class ShoreFishing {
  /** food: the pack's food counts (nutrition.food). seed: the trip seed (same seed, same catches). */
  constructor({ food, seed = 1, cfg = FISH }) {
    this.food = food;
    this.cfg = cfg;
    this.rand = rng(seed * 4099 + 449);
    this.held = 0;          // s E has been held this press
    this.active = false;    // a cast is out
    this.at = null;         // where you're standing while it's out (for the noise)
    this.casts = 0; this.caught = 0;
    this.log = [];          // { cast, fish } for checks
  }

  /** 0..1 of the current cast. */
  get progress() { return this.active ? Math.min(1, (this.held - this.cfg.tapMax) / (this.cfg.hold - this.cfg.tapMax)) : 0; }

  /** E went down while facing the lake. */
  press() { this.held = 0; this.pressed = true; this.active = false; }

  /** E came up. Returns 'tap' (fill the canteen), 'lost' (let go mid-cast) or null. */
  release() {
    if (!this.pressed) return null;
    this.pressed = false;
    if (this.active) { this.active = false; this.at = null; return 'lost'; }
    return this.held < this.cfg.tapMax ? 'tap' : null;
  }

  /** One step while E is held. facing: still facing the lake from shore or shallows. pos: { x, z }.
   *  Returns { done: true, fish, text } when a cast finishes, { lost: true } if you turn away, else null. */
  update(dt, facing, pos) {
    if (!this.pressed) return null;
    this.held += dt;
    if (!facing) {
      if (this.active) { this.active = false; this.pressed = false; this.at = null; return { lost: true, text: 'You turned away: the line came in empty' }; }
      return null;
    }
    if (!this.active && this.held >= this.cfg.tapMax) this.active = true;
    if (!this.active) return null;
    this.at = { x: pos.x, z: pos.z };
    if (this.held < this.cfg.hold) return null;
    this.active = false; this.pressed = false; this.at = null;
    return this.roll();
  }

  /** The seeded roll at the end of a cast. */
  roll() {
    this.casts++;
    const fish = this.rand() < this.cfg.bite;
    if (fish) { this.caught++; this.food[this.cfg.food] = (this.food[this.cfg.food] ?? 0) + 1; }
    this.log.push({ cast: this.casts, fish });
    return { done: true, fish, text: fish ? CAUGHT : NOTHING_BITING };
  }

  /** The shore noise while a cast is out (for the Igopogo's heardAt), or null. */
  noise() { return this.active && this.at ? { x: this.at.x, z: this.at.z, level: this.cfg.noise.level, radius: this.cfg.noise.radius } : null; }
}
