// #396 Fatigue at its limit: what it costs, and two ways to manage it, each with its own price.
//   Tired (#405): from fatigue 60 a dark vignette closes in steadily from the screen edges, strongest at 100. No blinks,
//   no flashes: it only follows the fatigue number.
//   Exhausted (fatigue above 70): each time you run the stamina bar flat you pay `emptyBar` fatigue for it.
//   Spent (fatigue 100): sprint is locked, walking pace drops and the view drifts. While spent, even a walk over rock can turn an ankle: the one exception to "walking is safe" (#375).
//   Rest (hold N, standing still, out of the water): you sit down and fatigue falls fast, but the trip clock races while
//   you sit (the whole world runs `rest.speed` times faster, like sleep), so daylight goes, the Gouger walks on and its
//   signs age. A sit only gets you down to `rest.floor`: below that takes a night's sleep.
//   Coffee (3, a thermos from the pack; 2 by default, more from the HQ shop): fatigue drops at once and stops building
//   for a while, it costs some water, and when it wears off a smaller crash comes back.
// It writes only its own state and the flags the player reads (spent, sitting, drift); sprains go through the terrain
// injury path (one damage path, S08), the clock through the sim loop's time scale.
import { FATIGUE } from './fatigue.js';

const between = (rand, [lo, hi]) => lo + rand() * (hi - lo);

export const EXHAUST = {
  spentAt: 99.5,            // fatigue at which you are spent (100, allowing for rounding)
  unspentAt: 95,            // ...and stay spent until it is back under this
  vignetteFrom: 60,         // #405 fatigue where the vignette starts closing in
  vignetteTo: 100,          // ...and where it is at its strongest
  emptyBar: 2,              // fatigue added each time you run the stamina bar flat while exhausted (pushing past it)
  spentWalk: 0.72,          // walking pace while spent (× normal)
  rockSprain: 0.06,         // chance per second of turning an ankle while spent and walking on rock
  stumbleEvery: [30, 60],   // #407 spent: a stumble every so often while you walk (slowed for stumbleTime s)...
  stumbleTime: 1.5,
  stumbleSprain: 0.35,      // ...and on a slope steeper than the injury threshold, this chance it turns an ankle
  steep: 0.35,
  rest: {
    key: 'KeyN',
    sitAfter: 0.3,          // seconds N is held (standing still) before you sit
    rate: 0.55,             // fatigue per world second sitting (where the trip has no clock)
    gameMinutes: 20,        // #407 a full sit (100 down to the floor) burns this many minutes of daylight
    speed: 12,              // the world runs this many times faster while you sit (12 s of trip clock a second)
    floor: 25,              // a sit gets you this far; lower needs sleep
  },
  coffee: {
    key: 'Digit3',
    start: 2,               // thermoses in the pack by default (the HQ shop sells more)
    drop: 35,               // fatigue off at once
    lasts: 180,             // world seconds it holds fatigue still (where the trip has no clock)
    crashAfterMin: 15,      // #407 ...or this many game minutes on the trip clock, then the crash
    crash: 12,              // fatigue that comes back when it wears off...
    crashTime: 40,          // ...over this many seconds
    water: 15,              // #407 thirst it brings back (a hot, strong drink dries you out)
  },
};


export class Exhaustion {
  /**
   * fatigue, player, hydration: the live systems. inWater(): standing in water. onRock(x, z): rock underfoot (the map's
   * groundKind). sprain(what, advice): the terrain-injury path. notify(text): a toast. coffee: thermoses carried.
   */
  constructor({ fatigue, player, hydration = null, inWater = () => false, onRock = () => false, sprain = () => null, notify = () => {},
    rand = Math.random, coffee = EXHAUST.coffee.start, canSprain = () => true, slopeAt = null } = {}) {
    Object.assign(this, { fatigue, player, hydration, inWater, onRock, sprain, notify, rand, canSprain, slopeAt });
    this.coffee = coffee;
    this.spent = false;
    this.restHeld = false;      // N is down (set by the key listener or a test)
    this.heldFor = 0;
    this.sitting = false;
    this.restedFrom = null;     // fatigue when you sat down (for the toast)
    this.restClock = 0;         // world seconds spent sitting this sit
    this.caffeine = 0;          // world seconds of coffee left
    this.crashLeft = 0;         // fatigue still to come back from the last coffee
    this.vignette = 0;          // #405 0..1 how far the dark edges have closed in (the overlay reads it)
    this.sprains = 0; this.coffees = 0;   // checks and the gym
    this.log = [];
  }

  get band() { return this.spent ? 'spent' : this.fatigue.value > FATIGUE.impaired ? 'exhausted' : null; }
  /** World steps per sim step: sitting down makes the trip clock race. */
  get timeScale() { return this.sitting ? EXHAUST.rest.speed : 1; }
  get resting() { return this.sitting; }

  /** Coffee (3): drink a thermos. Returns { ok, text }. */
  drinkCoffee() {
    const C = EXHAUST.coffee, f = this.fatigue;
    if (this.coffee <= 0) return this.say({ ok: false, text: 'No coffee left: buy more at the HQ shop before a trip' });
    if (this.caffeine > 0) return this.say({ ok: false, text: 'Still buzzing from the last coffee: wait for it to wear off' });
    this.coffee--; this.coffees++;
    const before = f.value;
    f.value = Math.max(0, f.value - C.drop);
    this.caffeine = this.minutesPerSecond ? C.crashAfterMin / this.minutesPerSecond : C.lasts;   // #407 the crash 15 game minutes on
    if (this.hydration) this.hydration.value = Math.max(0, this.hydration.value - C.water);
    if (this.spent && f.value < EXHAUST.unspentAt) this.spent = false;
    this.log.push({ what: 'coffee', from: before, to: f.value });
    return this.say({ ok: true, text: `Coffee: fatigue ${Math.round(before)} → ${Math.round(f.value)}, but thirst +${C.water}, and a crash in ${this.minutesPerSecond ? `${C.crashAfterMin} min` : 'a while'}. ${this.coffee} left` });
  }

  say(r) { this.notify(r.text); return r; }

  /** One world step. dt in world seconds. */
  update(dt) {
    const f = this.fatigue, p = this.player, E = EXHAUST, R = E.rest;
    // Rest: hold N standing still, out of the water.
    const still = Math.hypot(p?.velocity?.x ?? 0, p?.velocity?.z ?? 0) < 0.4 && !p?.airborne;
    const canSit = still && !this.inWater() && !f.asleep;
    if (this.restHeld && !this.sitting && !this.needRelease) {
      this.heldFor += dt / this.timeScale;
      if (!canSit) { if (!this.toldWhy) { this.toldWhy = true; this.notify(this.inWater() ? 'You can\'t sit down in the water' : 'Stop walking to sit and rest'); } }
      else if (this.heldFor >= R.sitAfter) {
        if (f.value <= R.floor) { if (!this.toldWhy) { this.toldWhy = true; this.notify(`A sit won't rest you below ${R.floor}: only sleep does`); } }
        else { this.sitting = true; this.restedFrom = f.value; this.restClock = 0; this.notify('Sitting down to rest (hold N). The day goes by fast while you sit.'); }
      }
    }
    if (!this.restHeld) { this.heldFor = 0; this.toldWhy = false; this.needRelease = false; }
    if (this.sitting && (!this.restHeld || this.inWater() || f.value <= R.floor)) { if (f.value <= R.floor) this.needRelease = true; this.standUp(f.value <= R.floor ? 'rested as far as a sit can take you' : null); }
    if (this.sitting) this.restClock += dt;
    f.resting = this.sitting ? this.restRate : 0;

    // Coffee holds fatigue still, then a smaller crash comes back.
    if (this.caffeine > 0) {
      this.caffeine = Math.max(0, this.caffeine - dt);
      f.hold = true;
      if (this.caffeine === 0) { f.hold = false; this.crashLeft = E.coffee.crash; this.notify('The coffee is wearing off: a crash is coming'); }
    } else f.hold = false;
    if (this.crashLeft > 0) { const d = Math.min(this.crashLeft, E.coffee.crash / E.coffee.crashTime * dt); this.crashLeft -= d; f.value = Math.min(100, f.value + d); }

    // Running the stamina bar flat while already exhausted pushes you toward spent.
    if (p?.exhausted && !this.wasEmpty && f.value > FATIGUE.impaired && !f.asleep) { f.value = Math.min(100, f.value + E.emptyBar); this.emptied = (this.emptied ?? 0) + 1; }
    this.wasEmpty = !!p?.exhausted;
    // Spent at 100, until it's back under unspentAt.
    const wasSpent = this.spent;
    if (f.value >= E.spentAt) this.spent = true;
    else if (f.value < E.unspentAt) this.spent = false;
    if (this.spent && !wasSpent) this.notify('Spent: you can\'t sprint, your legs are lead and your sight is closing in. Even walking on rock can turn an ankle now. Rest (hold N) or drink a coffee (3).');
    if (!this.spent && wasSpent) this.notify('You\'re no longer spent');
    if (p) { p.spent = this.spent; p.sitting = this.sitting; p.spentWalk = E.spentWalk; }

    // #405 the vignette: a steady function of fatigue, eased so it never jumps (coffee or a rest lift it smoothly)
    const want = Math.max(0, Math.min(1, (f.value - E.vignetteFrom) / (E.vignetteTo - E.vignetteFrom)));
    this.vignette += (want - this.vignette) * Math.min(1, dt * 1.5);
    if (p) p.drift = this.spent && !this.sitting ? 1 : 0;

    // Spent on rock: a walk can turn an ankle.
    const moving = Math.hypot(p?.velocity?.x ?? 0, p?.velocity?.z ?? 0) > 1;
    // #407 Spent: a stumble every 30-60 s on the move (slowed a moment); on a steep slope it can turn an ankle.
    if (this.spent && !this.sitting && moving && (this.stumbleIn = (this.stumbleIn ?? between(this.rand, E.stumbleEvery)) - dt) <= 0) {
      this.stumbleIn = between(this.rand, E.stumbleEvery); this.stumbles = (this.stumbles ?? 0) + 1;
      if (p) { if (p.stumble) p.stumble(E.stumbleTime); else p.stumbleFor = Math.max(p.stumbleFor ?? 0, E.stumbleTime); }
      const steep = (this.slopeAt?.(p.position.x, p.position.z) ?? 0) > E.steep;
      if (steep && !p?.sprained && this.canSprain() && this.rand() < E.stumbleSprain) { if (this.sprain('Spent, you stumbled on the slope and turned your ankle', 'Rest (hold N) or drink a coffee (3).')) this.sprains++; }
      else this.notify(steep ? 'You stumble on the slope: careful, spent legs turn ankles' : 'You stumble: your legs are spent');
    }
    if (this.spent && moving && !p?.sprained && this.canSprain() && this.onRock(p.position.x, p.position.z) && this.rand() < E.rockSprain * dt) {
      if (this.sprain('Spent, you stumbled on the rock and turned your ankle', 'When you\'re spent even walking on rock is risky: rest (hold N) or drink a coffee (3).')) this.sprains++;
    }
  }

  /** #407 Fatigue off per world second sitting: a full sit (100 to the floor) burns `rest.gameMinutes` of daylight. */
  get restRate() { const R = EXHAUST.rest; return this.minutesPerSecond ? (100 - R.floor) / (R.gameMinutes / this.minutesPerSecond) : R.rate; }

  standUp(why) {
    if (!this.sitting) return;
    this.sitting = false;
    const mins = Math.round(this.restClock * (this.minutesPerSecond ?? 0));
    this.log.push({ what: 'rest', from: this.restedFrom, to: this.fatigue.value, world: this.restClock });
    this.notify(`You get up${why ? `: ${why}` : ''}. Fatigue ${Math.round(this.restedFrom)} → ${Math.round(this.fatigue.value)}${mins ? `, but ${mins} min of daylight went by` : ''}`);
    this.restedFrom = null;
  }
}

/** #405 The tiredness vignette: k 0..1 closes dark edges in toward the centre (never a full black). */
export function vignetteStyle(k) {
  const c = Math.max(0, Math.min(1, k)), clear = 68 - 42 * c, dark = (0.62 + 0.3 * c).toFixed(3);
  return { opacity: c <= 0 ? '0' : Math.min(1, c * 2).toFixed(3), background: `radial-gradient(ellipse at center, rgba(8,7,18,0) ${clear.toFixed(1)}%, rgba(8,7,18,${dark}) 100%)` };
}
export function buildVignette() {
  const el = document.createElement('div');
  el.id = 'fatigue-vignette';
  Object.assign(el.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '14', opacity: '0' });
  document.body.append(el);
  let last = -1;
  return (k) => { const q = Math.round(k * 200) / 200; if (q === last) return; last = q; Object.assign(el.style, vignetteStyle(q)); };
}
