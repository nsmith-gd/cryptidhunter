// #323 Standing your ground escalates: the numbers behind it (the behaviour: tools/check-t323.mjs in the game).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLUFF, BLUFF_FAST } from '../src/l01/tunnelMonster.js';

test('#331 the rear-up is about 2 s of warning (the #323 fear climb is gone: the hit is the jump)', () => {
  assert.ok(BLUFF.warn >= 1.5 && BLUFF.warn <= 2.5 && BLUFF.warnFirst >= BLUFF.warn, `${BLUFF.warn} / ${BLUFF.warnFirst}`);
});
test('the hit leaves you on the brink (95+), or over it if you were already terrified', () => {
  assert.ok(BLUFF.connectFear >= 95 && BLUFF.connectFear < 100);
  assert.ok(BLUFF.faintEdge > 70 && BLUFF.faintEdge < BLUFF.warnFearCap, 'a full rear-up from calm stays under the edge');
  assert.ok(BLUFF.hitHold >= 1.5 && BLUFF.brokenRelief > 0);
  assert.equal(BLUFF_FAST.connectFear, BLUFF.connectFear, '?threat=fast escalates the same way');
});
