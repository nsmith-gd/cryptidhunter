// Keyboard + mouse state. Uses event.code so layouts don't matter.
import { requestLockSafely } from './core/crashGuard.js';

// #272 The camera never jumps when you gain or regain control. Browsers send bogus mouse deltas
// around pointer lock: the first mousemove after the lock is often the whole distance the cursor
// travelled to the click, and Chrome on Windows sends one-off huge movementX/Y spikes (hundreds to
// thousands of pixels) after alt-tab or a refocus. A real flick ramps up over several events, so
// a single event far above both a hard floor and the recent motion is a spike: drop it.
export const MOUSE_GUARD = {
  skipAfterLock: 1,     // mousemove events to ignore after each lock (the first one carries the travel to the click)
  settleMs: 120,        // for this long after locking (or refocusing), any event over spikeFloor is dropped
  spikeFloor: 240,      // px in one event: below this a move is never a spike
  spikeHard: 1200,      // px in one event: always a spike, whatever came before
  spikeRatio: 5,        // over spikeFloor and this many times the recent motion (+ spikeFloor/2): a spike
};

/** Is one mousemove (dx, dy) a spike, given the recent per-event motion `recent` (px)? */
export function isMouseSpike(dx, dy, recent, settling = false, G = MOUSE_GUARD) {
  const m = Math.max(Math.abs(dx), Math.abs(dy));
  if (m <= G.spikeFloor) return false;
  if (m >= G.spikeHard || settling) return true;
  return m > recent * G.spikeRatio + G.spikeFloor / 2;
}

// #405 Ctrl+W while crouch-walking: a page can't cancel it, but in fullscreen the Keyboard Lock API hands these keys to
// the game first (Chrome / Edge). Asked for on the same click that starts play; leaveGuard's 'Leave site?' stays the
// backstop where the browser has no Keyboard Lock (and the Crouch: toggle setting lets you let go of Ctrl before W).
export const KEYBOARD_LOCK_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ControlLeft'];
export function requestKeyboardLock(doc = globalThis.document, nav = globalThis.navigator) {
  const kb = nav?.keyboard;
  if (!kb?.lock) return 'unsupported';
  const lock = () => Promise.resolve(kb.lock(KEYBOARD_LOCK_KEYS)).catch(() => {});
  try {
    if (doc?.fullscreenElement) { lock(); return 'locked'; }
    const p = doc?.documentElement?.requestFullscreen?.();
    if (p && typeof p.then === 'function') p.then(lock).catch(() => {});
    return 'requested';
  } catch { return 'refused'; }
}

export class Input {
  constructor(element) {
    this.keys = new Set();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.element = element;
    this.locked = false;
    this.skip = 0;            // mousemoves still to ignore after the last lock
    this.settleUntil = 0;     // performance.now() until which big moves are dropped
    this.recent = 0;          // smoothed per-event mouse motion (px), for the spike test
    this.lastMouseAt = -1e9;  // performance.now() of the last real mouse move (the gamepad yields to it)
    this.dropped = 0;         // spikes and post-lock moves thrown away (debug / tests)

    addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      // Stop Ctrl+W & friends from hijacking the page while crouching.
      if (e.ctrlKey && e.code !== 'ControlLeft' && e.code !== 'ControlRight') e.preventDefault();
      if (this.locked) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.resetMouse(); });
    addEventListener('focus', () => this.resetMouse());
    document.addEventListener('visibilitychange', () => this.resetMouse());
    addEventListener('mousemove', (e) => this.onMouseMove(e.movementX ?? 0, e.movementY ?? 0, e.timeStamp));
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === element;
      if (!this.locked) this.keys.clear();
      this.resetMouse();
    });
  }

  /** Forget any built-up look and guard the next moves: on every lock gained or lost, and on refocus. */
  resetMouse() {
    this.mouseDX = this.mouseDY = 0;
    this.skip = MOUSE_GUARD.skipAfterLock;
    this.settleUntil = performance.now() + MOUSE_GUARD.settleMs;
    this.recent = 0;
  }

  onMouseMove(dx, dy, now = performance.now()) {
    if (!this.locked || !document.pointerLockElement) return;   // only a captured mouse looks (the gamepad writes deltas itself)
    if (this.skip > 0) { this.skip--; this.dropped++; return; }
    if (isMouseSpike(dx, dy, this.recent, now < this.settleUntil)) { this.dropped++; return; }
    this.recent = this.recent * 0.6 + Math.max(Math.abs(dx), Math.abs(dy)) * 0.4;
    if (dx || dy) this.lastMouseAt = now;
    this.mouseDX += dx;
    this.mouseDY += dy;
  }

  // The browser can refuse the mouse just after Esc: say "click again" instead of throwing (#112).
  requestLock() { requestLockSafely(this.element); this.keyboardLock = requestKeyboardLock(); }   // #405 + fullscreen keyboard lock

  down(...codes) { return codes.some((c) => this.keys.has(c)); }

  /** Seconds since the mouse last moved the view. */
  mouseIdle(now = performance.now()) { return (now - this.lastMouseAt) / 1000; }

  consumeMouse() {
    const d = [this.mouseDX, this.mouseDY];
    this.mouseDX = this.mouseDY = 0;
    return d;
  }
}
