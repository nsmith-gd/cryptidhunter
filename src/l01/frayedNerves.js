// #321 Fear climbs faster when you're hungry or thirsty. While a reserve is low (the bottom band, 25 or
// under), every RISE in fear (the dark climb, its stare, scares) is multiplied: x1.25 for one, x1.5 for
// both. Falls are untouched: a lamp, a bulb and the torch ease fear exactly as before. The heartbeat
// (#301) reads `frayed` so you can hear it: it beats faster while your nerves are frayed.

export const NERVES = { low: 25, one: 1.25, both: 1.5 };

/** hunger, thirst: the reserves 0..100. Returns { mul, frayed 0..1, reason } (reason '' when fine). Pure. */
export function nervesFor(hunger, thirst, N = NERVES) {
  const h = hunger <= N.low, t = thirst <= N.low;
  if (h && t) return { mul: N.both, frayed: 1, reason: 'hungry and thirsty: your nerves are fraying' };
  if (h) return { mul: N.one, frayed: 0.5, reason: 'hungry: your nerves are fraying' };
  if (t) return { mul: N.one, frayed: 0.5, reason: 'thirsty: your nerves are fraying' };
  return { mul: 1, frayed: 0, reason: '' };
}
