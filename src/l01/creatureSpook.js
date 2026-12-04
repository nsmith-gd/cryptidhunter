// #227 The tunnel creature's spook level: 0 (calm, curious) .. 1 (it runs). While it's out it reads
// how you move and rises or falls each second, instead of bolting the instant a rule trips.
//   rises:  sprinting, splashing through water, bumping debris (a clatter), your beam straight on it,
//           rushing at it, any loud noise; upright walking adds a little. Each scaled by how near you
//           are (except the beam, which it feels wherever it is lit).
//   falls:  crouch-walking, your torch off or pointed at the floor, standing still.
// At 1 it flees, in sight, to a side passage (main.js plays the scramble). Cornered, it warns instead
// (#200's bluff). The lower it stays, the slower its watch clock runs: a careful approach is a long look.
// Pure: no THREE, so it is unit-tested (tests/creatureSpook.test.js). The gym's sliders write SPOOK.

export const SPOOK = {
  hearRange: 25,      // m: beyond this, your noise doesn't reach it (full effect inside hearRange / 2.5)
  walk: 0.05,         // per s: walking about upright, not crouched
  sprint: 0.6,        // per s: sprinting
  water: 0.3,         // per s: wading or splashing (half if you crouch through it)
  bump: 0.35,         // per clatter: walking into a tin, a crate, a heap of rubble
  beam: 0.9,          // per s: your torch beam straight on it (~1.1 s from calm to running)
  rush: 0.8,          // per s: coming straight at it fast
  loud: 0.5,          // per s: any noise louder than TUNNEL_MONSTER.loud at it (whistle, a shout)
  crouchFall: 0.1,    // per s: crouch-walking (or crouched still)
  darkFall: 0.06,     // per s: torch off, or pointed at the floor
  stillFall: 0.12,    // per s: standing still
  firstPhotoScale: 1,     // before your first creature photo (#188 had 0.4: a free pass; #293: careless play costs the window from the start)
  calmRate: 0.15,     // its watch clock at spook 0 (x real time); at spook 1 it runs at full speed
  lowPitch: -0.45,    // rad: the torch pointed this far down counts as kept low
};

/**
 * One tick. s: { level, why } (mutated and returned). i: what you did this tick:
 *   { dist, speed, sprinting, crouching, inWater: 'dry'|..., beam (0..1, on it), torchOn, torchLow,
 *     rushing (bool), loud (bool), bumps (count since last tick) }.
 * forgiving: no creature photo yet. Returns s with level in [0,1] and why = the biggest riser this tick.
 */
export function spookStep(s, i, dt, { cfg = SPOOK, forgiving = false } = {}) {
  const near = Math.max(0, Math.min(1, (1 - i.dist / cfg.hearRange) * 2.5));
  const moving = i.speed > 0.3;
  const rise = {
    'you walked about': moving && !i.crouching && !i.sprinting ? cfg.walk * near * dt : 0,
    'you sprinted': i.sprinting && moving ? cfg.sprint * near * dt : 0,
    'you splashed through the water': moving && i.inWater && i.inWater !== 'dry' ? cfg.water * (i.crouching ? 0.5 : 1) * near * dt : 0,
    'you knocked into some junk': (i.bumps ?? 0) * cfg.bump * near,
    'your light': (i.beam ?? 0) * cfg.beam * dt,
    'you rushed it': i.rushing ? cfg.rush * dt : 0,
    'your noise': i.loud ? cfg.loud * near * dt : 0,
  };
  let up = 0, why = null, top = 0;
  for (const [k, v] of Object.entries(rise)) { up += v; if (v > top) { top = v; why = k; } }
  if (forgiving) up *= cfg.firstPhotoScale;
  const fall = ((i.crouching ? cfg.crouchFall : 0) + (!i.torchOn || i.torchLow ? cfg.darkFall : 0) + (!moving ? cfg.stillFall : 0)) * dt;
  s.level = Math.max(0, Math.min(1, (s.level ?? 0) + up - (up > 0 ? 0 : fall)));
  if (why) s.why = why;
  s.rising = up > 0;
  return s;
}

/** How fast its watch clock runs at this spook level (1 = real time). */
export const watchRate = (level, cfg = SPOOK) => cfg.calmRate + (1 - cfg.calmRate) * Math.max(0, Math.min(1, level));

// #293 How careful you are (0 careless .. 1 careful), and how fast that runs its watch clock.
//   careful = torch off (or held low) AND standing still or crouched; half credit for one of the two.
//   Your beam on it, sprinting or rushing it: careless, whatever else.
export const CAREFUL = {
  follow: 1.5,        // per s: how quickly the score follows what you're doing
  carefulRate: 0.12,  // its watch clock at full care (x real time): a 5 s linger lasts ~40 s
};
/** The careful target for this tick. i: { speed, crouching, sprinting, torchOn, torchLow, beam, rushing }. Pure. */
export function carefulTarget(i, stillSpeed = 0.3) {
  if ((i.beam ?? 0) > 0 || i.sprinting || i.rushing) return 0;
  const dark = !i.torchOn || !!i.torchLow, quiet = (i.speed ?? 0) < stillSpeed || !!i.crouching;
  return (dark ? 0.5 : 0) + (quiet ? 0.5 : 0);
}
/** Its watch clock rate from your care and its spook: the less careful (or the more spooked), the faster. */
export const lingerRate = (careful, level = 0, cfg = CAREFUL) => Math.max(1 - (1 - cfg.carefulRate) * Math.max(0, Math.min(1, careful)), Math.max(0, Math.min(1, level)));
