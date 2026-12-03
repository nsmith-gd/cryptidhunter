// #273 The first minutes' sound, without a startle.
//  - Calm-in: for the first 20 s after you take control, the tunnel's ambient one-shots (drips, the steam
//    hiss, the grille gust, the tarp's rustle, the dripping pipe, its distant breathing) stay quiet. Over the
//    next 25 s they come in gradually: rarer and softer at first, then as normal. The beds (room tone, the
//    street down the stair, the dread layer) and anything you cause (steps, kicks, the torch) are never held.
//  - Pause: Esc ducks the tunnel's buses over 0.3 s and clicking back in brings them back the same way: no
//    gap, no burst. The first click's 2 s crossfade from the story-card bed happens once only.
//  - Leaving: Quit to title fades the tunnel out before the page changes.

export const CALM_IN = Object.freeze({
  quiet: 20,        // s of control with no ambient one-shots
  ramp: 25,         // s over which they come in after that
  minGain: 0.35,    // their loudness at the start of the ramp (x their normal level)
});

export const PAUSE_DUCK = Object.freeze({
  level: 0.3,                               // the tunnel at about -10 dB while paused: quieter, never silent
  secs: 0.3,                                // the duck and the return
  buses: ['ambience', 'effects', 'creature'],
  leave: 0.6,                               // Quit to title: the fade before the page changes
});

/** The calm-in clock: start() when control begins (once), update(dt) with the sim. */
export function calmIn(cfg = CALM_IN) {
  let t = -1;
  const level = () => (t < cfg.quiet ? 0 : Math.min(1, (t - cfg.quiet) / cfg.ramp));
  return {
    cfg,
    start() { if (t < 0) t = 0; },
    update(dt) { if (t >= 0) t += dt; },
    get t() { return t; },
    /** 0 while quiet, rising to 1 by the end of the ramp. */
    level,
    /** Should an ambient one-shot play now? Never while quiet; then more and more often. */
    allow(rand = Math.random) { const l = level(); return l >= 1 || (l > 0 && rand() < l); },
    /** Its loudness multiplier now. */
    gain() { const l = level(); return l <= 0 ? 0 : cfg.minGain + (1 - cfg.minGain) * l; },
  };
}

/**
 * The pause duck and the one-time handover, on a SoundPlayer. handover(): the first click's crossfade
 * (ambience in over `secs`), once only. pause(on): duck or restore the tunnel buses.
 */
export function tunnelMix(sound, { duck = PAUSE_DUCK, now = () => performance.now() / 1000 } = {}) {
  let handedOver = false, handoverEnds = 0, paused = false;
  const state = { handovers: 0, ducks: 0, restores: 0 };
  return {
    state,
    get handedOver() { return handedOver; },
    get paused() { return paused; },
    /** The crossfade into the tunnel: returns false (and does nothing) after the first time. */
    handover(secs) {
      if (handedOver) return false;
      handedOver = true; paused = false; state.handovers++;
      handoverEnds = now() + secs;
      sound.fade('ambience', 1, secs);
      for (const b of duck.buses) if (b !== 'ambience') sound.fade(b, 1, duck.secs);
      return true;
    },
    pause(on) {
      if (!handedOver || on === paused) return;
      paused = on;
      if (on) { state.ducks++; for (const b of duck.buses) sound.fade(b, duck.level, duck.secs); return; }
      state.restores++;
      // Back in before the first crossfade finished: carry on at its pace, not a jump to full.
      const rest = Math.max(duck.secs, handoverEnds - now());
      for (const b of duck.buses) sound.fade(b, 1, b === 'ambience' ? rest : duck.secs);
    },
    /** Fade everything out (Quit to title); resolves when done. */
    leave(secs = duck.leave) {
      for (const b of [...duck.buses, 'music']) sound.fade(b, 0, secs);
      return new Promise((r) => setTimeout(r, secs * 1000 + 40));
    },
  };
}
