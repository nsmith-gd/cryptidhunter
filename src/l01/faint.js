// #322 Fainting: the hard limit in Level 1 (it replaces the slow health drain, so threats never kill you).
//   terror  fear at 100 starts a countdown (8 s, #331): the screen edges close in, the heart pounds, a
//           warning says to get into light or back away. Fear back below 90 in that time resets it; while fear
//           is falling (your torch, a lamp, it breaking off) the countdown holds, so doing the right thing
//           always saves you; if not, you faint.
//   body    hunger or thirst at 0, or your core temperature down in the critical band anywhere: a short
//           lead-in (about 5 s) whose warning names the fix (eat, drink, get warm or change), then you faint.
//           Fix it in time (the reserve rising off empty, the core warming back out of the band) and it resets.
// Fainting ends the level through the blackout flow (main.js die()). Pure: no DOM, no audio.

export const FAINT = {
  terror: { at: 99.5, secs: 8, resetBelow: 90 },   // #331 8 s (was 4): the edges close and the heart speeds up over all of it
  leadIn: 5,                 // s of warning before a hunger, thirst or cold faint
  empty: 0.01,               // a reserve at or under this is empty
};

const BODY = ['hunger', 'thirst', 'cold'];

export class Faint {
  constructor(T = FAINT) { this.T = T; this.terror = null; this.body = {}; this.fainted = null; }

  /**
   * dt s; fear 0..100 (easing: it fell this step); hunger, thirst 0..100; cold: core temperature in the critical band (bool).
   * fixes: { hunger, thirst, cold } the words for the fix. Returns { warning, progress 0..1, fainted }.
   */
  update(dt, { fear = 0, easing = false, hunger = 100, thirst = 100, cold = false, fixes = {} } = {}) {
    const T = this.T;
    if (this.fainted) return { warning: null, progress: 1, fainted: this.fainted };
    // Terror: armed at 100, runs while fear stays at or above resetBelow.
    if (this.terror == null && fear >= T.terror.at) this.terror = 0;
    if (this.terror != null) { if (fear < T.terror.resetBelow) this.terror = null; else if (!easing) this.terror += dt; }
    // The body: each cause has its own lead-in.
    const on = { hunger: hunger <= T.empty, thirst: thirst <= T.empty, cold };
    for (const k of BODY) this.body[k] = on[k] ? (this.body[k] ?? 0) + dt : null;
    // Whichever is closest to fainting leads (and names the cause).
    let lead = null;
    if (this.terror != null) lead = { cause: 'terror', p: this.terror / T.terror.secs, left: T.terror.secs - this.terror };
    for (const k of BODY) if (this.body[k] != null) { const p = this.body[k] / T.leadIn; if (!lead || p > lead.p) lead = { cause: k, p, left: T.leadIn - this.body[k] }; }
    if (lead && lead.p >= 1) { this.fainted = lead.cause; return { warning: null, progress: 1, fainted: lead.cause }; }
    if (!lead) return { warning: null, progress: 0, fainted: null };
    const text = lead.cause === 'terror' ? 'You\'re going to faint. Get into light or back away.'
      : `You're going to faint: ${lead.cause === 'hunger' ? 'you\'re starving' : lead.cause === 'thirst' ? 'you\'re parched' : 'you\'re freezing'}. ${fixes[lead.cause] ?? ''}`.trim();
    return { warning: { cause: lead.cause, text, left: Math.max(0, lead.left) }, progress: Math.min(1, lead.p), fainted: null };
  }
}
