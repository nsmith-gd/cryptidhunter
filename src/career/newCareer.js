// New Career (#176): a real career on the actual save, starting the way the GDD says (GDD 7: "The
// player begins with $250 CAD, an owned personal car and the fixed tutorial kit"; L01 is the first
// trip). Headless: works on a Camp (hunt/camp.js), which owns the save.
//
//   fresh ledger      the opening $250 (economy/ledger.js), nothing else
//   fresh L01 record  freshL01(): no attempts, not cleared, nothing unlocked, no apartment purchases
//   the kit           the nine L01.kit items, owned from the start
//
// Level 1 (tunnel.html, no options) then charges the $25 trip once on entry and runs the first-attempt
// stair collapse, exactly as for any career.

import { freshL01, L01 } from '../l01/tutorialCareer.js';

/** Is there a career on this save worth warning about before it's replaced? */
export function hasCareer(camp) {
  const s = camp.state;
  return !!s.career || (s.l01?.attempts ?? 0) > 0 || (s.hunts?.length ?? 0) > 0 || camp.ledger.tx.some((t) => t.kind !== 'start');
}

/** Replace whatever is on the save with a brand-new career. Returns a summary for the screen. */
export function startNewCareer(camp, { now = Date.now() } = {}) {
  camp.reset();                                   // a new ledger (the $250 opening balance only) and fresh camp state
  camp.state.l01 = freshL01();
  camp.state.kit = [...L01.kit];                  // the hand-me-down kit, owned
  camp.state.career = { startedAt: now, version: 1 };
  camp.save();
  return { cash: camp.ledger.cash, kit: camp.state.kit };
}

/** One line for the menu's Continue button. */
export function careerLine(camp) {
  const l = camp.state.l01 ?? {};
  const where = l.cleared ? 'Level 1 cleared' : (l.attempts ?? 0) > 0 ? 'in the Cabbagetown tunnels' : 'about to go down the tunnels';
  return `$${(camp.ledger.cash / 100).toFixed(0)} · ${where}`;
}

// The premise (#176): two short cards between the menu and the tunnels. GDD 11.1: "An ordinary Toronto
// resident pursues a strange local sighting." The newsletter in Level 1 then makes the editor's offer.
export const PREMISE_CARDS = [
  { title: 'TORONTO', body: [
    'You are nobody in particular: a spare room in Cabbagetown, $250 in savings and a shelf of hand-me-down gear.',
    'For years you\'ve read every sighting report in the city. You\'ve never seen anything yourself.',
  ] },
  { title: 'TONIGHT', body: [
    'A neighbour swears something lives in the old service tunnels under the park: eyes in the dark, a smell like wet fur.',
    'You pack what you own, set aside $25 for the night\'s costs, and go down the maintenance stair to see for yourself.',
  ] },
];
