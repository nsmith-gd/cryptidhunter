// #456 Every Web Audio context the game makes, so the Esc menu can silence them all at once (the Gouger, the heartbeat,
// the woods, the torch click...: each system keeps its own context). Imported first by main.js: it wraps the browser's
// AudioContext constructor so a context made anywhere afterwards is registered. suspend() / resume() freeze and resume
// the sound exactly where it was (scheduled sounds wait on the context's own clock).
const contexts = new Set();
let held = false;

function wrap(name) {
  const Base = globalThis[name];
  if (!Base || Base.__registered) return;
  class Registered extends Base {
    constructor(...a) { super(...a); contexts.add(this); if (held) this.suspend?.().catch?.(() => {}); }
  }
  Registered.__registered = true;
  globalThis[name] = Registered;
}
wrap('AudioContext'); wrap('webkitAudioContext');

export const gameAudio = {
  get held() { return held; },
  get count() { return contexts.size; },
  /** Freeze every context (the menu is open). */
  suspend() { held = true; for (const c of contexts) if (c.state === 'running') c.suspend().catch(() => {}); },
  /** Pick them up again. A context the browser never let start (no click yet) stays as it was. */
  resume() { held = false; for (const c of contexts) if (c.state === 'suspended') c.resume().catch(() => {}); },
};
