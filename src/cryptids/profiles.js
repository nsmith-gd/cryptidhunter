import { BIGFOOT_TIERS } from './brains/bigfootBrain.js';
import { LADDER } from './dangerLadder.js';   // #434
import { GOUGER_HUNT } from './gougerHunt.js';   // #460

// Per-cryptid tuning. The shared CryptidAI reads everything from a profile, so each cryptid
// (Bigfoot, ...) is just a different data entry on the same brain. L0: movement + flee numbers
// and the placeholder capsule size/colour only.

export const DEFAULT_PROFILE = Object.freeze({
  id: 'unknown',
  name: 'Unknown Cryptid',
  // Placeholder body (metres).
  height: 2.0,
  radius: 0.4,
  color: 0x6b5a48,
  // Roam.
  roamRadius: 25,        // how far from home it wanders
  roamSpeed: 1.6,
  roamPause: [1, 4],     // seconds it lingers at each point (min, max)
  // Flee.
  fleeTriggerDistance: 10, // player inside this → bolt
  fleeSafeDistance: 20,    // keeps running until the player is this far away
  fleeSpeed: 6.5,
  fleeStep: 14,            // how far ahead each flee destination is picked
  acceleration: 10,
  turnRate: 7,             // radians / second
  lureRange: 45,           // smells bait this far away (metres)
  catchHits: 1,            // touches before you're caught (Danger & Hunt Failure)
  stillness: null,        // #442 { enabled, holdSec, threatDrain, lockDrain }: crouched and still this long and it loses you
  postHitCooldownSec: 0,   // #442 after its attack connects, this many s before it can attack again (ladder species)
  // #345 Personal space (metres): step inside it and the cryptid stops, turns side-on and makes its display
  // (behavior.displayTime seconds: a huff and a stamp for the Gouger), then flees. 0 = none. Shared: any species can set it.
  personalSpace: 0,
  // Does it frighten you (Fear meter)? Only cryptids that can hurt or catch you do; shy,
  // harmless ones don't raise fear however close they get.
  threatening: false,
  // Clue data for the clues system (not dropped at L0). null = leaves none.
  clues: null,
  // Behaviour state machine (L1, used with senses). See cryptidAI.js.
  behavior: Object.freeze({
    onDetect: 'flee',        // what it does once it has detected you: 'flee' | 'aggress'
    investigateHear: 0.06,   // a noise at least this loud (hear level) sends it to check it out
    investigateSpeed: 1.3,   // x roamSpeed
    lookAround: 4,           // seconds it searches at the spot before going back to roaming
    observeAt: 0.3,          // awareness at which it stops and stares at what it glimpsed
    observeTime: 4,          // seconds it will stare before losing interest
    aggressSpeed: 5.0,       // m/s when it comes for you
    aggressTime: 8,          // seconds it keeps coming before giving up
    aggressGiveUp: 25,       // ...or once you're this far away
    afterAggress: 'roam',    // then: 'roam' | 'flee'
    // A cryptid that normally flees can still turn on you:
    turnWithin: 0,           // ...if it only notices you this close (metres, cornered / surprised); 0 = never
    turnAfterFlees: 0,       // ...or once you've chased it off this many times this hunt; 0 = never
    displayTime: 1.4,        // #345 seconds of side-on display inside personalSpace before it flees
  }),
});

export function makeProfile(overrides = {}) {
  const behavior = Object.freeze({ ...DEFAULT_PROFILE.behavior, ...(overrides.behavior ?? {}) });
  return Object.freeze({ ...DEFAULT_PROFILE, ...overrides, behavior });
}

// Bigfoot: the starter cryptid of Pine Hollow forest. Tall, shy (notices you from further away
// than most) and very fast once it bolts; leaves big footprints and makes wood knocks.
export const BIGFOOT = makeProfile({
  id: 'bigfoot',
  name: 'Bigfoot',
  homeLevel: 1,            // the first hunt: forgiving, it warns before it gets dangerous
  brain: 'bigfoot',        // bespoke behaviour tree (brains/bigfootBrain.js)
  tiers: BIGFOOT_TIERS,    // per-escalation-level tuning its brain reads (and the shared calm rate)
  height: 4.0,             // towering: ~4 m to the top of its crest, shoulders ~1.6 m across
  radius: 0.65,
  color: 0x4a3626,
  roamRadius: 30,
  roamSpeed: 1.8,
  roamPause: [2, 6],
  fleeTriggerDistance: 15, // shy: bolts well before you get close (used only without senses)
  catchHits: 1,            // huge: one grab and the hunt is over
  threatening: true,       // it can turn and charge
  senses: Object.freeze({ hearing: 1.4, sightRange: 32, viewAngle: 65 }), // keen ears and eyes (see perception.js)
  // Shy but curious: checks out noises, stops and stares when it glimpses you (the classic
  // sighting, and your photo chance), then bolts once it's sure.
  // It's not harmless: surprise it up close, or keep hounding it, and it turns and charges.
  behavior: { onDetect: 'flee', observeAt: 0.3, observeTime: 3.5, lookAround: 5,
    turnWithin: 4, turnAfterFlees: 3, aggressSpeed: 5.6, aggressTime: 5, aggressGiveUp: 20, afterAggress: 'flee' },
  fleeSafeDistance: 30,
  fleeSpeed: 8.5,          // faster than the player's sprint (6 m/s): you can't run it down
  fleeStep: 18,
  acceleration: 14,
  turnRate: 6,
  clues: Object.freeze({
    footprint: Object.freeze({ length: 0.7, width: 0.31, stride: 2.3 }), // metres; human boot ~0.3
    hair: Object.freeze({ every: [8, 16], color: 0x5a3a22 }),           // metres walked between tufts
    scratch: Object.freeze({ every: [12, 22], reach: 2.5, height: [2.2, 2.95], length: 0.8 }), // high on the trunk: well above a person's reach
    branch: Object.freeze({ every: [16, 30], reach: 2.2, height: [2.3, 2.9], length: 0.8 }),  // limbs snapped at its shoulder height
    scat: Object.freeze({ every: [55, 90], size: 1.6 }),                                       // big droppings, now and then
    woodKnock: Object.freeze({ intervalSeconds: [20, 60] }),
  }),
});

// Greybox stand-in for an aggressive cryptid on the shared brain (only spawned with ?sandbox):
// same senses, but once it detects you it comes for you instead of running.
export const PROWLER = makeProfile({
  id: 'prowler',
  name: 'Prowler (test)',
  height: 1.3,
  radius: 0.4,
  color: 0x6a2f2f,
  roamRadius: 15,
  roamSpeed: 1.4,
  catchHits: 2,
  threatening: true,
  senses: Object.freeze({ hearing: 1.0, sightRange: 22, viewAngle: 55 }),
  behavior: { onDetect: 'aggress', aggressSpeed: 4.6, aggressTime: 7, aggressGiveUp: 22, afterAggress: 'roam', observeTime: 2 },
});

// SIDEHILL GOUGER (GDD 5.4, level 02): a data-only species on the shared framework (#86). No code
// of its own: the utility brain, the quadruped body family and the clue trail all read this entry.
// A grazer with legs shorter on one side for hillsides; keeps walking the same way along the slope,
// has acute hearing, and bolts when startled. No predator threat: it never turns on you.
export const GOUGER = makeProfile({
  id: 'gouger',
  name: 'Sidehill Gouger',
  homeLevel: 1,
  brain: 'utility',
  model: 'gouger',
  height: 1.1, radius: 0.45, length: 1.5,
  legs: { left: 0.5, right: 0.62 },        // uphill legs shorter: it leans into the slope (a milder lean on flat ground)
  color: 0x6f6350,
  roamRadius: 70, roamSpeed: 1.2, roamPause: [3, 8],   // its contour loop is its range
  roamStyle: 'contour',                    // grazes along one height round the hill, one way (#130)
  contourLeg: 8, contourLegsPerPause: 4,   // #344 in 8 m legs that hug the level line; a grazing stop every ~4 legs
  fleeStyle: 'contour',                    // bolts along the slope: easy going for it, hard for you
  gamePaths: true,                         // #352 where the map has game paths it grazes round them one way and flees along them
  // Stalks you while you're not looking (#130): from `far` metres, closing to `near` as dusk falls
  // and as you go deeper; frozen while watched; bolts if you come within `startle` or stare too long.
  // #345 holdStareCrouched: watched by a crouching player (low, behind cover) it holds its freeze far longer, and the
  // standing `startle` distance gives way to personalSpace.
  stalk: Object.freeze({ range: 110, far: 42, near: 15, startle: 11, holdStare: 4, holdStareCrouched: 30, minDepth: 0.3 }),
  // #421 Mostly nocturnal: until the light starts to fail (night 0..1 from the level's clock) it lies up within dayRange
  // of its bed (the den, or the meadow edge), creeping about slowly, and leaves few signs (daySignRate); the signs from
  // its walk in (last night's) read oldHead seconds older. Once night >= wakes it grazes the contours and shadows you.
  nocturnal: Object.freeze({ wakes: 0.15, dayRange: 16, daySpeed: 0.6, daySignRate: 0.3, oldHead: 5400 }),
  // #422 Rushed: sprint at it inside `within` m and it stops fleeing, rears up on its long downhill legs (rearTime s),
  // then bluff-charges at `speed` m/s to `stopAt` m from you (or for `maxRush` s) and peels off downslope. It never
  // touches you. Not again for `cooldown` s.
  bluff: Object.freeze({ within: 8, closing: 2, rearTime: 0.8, speed: 9, stopAt: 2, maxRush: 1.4, cooldown: 25 }),
  personalSpace: 5,                        // #345 inside 5 m: side-on, huff, stamp (#434 now the ladder's display stage)
  fleeSafeDistance: 28, fleeSpeed: 6.8, fleeStep: 16, acceleration: 9, turnRate: 5,
  catchHits: 99, threatening: false,       // no contact damage: #434 its one hit comes from the ladder's attack
  // #345 Acute hearing: walking carries ~20 m to it, sprinting ~50 m; crouch-walking only reaches 25% of the walking
  // range (crouchHearing 0.75 on top of the quieter crouch gait). Crouched you're a low shape it barely sees (crouchFactor).
  senses: Object.freeze({ hearing: 3.0, crouchHearing: 0.75, gain: 9, sightRange: 20, viewAngle: 70, crouchFactor: 0.3 }),   // gain: a quick listener
  traits: Object.freeze({ fear: 0.85, curiosity: 0.35, aggression: 0, territoriality: 0, alertness: 0.8, habituation: 0.3 }),
  // #434 the danger ladder (dangerLadder.js LADDER): alert, display, attack replace the #422 bluff and the old huff-and-run.
  ladder: LADDER,
  // #442 Stillness hides you: crouched, not moving and quiet for holdSec s and it loses its lock on you (awareness drains
  // lockDrain per s), the danger meter drains threatDrain per s and it walks past or turns away instead of charging.
  // Moving or making a noise breaks it.
  stillness: Object.freeze({ enabled: true, holdSec: 2, threatDrain: 0.6, lockDrain: 1.5 }),
  // #460 Territorial: inside ~12 m (or photographed, or pushed to its display) it threat-displays, then hunts you to the car.
  hunt: GOUGER_HUNT,
  postHitCooldownSec: 90,                  // #442 one hit, then it backs off: no second attack for 90 s (the ladder tops out at the display)
  actions: Object.freeze(['roam', 'feed', 'investigate', 'observe', 'stalk', 'alert', 'display', 'attack', 'flee', 'return']),
  // #356 Bait in reach beats shadowing you (feed scores over stalk) unless it has already made you out; it smells it 70 m off.
  behavior: { onDetect: 'flee', observeAt: 0.25, observeTime: 2.5, lookAround: 3, investigateSpeed: 0.9, baitPull: 0.4 },
  lureRange: 70,
  // #343 Its sign is the level's main thread, so it is tutorial-sized and steady: a lopsided pair of cloven prints every
  // stride (the uphill one 40% shorter), a tuft of pale hair every ~15 m, droppings every ~30 m and flattened grass
  // wherever it stood to graze. It all lasts 20 minutes (life, s) before it has faded away.
  clues: Object.freeze({
    // #347 Harder to read: prints are dim dents in the litter (visibility 0..1) and only take on soft ground, so the trail
    // breaks on rock (onRock: the gym's 'Prints on rock'); each rock stretch gets one scuff or snagged tuft (rockSign:
    // after `after` m on rock, then every `every` m). Tufts every ~30 m, droppings every ~60 m.
    // #378 Half the signs, more searching between them: the prints come as a patch of 3 pairs (one sign) every 10-14 m of
    // soft ground at rate 1, and signRate 0.5 doubles every gap (patches, tufts, droppings, rock signs): about one sign
    // every 15-25 m of its route. The lead signs on the hiking trail are laid by the level and don't thin out.
    footprint: Object.freeze({ length: 0.2, width: 0.13, stride: 1.0, uneven: 0.6, pair: true, visibility: 0.5, soilOnly: true, onRock: false, patch: Object.freeze({ pairs: 3, every: [10, 14] }) }),
    hair: Object.freeze({ every: [26, 34], color: 0xcbb68c, size: 1.8 }),
    scat: Object.freeze({ every: [55, 65], size: 1.15 }),
    rockSign: Object.freeze({ after: 2.5, every: 24 }),
    graze: Object.freeze({ still: 2.5, gap: 5, radius: 0.7 }),
    signRate: 0.5,
    life: 1200,
  }),
});

// CHUPACABRA (#93): the species entry for the framework registry. Its stalk-and-pounce behaviour
// is its own (chupacabra.js); the body comes from the registered 'chupacabra' model.
export const CHUPACABRA = makeProfile({
  id: 'chupacabra',
  name: 'Chupacabra',
  homeLevel: 3,
  model: 'chupacabra',
  height: 0.6, radius: 0.3, length: 1.1,
  color: 0x454b38,
  catchHits: 3,
  threatening: true,
  senses: Object.freeze({ hearing: 1.2, sightRange: 35, viewAngle: 70 }),
});

export const PROFILES = Object.freeze({ default: DEFAULT_PROFILE, bigfoot: BIGFOOT, prowler: PROWLER, gouger: GOUGER, chupacabra: CHUPACABRA });
