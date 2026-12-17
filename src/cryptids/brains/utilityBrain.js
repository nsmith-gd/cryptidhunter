import { OK, RUN, FAIL } from './bt.js';
import { DangerLadder, onEscapeLine } from '../dangerLadder.js';
import { GougerHunt, GOUGER_HUNT, hitAllowed } from '../gougerHunt.js';   // #460; #466 the fire and seated-hit rules

// Shared data-driven behaviour (GDD 5.2-5.3, #86). Any species without signature rules runs on
// this: its profile supplies TRAITS (hidden, 0..1) and the ACTIONS its species adapter enables,
// and every tick the brain scores each eligible action:
//   score = weighted need + stimulus confidence + species priority - risk - switching cost
// It keeps the current action until a rival beats it by the hysteresis margin, after a minimum
// commitment; an urgent safety interrupt (something frightening right on top of it) skips both.
//
// Action library (shared): roam, feed, investigate (last-known cue), observe, flee, warn, pursue,
// return (disengage home). A species lists the ones it may use in profile.actions.

export const DEFAULT_TRAITS = Object.freeze({
  alertness: 0.5,      // how quickly a faint cue makes it suspicious (scales investigate need)
  fear: 0.6,           // avoidance / retreat propensity
  curiosity: 0.5,      // investigation priority for unfamiliar cues
  aggression: 0.1,     // confrontation threshold
  territoriality: 0,   // attachment to its home range (warns / returns)
  habituation: 0.25,   // per fruitless check of the same kind of cue, how much less it cares (bounded)
});

export const UTILITY = Object.freeze({
  hysteresis: 0.12,    // a rival must beat the current action's score by this much
  minCommit: 1.5,      // seconds before a voluntary switch
  urgentDistance: 4,   // metres: a detected player this close interrupts anything (fear permitting)
  habituationCap: 0.8,
});

/** Traits for a profile: explicit ones, else derived from its older behaviour block. */
/** #130 How hard it shadows you (0 far .. 1 near): dusk and depth; #421 for a nocturnal one, how dark it is (and depth). */
function stalkPull(c, ctx) {
  if (c.profile.nocturnal && ctx.night != null) return Math.min(1, ctx.night * (0.75 + 0.25 * (ctx.depth ?? 0)));
  return Math.min(1, Math.max(ctx.dusk ?? 0, ctx.depth ?? 0));
}

export function traitsFor(profile) {
  const b = profile.behavior ?? {};
  const derived = b.onDetect === 'aggress' ? { fear: 0.1, aggression: 0.9 } : {};
  return { ...DEFAULT_TRAITS, ...derived, ...(profile.traits ?? {}) };
}

const DEFAULT_ACTIONS = ['roam', 'feed', 'investigate', 'observe', 'display', 'flee', 'pursue', 'return'];
/** #422 Is the player sprinting at it, inside its bluff range and closing (and the last bluff long enough ago)? */
export function rushedBy(c) {
  const Bf = c.profile.bluff, pl = c.perception?.player; if (!Bf || !pl?.sprinting || !(c.playerDistance < Bf.within)) return false;
  if (c.clock - (c.lastBluff ?? -1e9) < Bf.cooldown) return false;
  const dx = c.agent.x - pl.position.x, dz = c.agent.z - pl.position.z, d = Math.hypot(dx, dz) || 1;
  const closing = ((pl.velocity?.x ?? 0) * dx + (pl.velocity?.z ?? 0) * dz) / d;   // m/s straight at it
  return closing >= Bf.closing;
}
/** #345 Is the player inside this cryptid's personal space (profile.personalSpace, 0 = none)? */
export const inPersonalSpace = (c) => (c.profile.personalSpace ?? 0) > 0
  && c.playerDistance < c.profile.personalSpace * (c.perception?.player?.inCover ? (c.perception.cfg?.coverSpace ?? 0.5) : 1);   // #422 hidden in cover: it only startles at half the range

export function utilityBrain(c) {
  const T = traitsFor(c.profile);
  const enabled = new Set(c.profile.actions ?? DEFAULT_ACTIONS);
  const pc = () => c.perception;
  const B = () => c.profile.behavior;
  const habit = new Map();    // cue class -> fruitless checks (habituation, bounded)
  const hab = (k) => Math.min(UTILITY.habituationCap, (habit.get(k) ?? 0) * T.habituation);
  const lureNear = () => {
    if (!c.lureSource) return null;
    let best = null, bestD = c.profile.lureRange;
    for (const l of c.lureSource.lures()) {
      if (l.gone || (l.claimedBy && l.claimedBy !== c) || c.unreachable.has(l)) continue;
      const d = Math.hypot(l.x - c.agent.x, l.z - c.agent.z);
      if (d < bestD) { best = l; bestD = d; }
    }
    return best ? { lure: best, d: bestD } : null;
  };
  const cue = () => {     // the strongest unexplained cue it remembers (not the player in plain view)
    const m = pc().recall({ source: 'player' }) ?? pc().recall();
    if (!m || m.confidence < 0.15) return null;
    return m;
  };
  const awayFromHome = () => Math.hypot(c.agent.x - c.home0.x, c.agent.z - c.home0.z);
  c.home0 ??= { ...c.home };      // where its range is centred (roaming re-homes, territory doesn't)
  // #434 The danger ladder (profile.ladder): what you do moves it unaware -> alert -> display -> attack; the stage picks
  // the action. It replaces the #422 bluff and the #345 huff-and-run, and being detected no longer sends it running.
  const ladder = c.profile.ladder ? (c.ladder = new DangerLadder(c.profile.ladder)) : null;
  const ladderInputs = () => {
    const pl = pc().player, d = c.playerDistance;
    let closing = 0;
    if (pl?.position && d < Infinity) {
      const dx = c.agent.x - pl.position.x, dz = c.agent.z - pl.position.z, n = Math.hypot(dx, dz) || 1;
      closing = ((pl.velocity?.x ?? 0) * dx + (pl.velocity?.z ?? 0) * dz) / n;
    }
    return { distance: d, hear: pc().hearLevel ?? 0, sees: !!pc().seen, observed: !!pc().observed, closing, crouching: !!pl?.crouching, still: !!pc().still, stillDrain: c.profile.stillness?.threatDrain,
      onEscape: !!pl?.position && !!c.slopeHere && onEscapeLine(c.agent, pl.position, c.slopeHere()) };
  };
  const LADDER_ACTION = [null, 'alert', 'display', 'attack'];
  // #460 Territorial: inside its territory (or pushed to its display) it plays the threat display and then hunts you
  // for the rest of the trip (gougerHunt.js); while hostile the hunt drives it and the ladder stands aside.
  const hunt = c.profile.hunt ? (c.hunt = new GougerHunt(c, c.profile.hunt, c.huntEnv ??= {})) : null;
  const territorial = () => !!hunt && !hunt.phase && c.p && c.state !== 'flee' && !c.leavingAtDawn
    && ((c.playerDistance < hunt.cfg.territory && pc().detected) || (ladder && ladder.stage >= 2));

  // Each action: eligible(), score(), start(), tick() -> RUN | OK (done).
  const A = {
    roam: {
      score: () => 0.2,
      start: () => { if (c.state !== 'roam') c.enterRoam(c.lastWhy === 'back home' ? 'back home' : 'nothing going on'); },
      tick: () => { c.tickRoam(c.dt); return RUN; },
    },
    feed: {
      eligible: () => !!lureNear() || !!c.lure,
      score: () => 0.45 + 0.25 * (1 - T.fear) + (B().baitPull ?? 0) - (pc().detected ? 0.4 : 0),   // #356 baitPull: a grazer drops what it's doing for food
      start: () => { if (!c.lure) c.findLure(); },
      tick: () => { if (!c.lure) return OK; c.tickInvestigate(c.dt); return c.lure ? RUN : OK; },
    },
    investigate: {
      eligible: () => !pc().detected && !!cue(),
      score: () => {
        const m = cue();
        if (!m) return 0.3;          // still walking to a cue it has since forgotten: finish the look
        return T.curiosity * (0.3 + 0.7 * m.confidence) * (0.6 + T.alertness * 0.8) + 0.1 * Math.min(1, m.intensity * 3)
          - T.fear * 0.15 - hab(m.channel);
      },
      start: () => {
        const m = cue();
        if (!m) return;
        c.investigating = m;
        c.enterInvestigateNoise({ x: m.x, z: m.z }, c.stage === 'lost' ? 'checking where it lost you' : `${m.channel === 'acoustic' ? 'heard' : 'sensed'} something`);
        c.lookLeft = B().lookAround;
      },
      tick: () => {
        if (c.state !== 'investigate') {   // reached it and found nothing: that kind of cue matters less now
          const k = c.investigating?.channel; if (k) habit.set(k, (habit.get(k) ?? 0) + 1);
          if (c.investigating) c.investigating.confidence = 0;
          const m = c.investigating; if (m) pc().memory = pc().memory.filter((r) => r !== m);
          c.investigating = null;
          return OK;
        }
        c.tickInvestigate(c.dt);
        return RUN;
      },
    },
    observe: {
      eligible: () => pc().seen && pc().awareness >= B().observeAt && c.observeCooldown <= 0 && !pc().detected,
      score: () => T.curiosity * 0.7 + pc().awareness * 0.3 - T.fear * 0.25 + 0.15,
      start: () => c.enterObserve('glimpsed something'),
      tick: () => { if (c.state !== 'observe') return OK; c.tickObserve(c.dt, c.p); return c.state === 'observe' ? RUN : OK; },
    },
    flee: {
      eligible: () => (!ladder && pc().detected) || (c.state === 'flee' && (c.playerDistance < c.profile.fleeSafeDistance || pc().detected)),   // #434 on the ladder it bolts only when the ladder sends it
      score: () => T.fear * (0.6 + 0.4 * pc().awareness) + (c.playerDistance < 10 ? 0.25 : 0) - T.aggression * 0.3 + (c.state === 'flee' ? 0.2 : 0),
      start: () => { c.flees++; c.enterFlee(c.p, 'detected you'); },
      tick: () => {
        if (c.playerDistance > c.profile.fleeSafeDistance && !pc().detected) { c.enterRoam('lost you'); return OK; }
        c.tickFlee(c.dt, c.p); return RUN;
      },
    },
    // Bluff (#422): rushed by a sprinting player it stops fleeing, rears up, charges to ~2 m and peels off downslope.
    // Loud, never a touch: the level turns the events into the fear spike, the camera jolt and the knock-back.
    bluff: {
      eligible: () => rushedBy(c),
      score: () => 5,
      start: () => {
        c.releaseLure(); c.agent.stop(); c.lastBluff = c.clock; c.bluffPhase = 'rear'; c.bluffs = (c.bluffs ?? 0) + 1;
        c.setState('bluff', 'rushed: rears up'); c.emit('bluff-rear', { distance: c.playerDistance, x: c.agent.x, z: c.agent.z });
      },
      tick: () => {
        const Bf = c.profile.bluff;
        if (c.bluffPhase === 'rear') {
          c.faceToward(c.p.x, c.p.z, c.dt, 10);
          c.rear = Math.min(1, c.stateTime / 0.25);
          if (c.stateTime >= Bf.rearTime) { c.bluffPhase = 'rush'; c.rushT = 0; c.setState('bluff', 'bluff charge'); c.emit('bluff-charge', { distance: c.playerDistance, x: c.agent.x, z: c.agent.z }); }
          return RUN;
        }
        c.rear = Math.max(0, (c.rear ?? 0) - c.dt * 4);
        c.rushT += c.dt;
        const dx = c.p.x - c.agent.x, dz = c.p.z - c.agent.z, d = Math.hypot(dx, dz) || 1;
        if (d <= Bf.stopAt || c.rushT > Bf.maxRush) {
          c.rear = 0; c.peelDown = true; c.flees++;
          // it pulls up and swings off to the side (never on through you): its run picks up from a standstill
          const side = Math.sin(c.agent.heading - Math.atan2(-dx, -dz)) >= 0 ? 1 : -1;
          c.agent.heading = Math.atan2(-dx, -dz) + side * Math.PI * 0.6; c.agent.currentSpeed = 0;
          c.emit('bluff-peel', { distance: d, x: c.agent.x, z: c.agent.z });
          c.enterFlee(c.p, 'bluff charge: peels off downslope');
          return OK;
        }
        const step = Math.min(d - Bf.stopAt + 0.05, Bf.speed * c.dt), nx = c.agent.x + dx / d * step, nz = c.agent.z + dz / d * step;
        c.agent.heading = Math.atan2(-dx, -dz); c.agent.currentSpeed = Bf.speed;
        if (c.agent.grid.isWalkable(nx, nz)) { c.agent.x = nx; c.agent.z = nz; }
        else c.rushT = Bf.maxRush + 1;   // something in the way: it breaks off there
        return RUN;
      },
    },
    // Display (#345, shared): you stepped inside its personal space. It stops, turns side-on to you (showing its size),
    // huffs and stamps for behavior.displayTime, then flees (along the slope for contour fleers). Never an attack.
    // #434 Ladder stage 1: it freezes, lifts its head and flicks its ears, watching you.
    alert: {
      eligible: () => !!ladder && ladder.stage === 1,
      score: () => 4,
      start: () => { c.releaseLure(); c.agent.stop(); c.rear = 0; c.setState('alert', `alert: ${ladder.why.filter((w) => !/looking away|crouched|backing/.test(w)).join(', ') || 'something'}`); c.emit('ear-flick', { distance: c.playerDistance, x: c.agent.x, z: c.agent.z }); c.flickT = 0; },
      tick: () => {
        if (ladder.stage !== 1) return OK;
        c.agent.stop(); c.faceToward(c.p.x, c.p.z, c.dt, 2);
        c.rear = Math.max(0, (c.rear ?? 0) - c.dt * 2);
        if ((c.flickT += c.dt) > 2.2) { c.flickT = 0; c.emit('ear-flick', { distance: c.playerDistance, x: c.agent.x, z: c.agent.z }); }
        return RUN;
      },
    },
    // #434 Ladder stage 3: it charges along the slope at you and, if it reaches you, hits you; then it flees downslope.
    attack: {
      eligible: () => !!ladder && ladder.stage === 3,
      score: () => 6,
      start: () => {
        c.releaseLure(); c.agent.stop(); c.rear = 0; c.chargeT = 0; c.selfMove = true; c.attacks = (c.attacks ?? 0) + 1;
        c.setState('charge', 'attack: charging'); c.emit('gouger-charge', { distance: c.playerDistance, x: c.agent.x, z: c.agent.z });
      },
      tick: () => {
        const K = ladder.cfg.charge;
        c.chargeT += c.dt;
        const dx = c.p.x - c.agent.x, dz = c.p.z - c.agent.z, d = Math.hypot(dx, dz) || 1;
        const done = (hit) => {
          c.selfMove = false; c.peelDown = true; c.flees++; ladder.reset(0);
          const side = Math.sin(c.agent.heading - Math.atan2(-dx, -dz)) >= 0 ? 1 : -1;
          c.agent.heading = Math.atan2(-dx, -dz) + side * Math.PI * 0.6; c.agent.currentSpeed = 0;
          if (hit) { const up = c.slopeHere?.(c.p.x, c.p.z) ?? { ux: 0, uz: 0, slope: 0 }; c.hits = (c.hits ?? 0) + 1;
            ladder.startCooldown(c.profile.postHitCooldownSec ?? 0);   // #442 one hit, then it backs off
            c.emit('gouger-hit', { distance: d, x: c.agent.x, z: c.agent.z, fromX: dx / d, fromZ: dz / d, downX: -up.ux, downZ: -up.uz, slope: up.slope }); }
          else c.emit('gouger-miss', { distance: d, x: c.agent.x, z: c.agent.z });
          c.enterFlee(c.p, hit ? 'hit you: bolts downslope' : 'charge missed: bolts');
          return OK;
        };
        if (d <= K.hitWithin) return done(hitAllowed(c));   // #466 never inside a lit fire's radius, never a seated player without the tell
        if (c.chargeT > K.maxTime) return done(false);
        if (c.huntEnv?.fireAt?.(c.agent.x + dx / d * 0.5, c.agent.z + dz / d * 0.5, c.hunt?.cfg.fireRadius ?? GOUGER_HUNT.fireRadius)) return done(false);   // #466 pulls up at the firelight
        const step = Math.min(d, K.speed * c.dt), nx = c.agent.x + dx / d * step, nz = c.agent.z + dz / d * step;
        c.agent.heading = Math.atan2(-dx, -dz); c.agent.currentSpeed = K.speed;
        // committed: the last few metres it follows through whatever the nav grid says (you're standing there)
        if (d < 3 || c.agent.grid.isWalkable(nx, nz)) { c.agent.x = nx; c.agent.z = nz; } else return done(false);
        return RUN;
      },
    },
    display: {
      eligible: () => (ladder ? ladder.stage === 2 : inPersonalSpace(c)) && c.state !== 'flee',
      score: () => 3,
      start: () => {
        c.releaseLure(); c.agent.stop(); c.setState('display', ladder ? 'warning display: side-on, rears and stamps' : 'you came too close'); c.emit('huff', { distance: c.playerDistance, x: c.agent.x, z: c.agent.z }); c.stampT = 0;
        // #434 which way it turns side-on is picked once (re-picking each tick jittered it in place when it started square on to you)
        const dx = c.p.x - c.agent.x, dz = c.p.z - c.agent.z; c.displaySide = Math.sin(c.agent.heading - Math.atan2(-dx, -dz)) >= 0 ? 1 : -1;
      },
      tick: () => {
        if (ladder) {   // #434 side-on, reared up on its long downhill legs, huffing and stamping
          if (ladder.stage !== 2) { c.rear = 0; return OK; }
          c.tellAt = c.clock;   // #466 the warning display is the tell (a seated player can only be hit after it)
          const dx = c.p.x - c.agent.x, dz = c.p.z - c.agent.z, side = c.displaySide ?? 1;
          c.faceToward(c.agent.x - dz * side, c.agent.z + dx * side, c.dt, 6);
          c.rear = Math.min(0.55, (c.rear ?? 0) + c.dt * 2);
          if ((c.stampT += c.dt) > 0.9) { c.stampT = 0; c.emit('huff', { distance: c.playerDistance, x: c.agent.x, z: c.agent.z, stamp: true }); }
          if (c.stateTime < ladder.cfg.displayTime) return RUN;
          c.rear = 0; c.flees++; ladder.reset(0); c.enterFlee(c.p, 'warned you off: bolts along the slope'); return OK;
        }
        // Side-on: face a point 90 degrees round from you (whichever way it's already nearer to).
        const dx = c.p.x - c.agent.x, dz = c.p.z - c.agent.z, side = c.displaySide ?? 1;
        c.faceToward(c.agent.x - dz * side, c.agent.z + dx * side, c.dt, 6);
        if (c.stateTime < (B().displayTime ?? 1.4)) return RUN;
        c.flees++; c.enterFlee(c.p, 'too close: huffed and bolted'); return OK;
      },
    },
    warn: {
      eligible: () => pc().detected && T.territoriality > 0 && awayFromHome() < c.profile.roamRadius && c.clock - (c.lastWarn ?? -99) > 20,
      score: () => T.territoriality * 0.8 + T.aggression * 0.2,
      start: () => { c.lastWarn = c.clock; c.releaseLure(); c.agent.stop(); c.setState('warn', 'you are in its territory'); c.emit('warn', { x: c.agent.x, z: c.agent.z }); },
      tick: () => { c.faceToward(c.p.x, c.p.z, c.dt, 4); return c.stateTime < 2.5 ? RUN : OK; },
    },
    pursue: {
      eligible: () => pc().detected || c.state === 'aggress',
      score: () => {
        if (c.state === 'aggress') return 2;   // committed until tickAggress gives up
        const b = B();
        const cornered = b.turnWithin > 0 && c.playerDistance <= b.turnWithin ? 0.6 : 0;
        const fedUp = b.turnAfterFlees > 0 && c.flees >= b.turnAfterFlees ? 0.6 : 0;
        const turf = T.territoriality * (awayFromHome() < c.profile.roamRadius ? 0.25 : 0) * ((c.lastWarn ?? -99) > -99 ? 1 : 0);
        return T.aggression * (0.5 + 0.5 * pc().awareness) + cornered + fedUp + turf;
      },
      start: () => c.enterAggress(c.playerDistance <= (B().turnWithin || -1) ? 'cornered' : 'detected you'),
      tick: () => { if (c.state !== 'aggress') return OK; c.tickAggress(c.dt, c.p); return c.state === 'aggress' ? RUN : OK; },
    },
    // Stalk (#130, GDD 5.3 action library): shadow the player from cover while unobserved, at a
    // distance that shrinks as dusk falls and as they go deeper (level context). Watched, it freezes;
    // watched too long or approached, it bolts. Species tune it with profile.stalk.
    stalk: {
      eligible: () => !!c.profile.stalk && !pc().detected && c.playerDistance < c.profile.stalk.range && (c.state === 'stalk' || !pc().observed)
        && (c.context?.()?.depth ?? 1) >= (c.profile.stalk.minDepth ?? 0)   // only once you're into its woods
        && !c.lyingUp,   // #421 a nocturnal one doesn't come out after you by day
      score: () => {
        const ctx = c.context?.() ?? {}, pull = stalkPull(c, ctx);
        return 0.3 + 0.3 * pull + T.curiosity * 0.2 + (c.state === 'stalk' ? 0.1 : 0);
      },
      start: () => { c.releaseLure(); c.setState('stalk', 'shadowing you'); c.stalkReplan = 0; c.watchedFor = 0; c.stalkSide = null; },
      tick: () => {
        const S = c.profile.stalk, ctx = c.context?.() ?? {}, pull = stalkPull(c, ctx);
        const want = S.far + (S.near - S.far) * pull;
        c.stalkWant = want;
        if (pc().observed) {             // you're looking right at it: it freezes, then decides
          c.agent.stop();
          c.faceToward(c.p.x, c.p.z, c.dt, 2);
          c.watchedFor += c.dt;
          if (!c.seenStalking) { c.seenStalking = true; c.emit('stalk-seen', { distance: c.playerDistance }); }
          const low = !!c.perception.player?.crouching;   // #345 crouched (behind cover): it holds still far longer
          const hold = low ? (S.holdStareCrouched ?? S.holdStare) : S.holdStare, startle = low && c.profile.personalSpace ? 0 : S.startle;
          if (c.playerDistance < startle || c.watchedFor > hold) { c.flees++; c.enterFlee(c.p, 'you saw it'); return OK; }
          return RUN;
        }
        c.watchedFor = Math.max(0, c.watchedFor - c.dt * 0.5);
        c.stalkReplan -= c.dt;
        if (c.stalkReplan <= 0 || !c.agent.hasPath) {
          c.stalkReplan = 1.5;
          // A spot `want` metres from you on its own side, held to its contour height.
          // #443 off one shoulder, not straight behind: its own side pulled toward your flank (one side per stalk), so
          // what it snaps and rustles comes from beside you; out there it's also out of your view as you walk.
          let dx = c.agent.x - c.p.x, dz = c.agent.z - c.p.z, d = Math.hypot(dx, dz) || 1;
          const yaw = c.perception?.player?.yaw;
          if (yaw != null) { c.stalkSide ??= c.rand() < 0.5 ? -1 : 1; dx = dx / d + Math.cos(yaw) * c.stalkSide * 1.4; dz = dz / d - Math.sin(yaw) * c.stalkSide * 1.4; d = Math.hypot(dx, dz) || 1; }
          const t = c.contourPoint ? c.contourPoint(0.01, 1, { x: c.p.x + (dx / d) * want, z: c.p.z + (dz / d) * want }) : { x: c.p.x + (dx / d) * want, z: c.p.z + (dz / d) * want };
          const sp = c.agent.grid.sample(t.x, t.z, 4);
          if (sp) c.agent.setDestination(sp.x, sp.z);
        }
        c.agent.speed = c.profile.roamSpeed * (c.playerDistance > want + 10 ? 2.4 : 1.1);
        return RUN;
      },
    },
    return: {
      eligible: () => awayFromHome() > (c.lyingUp ? c.profile.nocturnal.dayRange * 2.5 : c.profile.roamRadius * (T.territoriality > 0 ? 1.3 : 1.8)) && !pc().detected,   // #421 by day it keeps to its bed
      score: () => 0.3 + T.territoriality * 0.4,
      start: () => {
        c.releaseLure();
        c.setState('return', 'heading back to its range');
        c.agent.speed = c.profile.roamSpeed * 1.2;
        const s = c.agent.grid.sample(c.home0.x, c.home0.z, 4);
        if (s) c.agent.setDestination(s.x, s.z);
      },
      tick: () => {
        if (!c.agent.hasPath || awayFromHome() < 3) { c.home = { ...c.home0 }; c.enterRoam('back home'); return OK; }
        return RUN;
      },
    },
  };

  let current = null, since = 0;
  const scores = {};
  const brain = {
    path: [], scores,
    get pathText() { return this.path.join(' › '); },
    get current() { return current; },
    /** #422 Drop whatever it was doing (the gym moving it somewhere new). */
    reset() { current = null; since = 0; c.selfMove = false; c.rear = 0; ladder?.reset(0); },
    tick() {
      since += c.dt;
      if (hunt && (hunt.active || territorial())) {   // #460
        if (current) { current = null; since = 0; }
        if (!hunt.phase) { ladder?.reset(0); hunt.enter(c.playerDistance < hunt.cfg.territory ? 'you came into its territory' : 'you pushed it too far'); }
        hunt.tick(c.dt);
        ladder?.cool(c.dt);
        this.path = [c.profile.name, `hunt ${hunt.phase ?? 'over'}`, ...(hunt.toCharge != null ? [`charge in ${hunt.toCharge.toFixed(0)} s`] : [])];
        return this.path;
      }
      if (ladder) {   // #434 not while it's running off (or charging: the meter holds)
        ladder.cool(c.dt);   // #442 the post-hit cooldown runs down whatever it's doing
        if (c.state === 'flee' || c.leavingAtDawn) { if (ladder.stage) ladder.reset(0); else ladder.threat = Math.max(0, ladder.threat - c.dt * 0.2); }
        else ladder.update(c.dt, ladderInputs());
      }
      for (const k of Object.keys(scores)) delete scores[k];
      let best = null, bestS = -Infinity;
      for (const [id, a] of Object.entries(A)) {
        // The action under way stays in the running until it finishes, even if what started it has passed.
        if (!enabled.has(id) || (id !== current && a.eligible && !a.eligible())) continue;
        const s = a.score();
        scores[id] = +s.toFixed(2);
        if (s > bestS) { best = id; bestS = s; }
      }
      const curS = current != null ? scores[current] : undefined;
      // Urgent safety interrupt: detected and close, and it's the fearful kind.
      const rushed = enabled.has('bluff') && current !== 'bluff' && rushedBy(c);   // #422 sprinting at it: rear and charge, even mid-flight
      const crowded = !ladder && !rushed && current !== 'bluff' && enabled.has('display') && inPersonalSpace(c) && current !== 'display' && current !== 'flee' && c.state !== 'flee';   // #345
      const want = ladder ? LADDER_ACTION[ladder.stage] : null;   // #434 the ladder's stage overrides anything
      const laddered = !!want && current !== want && c.state !== 'flee';
      const urgent = laddered || rushed || crowded || (!ladder && current !== 'bluff' && pc().detected && c.playerDistance < UTILITY.urgentDistance && T.fear > T.aggression && enabled.has('flee') && current !== 'flee');
      const voluntary = curS === undefined || since >= UTILITY.minCommit;
      if (laddered && enabled.has(want)) { current = want; since = 0; A[current].start(); }
      else if (best && best !== current && (urgent || curS === undefined || (voluntary && bestS > curS + UTILITY.hysteresis))) {
        if (urgent) best = laddered ? want : rushed ? 'bluff' : crowded ? 'display' : 'flee';
        current = best; since = 0;
        A[current].start();
      }
      if (current) {
        const r = A[current].tick();
        if (r === OK) { current = null; since = 0; }
      }
      this.path = [c.profile.name, current ?? 'idle', ...(urgent ? ['urgent'] : []), ...(ladder ? [`ladder ${ladder.name} ${ladder.threat.toFixed(2)}`] : [])];
      return this.path;
    },
  };
  return brain;
}

export { OK, RUN, FAIL };
