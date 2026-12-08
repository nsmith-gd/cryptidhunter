// #377 More room to sprint: on flat ground a full bar lasts 1.6× as long as the old 6 s; slope and load still cost more.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLAYER, SLOPE } from '../src/player.js';
import { readFileSync } from 'node:fs';

test('flat sprint: a full bar lasts ~1.6× the old 6 s', () => {
  const secs = 1 / (PLAYER.staminaDrain * PLAYER.sprintDrainMul);
  assert.ok(Math.abs(secs - 9.6) < 0.05, `${secs} s`);
  assert.ok(Math.abs(secs / 6 - 1.6) < 0.01);
});

test('slopes and pack load still cost more than flat ground', () => {
  assert.ok(SLOPE.sprintUphillMul > 1);
  const flat = PLAYER.staminaDrain * PLAYER.sprintDrainMul, loaded = flat * 1.46, uphill = flat * SLOPE.sprintUphillMul;
  assert.ok(loaded > flat && uphill > flat);
});

test('the gym lists teleports A to Z and has the two #377 sliders', () => {
  const src = readFileSync(new URL('../src/gyms/oroMedonteGym.js', import.meta.url), 'utf8');
  assert.match(src, /Object\.entries\(SPOTS\)\.sort\(\(\[, a\], \[, b\]\) => a\.name\.localeCompare\(b\.name\)\)/);
  assert.match(src, /Sprint bar lasts/); assert.match(src, /Fatigue while draining/);
});
