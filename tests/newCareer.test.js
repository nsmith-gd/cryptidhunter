// New Career (#176): a real career on the save, $250, a fresh L01 record and the nine-item kit owned.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Camp } from '../src/hunt/camp.js';
import { SaveService, memoryBackend } from '../src/save/saveService.js';
import { hasCareer, startNewCareer } from '../src/career/newCareer.js';
import { TutorialCareer, L01 } from '../src/l01/tutorialCareer.js';

// A storage that persists across Camp instances (like localStorage).
const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('a blank save has no career; New Career makes one with $250, freshL01 and the nine kit items', () => {
  const backend = memoryBackend(), st = store();
  const camp = new Camp(st, new SaveService(backend));
  assert.equal(hasCareer(camp), false);
  const r = startNewCareer(camp);
  assert.equal(r.cash, 25000);
  assert.deepEqual(camp.state.kit, L01.kit);
  assert.equal(camp.state.kit.length, 9);
  assert.equal(camp.state.l01.attempts, 0);
  assert.equal(camp.state.l01.cleared, false);
  // Reload from the same save: it's all there, and now counts as a career.
  const again = new Camp(st, new SaveService(backend));
  assert.equal(again.ledger.cash, 25000);
  assert.equal(again.state.kit.length, 9);
  assert.ok(hasCareer(again));
});

test('entering Level 1 charges $25 once ($225), and New Career again puts it all back to $250', () => {
  const backend = memoryBackend(), st = store();
  const camp = new Camp(st, new SaveService(backend));
  startNewCareer(camp);
  const career = new TutorialCareer({ ledger: camp.ledger, state: camp.state.l01, newId: () => camp.newAttemptId() });
  const e = career.enter();
  camp.save();
  assert.ok(e.ok && e.charged === 2500 && career.entranceCollapses);
  assert.equal(new Camp(st, new SaveService(backend)).ledger.cash, 22500);
  camp.state.l01.unlocked.push('L02'); camp.save();
  const fresh = new Camp(st, new SaveService(backend));
  startNewCareer(fresh);
  const back = new Camp(st, new SaveService(backend));
  assert.equal(back.ledger.cash, 25000);
  assert.equal(back.state.l01.attempts, 0);
  assert.deepEqual(back.state.l01.unlocked, []);
  assert.equal(back.ledger.tx.length, 1);
});

// #225 Continue: the same trip, no new fee, no premise, across Continue after Continue, a mid-trip quit and a reload.
import { localStorageBackend, SAVE_KEY } from '../src/save/saveService.js';
import { savedCareer } from '../src/save/careerSummary.js';
import { showPremise } from '../src/l01/premise.js';

// One browser's storage: the save file, its kept copy and the camp key, shared by every page load.
const browserStore = () => { const o = {}; return { o, getItem: (k) => (k in o ? o[k] : null), setItem(k, v) { o[k] = String(v); }, removeItem(k) { delete o[k]; } }; };
/** One tunnel page load on the real save, as src/l01/main.js does it. */
const loadTunnel = (st) => {
  const camp = new Camp(st, new SaveService(localStorageBackend(SAVE_KEY, st)));
  const career = new TutorialCareer({ ledger: camp.ledger, state: camp.state.l01, newId: () => camp.newAttemptId() });
  const entry = career.enter();
  camp.save();
  return { camp, career, entry, premise: showPremise({ entry, career }) };
};

test('#225 New career from a cold launch: one fee, the premise once; then Continue twice in a row resumes the same trip', () => {
  const st = browserStore();
  assert.equal(savedCareer(st), null, 'cold launch: Continue greyed out');
  startNewCareer(new Camp(st, new SaveService(localStorageBackend(SAVE_KEY, st))));
  const first = loadTunnel(st);
  assert.ok(first.entry.ok && !first.entry.resumed && first.entry.charged === 2500 && first.premise);
  for (let i = 0; i < 2; i++) {
    const label = savedCareer(st);
    assert.equal(label.cashText, '$225'); assert.match(label.where, /mid-trip/);
    const again = loadTunnel(st);
    assert.equal(again.entry.attemptId, first.entry.attemptId, 'same attempt');
    assert.ok(again.entry.resumed); assert.equal(again.entry.charged, 0, 'no new trip fee');
    assert.equal(again.premise, false, 'no premise cards');
    assert.equal(again.camp.ledger.cash, label.cash, "cash identical to the title's Continue label");
    assert.equal(again.camp.state.l01.attempts, 1);
  }
});

test('#225 Continue after a mid-trip quit, then a reload, then Continue: same trip, checkpoint kept, cash unchanged', () => {
  const st = browserStore();
  startNewCareer(new Camp(st, new SaveService(localStorageBackend(SAVE_KEY, st))));
  const t = loadTunnel(st);
  // Quit to title mid-trip: the tunnels write a checkpoint into the open attempt.
  t.career.s.open.checkpoint = { retries: 0, why: 'quit to title', at: 61.5, pack: { fur: true } };
  t.camp.save();
  const label = savedCareer(st);
  for (const step of ['continue', 'reload', 'continue']) {
    const r = loadTunnel(st);
    assert.ok(r.entry.resumed && r.entry.charged === 0, step);
    assert.equal(r.career.s.open.checkpoint?.why, 'quit to title', `${step}: the quit checkpoint is still there`);
    assert.equal(r.camp.ledger.cash, label.cash, step);
    assert.equal(r.camp.ledger.tx.length, 2, `${step}: still just the opening savings and one trip fee`);
  }
});
