// The apartment between Level 1 trips (#88): buying with earnings, unlocks, and what the next trip carries.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buy, shopModel, packForTrip, unpack, loadout, packedLine, renderCamp } from '../src/l01/basecamp.js';
import { TutorialCareer, freshL01 } from '../src/l01/tutorialCareer.js';
import { Ledger } from '../src/economy/ledger.js';

const career = () => { let n = 0; const ledger = new Ledger(); return new TutorialCareer({ ledger, state: freshL01(), newId: () => `T-A${++n}` }); };

test('buying spends real cash through the ledger and lands in your stock or gear', () => {
  const c = career(), cash = c.ledger.cash;
  const r = buy(c.ledger, c.s, 'A01');
  assert.ok(r.ok);
  assert.equal(c.ledger.cash, cash - 800);
  assert.equal(c.s.camp.stock.lunch, 1);
  assert.ok(buy(c.ledger, c.s, 'B04').ok);
  assert.deepEqual(c.s.camp.owned, ['dryClothes']);
  assert.equal(buy(c.ledger, c.s, 'B04').ok, false, 'gear is bought once');
  assert.equal(c.ledger.tx.filter((t) => t.kind === 'purchase').length, 2);
});

test('Level 2 items are not on sale until Level 1 is cleared; money alone does not open them', () => {
  const c = career();
  assert.equal(buy(c.ledger, c.s, 'B05').ok, false);
  assert.match(shopModel(c.s, c.ledger.cash).find((r) => r.id === 'A02').why, /cleared/);
  c.s.unlocked.push('L02');
  assert.ok(buy(c.ledger, c.s, 'B05').ok);
  assert.ok(buy(c.ledger, c.s, 'A02').ok);
});

test('you can never spend more than you have', () => {
  const c = career();
  c.ledger.setCash(500);
  const r = buy(c.ledger, c.s, 'A01');
  assert.equal(r.ok, false);
  assert.equal(c.ledger.cash, 500);
  assert.equal(c.s.camp.stock.lunch, 0);
});

test('supplies pack once per trip, reloads do not double them, and uneaten food comes home', () => {
  const c = career();
  buy(c.ledger, c.s, 'A01'); buy(c.ledger, c.s, 'A01');
  const lo = packForTrip(c.s, 'A1#0');
  assert.equal(lo.food.packedLunch, 2);
  assert.equal(c.s.camp.stock.lunch, 0);
  assert.equal(packForTrip(c.s, 'A1#0').food.packedLunch, 2, 'page reload mid-trip: same pack');
  // Ate one of the three lunches (2 from home + the starter one): 2 left, at most 2 were from home.
  const back = unpack(c.s, { packedLunch: 2, trailSnack: 0 });
  assert.equal(back.lunch, 2);
  assert.equal(c.s.camp.stock.lunch, 2);
  assert.equal(packForTrip(c.s, 'A1#1').food.packedLunch, 2, 'next trip takes them again');
});

test('gear changes the next trip: spare dry clothes and boots', () => {
  const c = career();
  assert.deepEqual([loadout(c.s).dryChanges, loadout(c.s).waterResist], [1, 0]);
  c.s.unlocked.push('L02');
  buy(c.ledger, c.s, 'B04'); buy(c.ledger, c.s, 'B05');
  const lo = packForTrip(c.s, 'A1#0');
  assert.equal(lo.dryChanges, 2);
  assert.equal(lo.waterResist, 0.5);
  assert.match(packedLine(lo), /spare change of dry clothes.*hiking boots/);
  assert.match(renderCamp({ state: c.s, cash: c.ledger.cash, view: 'shop' }), /Owned/);
});
