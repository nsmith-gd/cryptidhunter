// Minimal save file (#15): one JSON document, { "version": 1, "money": <int> }
// (+ optional "bountiesDone": [ids] once a bounty has been paid, #45).
// Room to grow (gear, upgrades, reputation, album, compendium) under new keys / versions later.
//
// The game runs in a browser, so its "user-data directory" is the page's local storage; the
// backend is pluggable so the same service writes a real JSON file on disk where a filesystem
// exists (see fileBackend.js, used by the tests and any future desktop build).
// Robustness: a missing or corrupt save loads as defaults and never throws; writes are atomic
// (written to a temp slot first, then swapped in).
//
// #191 One career save file: version 2 holds the whole career in this one document: cash and the
// ledger, the camp/career state under `camp` (the L01 record with the open attempt and its retries,
// the kit and gear, supplies...), the evidence archive and the settings. The old separate camp key
// (cryptidhunter.camp.v1) is migrated in once by the Camp and then no longer written.
// Kept last-good copy: every write first copies the current file (if it is valid) to a backup slot,
// then writes the new one temp-then-swap. On load, a current file that is missing its version, does not
// parse or fails validation is replaced by the backup (rewritten as current) and a one-line notice is
// left for the main menu. If both are bad the save loads as defaults (no career) and nothing throws.

import { gameStorage } from './gameStorage.js';

export const SAVE_VERSION = 2;
export const SAVE_KEY = 'cryptidhunter.save.json';
export const NOTICE_KEY = 'cryptidhunter.save.notice';
export const RESTORED_NOTICE = 'Your last save was damaged, so the previous copy was restored. Only the most recent change was lost.';

export function defaultSave() {
  return { version: SAVE_VERSION, money: 0 };
}

/** Coerce anything parsed from disk into a valid save (unknown/bad fields fall back to defaults). */
export function normalizeSave(raw) {
  const d = defaultSave();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return d;
  const money = Number(raw.money);
  if (Number.isFinite(money) && money >= 0) d.money = Math.floor(money);
  // Optional (#45): ids of bounties already paid. Only written once there is one.
  if (Array.isArray(raw.bountiesDone)) {
    const ids = raw.bountiesDone.filter((x) => typeof x === 'string');
    if (ids.length) d.bountiesDone = [...new Set(ids)];
  }
  // Optional (#97): the career ledger (integer cents, validated by economy/ledger.js when read).
  if (raw.ledger && typeof raw.ledger === 'object' && Array.isArray(raw.ledger.tx)) d.ledger = JSON.parse(JSON.stringify(raw.ledger));
  // Optional (#76): player settings (validated by settings/settings.js when read).
  if (raw.settings && typeof raw.settings === 'object' && !Array.isArray(raw.settings)) d.settings = JSON.parse(JSON.stringify(raw.settings));
  // Optional (#85): photo evidence records brought home (GDD 4.3 metadata + small thumbnail).
  if (Array.isArray(raw.evidenceArchive)) {
    const recs = raw.evidenceArchive.filter((r) => r && typeof r === 'object' && typeof r.id === 'string' && r.quality && typeof r.quality.Q === 'number');
    if (recs.length) d.evidenceArchive = JSON.parse(JSON.stringify(recs));
  }
  // #191: the career state (camp.js owns its shape: the L01 record, kit, gear, hunts...).
  if (raw.camp && typeof raw.camp === 'object' && !Array.isArray(raw.camp)) d.camp = JSON.parse(JSON.stringify(raw.camp));
  return d;
}

/** Is this text a usable save file? (parses, carries a version, and its parts have the right shape) */
export function validSaveText(text) {
  if (text == null || text === '') return false;
  let raw;
  try { raw = JSON.parse(text); } catch { return false; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  if (!Number.isInteger(raw.version) || raw.version < 1) return false;
  if ('ledger' in raw && !(raw.ledger && typeof raw.ledger === 'object' && Array.isArray(raw.ledger.tx))) return false;
  if ('camp' in raw && !(raw.camp && typeof raw.camp === 'object' && !Array.isArray(raw.camp))) return false;
  if ('money' in raw && !(Number.isFinite(Number(raw.money)) && Number(raw.money) >= 0)) return false;
  return true;
}

export class SaveService {
  /** @param {{ read(): string|null, write(text: string): void, readBackup?(), writeBackup?(text), setNotice?(text) }} backend */
  constructor(backend = localStorageBackend()) {
    this.backend = backend;
    this.restored = false;     // true after a load that fell back to the backup copy
  }

  /** The current file's text if it is valid, else the backup's (rewritten as current, with a notice). */
  readGood() {
    let text = null;
    try { text = this.backend?.read() ?? null; } catch { text = null; }
    if (validSaveText(text)) return text;
    let bak = null;
    try { bak = this.backend?.readBackup?.() ?? null; } catch { bak = null; }
    if (!validSaveText(bak)) return null;                 // nothing usable: a fresh start
    try { this.backend.write(bak); } catch { /* keep going with the backup in memory */ }
    this.restored = true;
    try { this.backend?.setNotice?.(RESTORED_NOTICE); } catch { /* ignore */ }
    return bak;
  }

  /** Load the save; missing or corrupt (and no good backup) -> defaults (money 0). Never throws. */
  load() {
    const text = this.readGood();
    if (text == null) return defaultSave();
    try { return normalizeSave(JSON.parse(text)); } catch { return defaultSave(); }
  }

  /** Save (merged onto defaults so the payload is always complete). Returns true on success. */
  save(data) {
    const doc = { ...normalizeSave(data), version: SAVE_VERSION };
    try {
      // Keep the last good copy first, then write the new one (temp-then-swap in the backend).
      let cur = null;
      try { cur = this.backend?.read() ?? null; } catch { cur = null; }
      if (validSaveText(cur)) this.backend?.writeBackup?.(cur);
      this.backend?.write(JSON.stringify(doc, null, 2));
      return true;
    } catch { return false; }
  }
}

/** The one-line notice left by a restore (main menu shows it once). */
export function takeSaveNotice(storage = safeStorage()) {
  try {
    const t = storage?.getItem(NOTICE_KEY) ?? null;
    if (t) storage.removeItem(NOTICE_KEY);
    return t;
  } catch { return null; }
}

/** Browser backend: local storage. Writes go to a temp key first, then replace the real key. */
export function localStorageBackend(key = SAVE_KEY, storage = safeStorage()) {
  let memory = null, memoryBak = null;   // used when storage is blocked (private mode)
  return {
    read() { return storage ? storage.getItem(key) : memory; },
    write(text) {
      if (!storage) { memory = text; return; }
      storage.setItem(`${key}.tmp`, text);    // if this throws (quota), the old save is untouched
      storage.setItem(key, text);
      storage.removeItem(`${key}.tmp`);
    },
    readBackup() { return storage ? storage.getItem(`${key}.bak`) : memoryBak; },
    writeBackup(text) { if (!storage) { memoryBak = text; return; } storage.setItem(`${key}.bak`, text); },
    setNotice(text) { if (storage) storage.setItem(NOTICE_KEY, text); },
  };
}

/** In-memory backend (tests, or when nothing else is available). */
export function memoryBackend(initial = null, backup = null) {
  let text = initial, bak = backup;
  const b = { read: () => text, write: (t) => { text = t; }, readBackup: () => bak, writeBackup: (t) => { bak = t; }, notice: null };
  b.setNotice = (t) => { b.notice = t; };
  return b;
}

function safeStorage() {
  return gameStorage();   // desktop build: real files; browser: local storage
}
