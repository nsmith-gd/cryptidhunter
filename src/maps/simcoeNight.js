// #448 Lake Simcoe's overnight clock: you arrive at dusk (7:30 PM), the moonlit lake night is in by 9 PM, and the
// clock runs on through the night to first light at 6 AM. Sleeping in the tent (until dawn) fast-forwards it.
// The light reuses the daylight cycle's keyed grades (maps/daylight.js): one axis u, graded on the clock.
//   u 0 -> 1   7:30 PM dusk -> 9:00 PM night (the map's own moonlit grade)
//   u 1 -> 2   the night holds, 9:00 PM -> 4:30 AM
//   u 2 -> 3   the sky greys to dawn, 4:30 AM -> 6:00 AM
// Pure (no three.js): the map and the tests read it.

const hm = (h, m = 0) => h * 60 + m;

/** The trip clock: 7:30 PM -> 6:00 AM (minutes since midnight; past 24 h is the next morning) over 20 real minutes. */
export const SIMCOE_CLOCK = { startMin: hm(19, 30), endMin: hm(30), seconds: 20 * 60, label: 'dawn', nightMin: hm(21), greyMin: hm(28, 30),
  sleepSpeed: 40 };   // asleep in the tent: 40x (9 PM to 6 AM in about 26 s; every world step still runs)

/** The clock (minutes) -> the grade axis u (0 dusk, 1..2 night, 3 dawn). */
export function simcoeU(mins, C = SIMCOE_CLOCK) {
  if (mins <= C.startMin) return 0;
  if (mins < C.nightMin) return (mins - C.startMin) / (C.nightMin - C.startMin);
  if (mins < C.greyMin) return 1 + (mins - C.nightMin) / (C.greyMin - C.nightMin);
  return Math.min(3, 2 + (mins - C.greyMin) / (C.endMin - C.greyMin));
}

/** How much of the stars show for a u (none at dusk, all night, gone by dawn). */
export function simcoeStars(u) { return u < 0.6 ? 0 : u < 1 ? (u - 0.6) / 0.4 : u <= 2.3 ? 1 : Math.max(0, 1 - (u - 2.3) / 0.5); }

/** Light enough to see by without a torch: the first of the dusk (to about 7:50 PM) and the dawn (from about 5:30 AM). */
export function simcoeLit(u) { return u < 0.25 || u >= 2.65; }

/** The four keyed grades; `night` is the map's own moonlit-lake grade (environment.night). */
export function simcoeKeys(night) {
  const dusk = {   // the sun just down behind the west shore: a warm horizon over a blue lake, still easy to see by
    moonColor: 0xffb47a, moonIntensity: 1.25, moonDir: [-1, 0.18, -0.35],
    ambientSky: 0x6a7290, ambientGround: 0x2a2622, ambientIntensity: 1.05,
    fogColor: 0x54586c, fogDensity: 0.008, skyHorizon: 0xd88a5c, skyZenith: 0x2a3866, moonGlow: 0xff9a5a,
  };
  const dawn = {   // first light from the east: a cool grey lake, a pale peach horizon, no stars
    moonColor: 0xffd2a8, moonIntensity: 1.0, moonDir: [1, 0.16, 0.25],
    ambientSky: 0x8a96ac, ambientGround: 0x34342e, ambientIntensity: 1.0,
    fogColor: 0x7a8494, fogDensity: 0.009, skyHorizon: 0xe6b096, skyZenith: 0x4a6288, moonGlow: 0xffbe94,
  };
  return [[0, dusk], [1, night], [2, night], [3, dawn]];
}
