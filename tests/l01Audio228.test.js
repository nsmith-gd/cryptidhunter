import test from 'node:test';
import assert from 'node:assert/strict';
import { soundForEvent } from '../src/l01/interactionSounds.js';
import { loopsFor, streetLevel, AREA } from '../src/l01/areaSounds.js';
import { cellToWorld, PLACES } from '../src/l01/tunnelLayout.js';
import { normalizeSettings, DEFAULT_SETTINGS } from '../src/settings/settings.js';

test('every pack, food, water, photo, clothes and exit event has a sound', () => {
  assert.equal(soundForEvent('photo'), 'shutter');
  assert.equal(soundForEvent('pickup', { item: 'water bottle' }), 'pickup');
  assert.equal(soundForEvent('pickup', { item: 'fur sample' }), 'grate');
  assert.equal(soundForEvent('eat', {}), 'eat');
  assert.equal(soundForEvent('drink', { src: 'bottle' }), 'drink');
  assert.equal(soundForEvent('drink', { src: 'standpipe' }), 'drink-tap');
  assert.equal(soundForEvent('dry-clothes'), 'clothes');
  assert.equal(soundForEvent('escaped', { via: 'the maintenance ladder' }), 'hatch');
  assert.equal(soundForEvent('entrance-collapsed'), 'collapse');
  assert.equal(soundForEvent('fear'), null);
});

test('area loops start near their place and hold until a little further (hysteresis)', () => {
  const pump = cellToWorld(PLACES.pumpRoom);
  assert.ok(loopsFor(pump).has('area:pump'));
  const edge = { x: pump.x + AREA.startWithin + 3, z: pump.z };
  assert.ok(!loopsFor(edge).has('area:pump'));
  assert.ok(loopsFor(edge, new Set(['area:pump'])).has('area:pump'));
  assert.ok(!loopsFor({ x: pump.x + AREA.stopBeyond + 1, z: pump.z }, new Set(['area:pump'])).has('area:pump'));
  const grate = cellToWorld(PLACES.grate), g = loopsFor(grate);
  assert.ok(g.has('area:grate-traffic') && g.has('area:grate-wind') && !g.has('area:pump'));
});

test('the street comes down the stair until the collapse cuts it off', () => {
  const s = cellToWorld(PLACES.start);
  assert.equal(streetLevel(s, false), 1);
  assert.ok(streetLevel({ x: s.x, z: s.z + 8 }, false) > 0 && streetLevel({ x: s.x, z: s.z + 8 }, false) < 1);
  assert.equal(streetLevel(s, true), 0);
});

test('master and effects volume settings, clamped to 0..1, default full', () => {
  assert.equal(DEFAULT_SETTINGS.masterVolume, 1); assert.equal(DEFAULT_SETTINGS.effectsVolume, 1);
  const s = normalizeSettings({ masterVolume: 2, effectsVolume: -1 });
  assert.equal(s.masterVolume, 1); assert.equal(s.effectsVolume, 0);
  assert.equal(normalizeSettings({ masterVolume: 0.4 }).masterVolume, 0.4);
});
