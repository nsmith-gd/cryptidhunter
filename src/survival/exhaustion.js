// #396 Fatigue at its limit: what it costs, and two ways to manage it, each with its own price.
//   Tired (#405): from fatigue 60 a dark vignette closes in steadily from the screen edges, strongest at 100. No blinks,
//   no flashes: it only follows the fatigue number.
//   Exhausted (fatigue above 70): each time you run the stamina bar flat you pay `emptyBar` fatigue for it.
//   Spent (fatigue 100): sprint is locked, walking pace drops and the view drifts. While spent, even a walk over rock can turn an ankle: the one exception to "walking is safe" (#375).
//   Rest (hold N, standing still, out of the water): you sit down and fatigue falls fast, but the trip clock races while
//   you sit (the whole world runs `rest.speed` times faster: #488 3x, with a 'Resting · time passing' note and the clock), so daylight goes, the Gouger walks on and its
//   signs age. A sit only gets you down to `rest.floor`: below that takes a night's sleep.
//   #417 Within `carSafe` m of the parked car exhaustion never stops you: no stumbles, no turned ankles, no drift, and the
//   vignette holds back so you can see the car. Stagger over and press H. From fatigue `swayFrom` the raised camera and
//   viewfinder sway, more and more toward 100; at 100 (spent) a photo comes out blurred and tilted and grades lower.
//   Eating while that tired says food is no fix (rest or coffee is).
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
  carSafe: 20,              // #417 m from the parked car where exhaustion never stops you reaching it
  carVignette: 0.5,         // ...and the vignette's cap there
  swayFrom: 85,             // #417 fatigue where the raised camera starts to sway
  swayMaxDeg: 3,            // ...its amplitude at 100 (degrees)
  spentShake: 1,            // ...plus this much blur (deg/s of shake) on a photo taken spent: blurred, graded lower
  spentTiltDeg: 7,          // ...and a spent photo comes out tilted up to this far
  tiredEat: 85,             // #417 eating at or above this fatigue says food won't fix it
  rest: {
    key: 'KeyN',
    sitAfter: 0.3,          // seconds N is held (standing still) before you sit
    rate: 0.55,             // fatigue per world second sitting (where the trip has no clock)
    gameMinutes: 20,        // #407 a full sit (100 down to the floor) burns this many minutes of daylight
    fireGameMinutes: 8,     // #488 ...but by a lit campfire only this many: fatigue falls 2.5x faster per minute there
    speed: 3,               // #488 the world runs this many times faster while you sit (was 12: the world raced)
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
    rand = Math.random, coffee = EXHAUST.coffee.start, canSprain = () => true, slopeAt = null, carAt = null } = {}) {
    // carAt(): { x, z } of the parked car (#417), or null where there's none
    Object.assign(this, { fatigue, player, hydration, inWater, onRock, sprain, notify, rand, canSprain, slopeAt, carAt });
    this.sway = { yaw: 0, pitch: 0, roll: 0, speed: 0, t: 0 };   // #417 the tired camera sway (applySway)
    this.coffee = coffee;
    this.spent = false;
    this.restHeld = false;      // N is down (set by the key listener or a test)
    this.onSeat = false;        // #446 sat on a camp log (campsite.js sets it): sitting until you get up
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
  /** #488 sat within a lit campfire's calm (main sets fireNear: () => is a lit fire close by). */
  get byFire() { return !!(this.sitting && this.fireNear?.()); }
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

  /** #417 Within `carSafe` m of the parked car: exhaustion won't stop you getting to it. */
  get nearCar() {
    const c = this.carAt?.(), p = this.player?.position;
    return !!(c && p) && Math.hypot(p.x - c.x, p.z - c.z) < EXHAUST.carSafe;
  }

  /** #417 0..1 how hard the raised camera sways: 0 below `swayFrom`, 1 at 100. */
  get swayK() { const k = (this.fatigue.value - EXHAUST.swayFrom) / (100 - EXHAUST.swayFrom); return Math.max(0, Math.min(1, k)); }

  /** #417 Extra photo blur (deg/s of shake, as fear's): the sway itself, and a spent hand on top. */
  get photoShake() { return this.sway.speed + (this.spent ? EXHAUST.spentShake : 0); }

  /** #417 Eating while very tired: a reminder that food isn't the fix (null when it's not that tired). */
  eatAdvice() { return this.fatigue.value >= EXHAUST.tiredEat ? 'Food won\'t fix this. Rest (hold N) or coffee (3) will.' : null; }

  /**
   * #417 The tired camera sway: while the camera is raised (`raise` 0..1) from fatigue `swayFrom`, a slow heavy drift
   * that grows toward 100. `screen` of it moves the view (fear's comfort share, none in VR); the rest is returned so
   * the photo's evidence pose still sees all of it (#77). Call after the player sets the view.
   */
  applySway(dt, camera, raise = 1, screen = 1) {
    const s = this.sway, k = this.swayK * Math.max(0, Math.min(1, raise));
    const amp = (EXHAUST.swayMaxDeg * Math.PI / 180) * k * k * (3 - 2 * k);
    const t = (s.t += dt);
    const yaw = amp * (0.75 * Math.sin(t * 0.9) + 0.25 * Math.sin(t * 2.7 + 1.1));
    const pitch = amp * (0.55 * Math.sin(t * 1.3 + 0.6) + 0.3 * Math.sin(t * 3.1) * Math.sin(t * 0.7 + 2));
    const roll = amp * 0.8 * Math.sin(t * 0.6 + 0.3);
    if (dt > 0) s.speed = (180 / Math.PI) * Math.hypot(yaw - s.yaw, pitch - s.pitch) / dt;
    Object.assign(s, { yaw, pitch, roll });
    if (camera) { camera.rotation.y += yaw * screen; camera.rotation.x += pitch * screen; camera.rotation.z += roll * screen; }
    return { yaw: yaw * (1 - screen), pitch: pitch * (1 - screen) };
  }

  /** One world step. dt in world seconds. */
  update(dt) {
    const f = this.fatigue, p = this.player, E = EXHAUST, R = E.rest;
    // Rest: hold N standing still, out of the water.
    const still = Math.hypot(p?.velocity?.x ?? 0, p?.velocity?.z ?? 0) < 0.4 && !p?.airborne;
    const canSit = still && !this.inWater() && !f.asleep;
    // #446 seated on a camp log (campsite.js): you sit until you get up, however rested; the clock races all the same
    if (this.onSeat && !this.sitting) { this.sitting = true; this.restedFrom = f.value; this.restClock = 0; }
    if (this.restHeld && !this.sitting && !this.needRelease) {
      this.heldFor += dt / this.timeScale;
      if (!canSit) { if (!this.toldWhy) { this.toldWhy = true; this.notify(this.inWater() ? 'You can\'t sit down in the water' : 'Stop walking to sit and rest'); } }
      else if (this.heldFor >= R.sitAfter) {
        if (f.value <= R.floor) { if (!this.toldWhy) { this.toldWhy = true; this.notify(`A sit won't rest you below ${R.floor}: only sleep does`); } }
        else { this.sitting = true; this.restedFrom = f.value; this.restClock = 0; this.notify('Sitting down to rest (hold N). Time passes faster while you sit; a lit campfire rests you quicker.'); }
      }
    }
    if (!this.restHeld) { this.heldFor = 0; this.toldWhy = false; this.needRelease = false; }
    if (this.sitting && !this.onSeat && (!this.restHeld || this.inWater() || f.value <= R.floor)) { if (f.value <= R.floor) this.needRelease = true; this.standUp(f.value <= R.floor ? 'rested as far as a sit can take you' : null); }
    if (this.sitting) this.restClock += dt;
    f.resting = !this.sitting ? 0 : f.value > R.floor ? this.restRate : 1e-6;   // #446 at the floor a sit holds you there (never lower)

    // Coffee holds fatigue still, then a smaller crash comes back.
    if (this.caffeine > 0) {
      this.caffeine = Math.max(0, this.caffeine - dt);
      f.hold = true;
      if (this.caffeine === 0) { f.hold = false; this.crashLeft = E.coffee.crash; this.notify('The coffee is wearing off: a crash is coming'); }
    } else f.hold = false;
    if (this.crashLeft > 0) { const d = Math.min(this.crashLeft, E.coffee.crash / E.coffee.crashTime * dt); this.crashLeft -= d; f.value = Math.min(100, f.value + d); }

    // Running the stamina bar flat while already exhausted pushes you toward spent.
    if (p?.exhausted && !this.wasEmpty && f.value > FATIGUE.impaired && !f.asleep) { if (f.push) f.push(E.emptyBar); else f.value = Math.min(100, f.value + E.emptyBar); this.emptied = (this.emptied ?? 0) + 1; }   // #482 it seeps in (fatigue.js extraCap), never a jump
    this.wasEmpty = !!p?.exhausted;
    // Spent at 100, until it's back under unspentAt.
    const wasSpent = this.spent;
    if (f.value >= E.spentAt) this.spent = true;
    else if (f.value < E.unspentAt) this.spent = false;
    if (this.spent && !wasSpent) this.notify('Spent: you can\'t sprint, your legs are lead and your sight is closing in. Even walking on rock can turn an ankle now. Rest (hold N) or drink a coffee (3).');
    if (!this.spent && wasSpent) this.notify('You\'re no longer spent');
    if (p) { p.spent = this.spent; p.sitting = this.sitting; p.spentWalk = E.spentWalk; }

    // #405 the vignette: a steady function of fatigue, eased so it never jumps (coffee or a rest lift it smoothly)
    const near = this.nearCar;
    const want = Math.min(near ? E.carVignette : 1, Math.max(0, Math.min(1, (f.value - E.vignetteFrom) / (E.vignetteTo - E.vignetteFrom))));
    this.vignette += (want - this.vignette) * Math.min(1, dt * 1.5);
    if (p) p.drift = this.spent && !this.sitting && !near ? 1 : 0;
    // #417 spent at the car: say you can make it (once each time you come in)
    if (this.spent && near && !this.toldCar) { this.toldCar = true; this.notify('The car is right here: you can make it. Press H at the car to drive home.'); }
    if (!near || !this.spent) this.toldCar = false;

    // Spent on rock: a walk can turn an ankle.
    const moving = Math.hypot(p?.velocity?.x ?? 0, p?.velocity?.z ?? 0) > 1;
    // #407 Spent: a stumble every 30-60 s on the move (slowed a moment); on a steep slope it can turn an ankle.
    if (this.spent && !this.sitting && moving && !near && (this.stumbleIn = (this.stumbleIn ?? between(this.rand, E.stumbleEvery)) - dt) <= 0) {
      this.stumbleIn = between(this.rand, E.stumbleEvery); this.stumbles = (this.stumbles ?? 0) + 1;
      if (p) { if (p.stumble) p.stumble(E.stumbleTime); else p.stumbleFor = Math.max(p.stumbleFor ?? 0, E.stumbleTime); }
      const steep = (this.slopeAt?.(p.position.x, p.position.z) ?? 0) > E.steep;
      if (steep && !p?.sprained && this.canSprain() && this.rand() < E.stumbleSprain) { if (this.sprain('Spent, you stumbled on the slope and turned your ankle', 'Rest (hold N) or drink a coffee (3).')) this.sprains++; }
      else this.notify(steep ? 'You stumble on the slope: careful, spent legs turn ankles' : 'You stumble: your legs are spent');
    }
    if (this.spent && moving && !near && !p?.sprained && this.canSprain() && this.onRock(p.position.x, p.position.z) && this.rand() < E.rockSprain * dt) {
      if (this.sprain('Spent, you stumbled on the rock and turned your ankle', 'When you\'re spent even walking on rock is risky: rest (hold N) or drink a coffee (3).')) this.sprains++;
    }
  }

  /** #407 Fatigue off per world second sitting: a full sit (100 to the floor) burns `rest.gameMinutes` of daylight. */
  get restRate() {
    const R = EXHAUST.rest, fire = this.byFire, mins = fire ? R.fireGameMinutes : R.gameMinutes;   // #488 a lit fire rests you faster
    return this.minutesPerSecond ? (100 - R.floor) / (mins / this.minutesPerSecond) : R.rate * (R.gameMinutes / mins);
  }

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
