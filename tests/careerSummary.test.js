import { test } from 'node:test';
import assert from 'node:assert/strict';
import { savedCareer, CAMP_KEY } from '../src/save/careerSummary.js';
import { CAMP } from '../src/hunt/camp.js';
import { SAVE_KEY } from '../src/save/saveService.js';
import { Ledger } from '../src/economy/ledger.js';
import { menuHtml, continueHtml } from '../src/menu.js';

const store = (o = {}) => ({ getItem: (k) => (k in o ? o[k] : null), setItem() {} });
const ledger = () => { const l = new Ledger(); l.commitAttempt('A1', 2500); return l.toJSON(); };
const l01 = (x = {}) => ({ attempts: 1, cleared: false, unlocked: [], open: { id: 'A1', died: false }, history: [], ...x });
const career = (x = {}, led = ledger()) => store({ [CAMP_KEY]: JSON.stringify({ l01: l01(x) }), [SAVE_KEY]: JSON.stringify({ version: 1, money: 225, ledger: led }) });

test('the menu reads the same camp key the game writes', () => assert.equal(CAMP_KEY, CAMP.storageKey));

test('no career: fresh, missing, corrupt or half-written saves give null and never throw', () => {
  assert.equal(savedCareer(store()), null);
  assert.equal(savedCareer(null), null);
  assert.equal(savedCareer(store({ [CAMP_KEY]: '{not json' })), null);
  assert.equal(savedCareer(store({ [CAMP_KEY]: JSON.stringify({ hunts: [] }) })), null);                  // outdoor-only save, no L01 career
  assert.equal(savedCareer(career({ attempts: 0, open: null })), null);                                     // never went down
  assert.equal(savedCareer(store({ [CAMP_KEY]: JSON.stringify({ l01: l01() }) })), null);                   // no money record
  assert.equal(savedCareer(store({ [CAMP_KEY]: JSON.stringify({ l01: l01() }), [SAVE_KEY]: '{{{' })), null);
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
