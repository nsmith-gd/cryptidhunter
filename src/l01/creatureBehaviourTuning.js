// The L01 creature's new behaviours (director decision, #198 to #203): it STALKS you, puts on SCARE
// EVENTS (kills a lamp, throws debris, crosses the tunnel, growls from a side passage) and makes
// signalled BLUFF CHARGES. A charge starts with a WARNING (it rears up). If you back off or put your
// light on it during the warning, it pulls up short. A swipe does capped damage: it never takes your
// health below the floor, so it can never kill you.
//
// One shared tuning table, read live (the gym's sliders write straight into it, #202).

export const CREATURE_BEHAVIOUR = {
  stalkDistance: 9,     // m: how far behind you it follows while stalking
  stalkTime: 14,        // s: how long a stalk lasts before it slips off
  scareInterval: 40,    // s: time between planned scare events
  chargeFear: 70,       // fear (0 to 100) at or above which it may bluff-charge
  warningLength: 1.6,   // s: the rear-up before a charge (your window to back off or light it)
  chargeSpeed: 7,       // m/s
  pullUpAt: 2.6,        // m: where a bluff pulls up short
  swipeReach: 1.4,      // m
  swipeDamage: 15,      // health per swipe, before the floor
  healthFloor: 25,      // a swipe never takes health below this
  swipeCooldown: 20,    // s between swipes (a charge in cooldown always pulls up short)
};

export const SCARE_EVENTS = ['lamp-out', 'debris', 'crossing', 'growl'];

/** Health after a swipe: never below the floor; never raised if you are already below it. */
export function swipeHealth(health, damage = CREATURE_BEHAVIOUR.swipeDamage, floor = CREATURE_BEHAVIOUR.healthFloor) {
  if (health <= floor) return health;
  return Math.max(floor, health - Math.max(0, damage));
}

/** Pick the next planned behaviour: a charge when fear is high and a swipe is ready, otherwise
 *  stalk and scare events in turn (a scare event picked from SCARE_EVENTS, never twice running). */
export function planNext({ fear = 0, cooldownLeft = 0, last = null, rand = Math.random, T = CREATURE_BEHAVIOUR } = {}) {
  if (fear >= T.chargeFear && cooldownLeft <= 0) return { kind: 'charge', variant: rand() < 0.5 ? 'pull-up' : 'swipe' };
  if (last !== 'stalk' && rand() < 0.4) return { kind: 'stalk' };
  const pool = SCARE_EVENTS.filter((e) => e !== last);
  return { kind: pool[Math.floor(rand() * pool.length) % pool.length] };
}
