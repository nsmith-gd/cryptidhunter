// #293 No free pass before the first photo; careful play earns a long look.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carefulTarget, lingerRate, SPOOK } from '../src/l01/creatureSpook.js';
import { TUNNEL_MONSTER as T, FIRST_PHOTO } from '../src/l01/tunnelMonster.js';

const careful = { speed: 0, crouching: true, torchOn: false };
test('careful = flashlight off or low, and still or crouched; the beam, sprinting or rushing is careless', () => {
  assert.equal(carefulTarget(careful), 1);
  assert.equal(carefulTarget({ speed: 0.8, crouching: true, torchOn: false }), 1);
  assert.equal(carefulTarget({ speed: 1.5, torchOn: false }), 0.5);
  assert.equal(carefulTarget({ speed: 1.5, torchOn: true }), 0);
  assert.equal(carefulTarget({ ...careful, beam: 1 }), 0);
  assert.equal(carefulTarget({ ...careful, sprinting: true }), 0);
});
test('careless it lingers about 5 s; careful about 30-45 s (capped)', () => {
  assert.equal(T.linger / lingerRate(0), T.linger);
  assert.ok(T.linger >= 4 && T.linger <= 6);
  const long = Math.min(T.linger / lingerRate(1), T.maxLinger);
  assert.ok(long >= 30 && long <= 45, `careful linger ${long}`);
  assert.equal(lingerRate(1, 1), 1, 'spooked, the care stops counting');
});
test('no free pass: before the first photo the flinch, bolt and spook rules are the usual ones', () => {
  assert.equal(FIRST_PHOTO.flinch, undefined); assert.equal(FIRST_PHOTO.boltInside, undefined); assert.equal(FIRST_PHOTO.backOff, undefined);
  assert.equal(SPOOK.firstPhotoScale, 1);
  assert.ok(FIRST_PHOTO.rest && FIRST_PHOTO.windowRange, 'the guarantee stays: the first window still comes sooner and nearer');
  assert.ok(T.closest >= 8 && T.closest <= 10, 'it edges in to 8-10 m');
});
