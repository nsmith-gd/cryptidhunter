// S07 Hydration (GDD 1.2 S07, 2.2 P05, 2.8, 3.2 A03/A04/A07; #103). Owns the hydration
// reserve (0-100) and the water you can drink: sealed bottles (A04 safe water, the litres you
// packed), the canteen (A03, 1 L, refillable at a stream or the swamp) and purification tablets
// (A07). Same bands as nutrition: >50 comfortable, 25-50 strained, <25 impaired.
//
//   Drain    slow at rest, faster when you sprint or are warm; a full reserve lasts ~25 min.
//   Drink    Q (#406: always, wherever you are): a few big swallows (0.25 L) from a bottle first, then the canteen (#417: the
//            last drops of either count too, and the message says what's left in every container);
//            it absorbs over a few seconds, it is not an instant refill. Q never takes from a stream.
//   Fill     #406 E looking at stream or lake water within ~2 m (crouched, or standing in it), with a canteen that
//            isn't full: it fills with untreated water. If you carry tablets, one goes in and the water is safe after
//            a short wait; drink it before then (or without tablets) and it's unsafe.
//   Hands    #395/#406 crouched at that water, HOLD Q: cup your hands: 3-4 quick swallows of untreated water.
//   Unsafe   drinking untreated water (hands, or an unpurified canteen) can give you an upset stomach (#407) a few game
//            minutes later, for about 20: stamina capped, thirst twice as fast, cramp stops, a sway, a slow health loss. Illness is never its
//            own damage: it is reported to S08 Health as an exposure condition (the one damage path).
//   Effect   below 50 stamina recovers slower (GDD 2.8 thirst_penalty, inside the shared 0.25
//            floor); critical sustained dehydration also goes through S08. Off in the tutorial.

/** #406 The HUD line when the bottles (and canteen) are empty. */
export const OUT_OF_WATER = 'Out of water: crouch at the stream and hold Q, or fill canteen (E)';

export const HYDRATION = {
  start: 80,
  baseDrain: 100 / (25 * 60),   // ~25 min of quiet walking from full to empty
  sprintMul: 3,                 // exertion: sweating it out
  warmMul: 1.4,                 // by a fire / warm core
  sip: 0.25,                    // litres per drink
  perLitre: 40,                 // hydration per litre absorbed
  absorbTime: 6,                // seconds to absorb a drink
  canteenL: 1,                  // A03
  purifyTime: 30,               // seconds a tablet takes (A07 "waiting time")
  tabletsPerPack: 6,
  // #395 untreated water: chance per drink of an illness; health/s via S08, thirst × thirstMul and stamina capped at
  // staminaCap while ill. #407 'Upset stomach', timed in game minutes (the trip clock; real minutes where a map has none):
  // it starts delayMin..delayMin+delaySpreadMin after the drink and lasts lastsMin; a 'cramps' stop (held crouched for
  // crampTime s) comes crampFirstMin in and then every crampEveryMin; a sway and a green-grey edge tint come in waves.
  illness: { chance: 0.35, delayMin: 2, delaySpreadMin: 2, lastsMin: 20, rate: 0.02, thirstMul: 2, staminaCap: 0.6,
    crampFirstMin: 1, crampEveryMin: [4, 7], crampTime: 3, wave: 9 },
  tiredThirstMul: 1.5,          // #407 exhausted (fatigue above 70): thirst drains this much faster
  hands: { swallows: [3, 4], litres: 0.2, gap: 0.7, holdTime: 0.45 },   // #395 cupped hands: per swallow, seconds apart; hold Q this long
  climbMul: 1,                  // #395 extra drain while walking uphill (a map can raise it: Oro-Medonte)
  critical: 5,                  // below this for `criticalAfter` s (non-tutorial): S08 exposure
  criticalAfter: 60,
  criticalDrain: 0.25,
};

export class Hydration {
  /**
   * bottles: { get(): litres, set(n) } (the packed water, shared with the pack's load).
   * canteen: owns one? tablets: count. health: S08 (illness and critical dehydration). getWater(): 'dry'|'shallow'|'deep'.
   */
  constructor({ player, bottles, canteen = false, tablets = 0, health = null, getWater = () => 'dry', getWarm = () => false,
    enabled = true, lethal = true, rand = Math.random, start = HYDRATION.start, drainMul = 1, sprintMul = HYDRATION.sprintMul,
    climbMul = HYDRATION.climbMul, getNearWater = () => null }) {
    this.drainMul = drainMul;   // a level's pace (L01 #320) and the ?survival=fast test speed-up
    this.sprintMul = sprintMul; this.climbMul = climbMul;   // #395 a map's exertion (Oro-Medonte: climbing and sprinting dry you out)
    this.getNearWater = getNearWater;   // #395 () => 'stream' | 'lake' | null: water you can reach with your hands
    this.player = player;
    this.bottles = bottles;
    this.hasCanteen = canteen;
    this.canteen = { litres: canteen ? HYDRATION.canteenL : 0, safe: true, purifyLeft: 0 };   // you set off with it full of tap water
    this.tablets = tablets;
    this.health = health;
    this.getWater = getWater;
    this.getWarm = getWarm;
    this.enabled = enabled;
    this.lethal = lethal;
    this.rand = rand;
    this.value = start;
    this.absorbing = [];          // [{ left, rate }]
    this.illness = null;          // { incubate, left } after drinking unsafe water
    this.cupping = null;          // #395 { left, next, src } while drinking from your hands
    this.criticalFor = 0;
    this.minutesPerSecond = 1 / 60;   // #407 game minutes per world second (main sets the trip clock's)
    this.getTired = () => false;      // #407 exhausted? (Survival wires the fatigue in)
    this.log = [];                // { t, what, ... } for checks
    this.time = 0;
  }

  get band() { return this.value > 50 ? 'hydrated' : this.value > 25 ? 'thirsty' : 'dehydrated'; }

  /** 0 when hydrated (>50), rising to 1 at empty (stamina recovery reads this, GDD 2.8). */
  get thirstDeficit() { return this.enabled ? Math.max(0, Math.min(1, (50 - this.value) / 50)) : 0; }

  get drinkable() { return (this.bottles?.get() ?? 0) + this.canteen.litres; }

  /** #406 The stream or lake water you're looking at within reach ('stream' | 'lake'), or null. */
  waterHere() { return this.getNearWater() ?? null; }

  /** #406 What's in the canteen: 'none' (you don't own one) | 'empty' | 'untreated' | 'treating' | 'treated'. */
  get canteenState() {
    const c = this.canteen;
    if (!this.hasCanteen) return 'none';
    if (c.litres < 0.01) return 'empty';
    return c.safe ? 'treated' : c.purifyLeft > 0 ? 'treating' : 'untreated';
  }

  /** #406 Q: always drinks from what you carry (bottle first, then the canteen). Never from the stream. */
  act() {
    if (!this.enabled) return { ok: false, text: 'No need to drink right now' };
    return this.drink();
  }

  /** #406 E at the water: fill the canteen (untreated; a tablet goes in if you carry one). */
  fill(src = this.waterHere()) {   // #449 src: the lake you're facing from the shore (main's fishing look)
    if (!this.enabled) return { ok: false, text: 'No need to fill up right now' };
    if (!src) return { ok: false, text: 'No water within reach' };
    if (!this.hasCanteen) return { ok: false, text: 'No canteen to fill' };
    if (this.canteen.litres >= HYDRATION.canteenL - 1e-6) return { ok: false, text: 'The canteen is already full' };
    return this.refill(src);
  }

  /** #406 Holding Q crouched at the water: cup your hands. Standing up, or away from water, it does nothing. */
  hold() {
    if (!this.enabled || this.cupping || !this.player.crouching) return null;
    return this.waterHere() ? this.cupHands() : null;
  }

  /** #395 Cupped hands: 3-4 quick swallows of untreated water (each a chance of illness, rolled once per handful). */
  cupHands() {
    if (this.cupping) return { ok: false, text: 'Still drinking' };
    const src = this.waterHere();
    if (!src) return { ok: false, text: 'No water within reach' };
    const [a, b] = HYDRATION.hands.swallows, n = a + Math.floor(this.rand() * (b - a + 1));
    this.cupping = { left: n, next: 0, src, n };
    const name = src === 'lake' ? 'lake' : src === 'stream' ? 'creek' : 'untreated';
    if (!this.illness && this.rand() < HYDRATION.illness.chance) this.catchIllness();
    this.log.push({ t: +this.time.toFixed(1), what: 'hands', src, swallows: n, unsafe: true });
    return { ok: true, src: 'hands', unsafe: true, swallows: n, text: `You cup your hands and drink ${name} water: ${n} swallows (untreated…)` };
  }

  catchIllness() {
    const I = HYDRATION.illness, s = 1 / this.minutesPerSecond;   // world seconds per game minute
    this.illness = { incubate: (I.delayMin + this.rand() * I.delaySpreadMin) * s, left: I.lastsMin * s, started: false, crampIn: I.crampFirstMin * s, cramps: 0 };
  }

  /** #407 0..1, rising and falling in slow waves while you're ill (the sway and the edge tint). */
  get sickWave() { return this.ill ? 0.5 - 0.5 * Math.cos((this.time * 2 * Math.PI) / HYDRATION.illness.wave) : 0; }

  drink() {
    // #417 a swallow comes out of whatever holds water: the bottle first, then the canteen, and the last few drops
    // (under a full 0.25 L swallow) still count, so Q never says "out of water" while you carry any.
    const b = this.bottles?.get() ?? 0, c = this.canteen.litres;
    if (b + c < 0.005) return { ok: false, text: OUT_OF_WATER };
    const fromB = Math.min(b, HYDRATION.sip), fromC = Math.min(c, HYDRATION.sip - fromB);
    if (fromB > 0) this.bottles.set(Math.max(0, +(b - fromB).toFixed(2)));
    if (fromC > 0) this.canteen.litres = Math.max(0, +(c - fromC).toFixed(2));
    const src = fromB >= 0.005 && fromC >= 0.005 ? 'bottle and canteen' : fromB >= 0.005 ? 'bottle' : 'canteen';
    const gain = (fromB + fromC) * HYDRATION.perLitre;
    this.absorbing.push({ left: gain, rate: gain / HYDRATION.absorbTime });
    const unsafe = fromC >= 0.005 && !this.canteen.safe;
    if (unsafe && !this.illness && this.rand() < HYDRATION.illness.chance) this.catchIllness();
    this.log.push({ t: +this.time.toFixed(1), what: 'drink', src, unsafe, litres: +(fromB + fromC).toFixed(2) });
    return { ok: true, src, unsafe, text: `Drank from the ${src}${unsafe ? ' (untreated water…)' : ''}. ${this.waterSummary()}` };
  }

  /**
   * #417 What you carry, every container: 'Canteen empty, 1.0 L left in bottle', '0.5 L in bottle, canteen 1.0 L (treated)',
   * 'Bottle empty, canteen 0.75 L (untreated)', 'Out of water'. Litres to the nearest 0.05 (1.0 L, 0.75 L).
   */
  waterSummary() {
    const L = (v) => { const n = Math.max(0.05, Math.round(v * 20)) / 20; return `${n.toFixed(Math.round(n * 20) % 2 ? 2 : 1)} L`; };
    const b = this.bottles?.get() ?? 0, c = this.canteen.litres, cs = this.canteenState;
    const hasB = b >= 0.005, hasC = cs !== 'none' && cs !== 'empty';
    if (!hasB && !hasC) return 'Out of water';
    const can = cs === 'treating' ? `canteen ${L(c)} (treating, ${Math.ceil(this.canteen.purifyLeft)} s)` : `canteen ${L(c)} (${cs})`;
    if (hasB && !hasC) return cs === 'none' ? `${L(b)} left in bottle` : `Canteen empty, ${L(b)} left in bottle`;
    if (!hasB) return `Bottle empty, ${can}`;
    return `${L(b)} in bottle, ${can}`;
  }

  /** Drink from a source you don't carry (a tap, a spring, #167): `litres` absorbed like a swallow. */
  drinkSource(name, litres = HYDRATION.sip) {
    if (!this.enabled) return { ok: false, gain: 0 };
    const gain = litres * HYDRATION.perLitre;
    this.absorbing.push({ left: gain, rate: gain / HYDRATION.absorbTime });
    this.log.push({ t: +this.time.toFixed(1), what: 'drink', src: name, unsafe: false });
    return { ok: true, gain };
  }

  refill(src = 'stream') {
    const c = this.canteen, name = src === 'lake' ? 'lake' : 'creek';
    c.litres = HYDRATION.canteenL;
    c.safe = false;
    if (this.tablets > 0) { this.tablets--; this.onTablet?.(); c.purifyLeft = HYDRATION.purifyTime; }
    else c.purifyLeft = 0;
    this.log.push({ t: +this.time.toFixed(1), what: 'refill', tablet: c.purifyLeft > 0 });
    return { ok: true, text: c.purifyLeft > 0 ? `Filled the canteen and dropped in a tablet: safe to drink in ${HYDRATION.purifyTime} s`
      : `Filled the canteen: untreated ${name} water. It could make you ill` };
  }

  update(dt) {
    this.time += dt;
    if (!this.enabled) return;
    const climbing = !this.player.sprinting && this.player.staminaDraining === 'uphill';
    const mul = (this.player.sprinting ? this.sprintMul : 1) * (climbing ? this.climbMul : 1) * (this.getWarm() ? HYDRATION.warmMul : 1)
      * (this.ill ? HYDRATION.illness.thirstMul : 1) * (this.getTired() ? HYDRATION.tiredThirstMul : 1);   // #407
    this.value -= HYDRATION.baseDrain * mul * this.drainMul * dt;
    // #395 cupped hands: a swallow every `gap` seconds, each absorbed within about a second
    const cup = this.cupping;
    if (cup && (cup.next -= dt) <= 0) {
      const g = HYDRATION.hands.litres * HYDRATION.perLitre;
      this.absorbing.push({ left: g, rate: g / 1 });
      cup.next = HYDRATION.hands.gap;
      if (--cup.left <= 0) this.cupping = null;
    }
    for (const a of this.absorbing) { const g = Math.min(a.left, a.rate * dt); a.left -= g; this.value += g; }
    this.absorbing = this.absorbing.filter((a) => a.left > 1e-6);
    this.value = Math.max(0, Math.min(100, this.value));
    const c = this.canteen;
    if (c.purifyLeft > 0 && (c.purifyLeft -= dt) <= 0) { c.purifyLeft = 0; c.safe = true; this.log.push({ t: +this.time.toFixed(1), what: 'purified' }); }
    // Illness from unsafe water: reported to S08 as an exposure condition (no separate damage).
    const ill = this.illness;
    if (ill) {
      if (ill.incubate > 0) ill.incubate -= dt;
      else {
        if (!ill.started) { ill.started = true; this.onIllness?.('start'); }   // #395 'Your stomach cramps…'
        this.health?.exposure('Unsafe water', HYDRATION.illness.rate, dt, true);
        if ((ill.crampIn -= dt) <= 0) {   // #407 a cramps stop
          const [a, b] = HYDRATION.illness.crampEveryMin;
          ill.crampIn = (a + this.rand() * (b - a)) / this.minutesPerSecond; ill.cramps++;
          this.onIllness?.('cramp');
        }
        if ((ill.left -= dt) <= 0) { this.health?.exposure('Unsafe water', 0, dt, false); this.illness = null; this.onIllness?.('end'); }
      }
    }
    // Critical sustained dehydration: also only through S08 (ordinary expeditions).
    this.criticalFor = this.value < HYDRATION.critical ? this.criticalFor + dt : 0;
    if (this.lethal) this.health?.exposure('Dehydration', HYDRATION.criticalDrain, dt, this.criticalFor > HYDRATION.criticalAfter);
  }

  get ill() { return !!this.illness && this.illness.incubate <= 0; }

  /** Warnings naming the cause (GDD 2.11). */
  warnings() {
    if (!this.enabled) return [];
    const w = [];
    const fix = this.drinkable >= 0.005 ? ' Drink (Q)' : ' Crouch at the stream and hold Q, or fill the canteen (E)';
    if (this.value <= 25) w.push({ id: 'thirst', level: 2, text: `Dehydrated: stamina recovers much slower.${fix}` });
    else if (this.value <= 50) w.push({ id: 'thirst', level: 1, text: `Thirsty: stamina recovers slower.${fix}` });
    if (this.ill) w.push({ id: 'illness', level: 2, text: `Upset stomach (untreated water): thirsty twice as fast, stamina capped at ${Math.round(HYDRATION.illness.staminaCap * 100)}%, cramps (${Math.ceil(this.illness.left * this.minutesPerSecond)} min)` });
    if (this.canteen.purifyLeft > 0) w.push({ id: 'purifying', level: 0, text: `Canteen purifying: safe in ${Math.ceil(this.canteen.purifyLeft)} s` });
    return w;
  }
}
