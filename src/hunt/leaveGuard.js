// #341 'Leave the hunt?': while a hunt is running (in the field, before the end card) the browser asks before the page
// is closed or reloaded (a stray Ctrl+W, F5, the back button), so a slip doesn't throw the trip away. The game's own
// reloads (restart after being caught, picking another map, the supplier undo) call allow() first and go straight through.
//
//   installLeaveGuard({ running: () => boolean }) -> { allow(), shouldAsk(), onBeforeUnload(e) }
export const LEAVE_PROMPT = 'Leave the hunt? Anything not back at the car is lost.';

export function installLeaveGuard({ running, target = globalThis }) {
  let allowed = false;
  const guard = {
    allow() { allowed = true; },
    shouldAsk() { return !allowed && !!running(); },
    onBeforeUnload(e) {
      if (!guard.shouldAsk()) return undefined;
      e.preventDefault();
      e.returnValue = LEAVE_PROMPT;   // browsers show their own wording; the value only has to be set
      return LEAVE_PROMPT;
    },
  };
  target.addEventListener?.('beforeunload', guard.onBeforeUnload);
  return guard;
}
