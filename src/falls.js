// #351 Fall rules: what a drop of h metres onto the ground does to you. Used by a slip off a scramble; the jump ticket
// (#348) can share or replace these numbers.
//   under stumbleFrom   you land on your feet
//   stumbleFrom..       a hard landing: you stumble (a moment on your knees, slowed)
//   sprainFrom..        you land badly: a light sprain (the terrain-injury wound)
export const FALL = { stumbleFrom: 1.8, sprainFrom: 3.4, stumbleTime: 0.9 };

export function fallOutcome(drop, cfg = FALL) {
  if (drop >= cfg.sprainFrom) return 'sprain';
  if (drop >= cfg.stumbleFrom) return 'stumble';
  return 'none';
}
