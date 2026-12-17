// Placeholder shore fishing (#449, L03 greybox; #492 readable feedback). Next to the lake refill (#406): facing the lake
// from dry shore or the shallows, a tap of E fills the canteen and holding E fishes:
//   cast    hold E past a tap: the line goes out (`cast` s), landing `reach` m out where you look;
//   waiting the line sits in the water (you can let go of E). Landed near rising fish (nearFish), a bite comes
//           after `biteAfter` s; anywhere else, after `empty` s it comes back with 'Nothing biting: try where fish
//           are rising';
//   bite    'Bite! Press E' for `window` s: press E in time and the fish goes in the pack; too late and it gets away.
// E while waiting reels in early; turning away or wading too deep loses the line. While a line is out it makes a little
// shore noise the Igopogo hears (heardAt: level 0.2, radius 4). Headless: main.js supplies "facing the lake?" and the
// landing spot each step, and shows the prompt and the float.

export const FISH = {
  tapMax: 0.35,        // E released sooner than this is a tap (fill the canteen); held longer casts
  cast: 1.0,           // s the cast takes
  biteAfter: [20, 40], // s waiting near rising fish before a bite
  empty: 25,           // s waiting anywhere else before 'Nothing biting'
  window: 1.2,         // s to press E once it bites
  near: 3,             // m past a fish spot's radius that still counts as near it
  noise: { level: 0.2, radius: 4 },   // splash and line noise at the shore while a line is out
  food: 'fish',        // NUTRITION.foods key
  reach: 8,            // m: the view ray must meet lake water within this
};

export const NOTHING_BITING = 'Nothing biting: try where fish are rising';
export const CAUGHT = 'Caught a fish: it\'s in your pack (eat it like any food)';
export const GOT_AWAY = 'Too slow: it got away';
export const BITE = 'Bite! Press E';

function rng(seed) {   // mulberry32
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class ShoreFishing {
  /** food: the pack's food counts (nutrition.food). seed: the trip seed. spots: [{ x, z, r }] where fish rise. */
  constructor({ food, seed = 1, spots = [], cfg = FISH }) {
    this.food = food; this.cfg = cfg; this.spots = spots;
    this.rand = rng(seed * 4099 + 449);
    this.state = 'idle';    // idle | cast | waiting | bite
    this.held = 0; this.pressed = false; this.t = 0;
    this.at = null;         // where you're standing while the line is out (for the noise)
    this.float = null;      // where the line landed { x, z }
    this.casts = 0; this.caught = 0; this.log = [];
  }

  get active() { return this.state !== 'idle'; }
  /** 0..1 through the cast (the bar). */
  get progress() { return this.state === 'cast' ? Math.min(1, this.t / this.cfg.cast) : 0; }
  nearFish(x, z) { return this.spots.some((s) => Math.hypot(x - s.x, z - s.z) <= s.r + this.cfg.near); }

  /** What the prompt says now ('' when idle). */
  get prompt() {
    return { idle: '', cast: 'Casting…', waiting: 'Line out: waiting for a bite · E: reel in', bite: BITE }[this.state];
  }

  /** E went down while facing the lake. Returns a result for a press during a cast-out line, else null. */
  press() {
    if (this.state === 'bite') { this.catch(); return { done: true, fish: true, text: CAUGHT }; }
    if (this.state === 'waiting') { this.end(); return { done: true, fish: false, text: 'You reel in' }; }
    if (this.state === 'cast') return null;
    this.held = 0; this.pressed = true; return null;
  }

  /** E came up. Returns 'tap' (fill the canteen) or null. */
  release() {
    if (!this.pressed) return null;
    this.pressed = false;
    return this.state === 'idle' && this.held < this.cfg.tapMax ? 'tap' : null;
  }

  end() { this.state = 'idle'; this.at = null; this.float = null; this.t = 0; }
  catch() { this.caught++; this.food[this.cfg.food] = (this.food[this.cfg.food] ?? 0) + 1; this.log.push({ cast: this.casts, fish: true }); this.end(); }

  /** One step. facing: facing the lake from shore or shallows. pos: { x, z } you. land: { x, z } where a cast lands.
   *  Returns { done, fish, text } when a line ends, { bite: true, text } as it bites, { lost: true, text }, or null. */
  update(dt, facing, pos, land = pos) {
    const C = this.cfg;
    if (this.state === 'idle') {
      if (!this.pressed || !facing) return null;
      this.held += dt;
      if (this.held < C.tapMax) return null;
      this.state = 'cast'; this.t = 0; this.casts++; this.pressed = false;
      this.float = { x: land.x, z: land.z };
      this.near = this.nearFish(land.x, land.z);
      this.wait = this.near ? C.biteAfter[0] + this.rand() * (C.biteAfter[1] - C.biteAfter[0]) : C.empty;
    }
    this.at = { x: pos.x, z: pos.z };
    if (!facing) { this.end(); return { lost: true, text: 'You turned away: the line came in empty' }; }
    this.t += dt;
    if (this.state === 'cast' && this.t >= C.cast) { this.state = 'waiting'; this.t = 0; return null; }
    if (this.state === 'waiting' && this.t >= this.wait) {
      if (!this.near) { this.log.push({ cast: this.casts, fish: false }); this.end(); return { done: true, fish: false, text: NOTHING_BITING }; }
      this.state = 'bite'; this.t = 0; return { bite: true, text: BITE };
    }
    if (this.state === 'bite' && this.t >= C.window) { this.log.push({ cast: this.casts, fish: false, missed: true }); this.end(); return { done: true, fish: false, text: GOT_AWAY }; }
    return null;
  }

  /** The shore noise while a line is out (for the Igopogo's heardAt), or null. */
  noise() { return this.active && this.at ? { x: this.at.x, z: this.at.z, level: this.cfg.noise.level, radius: this.cfg.noise.radius } : null; }
}
