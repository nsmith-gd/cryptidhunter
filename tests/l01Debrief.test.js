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

test('the debrief follows the career (#162): fur only is not accepted (free retry); a grade-3 photo showing its head is', () => {
  const a = career();
  const r1 = a.escape([{ kind: 'fur', eventId: 'f1' }], 'ladder');
  assert.equal(r1.cleared, false); assert.equal(r1.freeRetry, true); assert.ok(!a.s.unlocked.includes('L02'));
  const m1 = debriefModel({ best: null, paid: [{ kind: 'fur', label: 'Fur', cents: 3000 }], total: 3000, accepted: !!r1.documented, freeRetry: r1.freeRetry });
  assert.ok(!m1.lead && m1.retry.free === true);
  assert.match(renderDebrief(m1), /next trip down the tunnels is free/);
  const b = career();
  const r2 = b.escape([{ kind: 'photo', eventId: 's1', cents: 7000, grade: { grade: 3 }, diagnostic: true }], 'ladder');
  assert.ok(r2.cleared && r2.documented && b.s.unlocked.includes('L02'));
  const m2 = debriefModel({ best: photo(68), accepted: !!r2.documented });
  assert.ok(m2.lead && /Documented/.test(renderDebrief(m2)));
  // A sharp frame that never shows its head: grade 2+, but the career won't accept it.
  const m3 = debriefModel({ best: photo(65), accepted: false, why: 'it never shows its head: nothing in it says what it is' });
  assert.ok(!m3.accepted && !m3.lead && /never shows its head/.test(m3.verdict));
});

test('the set-up card shows the newsletter, the sighting and the editor\'s offer', () => {
  const html = renderSetup({ sightingImg: 'data:image/png;base64,AAAA' });
  assert.match(html, /SOMETHING IN THE TUNNELS/);
  assert.match(html, /pay real money for a clear photograph/);
  assert.match(html, /<img/);
});

// #339 The accepted debrief offers the drive to Oro-Medonte; Oro-Medonte opens once Level 1 is cleared.
test('the accepted lead carries a Drive to Oro-Medonte · $75 button; a refused photo does not', async () => {
  const { debriefModel, renderDebrief } = await import('../src/l01/debrief.js');
  const ok = debriefModel({ best: { quality: { Q: 68, reasons: [] } }, accepted: true });
  assert.match(renderDebrief(ok), /<button class="l01-drive" id="l01-drive" data-map="oromedonte">Drive to Oro-Medonte · \$75<\/button>/);
  const no = debriefModel({ best: { quality: { Q: 10, reasons: [] } }, accepted: false });
  assert.doesNotMatch(renderDebrief(no), /l01-drive/);
});

test('Oro-Medonte unlocks after Level 1 is cleared (not after Pine Hollow)', async () => {
  const { MAP_CHOICES, unlockContext, shortLock } = await import('../src/hunt/mapSelect.js');
  const { unlockStatus } = await import('../src/research/dossier.js');
  const oro = MAP_CHOICES.find((c) => c.id === 'oromedonte');
  const camp = (l01, money = 100) => ({ state: { research: { species: {} }, extractedFrom: [], money, l01 } });
  const shut = unlockStatus(oro, unlockContext(camp({ cleared: false })));
  assert.equal(shut.open, false);
  assert.equal(shortLock(oro, shut), 'Clear Level 1');
  assert.equal(unlockStatus(oro, unlockContext(camp({ cleared: true }))).open, true);
  assert.equal(unlockStatus(oro, unlockContext(camp({ cleared: true }, 50))).open, false, 'still needs the $75');
  assert.equal(unlockStatus(oro, unlockContext(camp(undefined))).open, false);
});
