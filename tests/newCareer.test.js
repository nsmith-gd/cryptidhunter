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
