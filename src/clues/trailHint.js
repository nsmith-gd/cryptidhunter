// Pure helpers for reading a clue: which way the cryptid went and how fresh it is.
// World convention: north = -Z, east = +X. Heading 0 = north, clockwise, radians.

export const COMPASS = [
  'north', 'north-east', 'east', 'south-east',
  'south', 'south-west', 'west', 'north-west',
];

/** Heading in radians (0 = north, clockwise, 0..2PI) for a world-space delta. */
export function headingOf(dx, dz) {
  const a = Math.atan2(dx, -dz);
  return a < 0 ? a + 2 * Math.PI : a;
}

/** Nearest compass octant index 0..7 for a heading in radians. */
export function octantOfHeading(h) {
  return ((Math.round(h / (Math.PI / 4)) % 8) + 8) % 8;
}

export function compassName(dx, dz) {
  return COMPASS[octantOfHeading(headingOf(dx, dz))];
}

/**
 * The point `dist` metres further along a route (array of {x, z}) from index `from`,
 * or the route's end (where the cryptid is now) if the route is shorter.
 */
export function pointAhead(path, from, dist) {
  let left = dist;
  for (let i = Math.max(0, from); i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1];
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    if (seg >= left) {
      const t = seg > 0 ? left / seg : 0;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
    }
    left -= seg;
  }
  return path[path.length - 1];
}

/** Index of the route point nearest (x, z). */
export function nearestIndex(path, x, z) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < path.length; i++) {
    const d = (path[i].x - x) ** 2 + (path[i].z - z) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/** Freshness wording from a clue's age (seconds). */
export function freshness(age) {
  if (age < 30) return 'Very fresh';
  if (age < 90) return 'Fresh';
  if (age < 180) return 'A few minutes old';
  return 'Old';
}

// #398 Tracker's reads. The level fast-forwards the cryptid's walk at FLOW.prerollSpeed, far quicker than it really
// grazes along; each sign it left on that walk carries `head`, the extra seconds that makes up (TRACKER.scale x the
// fast-forwarded time), so a sign's story age (storyAge) is how long ago it really walked past. Signs it leaves during
// play have no head: their age is the real one.
export const TRACKER = {
  scale: 20,                              // its real pace is ~1/20 of the fast-forward (4.5 m/s -> a ~0.23 m/s grazing creep)
  bands: [[900, 'Still damp, very close'], [2700, 'Fresh, minutes'], [7200, 'This afternoon'], [Infinity, 'Old, hours']],   // s: <15 min, <45 min, <2 h
  crisp: 900, faded: 7200,               // freshness 1 up to 15 min old, down to 0 at 2 h (how bright a sign looks)
};
/** #398 Seconds since it really left the sign. */
export const storyAge = (clue) => (clue?.age ?? 0) + (clue?.head ?? 0);
/** #398 The read of a sign's age: 'Still damp, very close' / 'Fresh, minutes' / 'This afternoon' / 'Old, hours'. */
export function ageRead(seconds) { return TRACKER.bands.find(([s]) => seconds < s)[1]; }
/** #398 0..1, how fresh a sign looks (1 crisp and bright, 0 faded and dull). */
export function freshLook(seconds) { return Math.max(0, Math.min(1, (TRACKER.faded - seconds) / (TRACKER.faded - TRACKER.crisp))); }
/** #398 'walking' | 'grazing' | 'fleeing' -> the gait read. */
export function gaitRead(gait) {
  return gait === 'fleeing' ? 'Dug in deep and thrown wide: it was running.' : gait === 'grazing' ? 'Trampled round in a small circle: it stood here grazing.' : 'An even, easy stride: it was walking.';
}
/** #398 Mm:ss or h:mm for the gym's readout. */
export function fmtAge(seconds) {
  const m = Math.floor(seconds / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`;
}

const NOUN = { grazed: 'flattened grass', scuff: 'scuffed moss', footprint: 'footprint', hair: 'hair', scratch: 'scratch marks', branch: 'snapped branch', scat: 'droppings', deerTrack: 'hoof prints', foxTrack: 'paw prints', owlFeather: 'feather', wingDust: 'dusty scales', shoreTrace: 'flattened reeds' };

/**
 * Hint for a clue: "Fresh footprint, heading north-east."
 * @param {{type, age, origin:{x,z}}} clue
 * @param {{x,z}} ahead where the route leads from this clue (see pointAhead)
 */
export function clueHint(clue, ahead) {
  const dx = ahead.x - clue.origin.x, dz = ahead.z - clue.origin.z;
  const noun = NOUN[clue.type] ?? clue.type;
  if (Math.hypot(dx, dz) < 1.5) return `${freshness(clue.age)} ${noun}. It was here moments ago. It's close.`;
  return `${freshness(clue.age)} ${noun}, heading ${compassName(dx, dz)}.`;
}

/** Hint when the cryptid that left the clue is gone from the level. */
export function coldHint(clue) {
  return `${freshness(clue.age)} ${NOUN[clue.type] ?? clue.type}. The trail has gone cold.`;
}
