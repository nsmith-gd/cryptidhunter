import { SAVE_KEY, NOTICE_KEY, SaveService, localStorageBackend } from './saveService.js';
import { Ledger, formatCAD } from '../economy/ledger.js';

// The saved career, as the main menu needs it (#178 Continue). Reads the one career save file (#191)
// through the save service, so a damaged file is restored from its kept copy exactly as the game would:
// cash from its ledger, the L01 career record from its `camp` part. A career exists once a trip into the
// Level 1 tunnels has been committed. Missing, blocked or corrupt (both copies) gives null, never an
// exception: Continue then stays disabled.

export const CAMP_KEY = 'cryptidhunter.camp.v1';    // the old separate camp key (= CAMP.storageKey), migrated by the Camp

const validL01 = (l) => !!l && typeof l === 'object' && Number.isInteger(l.attempts) && l.attempts >= 1
  && typeof l.cleared === 'boolean' && (l.open === null || (typeof l.open === 'object' && typeof l.open.id === 'string'));

/** { cash (cents), cashText, l01: { attempts, cleared, open, died }, where } or null if there is no usable career. */
export function savedCareer(storage = defaultStorage()) {
  try {
    if (!storage) return null;
    const save = new SaveService(localStorageBackend(SAVE_KEY, storage)).load();
    const l01 = save.camp?.l01;
    if (!validL01(l01)) return null;
    const ledger = Ledger.fromJSON(save.ledger);
    if (!ledger) return null;                                  // no money record: not a career we can resume
    const cash = ledger.cash;
    if (!Number.isFinite(cash)) return null;
    const died = !!l01.open?.died, free = !!l01.open?.freeRetry;
    const where = l01.pendingDebrief ? 'Level 1 · debrief waiting'   // #195: you climbed out; the debrief hasn't been dismissed
      : l01.cleared ? 'Level 1 cleared · the Oro-Medonte lead'
      : l01.open ? (died ? 'Level 1 · back down after blacking out (free)' : free ? 'Level 1 · free retry for the photo' : 'Level 1 · mid-trip in the tunnels')
        : 'Level 1';
    return { cash, cashText: formatCAD(cash), l01: { attempts: l01.attempts, cleared: l01.cleared, open: !!l01.open, died }, where };
  } catch {
    return null;
  }
}

// #225 Continue's gate in the tunnels: a missing save, or one damaged beyond repair (both copies), can't be
// resumed. The tunnels then go back to the title (Continue greyed out) with this one-time line, rather than
// starting a career from nothing and charging a trip on it.
export const NO_CAREER_NOTICE = 'There was no saved career to continue (the save is missing or damaged beyond repair). Start a New career.';

/** The career Continue resumes (as savedCareer()), or null after leaving NO_CAREER_NOTICE for the title. */
export function continueGate(storage = defaultStorage()) {
  const c = savedCareer(storage);
  if (!c) { try { storage?.setItem(NOTICE_KEY, NO_CAREER_NOTICE); } catch { /* blocked storage: the title still greys Continue */ } }
  return c;
}

function defaultStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}
