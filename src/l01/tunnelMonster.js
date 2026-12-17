import * as THREE from 'three';
import { CryptidAI } from '../cryptids/cryptidAI.js';
import { makeProfile } from '../cryptids/profiles.js';
import { registerBrain, registerModel } from '../cryptids/species.js';
import { buildCandidate, CANDIDATES } from './creatureCandidates.js';
import { NavGrid } from '../nav/navGrid.js';
import { sel, seq, when, act, Brain, OK, RUN, FAIL } from '../cryptids/brains/bt.js';
import { furTexture } from '../art/pixelTex.js';
import { cellToWorld, PLACES } from './tunnelLayout.js';
import { DrainGrates, GRATE, grateTimes } from './drainGrates.js';
import { SPOOK, spookStep, carefulTarget, lingerRate, CAREFUL } from './creatureSpook.js';
import { RETREAT, retreatLayer } from './tunnelMonsterRetreat.js';

// The Cabbagetown Tunnel Monster (task #123; GDD 1.5 L01, 5.1, 5.4, 12.2), on the shared cryptid
// framework: CryptidAI + Perception (it really sees your light and hears your steps) + a behaviour
// tree + a NavGrid over the tunnels. Lore: it shelters in side chambers, avoids light and nearby
// noise, is briefly curious. Observe, vocalize, retreat: it never attacks and never chases.
//
//   den       resting in a side chamber, out of sight. After a while it slips out again.
//   creep     moving through the tunnels to a VANTAGE point somewhere ahead of you: a junction
//             mouth or chamber edge with a sightline down a tunnel and some light on it (the grate's
//             streetlight, an old work lamp), where a good photo is possible.
//   linger    at the vantage: a hunched shape at the edge of the light, eyes catching your torch,
//             head turned to you. The photo opportunity. The more careful you are (still or slow,
//             crouched or quiet, light off or kept off it) the longer it stays, and if you're very
//             still it edges a step closer (the stalking rules of #115, scaled down: it is curious,
//             not a hunter). Time up, it slips quietly back to a den: no harm done.
//   startled  your torch held on it past a brief flinch, a loud noise nearby, rushing it, or coming
//             within a few metres: a chitter and it scuttles to the nearest den. Each scare makes it
//             wait longer before coming out; after a few it stays hidden for the rest of the attempt.
//             The level never ends because of it: escaping is still the goal.
// The flinch is deliberate: your beam on it gives you about a second before it bolts. A careful
// player approaches in the dark and photographs it in the lamp or streetlight (or uses the flinch).
//
// Authored beats (#163, GDD 11.2 reveal and "the right photo", the L01 exception to "no guaranteed
// sighting"): the first time you step into the pump room it is ALWAYS there: a hunched silhouette
// against the rusted wheel, lit from behind, head turning to you; then it is gone into the dark.
// After that it shows itself at least twice more this attempt (GUARANTEE.windows), one of them at
// the streetlight grate where the ambient light lets you frame it without your torch. Scaring it
// can only make it hide for good once those windows are delivered. Which vantages and when are
// seeded per attempt; each showing is its own sighting event (one entitlement per event ID); the
// photo grade is never guaranteed.

export const TUNNEL_MONSTER = {
  // Dens: side chambers and dead ends, out of sight of the main tunnels (cells).
  dens: [{ x: 44, y: 15 }, { x: 50, y: 5 }, { x: 20, y: 28 }, { x: 62, y: 20 }, { x: 34, y: 32 }, { x: 8, y: 5 }],
  // Vantage points (cells): where it shows itself, the cell it watches down, and whether a work lamp
  // was added there (the grate already has its streetlight; the alcove passage its steam glow).
  vantages: [
    { key: 'grate', at: { x: 58, y: 20 }, light: 'streetlight', den: { x: 62, y: 20 } },   // in the streetlight's pool, under the grate
    { key: 'east-gallery', at: { x: 47, y: 10 }, light: 'work lamp', den: { x: 50, y: 5 } },
    { key: 'pump-passage', at: { x: 18, y: 24 }, light: 'work lamp', den: { x: 20, y: 28 } },
    { key: 'lower-junction', at: { x: 40, y: 23 }, light: 'dark', den: { x: 44, y: 15 } },
    { key: 'alcove-passage', at: { x: 31, y: 24 }, light: 'steam glow', den: { x: 34, y: 32 } },
  ],
  rest: [6, 12],          // s in a den before coming out (first time)
  restPerScare: 14,       // extra rest per scare so far
  maxScares: 3,           // scared off this many times: it stays hidden for the rest of the attempt
  showRange: [10, 56],    // m: picks a vantage this far from you, ahead of you if it can
  linger: 5,              // s at a vantage if you're careless (#293: was 7; moving upright, torch on, lighting it)
  //   (#293) while you're careful (torch off or low, still or crouched) its clock runs at CAREFUL.carefulRate:
  //   that 5 s becomes ~40 s. See creatureSpook.js carefulTarget / lingerRate.
  maxLinger: 45,          // s: it never stays longer than this at one vantage (#293: was 60)
  edgeAt: 0.75,           // #293 careful at least this much: it edges toward you (to `closest`) and does its idle things
  lightReach: 4,          // m: from a lit vantage it edges no further than this out of its light (the edge of the light)
  idleEvery: [3, 5.5],    // s between its idle actions while you're careful
  idles: ['sniff', 'look', 'claws', 'ears'],   // sniffs the air, turns its head away and back, flexes its claws, ears up
  flinch: 1.1,            // s your beam can rest on it before it bolts (the photo window)
  boltInside: 6.5,        // m: closer than this and it bolts whatever you do (so it's gone before you're within 6 m)
  loud: 0.45,             // hearing level that startles it
  rush: 2.4,              // m/s toward it that startles it
  edgeCloser: 0.35,       // m/s it edges toward you while you're perfectly still and dark
  closest: 8.5,           // m: it never edges closer than this (#293: the 8-10 m look)
  fogHide: 22,            // m (#227): it only drops out of sight past this (the fog), round a corner or down a drain
  // #294 No pop-ins. It comes out where you can't see it (round a corner, a chamber mouth, past the fog) and
  // creeps, low and slow, into your sight; if every way out of its den is in your sight, it climbs up out of
  // a side drain instead (riseTime). It leaves the same way: it backs off facing you, then slips away.
  creepSpeed: 1.1, comeOutMax: 45,        // m/s coming out to a vantage (low and slow)
  riseTime: 1.4,          // s climbing up out of a drain grate (#297's squeeze, reversed)
  backAway: 2.5,          // m it backs off from you, still facing you, before it turns to go (when it had its look)
  backAwayStartled: 1.2,  // m when something sent it off (quicker)
  emergeFrom: 12,         // m: it never comes out of a den closer to you than this
  // #189 The one learnable rule. It STARES: while it's out within stareRange and you are not looking
  // at it (or your beam is on it), it watches you: fear climbs at stareFear per second on top of the
  // light rule, and you hear it breathing and chittering from its side. Look at it and that stops.
  // The LURE: stand still in a light pool with the torch off for lureStill seconds and, if it's out
  // (or next time it comes out), it creeps to the edge of that light facing you and holds there for
  // as long as you stay still and dark: lit by the lamp, the good photo. Beam it or move fast and the
  // flinch-and-bolt applies; move at all and it goes back to its ordinary linger.
  stareRange: 20,         // m
  stareFear: 7,           // fear per second while it watches you
  viewAngle: 38,          // degrees off the middle of your view that still counts as looking at it
  lureStill: 3,           // s standing still in the light, torch off, before it comes
  stillSpeed: 0.3,        // m/s: slower than this counts as standing still (looking around is fine)
  lureReach: 5,           // m beyond the light pool's edge it may hold (the edge of the light)
  lureDist: 5.5,          // m from you it holds when lured (closer than its usual bolt distance: you're still and dark)...
  lureBolt: 4,            // m: ...and while lured it only bolts for closeness inside this
  lureTravel: 45,         // m: it only comes if it can get there this quickly (else it shows itself elsewhere)
  lureFromDen: 130,       // m (#300): ...but out of a den, unseen, it comes further (a breaker's bulb far from any den)
  unseenSpeed: 3.2,       // m/s (#300) on its way to your light while you can't see it (it slows to creep once in sight)
  // Director (cycle 2): threatening, not deadly. Very close, it frightens you even while you look at it...
  closeRange: 6,          // m
  closeFear: 3,           // fear per second while it's out this close and in sight (modest)
  // ...and crowd or rush it at close range (once you have your first photo) and it LUNGES: a short
  // dash and a swipe at you, then it bolts. A fear spike and a small hit, never lethal (main.js caps it).
  lungeRange: 7,          // m: rushing it or coming too close inside this sets it off (covers its usual bolt distance)
  lungeTime: 0.6,         // s of the dash (it connects if you keep coming)
  lungeSpeed: 7,          // m/s
  lungeReach: 2.2,        // m: the swipe connects if it gets this close
  lungeCooldown: 45,      // s between lunges
  // #198 Stalking. After the reveal, while you're in the dark (torch off, or out of every light pool)
  // and it isn't out at a vantage, it sometimes follows you along the way you came, 12-20 m behind.
  // You hear soft footsteps (only while it moves, so they stop when you stop) and breathing on its
  // side. Turn round with the beam on it and you catch it ducking away into the dark: that's a glimpse,
  // never a scare. The chance and length go up with depth (how far you are from the entrance) and with
  // how long you've been in the dark: dread rises the deeper you go (GDD).
  stalk: {
    follow: [12, 20],     // m behind you along your route (and never nearer than TUNNEL_MONSTER.closest)
    chance: 0.06,         // per check (every 1.5 s while it's resting in a den), at the entrance, just gone dark...
    depthChance: 0.14,    // ...plus this much at the deepest point of the tunnels...
    darkChance: 0.12,     // ...plus this much after darkFull seconds in the dark
    darkFull: 60,         // s in the dark for the full dark bonus
    darkMin: 4,           // s in the dark before it will start
    length: [15, 30],     // s it stalks, at the entrance...
    depthLength: 25,      // ...plus up to this much deeper in, and...
    darkLength: 15,       // ...this much more the longer you've been in the dark
    cooldown: 25,         // s after a stalk (or a glimpse) before the next can start
    depthFull: 90,        // m from the entrance that counts as deepest
    speed: 1.9,           // m/s it keeps up at (you walk at ~1.4-2 in the tunnels)
    glimpse: 0.8,         // s it stays in sight while ducking away before it's gone
    // tunnel.html?play&threat=fast: a stalk (and #199's scare events) about every 20 s
    fast: { cooldown: 20, chance: 1, darkMin: 1, length: [14, 18] },
    // Once you have your shot (director: Level 2's stalking after the photo, but very light here): it follows you out
    // more often and for longer, and always well back: down the hall behind you, never close. Eyes at the far end of
    // your torch, footsteps that stop when you stop. Beam it and it ducks away, then it's back a little later.
    afterPhoto: { follow: [18, 28], chance: 0.3, darkMin: 2, cooldown: 15, length: [20, 35], depthLength: 10, darkLength: 10 },
  },
};

// #163: the guaranteed beats.
/**
 * #333 The drain-grate pop-out. After the reveal, walk near a drain grate it hasn't used yet and it bursts up
 * out of it (lid clank, hiss) and ducks back down. It never comes back up that grate (director): 5-10 s later it
 * rises out of a different grate in your sight a few metres on (VENT.popApart..popReach), if there is one, and
 * holds half-out, still, for about 4 s in the glow from the drain (a photograph you can take); otherwise it has
 * gone on through the drains to a den well away (VENT), and its next showing is somewhere else.
 * At least twice per run, each on a different grate. Your torch on it during the hold is the light-hold
 * rule (it climbs out and rears at you), never the end of your windows.
 */
export const GRATE_POP = {
  near: [2.5, 7.5],   // m from a grate (with a clear line to it) that sets it off
  gap: 25,            // s at least between pop-outs
  max: 3,             // pop-outs per run (the check wants at least 2)
  burst: 0.3,         // s bursting up, lid flung open
  up: 0.8,            // s up, facing you
  duck: 0.35,         // s back down, lid slams
  wait: [5, 10],      // s hidden before it comes back up
  rise: 1.0,          // s easing up to half-out
  hold: 4,            // s holding half-out, still
  down: 0.5,          // s back down after the hold
  burstOut: 0.82,     // how much of it is out of the hole at the burst (of its height)
  holdOut: 0.6,       // ...and during the hold
  avoid: 2.5,         // m: standing this close to the grate, it comes back up from the nearest other one
  glow: 2.4,          // the drain glow's strength during a pop (a warm work light down in the drain)
};

/** Down a drain, it goes somewhere else (director): never straight back up the grate it went down. */
export const VENT = {
  reuse: 90,        // s before it may come up a grate it went down (or came up) again
  apart: 12,        // m: ...nor one this close to that grate in that time
  denFrom: 20,      // m: the den the drain leads to is at least this far from the grate
  rest: 8,          // s at least in that den before it shows again
  popApart: 6,      // m: the pop-out's second rise is from a different grate at least this far from the first
  popReach: 22,     // m from you at most (so you can see it)
};

export const GUARANTEE = {
  revealRadius: 10,       // m: entering the pump room this close triggers the reveal (once per attempt)...
  revealFrom: 7,          // m: ...while you're still at least this far from the wheel (it never appears in your face)
  revealTime: 6,          // s it holds still against the wheel before it's gone (#188: was 2.6, long enough to raise the camera)
  revealFlinch: 0.6,      // s: your torch on it during the reveal: eyes flare, it flinches this long, then bolts to its den (#286)
  revealBolt: 6,          // m: come this close and it's gone at once (it never gets nearer you than this)
  windows: 2,             // later showings guaranteed after the reveal...
  grate: true,            // ...one of them at the streetlight grate
  restCap: 14,            // s: until the guarantee is met, no rest (scare, slip-away, bluff) is longer than this
  windowRange: [10, 25],  // m: a guaranteed window is close enough to photograph (and to scare) (#288: was 40)
  // #295 Felt presence: between the reveal and the first window, once you've been this long in the dark
  // (out of every lamp pool) it follows you, every run: footsteps behind, breathing on one side, eyes at the
  // far end of your torch, ducking away if you beam it. Until then (in the dark) the first window waits.
  firstStalkDark: 15,     // s in the dark
  firstStalkWithin: 90,   // s after the reveal: past this the window no longer waits for it
  stalkFelt: 8,           // s: a stalk this long (or one you glimpse) meets the guarantee; a shorter one is tried again
  stalkLightHold: 6,      // s in lamp light before a stalk breaks off (passing through a pool doesn't end it)
  // #288 Each guaranteed window is due this long after the reveal (or the last window): if no vantage is in
  // range and in your line of sight by then, it comes out on a spot of floor in sight of you instead.
  deadline: 150,          // s
  deadlineLead: 20,       // s before the deadline it stops waiting for a vantage and takes a floor spot
  grateLight: 140,        // the streetlight's strength at the grate (beatLights.js; light on it there ~1.0, torch off)
  plan: ['east-gallery', 'lower-junction', 'alcove-passage'],   // the seeded pick for the non-grate window
  patience: [8, 30],      // s it holds out for the planned spot before showing somewhere else in range
};

// #188 / #293: before your first photo with the creature in it (TunnelMonster.photographed), what stays
// is the guarantee, not an easy shot: its first window after the reveal comes sooner and nearer, and the
// windows keep coming however you lose them. Everything else is the TUNNEL_MONSTER rule from the start:
// your beam makes it flinch and go after about a second, rushing it, noise or coming close send it off.
// (#188's longer flinch, closer bolt and backing-off-instead-of-bolting are gone: the free pass.)
// The reward is for care (TUNNEL_MONSTER.linger/careful*): torch off and still or crouched, it stays.
export const FIRST_PHOTO = {
  rest: [4, 6],           // s after the reveal before the first window
  windowRange: [10, 25],  // m: the first window is this close to you...
  widenAfter: 10,         // s: ...unless nothing has been in that range this long, then GUARANTEE.windowRange
};

// #200 The bluff charge: a signalled, capped attack you learn to avoid. Two triggers: you CORNER it
// (within cornerDist while its way to a den runs through you, or you walk into the den it's resting
// in), or you stay in the DARK a long time with high FEAR. It WARNS first: rears up, hisses, eyes flare
// (warn s; warnFirst before your first photo). Back away or put your beam on it and it breaks off and
// bolts: that's the lesson. Ignore it and it CHARGES: a rush that usually pulls up short (a big fear
// spike); sometimes, more often the more warnings you've ignored, it SWIPES: health -swipeDamage (never
// below healthFloor from the creature), your torch knocked off for torchOff s, one food item dropped at
// your feet. Then it flees to a den and rests. At most one swipe per swipeEvery s, no charge in the
// first afterReveal s after the reveal; it never kills and never chases past the charge.
export const BLUFF = {
  cornerDist: 5,          // m
  denDist: 4,             // m: this close to the den it's resting in counts as walking into it
  routeClear: 2,          // m: its way home passing closer to you than this is "through you"
  darkFear: 70,           // fear above this...
  darkTime: 45,           // s ...unlit, this long in a row: it comes out at you
  darkFrom: [7, 10],      // m: where it comes out to warn you, in sight of you
  warn: 2,                // s of warning (#331: about 2 s of rear-up and hiss before the charge)
  warnFirst: 2,           // s of warning before your first photo
  // #331 The light-hold rule (director): keep your beam on it for holdTime s anywhere within holdDist and it stops
  // whatever it was doing (fleeing included), turns to face you and rears up; then it charges. Not during the
  // reveal (the first beam in the pump room is still a flinch-and-go), and not again within holdCooldown s of
  // the last rear-up ending.
  holdTime: 2.5,          // s of beam held on it
  holdDist: 15,           // m
  holdCooldown: 6,        // s
  // #331 A charge that connects: fear +chargeFear; if your fear was already above faintAbove, you faint on the spot.
  chargeFear: 50,
  faintAbove: 60,
  connectReach: 1.6,      // m beyond pullUp: further than this when the charge ends and it missed you
  // #323 Standing your ground escalates. While it rears up and you hold your ground, fear climbs warnFear per
  // second (warnBeamMul times that with your beam on it), but never past warnFearCap from the warning alone. If
  // you're still there when it charges, it connects: fear jumps to connectFear, and if you were already past
  // faintEdge when it reared up it goes all the way to 100 (the fear faint). Back off, or torch off and into a lamp, and it breaks
  // off; your fear eases by brokenRelief.
  warnFear: 4,            // at least this per second; normally the climb is paced to reach warnFearCap as it charges
  warnBeamMul: 1.5,
  warnFearCap: 92,
  connectFear: 96,        // the hit: on the brink of the fear faint...
  faintEdge: 85,          // ...or over it (100) if you were already this afraid when it reared up
  hitHold: 2.5,           // s the hit holds you on the brink before fear moves again
  brokenRelief: 10,
  backAway: 1.5,          // m further from it than when the warning began counts as backing away
  chargeSpeed: 8,         // m/s
  pullUp: 1.8,            // m short of you where a charge stops
  chargeMax: 2.5,         // s: the charge ends by then whatever
  swipeBase: 0.2,         // chance of a swipe on the first ignored warning...
  swipePerIgnore: 0.25,   // ...plus this per warning ignored before (capped at swipeMax)
  swipeMax: 0.85,
  swipeDamage: 12,
  healthFloor: 50,
  torchOff: 3,            // s
  swipeEvery: 180,        // s: at most one swipe this often
  afterReveal: 30,        // s after the reveal before any charge
  // #299 counted from the reveal, not from the start of the run (#295's 180 s into the run meant a normal run
  // almost never saw one): no charge in the first noChargeBefore s after the reveal (the larger of the two wins).
  noChargeBefore: 30,
  // #299 The light rule bites back. After the reveal, your beam held on it closer than beamWarnDist, past its
  // flinch, sets off the warning (not a quiet bolt). Torch off or back away during it and it slinks off; keep the
  // beam on it and it charges. Cornering it always gives the warning (it never drops out of sight while cornered).
  beamWarnDist: 10,       // m (#331: superseded by holdTime/holdDist; kept for older tools)
  fearSpike: 35,          // fear added by a charge (a swipe adds the same)
  rest: 20,               // s it rests after a charge
  // Level 2's charge, in the tunnels (director: the distance equation: the closer you get the better the photo, and
  // the more danger you're in). Once charges are open, coming within crowdDist of it while it's out sets off the
  // rear-up (the tell) instead of a quiet bolt. Its line is fixed on where you stood when it reared up: step out of
  // that line (a side passage, the far wall) and it thunders past; back off or kill your light and it breaks off as
  // before. Stand there and it runs you down: knocked off your feet and thrown back (knockdown.js), the hit to health
  // (never below CREATURE_BEHAVIOUR.healthFloor), your torch knocked out, and the fear jump (or the faint, above
  // faintAbove). Then it's away to a den, and no second charge for `grace` s.
  crowdDist: 6,           // m
  chargeOverrun: 4,       // m past where you stood before it gives up the run
  chargeMaxDist: 22,      // m of run at most
  hitWithin: 1.3,         // m: closer than this on its run and it hits you
  hitDamage: 20,          // health, floored
  grace: 25,              // s after a hit with no charge (it never hits twice back to back)
};
// ?threat=fast (director test): shorter waits, and walking straight at it counts as cornering it.
export const BLUFF_FAST = { ...BLUFF, darkTime: 8, afterReveal: 5, swipeEvery: 20, rest: 6, swipeBase: 1, swipeMax: 1, fastCorner: true, noChargeBefore: 5, grace: 8 };

export const TUNNEL_PROFILE = makeProfile({
  id: 'tunnelMonster',
  name: 'Tunnel creature',
  brain: 'tunnelMonster',
  model: 'tunnelMonster',
  height: 1.25, radius: 0.5,
  color: 0x3a312b,
  roamRadius: 10, roamSpeed: 1.6, roamPause: [2, 4],
  fleeSafeDistance: 30, fleeSpeed: 5.5, fleeStep: 12, acceleration: 8, turnRate: 6,
  catchHits: 99, threatening: false,
  senses: Object.freeze({ hearing: 1.6, sightRange: 30, viewAngle: 80 }),
  behavior: { onDetect: 'flee', observeAt: 0.2, observeTime: 3, lookAround: 2 },
});

/** The hunched, furry body (the L01 proxy's look, kept): userData.body for the state tint. */
export function buildTunnelMonsterModel() {
  const g = new THREE.Group(); g.name = 'cryptid-tunnelMonster';
  const fur = new THREE.MeshStandardMaterial({ map: furTexture(1), color: 0x3a312b, roughness: 1, flatShading: true });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), fur);
  body.scale.set(0.9, 1.15, 1.2); body.position.y = 0.72; body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 5), fur);
  head.position.set(0, 1.12, -0.42); head.name = 'head';
  const eye = new THREE.MeshBasicMaterial({ color: 0xffd27a });
  for (const s of [-0.1, 0.1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 4), eye); e.position.set(s * 1.2, 0.05, -0.24); head.add(e); }
  g.add(body, head);
  const arms = [], eyes = head.children.slice();
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.8, 5), fur);
    arm.position.set(s * 0.42, 0.42, -0.3); arm.rotation.x = 0.4; g.add(arm); arms.push(arm);
  }
  g.userData.body = body;
  g.userData.head = head;
  // A little life: head tilt while it watches, a scuttle bob when it runs. #201 body language for the
  // bluff charge and the stalk: warn = reared tall, head low, arms spread, eyes swollen bright;
  // charge = low and fast; swipe = one arm sweeping across; duck = dropped low and turned away.
  const eyeMat = eyes[0]?.material;
  g.userData.animate = (dt, speed, state) => {
    const u = g.userData;
    u.t = (u.t ?? 0) + dt;
    if (state !== u.last) { u.last = state; u.inState = 0; } else u.inState = (u.inState ?? 0) + dt;
    const flinchR = state === 'reveal' && !!u.revealFlinch;   // #286: your beam caught it at the reveal
    const t = u.t, warn = state === 'warn', charge = state === 'charge' || state === 'lunge', swipe = state === 'swipe', duck = state === 'duck';
    head.rotation.set(warn ? 0.5 : charge ? -0.2 : 0, duck ? 1.0 : 0, state === 'linger' ? Math.sin(t * 2.2) * 0.25 : 0);
    head.position.set(0, warn ? 1.42 : charge ? 0.8 : duck ? 0.62 : 1.12, charge ? -0.62 : -0.42);
    body.scale.y = warn ? 1.5 : state === 'flinch' || flinchR ? 1.3 : charge || duck ? 0.85 : 1.15;
    body.rotation.set(charge ? -0.5 : 0, duck ? 1.0 : 0, warn ? Math.sin(t * 38) * 0.03 : 0);
    body.position.y = (warn ? 0.85 : charge || duck ? 0.5 : 0.72) + (speed > 2 || charge ? Math.abs(Math.sin(t * 16)) * 0.06 : 0);
    const k = Math.min(1, (u.inState ?? 0) / 0.4), sweep = k * k * (3 - 2 * k);
    arms.forEach((a, i) => {
      const s = i ? 1 : -1;
      if (warn) { a.position.set(s * 0.62, 1.05, -0.2); a.rotation.set(0, 0, s * 1.2); }
      else if (swipe && s === 1) { a.position.set(0.5 - 0.8 * sweep, 0.95, -0.55); a.rotation.set(1.2, 0, 1.3 - 2.6 * sweep); }
      else if (charge) { a.position.set(s * 0.35, 0.35, -0.7); a.rotation.set(1.2, 0, 0); }
      else { a.position.set(s * 0.42, duck ? 0.3 : 0.42, -0.3); a.rotation.set(0.4, 0, 0); }
    });
    const flare = warn || flinchR ? 1 : swipe ? 0.8 : charge ? 0.5 : state === 'stalk' ? 0.35 : 0;   // #295 stalking: two points of eyeshine down the tunnel
    for (const e of eyes) e.scale.setScalar(1 + 0.8 * flare);
    if (eyeMat) eyeMat.color.setHex(flare ? 0xfff0b0 : 0xffd27a);
  };
  return g;
}

/** Its behaviour tree. c: the CryptidAI; c.tunnel: { dens, vantages } in world coordinates. */
export function tunnelMonsterBrain(c) {
  const T = TUNNEL_MONSTER, pc = () => c.perception, P = () => c.p;
  const log = (type, data = {}) => { (c.events ??= []).push({ t: +c.clock.toFixed(2), type, ...data }); c.emit(type, data); };
  c.scares ??= 0;
  const POP = () => GRATE_POP;   // #333
const POP_FROM = new Set(['den', 'withdraw', 'startled', 'stalk']);
  const goTo = (pt, speed, state, why) => { c.setState(state, why); c.agent.speed = speed; c.goal = pt; c.agent.setDestination(pt.x, pt.z); };
  const nearestDen = (from) => [...c.tunnel.dens].sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))[0];
  // Down a drain it goes somewhere else (director): the drains run on to a den well away from that grate and from you,
  // never the one beside it, so it doesn't come straight back up where it went down. Remembered per grate (VENT).
  const ventDen = (g) => {
    const p = P() ?? g, far = [...c.tunnel.dens].filter((d) => Math.hypot(d.x - g.x, d.z - g.z) >= VENT.denFrom);
    const pool = (far.length ? far : [...c.tunnel.dens]).sort((a, b) => Math.hypot(b.x - p.x, b.z - p.z) - Math.hypot(a.x - p.x, a.z - p.z));
    return pool[Math.floor(c.rand() * Math.min(2, pool.length))] ?? nearestDen(g);
  };
  const usedVent = (g) => { (c.ventsUsed ??= {})[g.id] = c.clock; c.lastVent = { id: g.id, x: g.x, z: g.z, at: c.clock }; };
  /** A grate it may come up out of now: not one it went down (or came up) lately, and not right by the last one. */
  const ventFree = (g) => c.clock - (c.ventsUsed?.[g.id] ?? -1e9) >= VENT.reuse
    && !(c.lastVent && c.clock - c.lastVent.at < VENT.reuse && Math.hypot(g.x - c.lastVent.x, g.z - c.lastVent.z) < VENT.apart);
  const G = GUARANTEE;
  c.windows ??= 0; c.grateShown ??= false;
  const F = FIRST_PHOTO;
  const forgiving = () => !c.firstPhoto;                       // #188: no creature photo yet
  const flinchTime = () => T.flinch;                           // #293: no longer stretched before the first photo
  const boltInside = () => T.boltInside;
  const windowRange = () => (forgiving() && (c.narrowWait ?? 0) < F.widenAfter ? F.windowRange : G.windowRange);
  const owed = () => c.windows < G.windows || (G.grate && !c.grateShown);   // guaranteed showings still due
  const restFor = (secs) => (owed() ? Math.min(secs, G.restCap) : secs);   // #288 never a long rest while windows are owed
  // #294 Coming out without popping in: it starts on its way from a den at the last point you can't see
  // (round a corner, in a chamber mouth, past the fog) and creeps into your sight, on a way in that doesn't pass
  // you. If there's no such way (every way runs past you, or the clear one is a long way round), it climbs up
  // out of the nearest real drain grate (#297) instead, in view: the lid swings up and it squeezes out.
  // vp: { x, z, den }; opts.state/why/speed.
  const comeOut = (vp, { state = 'creep', why = `heading for ${vp.key ?? 'its spot'}`, speed = T.creepSpeed } = {}) => {
    const vis = (x, z) => !!c.tunnel.visibleAt?.(x, z);
    const p0 = P() ?? pc()?.player?.position ?? { x: vp.x + 1e3, z: vp.z }, need = Math.min(12, Math.hypot(vp.x - p0.x, vp.z - p0.z) - 1);
    // A way from (x, z) to the spot: how near it passes you, and where along it you'd first see it.
    const way = (pt) => {
      const from = c.agent.grid.sample(pt.x, pt.z, 2) ?? pt, path = c.agent.grid.findPath(from.x, from.z, vp.x, vp.z);
      const pts = [{ x: from.x, z: from.z }, ...(path ?? [])];
      const seg = (a, b) => { const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p0.x - a.x) * dx + (p0.z - a.z) * dz) / l2)); return Math.hypot(a.x + dx * t - p0.x, a.z + dz * t - p0.z); };
      const near = path ? Math.min(Math.hypot(pts[0].x - p0.x, pts[0].z - p0.z), ...pts.slice(1).map((q, i) => seg(pts[i], q))) : -1;
      let start = null, left = 0;
      for (let i = pts.length - 1; i >= 0; i--) { if (i < pts.length - 1) left += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z); if (!vis(pts[i].x, pts[i].z)) { start = pts[i]; break; } }
      return { from, near, start, left, ok: !!path && near >= need && !!start && left <= T.comeOutMax };
    };
    // Its own den first, then the others nearest the spot.
    const dens = [vp.den, ...[...(c.tunnel.dens ?? [])].sort((a, b) => Math.hypot(a.x - vp.x, a.z - vp.z) - Math.hypot(b.x - vp.x, b.z - vp.z))].filter(Boolean);
    let best = null, fallback = null;
    for (const den of dens.slice(0, 6)) { const w = way(den); if (w.ok) { best = w; break; } if (w.start && (!fallback || w.near > fallback.near)) fallback = w; }
    let grate = null;
    if (!best) {   // up out of the grate nearest the spot whose way in doesn't pass you
      const gs = [...(c.tunnel.grates?.list ?? [])].sort((a, b) => Math.hypot(a.x - vp.x, a.z - vp.z) - Math.hypot(b.x - vp.x, b.z - vp.z));
      grate = gs.find((g) => ventFree(g) && Math.hypot(g.x - vp.x, g.z - vp.z) <= T.comeOutMax && way(g).near >= Math.min(need, T.closest)) ?? null;
    }
    const start = best ? best.start : grate ? grate : fallback ? fallback.start : (c.agent.grid.sample(vp.den.x, vp.den.z, 2) ?? vp.den);
    c.agent.x = start.x; c.agent.z = start.z; c.agent.path = null; c.agent.stop?.();
    c.mesh.position.x = start.x; c.mesh.position.z = start.z; c.mesh.visible = true;
    c.comeOutHow = grate ? 'up out of a drain grate' : 'out of sight';
    if (grate) {
      c.riseGrate = grate; c.riseLeft = T.riseTime; c.squeeze = 1;
      usedVent(grate);
      c.setState('rise', 'climbing out of a drain grate'); c.afterRise = () => goTo(vp, speed, state, why);
      log('grate-open', { grate: grate.id, distance: +c.playerDistance.toFixed(1), rising: true });
    } else goTo(vp, speed, state, why);
    return c.comeOutHow;
  };
  c.comeOut = comeOut;   // the gym's respawn
  // #294 Leaving in view: it backs off facing you, then turns and goes (into the dark or down a drain). The
  // field note says why. Out of your sight already, it just goes.
  const NOTE = (why) => (why === 'your light' || why === 'you came into the light' ? 'It didn\'t like your light.'
    : why === 'pulled up short' || why === 'after the swipe' || why === 'warning heeded' ? 'It warned you off.'
      : why === 'done following you' ? 'It lost interest.'
    : /close|rushed|struck|lunged/.test(why ?? '') ? 'You came too close.'
      : why === 'had its look' ? 'It lost interest.' : 'It heard you.');
  const noteLeft = (why) => { if (c.revealed && c.mesh.visible && c.tunnel.visibleAt?.(c.agent.x, c.agent.z)) log('left', { why, note: NOTE(why), vantage: c.vantage?.key ?? null, distance: +c.playerDistance.toFixed(1) }); };
  const leave = (state, why, den, speed) => {
    noteLeft(why);
    if (!c.mesh.visible || !c.tunnel.visibleAt?.(c.agent.x, c.agent.z)) { goTo(den, speed, state, why); return; }
    // Startled right by a drain grate: straight down it (#297), no backing off the grate first.
    if (state === 'startled' && c.tunnel.grates?.nearest(c.agent.x, c.agent.z, GRATE.reach)) { goTo(den, speed, state, why); return; }
    const dx = c.agent.x - P().x, dz = c.agent.z - P().z, d = Math.hypot(dx, dz) || 1, back = state === 'startled' ? T.backAwayStartled : T.backAway;
    const to = c.agent.grid.sample(c.agent.x + (dx / d) * back, c.agent.z + (dz / d) * back, 0.8);
    if (!to) { goTo(den, speed, state, why); return; }
    c.leaveThen = { den, speed, state, why }; c.backLeft = state === 'startled' ? 1 : 3;
    goTo(to, state === 'startled' ? 2 : 0.8, 'backaway', why);
  };
  const startle = (why) => {
    // #288 Scares before the guaranteed windows are delivered don't count toward hiding for good.
    if (owed()) c.owedScares = (c.owedScares ?? 0) + 1; else c.scares++;
    // It bolts AWAY from you: the nearest den on the far side from you (its own den if that is).
    const away = (d) => (d.x - c.agent.x) * (P().x - c.agent.x) + (d.z - c.agent.z) * (P().z - c.agent.z) < 0;
    const own = c.vantage?.den;
    const den = own && away(own) ? own : [...c.tunnel.dens].filter(away).sort((a, b) => Math.hypot(a.x - c.agent.x, a.z - c.agent.z) - Math.hypot(b.x - c.agent.x, b.z - c.agent.z))[0] ?? own ?? nearestDen(c.agent);
    log('startled', { why, scares: c.scares, owed: owed(), distance: +c.playerDistance.toFixed(1) });
    leave('startled', why, den, c.profile.fleeSpeed);   // #294 backs off facing you, then bolts
    c.restLeft = restFor(T.rest[1] + T.restPerScare * c.scares);   // it will come back: the windows are guaranteed
    return RUN;
  };
  const pickVantage = () => {
    const p = P(), pl = pc().player, v = pl.velocity;
    if (c.revealed && owed()) {
      // A guaranteed window: only somewhere close enough to photograph. The grate as soon as you're in
      // range of it; otherwise this attempt's planned spot first, after a seeded wait any other in
      // range, or back to where it last showed. The grate stays owed until it has shown there.
      const [lo, hi] = windowRange();
      const near = c.tunnel.vantages.filter((vp) => { const d = Math.hypot(vp.x - p.x, vp.z - p.z); return d >= lo && d <= hi && (vp.key !== 'pump-passage' || forgiving())
        && pc().clearLine(vp.x, vp.z, p); });   // #288 only where you can see it from where you stand   // later windows are away from the reveal room (#188: except the first, which comes back near you)
      if (forgiving()) {
        // #188: the first window comes to you: the nearest spot in range, no holding out for the plan.
        if (!near.length) { c.narrowWait = (c.narrowWait ?? 0) + 1.5; return null; }
        return [...near].sort((a, b) => (a.key === c.lastVantage) - (b.key === c.lastVantage) || Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      }
      const inRange = near.filter((vp) => vp.key !== c.lastVantage);
      const grate = inRange.find((vp) => vp.key === 'grate');
      if (G.grate && !c.grateShown && grate) return grate;
      const others = inRange.filter((vp) => vp.key !== 'grate');
      const planned = others.find((vp) => vp.key === c.plan);
      if (planned) return planned;
      // Holding out for this attempt's planned spot (seeded patience); then anywhere else in range.
      if ((c.planWait = (c.planWait ?? 0) + 1.5) < c.patience) return null;
      // Patience spent: the nearest other spot in range, or failing that, back to where it last showed.
      return others.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0] ?? near.find((vp) => vp.key === c.lastVantage) ?? null;
    }
    const heading = Math.hypot(v.x, v.z) > 0.3 ? { x: v.x, z: v.z } : { x: -Math.sin(pl.yaw ?? 0), z: -Math.cos(pl.yaw ?? 0) };
    const score = (vp) => {
      const dx = vp.x - p.x, dz = vp.z - p.z, d = Math.hypot(dx, dz);
      if (d < T.showRange[0] || d > T.showRange[1] || vp.key === c.lastVantage) return -Infinity;
      const ahead = (dx * heading.x + dz * heading.z) / (d * (Math.hypot(heading.x, heading.z) || 1));
      // The streetlight grate is owed a showing: once you're within range of it, that's where it goes.
      const grateOwed = G.grate && !c.grateShown && vp.key === 'grate' ? 100 : 0;
      return ahead * 10 - d * 0.1 + (vp.light !== 'dark' ? 3 : 0) + grateOwed + c.rand() * 2;
    };
    const pick = [...c.tunnel.vantages].sort((a, b) => score(b) - score(a)).find((vp) => score(vp) > -Infinity);
    if (pick) return pick;
    // Nowhere new in range: it comes back to the last place it showed itself, if that's still in range.
    const last = c.tunnel.vantages.find((vp) => vp.key === c.lastVantage);
    const d = last ? Math.hypot(last.x - p.x, last.z - p.z) : Infinity;
    return d >= T.showRange[0] && d <= T.showRange[1] ? last : null;
  };

  // #200 the bluff charge -------------------------------------------------------------------------
  const B = () => c.bluff ?? BLUFF;
  c.ignored ??= 0; c.heeded ??= 0;
  const sinceReveal = () => (c.revealed && c.revealedAt != null ? c.clock - c.revealedAt : -Infinity);
  const canCharge = () => sinceReveal() >= Math.max(B().afterReveal, B().noChargeBefore ?? 0)   // #299 both from the reveal
    && c.clock - (c.lastHitAt ?? -1e9) >= (B().grace ?? 0);   // never two hits back to back
  // #299 Cornered, it warns you any time after the reveal (it never drops out of sight while cornered); before
  // charges are allowed the warning ends with it slinking off past you instead of a charge.
  const canWarn = () => c.revealed && c.revealedAt != null && c.state !== 'reveal';
  const denAway = () => {
    const away = (d) => (d.x - c.agent.x) * (P().x - c.agent.x) + (d.z - c.agent.z) * (P().z - c.agent.z) < 0;
    const own = c.vantage?.den;
    return own && away(own) ? own : [...c.tunnel.dens].filter(away).sort((a, b) => Math.hypot(a.x - c.agent.x, a.z - c.agent.z) - Math.hypot(b.x - c.agent.x, b.z - c.agent.z))[0] ?? null;
  };
  // Cornered: no den on the far side from you, or the way to it runs past you. (Checked at most twice a second.)
  const cornered = () => {
    if (B().fastCorner) return true;
    if (c.cornerAt != null && c.clock - c.cornerAt < 0.5) return c.cornerWas;
    c.cornerAt = c.clock;
    const den = denAway();
    let trapped = !den;
    if (den) {
      const path = c.agent.grid.findPath(c.agent.x, c.agent.z, den.x, den.z);
      const pts = path ? [{ x: c.agent.x, z: c.agent.z }, ...path] : null;
      trapped = !pts || pts.some((q, i) => i > 0 && segDist(P(), pts[i - 1], q) < B().routeClear);
    }
    return (c.cornerWas = trapped);
  };
  const warn = (trigger) => {
    c.agent.stop?.(); c.agent.path = null; c.mesh.visible = true;
    c.warnLeft = forgiving() ? B().warnFirst : B().warn; c.warnFrom = c.playerDistance; c.warnTrigger = trigger; c.warnFor = 0; c.warnInLamp = !!c.playerInLight;
    // Its line is fixed now, on where you stand as it rears up (Level 2's rule): get out of it and it runs past you.
    { const dx = P().x - c.agent.x, dz = P().z - c.agent.z, d = Math.hypot(dx, dz) || 1; c.chargeDir = { x: dx / d, z: dz / d }; c.chargeAt = { x: P().x, z: P().z }; }
    c.setState('warn', trigger);
    log('bluff-warning', { trigger, distance: +c.playerDistance.toFixed(1), seconds: c.warnLeft, ignoredBefore: c.ignored });
    return RUN;
  };
  c.forceWarn = (trigger = 'test') => warn(trigger);   // tools and the gym: rear up (and charge) now
  const fleeHome = (state, why, rest) => {
    c.bluffEndAt = c.clock;   // #331 the light-hold rule waits holdCooldown s after this
    const den = denAway() ?? nearestDen(c.agent);
    noteLeft(why);   // #294 after a charge it walks off in view: say why
    goTo(den, c.profile.fleeSpeed, state, why);
    c.restLeft = restFor(rest);
    c.stalkEndAt = Math.max(c.stalkEndAt ?? -1e9, c.clock + rest);   // #198's stalking waits out the rest too
  };
  const R = () => c.tunnel?.reveal;   // set after the brain is built
  // #198 Stalking --------------------------------------------------------------------------------
  const S = () => (c.threatFast ? { ...T.stalk, ...T.stalk.fast } : c.firstPhoto ? { ...T.stalk, ...T.stalk.afterPhoto } : T.stalk);
  const dread = () => {   // 0..1 each: how deep you are, how long you've been in the dark
    const e = c.tunnel?.entrance, depth = e ? Math.min(1, Math.hypot(P().x - e.x, P().z - e.z) / S().depthFull) : 0;
    return { depth, dark: Math.min(1, (c.tunnel?.darkTime?.() ?? 0) / S().darkFull) };
  };
  /** The point on your route `dist` metres back from you (your own trail of footsteps), or null. */
  const trailBack = (dist) => {
    const tr = c.tunnel?.trail; if (!tr || tr.length < 2) return null;
    let acc = Math.hypot(tr[tr.length - 1].x - P().x, tr[tr.length - 1].z - P().z);
    for (let i = tr.length - 1; i > 0; i--) {
      const a = tr[i], b = tr[i - 1], seg = Math.hypot(a.x - b.x, a.z - b.z);
      if (acc + seg >= dist) { const k = (dist - acc) / (seg || 1); return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }; }
      acc += seg;
    }
    return null;
  };
  const stalkSpot = () => {
    const [lo, hi] = S().follow;
    for (let d = (lo + hi) / 2; d <= hi + 0.01; d += 2) {
      const pt = trailBack(d);
      if (pt && Math.hypot(pt.x - P().x, pt.z - P().z) >= Math.max(T.closest, lo * 0.8)) return c.agent.grid.sample(pt.x, pt.z, 1.5) ?? null;
    }
    return null;
  };
  const inDark = () => (c.tunnel?.darkTime?.() ?? 0) >= S().darkMin;
  const tryStalk = ({ force = false } = {}) => {
    if (!c.revealed || !inDark() || (!force && c.clock - (c.stalkEndAt ?? -1e9) < S().cooldown)) return false;
    const { depth, dark } = dread();
    const chance = S().chance + S().depthChance * depth + S().darkChance * dark;
    if (!force && c.rand() >= chance) return false;
    const spot = stalkSpot(); if (!spot || c.tunnel.inViewAt?.(spot.x, spot.z)) return false;   // #294 never appears where you're looking (behind you is its way)
    c.agent.x = spot.x; c.agent.z = spot.z; c.agent.path = null;
    c.mesh.visible = true;
    const L = S().length;
    c.stalkLeft = L[0] + c.rand() * (L[1] - L[0]) + (c.threatFast ? 0 : S().depthLength * depth + S().darkLength * dark);
    c.stalkGoalAt = -1; c.stalkFor = 0; c.stalkLit = 0;
    c.setState('stalk', force ? 'following you in the dark (the first time, guaranteed)' : 'following you in the dark');
    c.stalks = (c.stalks ?? 0) + 1;
    log('stalk', { guaranteed: force, distance: +c.playerDistance.toFixed(1), depth: +depth.toFixed(2), dark: +dark.toFixed(2), length: +c.stalkLeft.toFixed(1) });
    return true;
  };
  // #295 seconds you've been in the dark since the reveal ended (the dark before it doesn't count)
  const darkSinceReveal = () => Math.min(c.tunnel?.darkTime?.() ?? 0, c.clock - (c.revealEndAt ?? c.revealedAt ?? c.clock));
  const firstStalkOwed = () => c.revealed && !c.stalkFelt && c.windows === 0 && c.clock - (c.revealedAt ?? c.clock) < G.firstStalkWithin;
  const endStalk = (state, why, type, data = {}) => {
    c.stalkEndAt = c.clock;
    if (c.stalkFor >= G.stalkFelt || type === 'stalk-glimpse') c.stalkFelt = true;   // #295 the guarantee is met once you could feel it
    const away = (d) => (d.x - c.agent.x) * (P().x - c.agent.x) + (d.z - c.agent.z) * (P().z - c.agent.z) < 0;
    const den = [...c.tunnel.dens].filter(away).sort((a, b) => Math.hypot(a.x - c.agent.x, a.z - c.agent.z) - Math.hypot(b.x - c.agent.x, b.z - c.agent.z))[0] ?? nearestDen(c.agent);
    log(type, { distance: +c.playerDistance.toFixed(1), ...data });
    noteLeft(why);
    goTo(den, state === 'duck' ? c.profile.fleeSpeed : S().speed, state, why);
    c.duckLeft = S().glimpse;
    c.restLeft = Math.max(c.restLeft ?? 0, 3);
    return RUN;
  };
  // #227 It never blinks out while you can see it: it leaves your sight round a corner, past the fog,
  // or down a side drain (a short drop, in view). seen(): in your line of sight and inside the fog.
  const seen = () => !!c.tunnel?.inSight?.();
  // #288 In clear view for a guaranteed window: out, a clear line to you, and within the window range (from where it is now).
  const gap = () => Math.hypot(c.agent.x - P().x, c.agent.z - P().z);
  const inView = () => c.mesh.visible && gap() <= G.windowRange[1] + 0.5 && !!pc().clearLine(c.agent.x, c.agent.z, P());
  // #297 Leaving your sight on the spot: down a real drain grate if one is within GRATE.reach, else it turns
  // and runs from you and drops out of view only once it is round a corner or past the fog. Never into bare floor.
  const drain = (why) => {
    const g = c.tunnel.grates?.nearest(c.agent.x, c.agent.z, GRATE.reach);
    if (g) {
      c.agent.stop?.(); c.agent.path = null;
      c.exitGrate = g; c.grateT = 0; c.grateFrom = { x: c.agent.x, z: c.agent.z };
      c.setState('drain', why);
      log('exit', { how: 'grate', grate: g.id, why, distance: +c.playerDistance.toFixed(1) });
      console.info(`exit: grate ${g.id}`);
      return RUN;
    }
    const others = [...c.tunnel.dens].filter((d) => Math.hypot(d.x - c.agent.x, d.z - c.agent.z) > 3);
    const far = others.sort((a, b) => Math.hypot(b.x - P().x, b.z - P().z) - Math.hypot(a.x - P().x, a.z - P().z))[0];
    const to = denAway() ?? far ?? nearestDen(c.agent);
    goTo(to, c.profile.fleeSpeed, 'withdraw', why);
    log('exit', { how: 'run', why, distance: +c.playerDistance.toFixed(1) });
    return RUN;
  };
  c.startleNow = (why = 'gym: startled') => (c.state === 'drain' ? RUN : startle(why));   // #297 the gym's "Startle now"
  const arrive = () => (c.mesh.visible && seen() ? drain('into the drain by its den') : (c.setState('den', 'safe in its den'), (c.mesh.visible = false), OK));
  // #189 Go to the edge of the light pool you're standing in. emerge: it's in a den (comes out of the
  // dark from the den nearest that spot, never right beside you). False if no spot in sight of you.
  const lureTo = ({ emerge = false } = {}) => {
    const pool = c.lightLure.pool;
    let from = c.agent, spot = null;
    if (emerge) {
      // Out of the den nearest your light that isn't right beside you, by a way that keeps its distance.
      const dens = [...c.tunnel.dens].filter((d) => Math.hypot(d.x - P().x, d.z - P().z) >= T.emergeFrom)
        .sort((a, b) => Math.hypot(a.x - pool.x, a.z - pool.z) - Math.hypot(b.x - pool.x, b.z - pool.z));
      for (const d of dens) {
        const f = c.agent.grid.sample(d.x, d.z, 2) ?? d;
        spot = c.tunnel.lureSpot?.(pool, f, T.lureFromDen);
        if (spot) { from = f; break; }
      }
    } else spot = c.tunnel.lureSpot?.(pool, from);
    if (!spot) { c.lureMissAt = c.clock; return false; }
    const den = nearestDen(spot);
    c.vantage = { key: `lure:${c.lightLure.pool.name}`, light: c.lightLure.pool.name, den, x: spot.x, z: spot.z };
    c.lureArrived = false;
    if (emerge) {
      c.shown = false; c.spook = { level: 0 };
      const how = comeOut({ x: spot.x, z: spot.z, den: from, key: c.vantage.key }, { state: 'lure', why: 'drawn to the edge of your light', speed: T.creepSpeed });   // #294
      log('emerging', { vantage: 'lure', how });
    } else goTo(spot, c.profile.roamSpeed * 0.8, 'lure', 'drawn to the edge of your light');
    log('lured', { pool: c.lightLure.pool.name, distance: +c.playerDistance.toFixed(1) });
    return true;
  };
  // One showing per emergence: it counts the moment you actually see it (or it settles at its vantage),
  // so a window you spend scaring it off is still a window you had.
  const showWindow = (how) => {
    c.shown = true;
    const wasOwed = c.revealed && owed();
    c.mesh.position.x = c.agent.x; c.mesh.position.z = c.agent.z;   // where it is now (the mesh syncs after the tick)
    if (c.revealed) { c.windows++; if (c.vantage.key === 'grate') c.grateShown = true; }
    // #288 seconds since the reveal (and since the last window), so a playtest can time it.
    const sinceReveal = c.revealedAt != null && c.revealed ? +(c.clock - c.revealedAt).toFixed(1) : null;
    log('showing', { vantage: c.vantage.key, light: c.vantage.light, how, distance: +gap().toFixed(1), window: c.revealed ? c.windows : 0,
      sinceReveal, sinceLast: c.lastWindowAt != null ? +(c.clock - c.lastWindowAt).toFixed(1) : sinceReveal, guaranteed: wasOwed, inSight: inView() });
    if (c.revealed) c.lastWindowAt = c.clock;
  };
  // #293 Its idle actions while you're careful: one every idleEvery s, never the same twice running.
  const idleTick = () => {
    if ((c.idleIn = (c.idleIn ?? 1.5) - c.dt) > 0) return;
    c.idleIn = T.idleEvery[0] + c.rand() * (T.idleEvery[1] - T.idleEvery[0]);
    const opts = T.idles.filter((n) => n !== c.idle?.name);
    c.idle = { name: opts[Math.floor(c.rand() * opts.length)], at: c.clock };
    c.mesh.userData.idle = c.idle;
    log('idle', { action: c.idle.name, distance: +c.playerDistance.toFixed(1) });
  };
  const root = sel('Tunnel creature',
    act('note when you first see it out', () => {
      if (!c.shown && c.vantage && (c.state === 'creep' || c.state === 'flinch') && c.mesh.visible
        && (pc().observed || (pc().beamLevel ?? 0) > 0) && c.playerDistance <= G.windowRange[1] + 5 && (!(c.revealed && owed()) || inView())) showWindow('coming out');
      // #288 A guaranteed window counts only once it is in clear view (out at its vantage, waiting for you to see it).
      if (!c.shown && c.vantage && c.state === 'linger' && c.revealed && owed() && inView()) showWindow('in view');
      return FAIL;
    }),
    // #163 The reveal: the first time you come into the pump room it is there, against the wheel.
    seq('Reveal', when('you entered the pump room', () => R() && !c.revealed && Math.hypot(P().x - R().room.x, P().z - R().room.z) < G.revealRadius
      && Math.hypot(P().x - R().at.x, P().z - R().at.z) >= G.revealFrom),
      act('silhouette against the wheel', () => {
        c.revealed = true;
        c.plan = G.plan[Math.floor(c.rand() * G.plan.length)];   // seeded per attempt: where it favours showing next
        c.patience = G.patience[0] + c.rand() * (G.patience[1] - G.patience[0]);   // ...and how long it holds out for it
        c.agent.x = R().at.x; c.agent.z = R().at.z; c.agent.path = null; c.agent.stop?.();
        c.mesh.visible = true; c.revealLeft = G.revealTime; c.revealFlinched = false; c.revealedAt = c.clock;
        c.setState('reveal', 'you walked in on it');
        log('reveal', { distance: +c.playerDistance.toFixed(1), plan: c.plan });
        return RUN;
      })),
    seq('Revealed', when('revealing', () => c.state === 'reveal'),
      act('hold, then gone', () => {
        c.faceToward(P().x, P().z, c.dt, 3);
        c.revealLeft -= c.dt;
        // #286: your torch on it: its eyes flare, it flinches for revealFlinch, then it bolts to its den.
        // Torch off, it holds the full revealTime. Either way the guaranteed windows stay owed.
        if ((pc().beamLevel ?? 0) > 0 && !c.revealFlinched) {
          c.revealFlinched = true; c.revealLeft = Math.min(c.revealLeft, G.revealFlinch);
          c.mesh.userData.revealFlinch = true;
          log('flinch', { distance: +c.playerDistance.toFixed(1), during: 'reveal' });
        }
        if (c.revealLeft <= 0 || c.playerDistance < G.revealBolt) {
          c.mesh.userData.revealFlinch = false;
          c.revealEndAt = c.clock; log('reveal-gone', { drivenOff: !!c.revealFlinched });
          goTo(R().den, c.profile.fleeSpeed, 'withdraw', 'gone into the dark');
          // #227: no blink: it scuttles off behind the wheel in sight and drops out of view round the corner.
          const rest = forgiving() ? F.rest : T.rest;               // #188: the first window comes sooner
          c.restLeft = rest[0] + c.rand() * (rest[1] - rest[0]);   // seeded: when it next shows differs per attempt
        }
        return RUN;
      })),
    // #294 Climbing up out of a drain, in view, facing you; then on its way.
    seq('Rising', when('climbing out', () => c.state === 'rise'),
      act('climb out of the drain', () => {
        // #297's squeeze, reversed: the lid swings up, it squeezes up out of the hole, the lid drops shut behind it.
        c.agent.stop?.(); c.faceToward(P().x, P().z, c.dt, 3);
        c.riseLeft = (c.riseLeft ?? 0) - c.dt;
        const k = 1 - Math.max(0, c.riseLeft) / T.riseTime, g = c.riseGrate;
        c.squeeze = Math.max(0, 1 - Math.max(0, k - 0.25) / 0.75);   // the lid opens first (a quarter), then it comes up
        if (g) g.lid = Math.min(1, k / 0.25);
        if (c.riseLeft > 0) return RUN;
        if (g) g.lid = 0;
        c.squeeze = 0; c.riseGrate = null;
        const then = c.afterRise; c.afterRise = null; then?.();
        return RUN;
      })),
    // #331 The light-hold rule: your beam held on it for holdTime s within holdDist, whatever it is doing (lingering,
    // flinching, bolting, slinking off): it stops, turns to face you and rears up. Until then the rest of the tree runs.
    seq('Light held', when('your beam held on it', () => {
      const ok = HOLD_STATES.has(c.state) && c.mesh.visible && (pc().beamLevel ?? 0) > 0 && c.playerDistance <= B().holdDist
        && canCharge() && c.clock - (c.bluffEndAt ?? -1e9) >= B().holdCooldown;
      c.beamHeld = ok ? (c.beamHeld ?? 0) + c.dt : Math.max(0, (c.beamHeld ?? 0) - 2 * c.dt);
      return ok && c.beamHeld >= B().holdTime;
    }), act('stop, face you and rear up', () => { const held = c.beamHeld; c.beamHeld = 0; log('light-held', { seconds: +held.toFixed(1), distance: +c.playerDistance.toFixed(1), was: c.state }); return warn('your light'); })),
    // #333 The drain-grate pop-out: burst up, duck, then come back up and hold half-out for your photo.
    seq('Grate pop', when('you walk up to a drain grate after the reveal', () => {
      // From anywhere off-stage you can't see it (in its den, on its way home, following you in the dark).
      const P2 = POP(); if (!c.revealed || c.revealEndAt == null || !POP_FROM.has(c.state) || (c.mesh.visible && seen()) || c.lightLure) return false;
      if ((c.pops ?? 0) >= P2.max || c.clock - (c.lastPopAt ?? -Infinity) < P2.gap) return false;
      const used = c.poppedGrates ??= [];
      c.popGrate = (c.tunnel.grates?.list ?? []).filter((g) => !used.includes(g.id)).find((g) => {
        const d = Math.hypot(g.x - P().x, g.z - P().z); return ventFree(g) && d >= P2.near[0] && d <= P2.near[1] && pc().clearLine(g.x, g.z, P());
      }) ?? null;
      return !!c.popGrate;
    }), act('burst up out of the grate', () => {
      const g = c.popGrate, P2 = POP();
      c.poppedGrates.push(g.id); usedVent(g); c.pops = (c.pops ?? 0) + 1; c.lastPopAt = c.clock;
      if (c.state === 'stalk') c.stalkEndAt = c.clock;
      c.pop = { g, phase: 'burst', t: 0, first: c.pops === 1 };
      c.agent.x = g.x; c.agent.z = g.z; c.agent.path = null; c.agent.stop?.();
      c.mesh.visible = true; c.popSink = TUNNEL_PROFILE.height; c.shown = false;
      c.vantage = { key: `drain:${g.id}`, light: 'drain', den: nearestDen(g), x: g.x, z: g.z };
      c.setState('pop', 'burst up out of a drain grate');
      log('grate-pop', { grate: g.id, n: c.pops, distance: +Math.hypot(g.x - P().x, g.z - P().z).toFixed(1) });
      log('grate-open', { grate: g.id, distance: +Math.hypot(g.x - P().x, g.z - P().z).toFixed(1), pop: true });
      return RUN;
    })),
    seq('Popping', when('popping out of a drain', () => c.state === 'pop'),
      act('the pop-out pattern', () => {
        const pp = c.pop, P2 = POP(), H = TUNNEL_PROFILE.height;
        if (!pp) { c.setState('den', 'no pop'); c.mesh.visible = false; c.popSink = 0; return RUN; }
        const g = pp.g, dist = Math.hypot(g.x - P().x, g.z - P().z);
        pp.t += c.dt;
        const k = (dur) => Math.min(1, pp.t / dur), next = (phase) => { pp.phase = phase; pp.t = 0; };
        c.agent.x = g.x; c.agent.z = g.z;
        if (pp.phase !== 'wait') c.faceToward(P().x, P().z, c.dt, 10);
        if (pp.phase === 'burst') {
          g.lid = Math.min(1, k(P2.burst) * 2); c.popSink = H * (1 - P2.burstOut * k(P2.burst));
          if (pp.t >= P2.burst) next('up');
        } else if (pp.phase === 'up') {
          if (pp.t >= P2.up) next('duck');
        } else if (pp.phase === 'duck') {
          c.popSink = H * (1 - P2.burstOut * (1 - k(P2.duck)));
          if (pp.t >= P2.duck) {
            g.lid = 0; c.mesh.visible = false; c.popSink = H;
            log('grate-duck', { grate: g.id, distance: +dist.toFixed(1) });
            pp.wait = P2.wait[0] + c.rand() * (P2.wait[1] - P2.wait[0]);
            next('wait');
          }
        } else if (pp.phase === 'wait') {
          if (pp.t >= pp.wait) {
            // Never back up the grate it ducked into (director): up out of a different one in your sight, a few metres
            // on, as if it went along the drain under your feet. No such grate: it's gone on through the drains to a den
            // well away, and its next showing is somewhere else.
            const to = [...(c.tunnel.grates?.list ?? [])].filter((x) => x !== g && ventFree(x) && Math.hypot(x.x - g.x, x.z - g.z) >= VENT.popApart
              && pc().clearLine(x.x, x.z, P())).map((x) => ({ x, d: Math.hypot(x.x - P().x, x.z - P().z) }))
              .filter((o) => o.d >= POP().near[0] && o.d <= VENT.popReach).sort((a, b) => a.d - b.d)[0]?.x;
            if (!to) {
              c.mesh.visible = false; c.popSink = 0; c.pop = null;
              const den = ventDen(g); c.agent.x = den.x; c.agent.z = den.z; c.agent.path = null;
              c.setState('den', 'on through the drains'); c.restLeft = restFor(6 + c.rand() * 6);
              log('grate-gone', { grate: g.id, den: { x: +den.x.toFixed(1), z: +den.z.toFixed(1) }, distance: +dist.toFixed(1) });
              return RUN;
            }
            usedVent(to);
            pp.g = to; c.agent.x = to.x; c.agent.z = to.z;
            c.vantage = { key: `drain:${to.id}`, light: 'drain', den: nearestDen(to), x: to.x, z: to.z };
            c.mesh.visible = true; c.popSink = H; c.shown = false;
            log('grate-open', { grate: to.id, distance: +Math.hypot(to.x - P().x, to.z - P().z).toFixed(1), pop: true, back: true, from: g.id });
            next('rise');
          }
        } else if (pp.phase === 'rise') {
          g.lid = Math.min(1, k(P2.rise) * 3); c.popSink = H * (1 - P2.holdOut * k(P2.rise));
          if (pp.t >= P2.rise) {
            next('hold');
            log('grate-hold', { grate: g.id, first: pp.first, distance: +dist.toFixed(1) });
            if (!c.shown && c.revealed && inView()) showWindow('half out of a drain grate');
          }
        } else if (pp.phase === 'hold') {
          // Your torch on it: the light-hold rule. It climbs out and rears at you (the flinch, then its warning).
          if ((pc().beamLevel ?? 0) > 0) {
            g.lid = 0; c.popSink = 0; c.pop = null;
            c.setState('flinch', 'your light on it at the drain'); c.flinchLeft = flinchTime(); c.lingerLeft = T.linger; c.lingerTime = 0;
            log('flinch', { distance: +dist.toFixed(1), during: 'grate hold' });
            return RUN;
          }
          if (pp.t >= P2.hold) next('down');
        } else if (pp.phase === 'down') {
          c.popSink = H * (1 - P2.holdOut * (1 - k(P2.down)));
          if (pp.t >= P2.down) {
            g.lid = 0; c.mesh.visible = false; c.popSink = 0; c.pop = null;
            log('grate-duck', { grate: g.id, distance: +dist.toFixed(1), after: 'hold' });
            c.setState('den', 'back down the drain'); usedVent(g);
            const den = ventDen(g); c.agent.x = den.x; c.agent.z = den.z;
            c.restLeft = 4 + c.rand() * 4;
          }
        }
        return RUN;
      })),
    // #294 Backing off, facing you, then away.
    seq('Backing away', when('backing away', () => c.state === 'backaway'),
      act('back off facing you', () => {
        c.faceToward(P().x, P().z, c.dt, 6);
        c.backLeft -= c.dt;
        if (c.backLeft > 0 && c.agent.hasPath && c.agent.remainingDistance > 0.3) return RUN;
        const t = c.leaveThen; c.leaveThen = null;
        goTo(t.den, t.speed, t.state, t.why);
        return RUN;
      })),
    // #200 The warning: reared up, hissing, eyes flaring. Back away or beam it and it bolts; else it charges.
    seq('Warning', when('warning you', () => c.state === 'warn'),
      act('rear up and hiss', () => {
        c.faceToward(P().x, P().z, c.dt, 6);
        c.warnLeft -= c.dt;
        // #299 The light up close is what angers it: a beam on it never breaks the warning any more. Back away
        // (any warning) or, when your beam set it off, put the torch out (or off it), and it slinks away.
        const backed = c.playerDistance >= c.warnFrom + B().backAway, beamed = (pc().beamLevel ?? 0) > 0;
        const dark = c.warnTrigger === 'your light' && !beamed;
        const lamp = c.playerInLight && !c.torchOn && !c.warnInLamp;   // #323 torch off and back into a lamp after it reared up: whatever set it off
        if (backed || dark || lamp) {
          c.heeded++;
          log('bluff-broken', { why: lamp ? 'into the lamp' : backed ? 'you backed away' : 'light off', distance: +c.playerDistance.toFixed(1), heeded: c.heeded, after: +(c.warnFor ?? 0).toFixed(1) });
          fleeHome('withdraw', 'warning heeded', T.rest[1]);
          return RUN;
        }
        c.warnFor = (c.warnFor ?? 0) + c.dt;
        if (c.warnLeft > 0) return RUN;
        if (!canCharge()) {   // #299 cornered before charges are allowed: it drops down and slinks off
          log('bluff-broken', { why: 'too soon to charge', distance: +c.playerDistance.toFixed(1), heeded: c.heeded, after: +c.warnFor.toFixed(1) });
          fleeHome('withdraw', 'it lets you be', T.rest[1]);
          return RUN;
        }
        c.ignored++;
        // The charge: a straight run down the line it fixed when it reared up, past where you stood. It never follows you after.
        c.chargeLeft = B().chargeMax + 1; c.chargeRun = 0; c.selfMove = true; c.agent.stop?.(); c.agent.path = null;
        c.setState('charge', 'you ignored its warning'); c.agent.speed = B().chargeSpeed;
        log('bluff-charge', { distance: +c.playerDistance.toFixed(1), ignored: c.ignored, trigger: c.warnTrigger, warned: +c.warnFor.toFixed(1) });
        return RUN;
      })),
    seq('Charging', when('charging', () => c.state === 'charge'),
      act('run you down, or thunder past', () => {
        const K = B(), dir = c.chargeDir ?? { x: 0, z: 1 }, step = K.chargeSpeed * c.dt;
        c.chargeLeft -= c.dt;
        c.agent.heading = Math.atan2(-dir.x, -dir.z); c.agent.currentSpeed = K.chargeSpeed;
        const end = (how) => {
          c.selfMove = false; c.agent.currentSpeed = 0; c.agent.stop?.(); c.agent.path = null;
          const dx = P().x - c.agent.x, dz = P().z - c.agent.z, d = Math.hypot(dx, dz) || 1;
          if (how === 'hit') {
            c.lastHitAt = c.clock; c.hits = (c.hits ?? 0) + 1;
            log('charge-hit', { distance: +d.toFixed(1), dirX: +dir.x.toFixed(3), dirZ: +dir.z.toFixed(3), ignored: c.ignored, run: +c.chargeRun.toFixed(1) });
            fleeHome('withdraw', 'after the hit', Math.max(B().rest, B().grace ?? 0));
          } else {
            log('bluff-pulled-up', { distance: +d.toFixed(1), connected: false, how, ignored: c.ignored, run: +c.chargeRun.toFixed(1) });
            fleeHome('withdraw', 'pulled up short', B().rest);
          }
          return RUN;
        };
        if (Math.hypot(P().x - c.agent.x, P().z - c.agent.z) <= K.hitWithin) return end('hit');
        const nx = c.agent.x + dir.x * step, nz = c.agent.z + dir.z * step;
        if (!c.agent.grid.isWalkable(nx, nz)) return end('wall');   // a wall in its way: it pulls up against it
        c.agent.x = nx; c.agent.z = nz; c.chargeRun += step;
        // Past you along its line (you stepped out of it), or a long run: it gives it up and wheels away.
        const at = c.chargeAt ?? P(), past = (c.agent.x - at.x) * dir.x + (c.agent.z - at.z) * dir.z;
        if (Math.hypot(P().x - c.agent.x, P().z - c.agent.z) <= K.hitWithin) return end('hit');
        if (past > K.chargeOverrun || c.chargeRun > K.chargeMaxDist || c.chargeLeft <= 0) return end('missed');
        return RUN;
      })),
    // #200 Cornered: you're close and its way home runs through you (not while lured, not during the reveal).
    seq('Cornered', when('you corner it', () => (c.state === 'creep' || c.state === 'linger' || c.state === 'flinch') && c.mesh.visible && canWarn()
      && c.playerDistance < Math.max(B().cornerDist, B().fastCorner ? boltInside() + 0.5 : 0) && cornered()),
      act('warn you off', () => warn('cornered'))),
    // #200 Walked into its den, or long in the dark with high fear: it comes out at you.
    seq('Den intruded', when('you walk into the den it rests in', () => c.state === 'den' && canCharge() && c.playerDistance < B().denDist
      && c.tunnel.dens.some((d) => Math.hypot(d.x - c.agent.x, d.z - c.agent.z) < 3)),
      act('out of the dark at you', () => { log('emerging', { vantage: 'den' }); c.vantage = { key: 'den', light: 'dark', den: nearestDen(c.agent), x: c.agent.x, z: c.agent.z }; return warn('in its den'); })),
    seq('Dark pressure', when('long in the dark, very afraid', () => (c.state === 'den' || ((c.state === 'linger' || c.state === 'creep') && c.playerDistance <= 15)) && canCharge() && (c.darkFor ?? 0) >= B().darkTime && !c.lightLure),
      act('come at you out of the dark', () => {
        c.darkFor = 0;
        const spot = c.tunnel.darkSpot?.(B().darkFrom);
        if (!spot) return FAIL;
        if (c.state === 'den') { c.agent.x = spot.x; c.agent.z = spot.z; c.mesh.visible = true; log('emerging', { vantage: 'dark' }); }
        c.vantage = { key: 'dark', light: 'dark', den: nearestDen(spot), x: c.agent.x, z: c.agent.z };
        return warn('long in the dark');
      })),
    // Gone for good after too many scares: it stays deep in its den (never before the guaranteed windows).
    seq('Hiding for good', when('scared off too often', () => c.scares >= T.maxScares && !owed() && (c.state === 'den' || c.state === 'hidden') && !c.mesh.visible),
      act('stay hidden', () => { if (c.state !== 'hidden') { c.setState('hidden', 'scared off for good'); c.mesh.visible = false; log('gone', { scares: c.scares }); } return RUN; })),
    // #198 Stalking: following you back along your route in the dark, 12-20 m behind.
    // #295 The first stalk is owed and you've been ~15 s in the dark: it comes after you from wherever it is
    // out of your sight (on its way home too), not only once it's back in its den.
    seq('First stalk', when('a stalk is owed, you are in the dark', () => (c.state === 'withdraw' || c.state === 'den') && firstStalkOwed() && !c.lightLure
      && darkSinceReveal() >= G.firstStalkDark && c.clock - (c.stalkEndAt ?? -1e9) > 3 && !(c.mesh.visible && seen())),
      act('follow you', () => (tryStalk({ force: true }) ? RUN : FAIL))),
    seq('Stalking', when('stalking', () => c.state === 'stalk'),
      act('follow you in the dark', () => {
        c.stalkLeft -= c.dt; c.stalkFor += c.dt;
        // Caught: your view and your beam on it. It ducks away into the dark (a glimpse, not a scare).
        if (c.tunnel?.seenNow?.() && (pc().beamLevel ?? 0) > 0) return endStalk('duck', 'caught in your beam', 'stalk-glimpse', { after: +c.stalkFor.toFixed(1) });
        if (c.stalkLeft <= 0) return endStalk('withdraw', 'done following you', 'stalk-end', { after: +c.stalkFor.toFixed(1) });
        // #295 Light sends it off only once you stay in it (walking through one lamp pool doesn't).
        c.stalkLit = (c.tunnel?.darkTime?.() ?? 0) <= 0 ? (c.stalkLit ?? 0) + c.dt : 0;
        if (c.stalkLit > G.stalkLightHold && c.stalkFor > 2) return endStalk('withdraw', 'you came into the light', 'stalk-end', { after: +c.stalkFor.toFixed(1), why: 'light' });
        // Keep its distance: re-aim at the point on your route behind you twice a second. If you
        // stop, that point stops and so does it (and its footsteps).
        if (c.clock - c.stalkGoalAt > 0.5) {
          c.stalkGoalAt = c.clock;
          const spot = stalkSpot();
          if (spot && Math.hypot(spot.x - c.agent.x, spot.z - c.agent.z) > 0.8) { c.agent.speed = S().speed; c.goal = spot; c.agent.setDestination(spot.x, spot.z); }
          else c.agent.stop?.();
        }
        // Never nearer than its closest: if you back up toward it, it backs off too.
        if (c.playerDistance < Math.max(T.closest, S().follow[0] * 0.8)) {
          const dx = c.agent.x - P().x, dz = c.agent.z - P().z, d = Math.hypot(dx, dz) || 1, k = (Math.max(T.closest, S().follow[0] * 0.8) - d) / d;
          const s2 = c.agent.grid.sample(c.agent.x + dx * k, c.agent.z + dz * k, 0.6); if (s2) { c.agent.x = s2.x; c.agent.z = s2.z; c.agent.path = null; }
        }
        c.faceToward(P().x, P().z, c.dt, 2);
        return RUN;
      })),
    seq('Ducking away', when('ducking', () => c.state === 'duck'),
      act('slip into the dark', () => {
        c.duckLeft -= c.dt;   // #227: it stays in sight until it is round a corner or past the fog (TunnelMonster.update)
        if (c.agent.hasPath && c.agent.remainingDistance > 0.6) return RUN;
        return arrive();
      })),
    // Running for a den: see it through, then rest out of sight.
    seq('Going home', when('startled or withdrawing', () => c.state === 'startled' || c.state === 'withdraw'),
      act('scuttle to its den', () => {
        // Its way home runs past you in a narrow tunnel: rather than brush by you it drops down a side
        // drain, in sight (#227: you watch it go, it never blinks out).
        // #297 Startled beside a drain grate, in your sight: that's its quickest way out.
        if (c.mesh.visible && c.state === 'startled' && seen() && c.tunnel.grates?.nearest(c.agent.x, c.agent.z, GRATE.reach)) return drain('down the grate beside it');
        if (c.mesh.visible && c.playerDistance < boltInside() + 1 && c.state === 'startled' && seen()) return drain('down a drain beside you');
        if (c.agent.hasPath && c.agent.remainingDistance > 0.6) return RUN;
        return arrive();
      })),
    // #297 Down a real drain grate: onto it, the lid swings up, it squeezes down through the hole, the lid slams.
    seq('Into a drain', when('leaving down a drain grate', () => c.state === 'drain'),
      act('onto the grate and down', () => {
        const g = c.exitGrate, tm = grateTimes();
        if (!g) { c.setState('den', 'no grate'); c.mesh.visible = false; return RUN; }
        c.agent.stop?.(); c.agent.path = null;
        const t0 = c.grateT; c.grateT += c.dt; const t = c.grateT;
        const k = Math.min(1, t / tm.onto);
        c.agent.x = c.grateFrom.x + (g.x - c.grateFrom.x) * k; c.agent.z = c.grateFrom.z + (g.z - c.grateFrom.z) * k;
        if (t < tm.onto) c.faceToward(g.x, g.z, c.dt, 8);
        if (t0 < tm.onto && t >= tm.onto) log('grate-open', { grate: g.id, distance: +c.playerDistance.toFixed(1) });
        g.lid = t < tm.onto ? 0 : t < tm.opened ? (t - tm.onto) / GRATE.open : t < tm.gone ? 1 : 1 - (t - tm.gone) / GRATE.slam;
        c.squeeze = t < tm.opened ? 0 : Math.min(1, (t - tm.opened) / GRATE.squeeze);
        if (t >= tm.gone && c.mesh.visible) c.mesh.visible = false;
        if (t < tm.shut) return RUN;
        g.lid = 0; c.squeeze = 0; c.exitGrate = null;
        log('drain', { grate: g.id, distance: +c.playerDistance.toFixed(1) });   // the lid slams: it's gone
        c.setState('den', 'gone down a drain'); usedVent(g);
        const den = ventDen(g); c.agent.x = den.x; c.agent.z = den.z;   // the drains run on to a den well away (never back up this one)
        c.restLeft = Math.max(c.restLeft ?? 0, restFor(VENT.rest));
        return RUN;
      })),
    // #188: backing off (no photo yet): a few metres away from you, still facing you, then it watches again.
    seq('Backing off', when('backing off', () => c.state === 'backoff'),
      act('back away, facing you', () => {
        c.faceToward(P().x, P().z, c.dt, 5);
        if (c.agent.hasPath && c.agent.remainingDistance > 0.4) return RUN;
        c.setState('linger', 'watching you again'); c.lingerLeft = Math.max(c.lingerLeft ?? 0, T.linger); c.flinchLeft = flinchTime();
        return RUN;
      })),
    // Out in the open (creeping or lingering): anything careless startles it.
    seq('Spooked', when('out and you are careless', () => {
      if (c.state !== 'creep' && c.state !== 'linger' && c.state !== 'flinch' && c.state !== 'lure') return false;
      const d = c.playerDistance;
      // #227 No instant startle for noise, rushing or your light: they raise its spook level
      // (creatureSpook.js, worked out in TunnelMonster.update) and it runs when that tops out.
      c.spookWhy = d < (c.state === 'lure' ? T.lureBolt : boltInside()) ? 'you came too close' : (c.spook?.level ?? 0) >= 1 ? (c.spook.why ?? 'spooked') : null;
      // #331 Your beam on it within holdDist (once charges are open) doesn't send it off any more: it holds there,
      // flinching and facing you, until the light-hold rule makes it rear up.
      if (c.spookWhy === 'your light' && (pc().beamLevel ?? 0) > 0 && d <= B().holdDist && canCharge()) return false;
      return !!c.spookWhy;
    }), act('chitter and bolt', () => {
      // #227 Cornered (its way out runs through you): it stands its ground and warns you off (#200).
      // (#331 ?threat=fast's "anything counts as cornered" is for walking at it, not for your beam from afar.)
      if (canWarn() && cornered() && !(B().fastCorner && c.spookWhy === 'your light')) return warn('cornered');
      // #331 (#299's beam-up-close warning is now the light-hold rule above: hold the beam on it for B().holdTime s.)
      // The distance equation (Level 2's rule): crowd it or rush it once charges are open and it rears up at you (the
      // tell), then charges down that line. Before then (the first moments after the reveal) it just goes.
      if (canWarn() && canCharge() && (c.spookWhy === 'you came too close' || c.spookWhy === 'you rushed it') && c.playerDistance < Math.max(B().crowdDist ?? 0, boltInside())) {
        return warn(c.spookWhy === 'you rushed it' ? 'you rushed it' : 'too close');
      }
      // #293 No free pass before the first photo: it goes (the window is lost; the next one is still owed).
      return startle(c.spookWhy);
    })),
    // Your beam lands on it: it flinches (rears, eyes flare) for a moment first.
    seq('Flinch', when('beam on it', () => (c.state === 'linger' || c.state === 'creep' || c.state === 'lure') && (pc().beamLevel ?? 0) > 0),
      act('flinch from the light', () => { c.setState('flinch', 'your light'); c.flinchLeft = flinchTime(); c.agent.stop?.(); log('flinch', { distance: +c.playerDistance.toFixed(1) }); return RUN; })),
    seq('Flinching', when('flinching', () => c.state === 'flinch'),
      act('rear in the light', () => {
        c.flinchLeft -= c.dt;
        c.faceToward(P().x, P().z, c.dt, 4);
        if ((pc().beamLevel ?? 0) <= 0) { c.setState('linger', 'light moved off it'); }
        return RUN;
      })),
    // #189 The lure: you have stood still in a light pool, torch off, for lureStill seconds.
    seq('Lured', when('you stand still in the light, flashlight off', () => (c.state === 'linger' || c.state === 'creep') && c.revealed && !!c.lightLure
      && !(c.lureMissAt != null && c.clock - c.lureMissAt < 1)),
      act('creep to the edge of your light', () => lureTo() ? RUN : FAIL)),
    seq('Luring', when('lured', () => c.state === 'lure'),
      act('hold at the edge of the light', () => {
        if (!c.lureHold) {   // you moved or put your torch on: its ordinary curiosity again
          c.setState('linger', 'you moved'); c.lingerLeft = T.linger; c.lingerTime = 0; c.agent.stop?.();
          log('lure-broken', { distance: +c.playerDistance.toFixed(1) });
          return RUN;
        }
        // #300 Unseen it comes at a pace (a breaker's bulb can be far from its den); in your sight, low and slow.
        if (c.agent.hasPath && c.agent.remainingDistance > 0.5) { if (!c.lureArrived) c.agent.speed = c.tunnel.visibleAt?.(c.agent.x, c.agent.z) ? T.creepSpeed : T.unseenSpeed; return RUN; }
        c.faceToward(P().x, P().z, c.dt, 3);
        if (!c.lureArrived) {
          c.lureArrived = true;
          if (!c.shown) showWindow('lured to the light');
          log('lure-hold', { distance: +c.playerDistance.toFixed(1), pool: c.lightLure?.pool.name ?? null });
        }
        idleTick();   // #293 held at the edge of your light, it does its idle things too
        return RUN;
      })),
    // At its vantage: watching you, the photo opportunity.
    seq('Lingering', when('lingering', () => c.state === 'linger'),
      act('watch you from the edge of the light', () => {
        // #293 Its watch clock runs with how careful you are (and faster if you've spooked it): careless,
        // about T.linger seconds; torch off and still or crouched, ~40 s (capped at maxLinger).
        c.lingerRate = lingerRate(c.careful ?? 0, c.spook?.level ?? 0);
        c.lingerLeft -= c.dt * c.lingerRate;
        if ((c.lingerTime ?? 0) > T.maxLinger) c.lingerLeft = 0;
        c.faceToward(P().x, P().z, c.dt, 3);
        // #293 Careful: it edges toward you (curious), never nearer than `closest`; from a lit vantage only
        // to the edge of its light (lightReach), so it stays where you can frame it.
        const careful = (c.careful ?? 0) >= T.edgeAt;
        if (careful && c.playerDistance > T.closest && !c.agent.hasPath) {
          const k = T.edgeCloser * c.dt / c.playerDistance;
          const nx = c.agent.x + (P().x - c.agent.x) * k, nz = c.agent.z + (P().z - c.agent.z) * k;
          const lit = c.vantage && c.vantage.light !== 'dark', far = lit ? Math.hypot(nx - c.vantage.x, nz - c.vantage.z) : 0;
          const s = far <= T.lightReach ? c.agent.grid.sample(nx, nz, 0.5) : null; if (s) { c.agent.x = s.x; c.agent.z = s.z; }
        }
        // #293 ...and does the small things you came to photograph: sniffs, turns its head, flexes its claws, ears up.
        if (careful) idleTick();
        c.lingerTime = (c.lingerTime ?? 0) + c.dt;
        if (c.lingerLeft <= 0) { log('slipped-away', { lingered: +c.lingerTime.toFixed(1) }); leave('withdraw', 'had its look', c.vantage.den, c.profile.roamSpeed); c.restLeft = restFor(T.rest[0] + T.restPerScare * c.scares); }
        return RUN;
      })),
    // Moving out to a vantage.
    seq('Creeping', when('creeping', () => c.state === 'creep'),
      act('creep to the vantage', () => {
        // #294 Low and slow only where you can see it; out of sight (past the fog, round a bend) it moves at its normal pace.
        if (c.agent.hasPath && c.agent.remainingDistance > 0.5) { c.agent.speed = c.tunnel.visibleAt?.(c.agent.x, c.agent.z) ? T.creepSpeed : Math.max(T.creepSpeed, c.profile.roamSpeed); return RUN; }
        c.setState('linger', `watching from ${c.vantage.key}`);
        c.lingerLeft = T.linger; c.lingerTime = 0;
        // A guaranteed window has to be one you could take: if you've moved on out of range, it slips
        // back and comes out again nearer you instead.
        if (!c.shown && c.revealed && owed() && c.playerDistance > windowRange()[1] + (forgiving() ? 5 : 0)) {
          goTo(c.vantage.den, c.profile.roamSpeed, 'withdraw', 'you moved on'); c.restLeft = 1.5; return RUN;
        }
        if (!c.shown && (!(c.revealed && owed()) || inView())) showWindow('at its vantage');
        return RUN;
      })),
    // In a den: rest, then come out to a vantage ahead of you.
    act('rest, then come out', () => {
      if (c.state !== 'den') { c.setState('den', 'resting'); c.restLeft ??= T.rest[0] + c.rand() * (T.rest[1] - T.rest[0]); }
      // #227 Never blink out in view: still in sight in its den, it drops down a drain first.
      if (c.mesh.visible) { if (seen()) return drain('into the drain by its den'); c.mesh.visible = false; }
      if (R() && !c.revealed) return RUN;   // nobody sees it before the pump room: the reveal is the first sighting
      // #295 The first stalk, guaranteed: after the reveal and before the first window, ~15 s in the dark.
      // While you're in the dark and it hasn't come yet, the first window waits for it.
      if (firstStalkOwed() && !c.lightLure && inDark()) {
        if (darkSinceReveal() < G.firstStalkDark) return RUN;
        if (tryStalk({ force: true })) return RUN;
      }
      // #198 In the dark, past the reveal: it may come after you instead (checked every 1.5 s). Once you have your shot
      // it checks all through its rest (afterPhoto): it is down the hall behind you on your way out, often.
      if ((c.stalkCheck = (c.stalkCheck ?? 0) - c.dt) <= 0) { c.stalkCheck = 1.5; if ((c.restLeft <= 0 || c.threatFast || c.firstPhoto) && !c.lightLure && tryStalk()) return RUN; }
      // #288 A guaranteed window running late: stop resting and waiting; at the deadline, a floor spot in sight.
      const due = c.revealed && owed() ? (c.lastWindowAt ?? c.revealedAt) + G.deadline - G.deadlineLead : Infinity;
      if (c.clock >= due) c.restLeft = Math.min(c.restLeft, 0);
      if ((c.restLeft -= c.dt) > 0) return RUN;
      if (c.clock >= due && !c.lightLure) {
        const vpDue = pickVantage();
        const spot = vpDue ? null : c.tunnel.floorSpot?.(windowRange()[0] + 2, Math.min(18, windowRange()[1]));
        if (spot) {
          // Already out there in your line of sight (off to the side or behind if it can, so it is found, not popped in).
          const den = nearestDen(spot);
          c.vantage = { key: 'floor-spot', light: spot.light ?? 'dark', den, x: spot.x, z: spot.z }; c.lastVantage = 'floor-spot';
          c.shown = false; c.backOffs = 0; c.narrowWait = 0; c.spook = { level: 0 };
          // #294 Out of the drain there, in view (never just standing there): then it watches you.
          const how = comeOut(c.vantage, { state: 'creep', why: 'a guaranteed window, due' });
          log('emerging', { vantage: 'floor-spot', why: 'window due', how });
          showWindow('due');
          return RUN;
        }
        if (vpDue) { c.pendingVantage = vpDue; }
      }
      // #189 You're waiting still in the light: it comes out to the edge of it.
      if (c.lightLure && !(c.lureMissAt != null && c.clock - c.lureMissAt < 1) && lureTo({ emerge: true })) return RUN;
      const vp = c.pendingVantage ?? pickVantage(); c.pendingVantage = null;
      if (!vp) { c.restLeft = 1.5; return RUN; }
      // It comes out from the vantage's own den side, so it emerges from the dark.
      const from = c.agent.grid.sample(vp.den.x, vp.den.z, 2) ?? vp.den;
      // Never step out of the dark right beside you: if you're by that den, it waits.
      if (Math.hypot(from.x - P().x, from.z - P().z) < T.emergeFrom) { c.restLeft = 1.5; return RUN; }
      c.vantage = vp; c.lastVantage = vp.key; c.shown = false; c.backOffs = 0; c.narrowWait = 0; c.spook = { level: 0 };
      const how = comeOut(vp);   // #294 from out of your sight (or up out of a drain), creeping low and slow
      log('emerging', { vantage: vp.key, how });
      return RUN;
    }),
  );
  return new Brain(root, { get level() { return 1; } });
}

registerBrain('tunnelMonster', tunnelMonsterBrain);
const segDist = (p, a, b) => {
  const vx = b.x - a.x, vz = b.z - a.z, L2 = vx * vx + vz * vz;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.z - a.z) * vz) / L2)) : 0;
  return Math.hypot(a.x + vx * t - p.x, a.z + vz * t - p.z);
};
const IDLE_SECS = 1.6;   // #293 how long one idle action takes
// #331 states the light-hold rule can catch it in (out in view; not the reveal, a rear-up, a charge or a stalk)
const HOLD_STATES = new Set(['creep', 'linger', 'flinch', 'lure', 'startled', 'withdraw', 'backaway', 'backoff', 'duck']);
const OUT_STATES = new Set(['creep', 'linger', 'flinch', 'lure', 'reveal', 'lunge', 'backoff', 'warn', 'charge', 'swipe', 'rise', 'backaway', 'pop']);
// #227 On its way out of sight: it stays visible until a wall or the fog hides it (TunnelMonster.update).
const LEAVING_STATES = new Set(['startled', 'withdraw', 'duck', 'backaway']);
const SPOOK_STATES = new Set(['creep', 'linger', 'flinch', 'lure', 'backoff']);
registerModel('tunnelMonster', buildTunnelMonsterModel);

/**
 * The creature in the L01 tunnels, wrapping CryptidAI with the tunnels' own nav grid and points.
 * senses: { player, flashlight, camera, colliders, lightLevel }. onEvent(type, data).
 * Keeps the proxy's API for main.js: update(dt, player), closest, state, mesh.
 */
export class TunnelMonster {
  /** look: which body to show (#174): 'a' | 'b' | 'c' (the #172 design candidates) or 'proxy' (the old spheres).
   *  Art only: the brain, senses, speeds, ranges and light aversion are the same for every look. */
  /** lightPools: () => [{ name, x, z, r, open? }] the light pools you can stand in (#189: the lure). */
  /** threat: 'fast' (#200 director test: BLUFF_FAST). darkFear: () => ({ fear, lit }) for the dark trigger. */
  constructor({ scene, colliders, senses, onEvent = () => {}, rand, look = 'proxy', lightPools = () => [], threat = null, darkFear = () => ({ fear: 0, lit: true }) }) {
    this.darkFear = darkFear;
    this.senses = senses;
    this.lightPools = lightPools;
    this.stillTime = 0; this.watching = false; this.inView = false; this.playerInLight = false; this.watchedFor = 0;
    this.grid = new NavGrid(colliders, { halfSize: 130, cellSize: 0.5, agentRadius: 0.45 });
    this.dens = TUNNEL_MONSTER.dens.map(cellToWorld);
    this.vantages = TUNNEL_MONSTER.vantages.map((v) => ({ ...v, ...cellToWorld(v.at), den: cellToWorld(v.den) }));
    this.lamps = [];
    for (const v of this.vantages.filter((x) => x.light === 'work lamp')) this.lamps.push(addWorkLamp(scene, v));
    const d0 = this.dens[0];
    this.ai = new CryptidAI({ scene, grid: this.grid, profile: TUNNEL_PROFILE, x: d0.x, z: d0.z, getPlayerPosition: () => senses.player.position,
      senses, rand, onEvent: (type, data) => onEvent(type, data) });
    // #163: the reveal spot, just in front of the pump room's rusted wheel, lit faintly from behind.
    const wheel = scene.getObjectByName('landmark:pump-wheel');
    const room = cellToWorld(PLACES.pumpRoom);
    let reveal = null;
    if (wheel) {
      const w = wheel.getWorldPosition(new THREE.Vector3());
      const dx = room.x - w.x, dz = room.z - w.z, d = Math.hypot(dx, dz) || 1;
      const at = this.grid.sample(w.x + (dx / d) * 1.1, w.z + (dz / d) * 1.1, 1.5) ?? { x: w.x + dx / d, z: w.z + dz / d };
      reveal = { room, at, den: cellToWorld({ x: 20, y: 28 }) };
      const glow = new THREE.PointLight(0xc0582a, 2.2, 7, 1.6);   // a dying emergency lamp behind the wheel: the silhouette's backlight
      glow.position.set(w.x - (dx / d) * 0.4, 1.4, w.z - (dz / d) * 0.4); glow.name = 'pump-room-backlight';
      scene.add(glow);
    }
    // #198 for stalking: your route (a breadcrumb every 0.75 m), how long you've been in the dark, where
    // the entrance is (depth), and whether you're looking at it right now.
    this.trail = []; this.darkTime = 0;
    // #297 the drain grates it can leave by (one beside its nest).
    this.grates = new DrainGrates({ scene, grid: this.grid, cellToWorld });
    // #333 A warm work light down in the drain, up through the open lid while it pops out (one light, moved to the grate).
    this.drainGlow = new THREE.PointLight(0xf0b040, 0, 4.5, 2); this.drainGlow.name = 'drain-glow'; scene?.add?.(this.drainGlow);
    this.ai.tunnel = { grates: this.grates, dens: this.dens, vantages: this.vantages, reveal, lureSpot: (pool, from, travel) => this.lureSpot(pool, from, travel), darkSpot: (r) => this.darkSpot(r),
      trail: this.trail, darkTime: () => this.darkTime, entrance: cellToWorld(PLACES.entrance),
      seenNow: () => { const m = this.ai.mesh.position; return this.lookingAt(m) && this.ai.perception.clearLine(m.x, m.z, this.senses.player.position); },
      inSight: () => this.inSight(), floorSpot: (lo, hi) => this.floorSpot(lo, hi), visibleAt: (x, z) => this.visibleAt(x, z), inViewAt: (x, z) => this.visibleAt(x, z) && this.lookingAt({ x, z }) };
    this.ai.spook = { level: 0 };
    this.bumps = 0;   // #227 clatters since the last tick (main.js: debrisBump)
    this.ai.bluff = threat === 'fast' ? BLUFF_FAST : BLUFF;
    if (CANDIDATES[look]) this.swapLook(scene, look);
    this.look = CANDIDATES[look] ? look : 'proxy';
    this.ai.mesh.visible = false;
    this.closest = Infinity;
    this.ai.agent.weighted = RETREAT;   // #334 it gathers and pushes off, and slows before bends and before it stops
  }

  /** Replace the proxy body with a design candidate: same place, same AI, its own idle/flee poses. */
  swapLook(scene, look) {
    const old = this.ai.mesh, m = buildCandidate(look);
    m.position.copy(old.position); m.rotation.copy(old.rotation);
    // The AI tints userData.body by state (debug); keep that off the candidate's textured fur, as Bigfoot does.
    const tintProxy = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial({ visible: false }));
    m.add(tintProxy); m.userData.body = tintProxy;
    // The tunnel AI's states: running off (withdraw at speed) uses the flee pose; warn, charge, swipe and duck
    // have their own (#201); anything else idle.
    const animate = m.userData.animate;
    // #286 Caught in your beam at the reveal: its eyes flare (swell and burn brighter) while it flinches.
    const eyes = (m.userData.features ?? []).find((f) => /eyes/.test(f.name))?.parts ?? [];
    const eye0 = eyes.map((e) => e.scale.clone());
    // #293 Its idle actions while you're careful (userData.idle, set by the brain): small offsets on top of
    // its own pose, taken off again before each frame's pose so nothing drifts.
    const J = (n) => m.getObjectByName(n);
    const jHead = J('head'), jNeck = J('neck'), jArm = J('shoulder-1') ?? J('shoulder1'), jWrist = J('wrist-1') ?? J('wrist1');
    const ears = []; m.traverse((o) => { if (o.name === 'ear') ears.push(o); });
    let idleOn = null, idleT = 0, added = [];
    const undo = () => { for (const [o, ax, v] of added) o.rotation[ax] -= v; added = []; };
    const add = (o, ax, v) => { if (o && v) { o.rotation[ax] += v; added.push([o, ax, v]); } };
    // #292 Your beam on it (userData.beamed, set by the page each frame): it squints (brow down, eyes flared) and
    // turns its head away and down for as long as the light is on it, eased in and out, on top of its own pose.
    // #334 the weighted retreat (gather, lean, head and tail lag, never under the floor), over everything else.
    const retreat = retreatLayer(m);
    m.userData.retreat = retreat;
    m.userData.animate = (dt, speed, state) => {
      undo(); retreat.undo();
      animate(dt, speed, state === 'withdraw' && speed > 0.5 ? 'flee' : state);
      const u = m.userData, beamed = !!u.beamed && state !== 'withdraw';
      const idle = state === 'linger' || state === 'lure' ? m.userData.idle : null;
      if (idle !== idleOn) { idleOn = idle; idleT = 0; }
      if (idle && (idleT += dt) < IDLE_SECS) {
        const k = Math.sin(Math.PI * idleT / IDLE_SECS);   // in and out
        if (idle.name === 'sniff') { add(jHead, 'x', 0.22 * k + Math.sin(idleT * 18) * 0.04 * k); add(jNeck, 'x', 0.12 * k); }
        else if (idle.name === 'look') add(jHead, 'y', 0.75 * Math.sin(Math.PI * 2 * idleT / IDLE_SECS) * k);
        else if (idle.name === 'claws') { add(jArm, 'x', -0.7 * k); add(jWrist, 'x', -0.6 * k + Math.sin(idleT * 9) * 0.15 * k); }
        else if (idle.name === 'ears') { for (const e of ears) add(e, 'x', -0.35 * k); add(jHead, 'z', 0.25 * k); }
      }
      const flare = (state === 'reveal' && u.revealFlinch) || beamed || state === 'flinch';
      eyes.forEach((e, i) => e.scale.copy(eye0[i]).multiplyScalar(flare ? 1.8 : 1));
      u.squint = (u.squint ?? 0) + ((beamed ? 1 : 0) - (u.squint ?? 0)) * Math.min(1, dt * 10);
      if (beamed !== !!u.squinting) { u.squinting = beamed; u.motion?.express(beamed ? 'snarl' : null); }   // brow knitted down, eyes narrowed, ears flat
      if (u.squint > 0.001) { add(jHead, 'y', 0.95 * u.squint); add(jHead, 'x', 0.35 * u.squint); }
      retreat.apply(dt, state, u.groundSpeed ?? speed, this.preview && !this.preview.retreat ? 0 : this.ai.agent.gather);
    };
    old.removeFromParent();
    scene.add(m);
    this.ai.mesh = m;
  }

  /** #188: you have a photo with the creature in it. From now on it scares as usual (TUNNEL_MONSTER). */
  photographed() { this.ai.firstPhoto = true; }
  get firstPhoto() { return !!this.ai.firstPhoto; }

  /** #198 tunnel.html?threat=fast: stalking (and scare events) come about every 20 s. */
  set threatFast(v) { this.ai.threatFast = !!v; }
  get threatFast() { return !!this.ai.threatFast; }
  /** #198 It's following you in the dark (for the footsteps and breathing). */
  get stalking() { return this.ai.state === 'stalk' && this.ai.mesh.visible; }
  /** #198 Its speed right now (m/s): footsteps only while it moves. */
  get speed() { const a = this.ai.agent; return a.hasPath && a.remainingDistance > 0.3 ? a.speed : 0; }

  get mesh() { return this.ai.mesh; }
  get state() { return this.ai.state; }
  get events() { return this.ai.events ?? []; }

  /** #189 The light pool you are standing in, or null. */
  poolAt(p) {
    let best = null, bd = Infinity;
    for (const l of this.lightPools()) {
      if (l.open && !l.open()) continue;
      const d = Math.hypot(l.x - p.x, l.z - p.z);
      if (d < l.r && d < bd) { best = l; bd = d; }
    }
    return best;
  }

  /** #189 Where it holds when lured: the edge of the light pool, facing you, in clear sight of you,
   *  just outside the distance it bolts at, as near the light's middle as that allows. */
  lureSpot(pool, from = this.ai.agent, travel = TUNNEL_MONSTER.lureTravel) {
    const T = TUNNEL_MONSTER, p = this.senses.player.position, per = this.ai.perception;
    const hold = T.lureDist;
    const cands = [];
    for (let r = 0; r <= pool.r + T.lureReach; r += 0.75) {
      const n = r === 0 ? 1 : 20;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, x = pool.x + Math.cos(a) * r, z = pool.z + Math.sin(a) * r;
        if (!this.grid.isWalkable(x, z)) continue;
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < hold || d > hold + 8) continue;
        cands.push({ x, z, score: -r - 0.4 * (d - hold) });
      }
    }
    cands.sort((a, b) => b.score - a.score);
    // In sight of you, and reachable without passing closer to you than it would bolt at.
    const keep = T.lureBolt + 0.5;
    let tries = 0;
    for (const c of cands) {
      if (!per.clearLine(c.x, c.z, p)) continue;
      if (++tries > 8) break;
      const path = this.grid.findPath(from.x, from.z, c.x, c.z);
      if (!path) continue;
      const pts = [{ x: from.x, z: from.z }, ...path];
      let ok = true, len = 0;
      for (let i = 1; i < pts.length && ok; i++) { len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); if (segDist(p, pts[i - 1], pts[i]) < keep || len > travel) ok = false; }
      if (ok) return { x: c.x, z: c.z };
    }
    return null;
  }

  /** #201 Gym: hold it where it is and play one pose (warn, charge, swipe, duck) for secs, facing you. */
  previewPose(state, secs = 3, walk = null) {
    this.preview = { state, left: secs, walk };   // #302 walk: { a, b, speed } paces it a → b → a at that speed
    this.ai.agent.stop?.(); this.ai.agent.path = null; this.ai.mesh.visible = true;
    this.ai.mesh.userData.setPose?.('idle');   // restart its motion
  }

  /** #334 Gym: a real retreat from a standstill to `to`, on its own nav agent (gather, launch, lean, bends, stop). */
  previewRetreat(to, state = 'startled', speed = TUNNEL_PROFILE.fleeSpeed) {
    const a = this.ai.agent;
    a.path = null; a.currentSpeed = 0; a.launchT = null; a.speed = speed;
    if (!a.setDestination(to.x, to.z)) return false;
    this.preview = { state, left: 15, retreat: true, still: 0 }; this.ai.mesh.visible = true;
    return true;
  }

  update(dt) {
    if (this.preview?.retreat) {   // #334 the gym's retreat: the agent drives, the body follows as in the game
      const m = this.ai.mesh, a = this.ai.agent, pv = this.preview;
      a.update(dt);
      this.ai.syncMesh();
      m.userData.animate?.(dt, a.currentSpeed, pv.state);
      pv.still = !a.hasPath && a.currentSpeed < 0.05 ? pv.still + dt : 0;
      if ((pv.left -= dt) <= 0 || pv.still > 1) this.preview = null;
      return;
    }
    if (this.preview) {   // #201 the gym's pose preview: the AI waits, the body plays the pose
      const m = this.ai.mesh, p = this.senses.player.position, w = this.preview.walk;
      if (w) {   // #302 the gym's gait check: it really travels, so its feet have ground to plant on
        const to = w.back ? w.a : w.b, dx = to.x - m.position.x, dz = to.z - m.position.z, d = Math.hypot(dx, dz), step = w.speed * dt;
        if (d <= step) { m.position.set(to.x, 0, to.z); w.back = !w.back; }
        else { m.position.x += (dx / d) * step; m.position.z += (dz / d) * step; m.rotation.y = Math.atan2(-dx, -dz); }
        this.ai.agent.x = m.position.x; this.ai.agent.z = m.position.z;
        m.userData.animate?.(dt, d <= step ? 0 : w.speed, this.preview.state);
        if ((this.preview.left -= dt) <= 0) this.preview = null;
        return;
      }
      m.rotation.y = Math.atan2(-(p.x - m.position.x), -(p.z - m.position.z));
      m.userData.animate?.(dt, this.preview.state === 'charge' ? 6 : 0, this.preview.state);
      if ((this.preview.left -= dt) <= 0) this.preview = null;
      return;
    }
    const T = TUNNEL_MONSTER, ai = this.ai, s = this.senses, p = s.player.position;
    // #189 The lure: still, torch off, in a light pool.
    const pool = this.poolAt(p);
    this.playerInLight = !!pool;
    ai.playerInLight = !!pool; ai.torchOn = !!s.flashlight?.on;   // #323 the warning breaks if you step into a lamp, torch off
    const v = s.player.velocity ?? { x: 0, z: 0 };
    const stillDark = Math.hypot(v.x, v.z) < T.stillSpeed && !s.flashlight?.on;
    this.stillTime = pool && stillDark ? this.stillTime + dt : 0;
    ai.lightLure = pool && this.stillTime >= T.lureStill ? { pool } : null;
    ai.lureHold = stillDark;
    // #200 how long you've been unlit with high fear
    const df = this.darkFear();
    ai.darkFor = df.fear > ai.bluff.darkFear && !df.lit && !pool ? (ai.darkFor ?? 0) + dt : 0;
    // #198 Your route and your time in the dark.
    const last = this.trail[this.trail.length - 1];
    if (!last || Math.hypot(last.x - p.x, last.z - p.z) > 0.75) { this.trail.push({ x: p.x, z: p.z }); if (this.trail.length > 240) this.trail.shift(); }
    this.darkTime = pool ? 0 : this.darkTime + dt;   // out of every light pool (your own torch doesn't count as light here)
    // #227 Its spook level, while it's out and watching you.
    if (SPOOK_STATES.has(ai.state) && ai.mesh.visible) {
      const d = ai.playerDistance, toX = ai.agent.x - p.x, toZ = ai.agent.z - p.z, per = ai.perception, pl = s.player;
      spookStep(ai.spook ??= { level: 0 }, {
        dist: d, speed: Math.hypot(v.x, v.z), sprinting: !!pl.sprinting, crouching: !!pl.crouching, inWater: s.inWater?.() ?? 'dry',
        beam: (per.beamLevel ?? 0) > 0 ? 1 : 0, torchOn: !!s.flashlight?.on, torchLow: (pl.pitch ?? 0) < SPOOK.lowPitch,
        rushing: (v.x * toX + v.z * toZ) / (d || 1) > T.rush, loud: (per.hearLevel ?? 0) > T.loud, bumps: this.bumps,
      }, dt, { forgiving: !ai.firstPhoto });
    }
    // #293 How careful you're being (0..1), followed smoothly: torch off or low, and still or crouched.
    {
      const pl = s.player, d = ai.playerDistance, toX = ai.agent.x - p.x, toZ = ai.agent.z - p.z;
      const want = carefulTarget({ speed: Math.hypot(v.x, v.z), crouching: !!pl.crouching, sprinting: !!pl.sprinting, torchOn: !!s.flashlight?.on,
        torchLow: (pl.pitch ?? 0) < SPOOK.lowPitch, beam: (ai.perception.beamLevel ?? 0) > 0 && ai.mesh.visible ? 1 : 0,
        rushing: (v.x * toX + v.z * toZ) / (d || 1) > T.rush }, T.stillSpeed);
      ai.careful = (ai.careful ?? 0) + (want - (ai.careful ?? 0)) * Math.min(1, dt * CAREFUL.follow);
    }
    this.bumps = 0;
    ai.update(dt);
    // #227 Leaving: it drops out of view only once a wall or the fog hides it. Into a drain: it sinks.
    if (LEAVING_STATES.has(ai.state) && ai.mesh.visible && !this.inSight()) {
      ai.mesh.visible = false;
      console.info('exit: ran out of sight');   // #297
      (ai.events ??= []).push({ t: +ai.clock.toFixed(2), type: 'exit-hidden', how: 'run', state: ai.state });
    }
    // #297 Squeezing down a grate: the body squashes flat at the rim (it never goes below it while visible).
    // #294 Climbing up out of a grate is the same squeeze, reversed (the brain runs ai.squeeze 1 -> 0).
    const sq = ai.state === 'drain' || ai.state === 'rise' ? (ai.squeeze ?? 0) : 0, base = (ai.mesh.userData.baseScale ??= ai.mesh.scale.clone());
    ai.mesh.scale.set(base.x * (1 - 0.35 * sq), base.y * (1 - 0.9 * sq), base.z * (1 - 0.35 * sq));
    // #333 Popping out of a drain: down in the hole (the floor hides what's below it), with the drain's warm glow up on it.
    if (ai.state === 'pop') ai.mesh.position.y = -(ai.popSink ?? 0);
    const popG = ai.state === 'pop' && ai.mesh.visible ? ai.pop?.g : null;
    if (popG) this.drainGlow.position.set(popG.x, 0.35, popG.z);
    this.drainGlow.intensity = popG ? GRATE_POP.glow : 0;
    this.grates.apply();
    // #189 The stare: it's out, close, can see you, and you are not looking at it (or your beam is on it).
    const m = ai.mesh.position, out = ai.mesh.visible && OUT_STATES.has(ai.state);
    const sees = out && ai.playerDistance < T.stareRange && ai.perception.clearLine(m.x, m.z, p);
    this.inView = sees && this.lookingAt(m);
    this.watching = sees && !(this.inView && !((ai.perception.beamLevel ?? 0) > 0));
    this.watchedFor = this.watching ? this.watchedFor + dt : 0;
    // Very close and in sight: it frightens you even while you look at it (director, cycle 2).
    this.close = sees && ai.playerDistance < T.closeRange || ai.state === 'lunge';
    if (this.ai.mesh.visible && this.ai.playerDistance < this.closest) { this.closest = this.ai.playerDistance; this.closestWhen = { state: this.ai.state, t: +this.ai.clock.toFixed(1), vantage: this.ai.vantage?.key ?? null }; }
  }

  /** #294 Could you see it at (x, z): a clear line from you, inside the fog? */
  visibleAt(x, z) { const p = this.senses.player.position; return Math.hypot(x - p.x, z - p.z) < TUNNEL_MONSTER.fogHide && this.ai.perception.clearLine(x, z, p); }

  /** #227 Can you see it right now: a clear line to it, inside the fog (whichever way you face)? */
  inSight() {
    const m = this.ai.mesh.position, p = this.senses.player.position;
    return Math.hypot(m.x - p.x, m.z - p.z) < TUNNEL_MONSTER.fogHide && this.ai.perception.clearLine(m.x, m.z, p);
  }
  /** #227 You knocked into some junk (a tin, a crate, rubble): it hears the clatter. */
  bump() { this.bumps++; }
  /** #227 It is running from you, in sight: main.js plays its scramble. */
  get fleeing() { return this.ai.state === 'startled' && this.ai.mesh.visible && this.speed > 2; }

  /** #189 Is it near the middle of your view? */
  lookingAt(m) {
    const cam = this.senses.camera;
    cam.updateMatrixWorld?.();
    const dir = cam.getWorldDirection(new THREE.Vector3());
    const to = new THREE.Vector3(m.x - cam.position.x, 0.8 - cam.position.y, m.z - cam.position.z);
    return dir.angleTo(to) < THREE.MathUtils.degToRad(TUNNEL_MONSTER.viewAngle);
  }

  /** #200 A spot of floor in sight of you, r[0]..r[1] m away, behind you if possible (it comes out of the dark). */
  darkSpot([lo, hi]) {
    const p = this.senses.player.position, per = this.ai.perception, cam = this.senses.camera;
    cam.updateMatrixWorld?.();
    const f = cam.getWorldDirection(new THREE.Vector3());
    let best = null, bs = -Infinity;
    for (let r = lo; r <= hi; r += 1) for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if (!this.grid.isWalkable(x, z) || !per.clearLine(x, z, p)) continue;
      const front = (Math.cos(a) * f.x + Math.sin(a) * f.z) / (Math.hypot(f.x, f.z) || 1);
      if (front > 0.25) continue;   // #294 never in front of you, where you'd see it pop in: beside or behind, you turn to it
      const sc = -front * 0.5 + this.ai.rand() * 0.2;   // a little behind or beside you: you turn to the hiss
      if (sc > bs) { bs = sc; best = { x, z }; }
    }
    return best;
  }

  /**
   * #288 A spot of floor in your line of sight, lo..hi m away, for a guaranteed window that's due. Prefers
   * spots off to your side or behind you (you turn and find it there) and outside your torch beam.
   */
  floorSpot(lo, hi) {
    const p = this.senses.player.position, per = this.ai.perception, yaw = this.senses.player.yaw ?? 0;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    let best = null, bs = -Infinity;
    for (let r = lo; r <= hi; r += 1) for (let k = 0; k < 36; k++) {
      const a = (k / 36) * Math.PI * 2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if (!this.grid.isWalkable(x, z) || !per.clearLine(x, z, p)) continue;
      const front = (Math.cos(a) * fx + Math.sin(a) * fz);
      const sc = -front + (r >= 12 && r <= 18 ? 0.5 : 0) + this.ai.rand() * 0.2;
      if (sc > bs) { bs = sc; best = { x, z }; }
    }
    return best;
  }

  /** Gym (#189): put it out at a vantage in sight of you, 10 to 30 m away, watching you.
   *  #294 creep (default): it comes out to that vantage the way it does in the level. creep false: it's just there (tests). */
  respawnAtVantage({ creep = true } = {}) {
    const ai = this.ai, p = this.senses.player.position, per = ai.perception;
    const inSight = (x, z) => { const d = Math.hypot(x - p.x, z - p.z); return d >= 10 && d <= 30 && per.clearLine(x, z, p); };
    let at = this.vantages.filter((v) => inSight(v.x, v.z)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    if (!at) {   // no named vantage in sight: any spot of floor in sight of you, 12 to 18 m off
      for (let r = 12; r <= 18 && !at; r += 1) for (let k = 0; k < 24 && !at; k++) {
        const a = (k / 24) * Math.PI * 2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
        if (this.grid.isWalkable(x, z) && inSight(x, z)) at = { key: 'gym-spot', light: 'dark', x, z };
      }
    }
    if (!at) return false;
    const den = [...this.dens].sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0];
    Object.assign(ai, { revealed: true, revealedAt: ai.revealedAt ?? -999, windows: 99, grateShown: true, scares: 0, shown: true, lureMissAt: null, spook: { level: 0 } });
    ai.vantage = { key: at.key, light: at.light, den, x: at.x, z: at.z }; ai.lastVantage = at.key;
    ai.agent.x = at.x; ai.agent.z = at.z; ai.agent.path = null; ai.agent.stop?.();
    ai.mesh.position.set(at.x, 0, at.z); ai.mesh.visible = true;
    ai.setState('linger', 'gym respawn'); ai.lingerLeft = TUNNEL_MONSTER.linger; ai.lingerTime = 0;
    // #294 The gym shows the real arrival: from its den, out of your sight (or up out of a drain), creeping in.
    ai.p ??= p;   // (before its first update)
    if (creep) { ai.riseLeft = 0; ai.comeOut?.({ ...ai.vantage, key: at.key }); this.respawnHow = ai.comeOutHow; }
    return at.key;
  }

  /** For the camera: the creature as a photo subject while it's out. */
  subjects() {
    const m = this.ai.mesh;
    if (!m.visible) return [];
    return [{ id: 'tunnel-monster', name: 'the tunnel creature', object3d: m, center: m.position.clone().setY(0.8), radius: 0.6,
      base: m.position.clone(), height: TUNNEL_PROFILE.height }];
  }
}

/** A caged work lamp still burning over a vantage: dim, warm, a small pool of light. */
function addWorkLamp(scene, v) {
  const g = new THREE.Group(); g.name = `work-lamp:${v.key}`;
  const cage = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.22), new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.8, wireframe: true }));
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffc070 }));
  const light = new THREE.PointLight(0xffb060, 4.5, 11, 1.4);   // #189 a touch stronger: the lure's photo is lit by it
  light.name = `work-lamp:${v.key}`;   // its floor pool (#185) carries this name
  g.add(cage, bulb, light);
  g.position.set(v.x, 2.7, v.z);
  scene.add(g);
  return g;
}
