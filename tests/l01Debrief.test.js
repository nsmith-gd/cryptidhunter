import { test } from 'node:test';
import assert from 'node:assert/strict';
import { debriefModel, renderDebrief, renderSetup, L01_DEBRIEF } from '../src/l01/debrief.js';
import { TutorialCareer, freshL01, L01 } from '../src/l01/tutorialCareer.js';
import { Ledger } from '../src/economy/ledger.js';

const photo = (Q) => ({ quality: { Q, reasons: Q >= 60 ? ['clear and complete'] : ['too dark'] }, thumb: null });
const career = () => { let n = 0; const c = new TutorialCareer({ ledger: new Ledger(), state: freshL01(), newId: () => `T-${++n}` }); c.enter(); return c; };

test('a grade-3 photo is accepted: the editor pays it, pays the fur separately, and passes on the Oro-Medonte lead', () => {
  const m = debriefModel({ best: photo(68), paid: [{ kind: 'photo', label: 'photo', cents: 7000 }, { kind: 'fur', label: L01.evidence.fur.label, cents: 3000 }], total: 10000 });
  assert.equal(m.photo.grade, 3);
  assert.ok(m.accepted && m.lead && !m.retry);
  assert.match(m.lead.place, /Oro-Medonte/);
  assert.equal(m.photo.cents, 7000);
  assert.deepEqual(m.traces, [{ label: L01.evidence.fur.label, cents: 3000 }]);
  const html = renderDebrief(m);
  assert.match(html, /grade 3 of 4 · Compelling/);
  assert.match(html, /THE LEAD/);
  assert.match(html, /\$100/);
});

test('higher grades pay more; only grade ≥ 2 is accepted', () => {
  const pay = (Q) => Math.round(250 * 0.01 * 35 * [0, 0.25, 0.55, 0.8, 1][Math.min(4, Math.floor(Q / 20))]) * 100;
  assert.ok(pay(85) > pay(65) && pay(65) > pay(45) && pay(45) > pay(25));
  for (const [Q, ok] of [[25, false], [39, false], [40, true], [65, true], [85, true]]) assert.equal(debriefModel({ best: photo(Q) }).accepted, ok, `Q ${Q}`);
  assert.equal(L01_DEBRIEF.minGrade, 2);
});

test('fur only: no photo, so the editor asks for a better one; no lead; the retry prompt shows', () => {
  const m = debriefModel({ best: null, paid: [{ kind: 'fur', label: 'Fur sample', cents: 3000 }], total: 3000 });
  assert.ok(!m.accepted && !m.lead && m.retry);
  const html = renderDebrief(m);
  assert.match(html, /NOT ACCEPTED/);
  assert.doesNotMatch(html, /THE LEAD/);
  assert.match(html, /Fur sample/);
  assert.match(renderDebrief(debriefModel({ best: null, freeRetry: true })), /next trip down the tunnels is free/);
});

test('the career only clears and unlocks L02 when the photo is accepted', () => {
  const a = career();
  const r1 = a.escape([{ kind: 'fur', eventId: 'f1' }], 'ladder', { clears: false });
  assert.equal(r1.cleared, false); assert.equal(r1.unlocked, null); assert.ok(!a.s.unlocked.includes('L02'));
  assert.equal(r1.settlement.gross, 3000, 'the fur still pays');
  assert.ok(a.entranceCollapses, 'still the tutorial');
  const b = career();
  const r2 = b.escape([{ kind: 'photo', eventId: 's1', cents: 7000 }], 'ladder', { clears: true });
  assert.ok(r2.cleared && r2.firstClear && b.s.unlocked.includes('L02'));
});

test('the set-up card shows the newsletter, the sighting and the editor\'s offer', () => {
  const html = renderSetup({ sightingImg: 'data:image/png;base64,AAAA' });
  assert.match(html, /SOMETHING IN THE TUNNELS/);
  assert.match(html, /pay real money for a clear photograph/);
  assert.match(html, /<img/);
});
