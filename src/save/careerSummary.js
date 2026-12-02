import { SAVE_KEY, normalizeSave } from './saveService.js';
import { Ledger, formatCAD } from '../economy/ledger.js';

// The saved career, as the main menu needs it (#178 Continue). Reads the two stored documents directly
// (no game modules: the menu stays instant): the save file (cash, from its ledger) and the camp state
// (the L01 career record). A career exists once a trip into the Level 1 tunnels has been committed.
// Missing, blocked or corrupt storage gives null, never an exception: Continue then stays disabled.

export const CAMP_KEY = 'cryptidhunter.camp.v1';    // = CAMP.storageKey (hunt/camp.js; checked by a test)

const validL01 = (l) => !!l && typeof l === 'object' && Number.isInteger(l.attempts) && l.attempts >= 1
  && typeof l.cleared === 'boolean' && (l.open === null || (typeof l.open === 'object' && typeof l.open.id === 'string'));

/** { cash (cents), cashText, l01: { attempts, cleared, open, died }, where } or null if there is no usable career. */
export function savedCareer(storage = defaultStorage()) {
  try {
    if (!storage) return null;
    const campRaw = storage.getItem(CAMP_KEY);
    if (!campRaw) return null;
    const camp = JSON.parse(campRaw);
    const l01 = camp?.l01;
    if (!validL01(l01)) return null;
    const saveRaw = storage.getItem(SAVE_KEY);
    const save = saveRaw ? normalizeSave(JSON.parse(saveRaw)) : null;
    const ledger = save ? Ledger.fromJSON(save.ledger) : null;
    if (!ledger) return null;                                  // no money record: not a career we can resume
    const cash = ledger.cash;
    if (!Number.isFinite(cash)) return null;
    const died = !!l01.open?.died, free = !!l01.open?.freeRetry;
    const where = l01.cleared ? 'Level 1 cleared · the Oro-Medonte lead'
      : l01.open ? (died ? 'Level 1 · back down after blacking out (free)' : free ? 'Level 1 · free retry for the photo' : 'Level 1 · mid-trip in the tunnels')
        : 'Level 1';
    return { cash, cashText: formatCAD(cash), l01: { attempts: l01.attempts, cleared: l01.cleared, open: !!l01.open, died }, where };
  } catch {
    return null;
  }
}

function defaultStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}
