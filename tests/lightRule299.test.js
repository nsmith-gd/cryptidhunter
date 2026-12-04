// #299 The light rule bites back: the numbers behind it (the behaviour itself: tools/check-t299.mjs in the game).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLUFF, BLUFF_FAST, TUNNEL_MONSTER as T } from '../src/l01/tunnelMonster.js';
import { SPOOK } from '../src/l01/creatureSpook.js';

test('charges open about 30 s after the reveal (not 3 minutes into the run)', () => {
  assert.ok(BLUFF.noChargeBefore <= 40 && BLUFF.afterReveal <= 40, `${BLUFF.noChargeBefore} / ${BLUFF.afterReveal}`);
  assert.ok(BLUFF_FAST.noChargeBefore <= BLUFF_FAST.afterReveal, '?threat=fast stays fast');
});
test('the beam warning: inside about 10 m, after the flinch', () => {
  assert.ok(BLUFF.beamWarnDist >= 8 && BLUFF.beamWarnDist <= 12);
  // The beam alone takes about a second and a half to spook it from calm: that is the flinch before it rears up.
  const toSpook = 1 / SPOOK.beam;
  assert.ok(toSpook >= T.flinch - 0.1 && toSpook <= 1.6, `beam to rear-up ${toSpook.toFixed(2)} s`);
});
test('a charge never kills and pulls up short; the torch is knocked off a few seconds', () => {
  assert.ok(BLUFF.pullUp > 1 && BLUFF.healthFloor >= 50 && BLUFF.torchOff === 3);
});
