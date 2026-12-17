// Where the career save is kept. In the desktop build (desktop/preload.cjs) that is real files in the
// player's app-data folder; in a browser it is the page's local storage. Both have the same
// getItem / setItem / removeItem shape. null when neither is available (the save code then keeps
// everything in memory and never throws).

export function gameStorage() {
  try {
    const desk = globalThis.cryptidDesktop?.storage;
    if (desk) return desk;
  } catch { /* fall through */ }
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

/** True in the desktop build. */
export const isDesktop = () => { try { return !!globalThis.cryptidDesktop; } catch { return false; } };
