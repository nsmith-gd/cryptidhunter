// L01 Cabbagetown tutorial: layout guarantees (every seed) and the tutorial career rules (#102).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutFor, audit, OPTIONS } from '../src/l01/tunnelLayout.js';
import { TutorialCareer, freshL01, L01, documents } from '../src/l01/tutorialCareer.js';
import { Ledger } from '../src/economy/ledger.js';

test('every seeded layout: exit reachable dry, the reveal never dry, the warm alcove dry from the pump room, trace optional', () => {
  // Enumerate every combination of seeded picks (the seed only chooses among these options).
  const combos = OPTIONS.lunch.length * OPTIONS.trace.length * OPTIONS.creature.length;
  for (let i = 0; i < combos * 4; i++) {
    const seq = [((i % 2) + 0.5) / 2, (((i >> 1) % 2) + 0.5) / 2, (((i >> 2) % 2) + 0.5) / 2];
    let k = 0;
    const a = audit(layoutFor(() => seq[k++ % 3]));
    assert.ok(a.exitReachable && a.exitReachableDry, 'exit reachable without the water');
    assert.equal(a.revealReachableDry, false, '#319 every path to the pump room crosses water');
    assert.ok(a.alcoveReachableDry, 'recovery reachable from the pump room without getting wet again');
    assert.ok(a.lunchReachable && a.traceReachable && a.traceInDetour && a.landmarksReachable);
  }
});

test('the escape route is long enough for the 15-25 minute tutorial, but not a marathon', () => {
  const a = audit(layoutFor(() => 0.5));
  assert.ok(a.shortestEscapeM >= 300 && a.shortestEscapeM <= 600, `shortest escape ${a.shortestEscapeM} m`);
  assert.ok(a.tunnelM >= 2 * a.shortestEscapeM, 'side passages to explore');
});

// A creature photo as the game hands it to escape(): grade from the quality score, offer in cents.
const photo = (grade, diagnostic = true, eventId = 'sighting:tm:120') => ({ kind: 'photo', eventId, grade: { grade, name: ['Inconclusive', 'Weak', 'Suggestive', 'Compelling', 'Exceptional'][grade] },
  diagnostic, cents: [0, 2200, 4800, 7000, 8800][grade], label: `Creature photo (grade ${grade})` });

const career = () => {
  const ledger = new Ledger();
  let n = 0;
  return { ledger, c: new TutorialCareer({ ledger, state: freshL01(), newId: () => `A${++n}` }) };
};

test('a new career has $250; entering the tunnels costs $25 once', () => {
  const { ledger, c } = career();
  assert.equal(ledger.cash, 25000);
  const r = c.enter();
  assert.equal(r.charged, 2500);
  assert.equal(ledger.cash, 22500);
  assert.ok(c.entranceCollapses, 'the entrance collapses on the first attempt');
});

test('tutorial death restarts the same attempt with no second entry fee', () => {
  const { ledger, c } = career();
  const first = c.enter();
  const d = c.die('hypothermia');
  assert.equal(d.tutorialRetry, true);
  const again = c.enter();
  assert.equal(again.attemptId, first.attemptId);
  assert.equal(again.charged, 0);
  assert.equal(ledger.cash, 22500);
  assert.ok(c.entranceCollapses, 'still the authored tutorial: the entrance still collapses');
});

test('escaping with no evidence does NOT clear L01: the collapse stays and the retry is free (#162)', () => {
  const { ledger, c } = career();
  const first = c.enter();
  const e = c.escape([]);
  assert.equal(e.cleared, false);
  assert.equal(e.freeRetry, true);
  assert.deepEqual(c.s.unlocked, []);
  assert.equal(c.entranceCollapses, true, 'the stair still collapses next time');
  assert.equal(ledger.cash, 22500);
  const again = c.enter();
  assert.equal(again.attemptId, first.attemptId, 'the same attempt, retried');
  assert.equal(again.charged, 0, 'no second $25');
  assert.equal(ledger.cash, 22500);
});

test('a grade 1 creature photo does not clear L01; a grade 2 one showing a diagnostic feature does (and banks Documented)', () => {
  const { ledger, c } = career();
  c.enter();
  const weak = c.escape([photo(1)]);
  assert.equal(weak.cleared, false);
  assert.equal(ledger.cash, 22500 + 2200, 'the weak photo still sells');
  c.enter();
  const noFace = c.escape([photo(2, false, 'sighting:tm:300')]);
  assert.equal(noFace.cleared, false, 'grade 2 but no diagnostic feature (head not in the shot): not documented');
  c.enter();
  const good = c.escape([photo(2, true, 'sighting:tm:500')]);
  assert.equal(good.cleared, true);
  assert.equal(good.documented, true);
  assert.equal(good.firstClear, true);
  assert.deepEqual(c.s.unlocked, [L01.next.id]);
  assert.deepEqual(c.s.milestones, ['documented']);
  assert.equal(c.entranceCollapses, false);
  assert.ok(documents(photo(3)) && !documents(photo(1)) && !documents({ kind: 'fur', eventId: 'x' }));
});

test('free retries settle each exit once and never pay the same trace twice', () => {
  const { ledger, c } = career();
  const a = c.enter();
  c.escape([{ kind: 'fur', eventId: 'tuft1' }]);            // fur only: paid, not cleared
  assert.equal(ledger.cash, 22500 + 3000);
  c.enter();
  c.escape([{ kind: 'fur', eventId: 'tuft1' }]);            // the same tuft again: nothing more
  assert.equal(ledger.cash, 22500 + 3000);
  c.enter();
  c.escape([{ kind: 'fur', eventId: 'tuft1' }, photo(2)]);  // finally the photo: only the photo pays
  assert.equal(ledger.cash, 22500 + 3000 + 4800);
  assert.equal(ledger.tx.filter((t) => t.kind === 'trip').length, 1, 'one trip charge for the whole tutorial');
  const settled = Object.keys(ledger.attempts).filter((k) => k.startsWith(a.attemptId));
  assert.deepEqual(settled, [a.attemptId, `${a.attemptId}:exit2`, `${a.attemptId}:exit3`], 'each exit settled once, under its own ID');
  assert.equal(ledger.settleAttempt(a.attemptId, {}).duplicate, true);
  assert.equal(ledger.audit().ok, true);
});

test('optional evidence pays once per event, even across attempts', () => {
  const { ledger, c } = career();
  c.enter();
  c.escape([{ kind: 'fur', eventId: 'tuft1' }, photo(2)]);      // cleared with the photo
  assert.equal(ledger.cash, 22500 + 3000 + 4800);
  c.enter();                                                     // a new (paid) attempt after clearing
  c.escape([{ kind: 'fur', eventId: 'tuft1' }]);                 // the same tuft again: no second payment
  assert.equal(ledger.cash, 22500 + 3000 + 4800 - 2500);
});

test('after clearing, a death settles the attempt (no free retry)', () => {
  const { c } = career();
  c.enter(); c.escape([photo(2)]);
  c.enter();
  const d = c.die('hypothermia');
  assert.equal(d.tutorialRetry, false);
  assert.equal(c.s.open, null);
});
