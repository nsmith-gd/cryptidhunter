import { test } from 'node:test';
import assert from 'node:assert/strict';
import { savedCareer, CAMP_KEY } from '../src/save/careerSummary.js';
import { CAMP } from '../src/hunt/camp.js';
import { SAVE_KEY, SAVE_VERSION, NOTICE_KEY, RESTORED_NOTICE, takeSaveNotice } from '../src/save/saveService.js';
import { Ledger } from '../src/economy/ledger.js';
import { menuHtml, continueHtml } from '../src/menu.js';

const store = (o = {}) => ({ o, getItem: (k) => (k in o ? o[k] : null), setItem(k, v) { o[k] = String(v); }, removeItem(k) { delete o[k]; } });
const ledger = () => { const l = new Ledger(); l.commitAttempt('A1', 2500); return l.toJSON(); };
const l01 = (x = {}) => ({ attempts: 1, cleared: false, unlocked: [], open: { id: 'A1', died: false }, history: [], ...x });
const doc = (x = {}, led = ledger()) => JSON.stringify({ version: SAVE_VERSION, money: 225, ledger: led, camp: { l01: l01(x), kit: ['Flashlight'] } });
const career = (x = {}, led = ledger()) => store({ [SAVE_KEY]: doc(x, led) });

test('the old camp key the Camp migrates is the one the game used to write', () => assert.equal(CAMP_KEY, CAMP.storageKey));

test('no career: fresh, missing, corrupt or half-written saves give null and never throw', () => {
  assert.equal(savedCareer(store()), null);
  assert.equal(savedCareer(null), null);
  assert.equal(savedCareer(store({ [SAVE_KEY]: '{not json' })), null);
  assert.equal(savedCareer(store({ [SAVE_KEY]: JSON.stringify({ version: 2, camp: { hunts: [] } }) })), null);   // outdoor-only save, no L01 career
  assert.equal(savedCareer(career({ attempts: 0, open: null })), null);                                     // never went down
  assert.equal(savedCareer(store({ [SAVE_KEY]: JSON.stringify({ version: 2, camp: { l01: l01() } }) })), null);  // no money record
  assert.equal(savedCareer(store({ [SAVE_KEY]: '{{{', [`${SAVE_KEY}.bak`]: 'also broken' })), null);        // both copies bad
  assert.equal(savedCareer({ getItem() { throw new Error('blocked'); } }), null);
});

test('a career: its cash and where it is in Level 1', () => {
  const c = savedCareer(career());
  assert.equal(c.cash, 22500); assert.equal(c.cashText, '$225');
  assert.match(c.where, /mid-trip/);
  assert.match(savedCareer(career({ open: { id: 'A1', died: true } })).where, /blacking out/);
  assert.match(savedCareer(career({ cleared: true, open: null })).where, /cleared/);
});

test('Continue is greyed with "no career yet" until a career exists, then links into the tunnels', () => {
  assert.match(continueHtml(null), /disabled/); assert.match(continueHtml(null), /no career yet/); assert.doesNotMatch(continueHtml(null), /href=/);
  const html = menuHtml({ career: savedCareer(career()) });
  assert.match(html, /id="continue-career" href="tunnel\.html\?continue"/); assert.match(html, /\$225/);
});

test('one save file: a damaged current file is restored from the kept copy, with a one-time notice', () => {
  const st = store({ [SAVE_KEY]: '{"version": 2, "camp": {', [`${SAVE_KEY}.bak`]: doc() });
  const c = savedCareer(st);
  assert.equal(c.cash, 22500);
  assert.equal(st.o[SAVE_KEY], st.o[`${SAVE_KEY}.bak`], 'the backup is rewritten as the current file');
  assert.equal(st.o[NOTICE_KEY], RESTORED_NOTICE);
  assert.equal(takeSaveNotice(st), RESTORED_NOTICE);
  assert.equal(takeSaveNotice(st), null, 'shown once');
  // A file with no version counts as damaged too.
  const st2 = store({ [SAVE_KEY]: JSON.stringify({ money: 5, camp: { l01: l01() } }), [`${SAVE_KEY}.bak`]: doc() });
  assert.equal(savedCareer(st2).cash, 22500);
});

// #225 Continue's gate: a save it can't resume sends the tunnels back to the title with a one-time line.
import { continueGate, NO_CAREER_NOTICE } from '../src/save/careerSummary.js';
test('#225 Continue on a missing or corrupted save: no career, a notice for the title; a repairable one resumes', () => {
  for (const st of [store(), store({ [SAVE_KEY]: '{{{' }), store({ [SAVE_KEY]: '{{{', [`${SAVE_KEY}.bak`]: 'also broken' })]) {
    assert.equal(continueGate(st), null);
    assert.equal(takeSaveNotice(st), NO_CAREER_NOTICE);
    assert.match(continueHtml(savedCareer(st)), /disabled/, 'Continue greyed out on the title');
  }
  assert.equal(continueGate({ getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }), null, 'blocked storage never throws');
  const st = store({ [SAVE_KEY]: 'garbage', [`${SAVE_KEY}.bak`]: doc() });
  assert.equal(continueGate(st).cash, 22500, 'the kept copy is resumed');
  assert.equal(takeSaveNotice(st), RESTORED_NOTICE, 'and the restore notice is left to show');
});
