// #266 De-jump-scare pass: the one-shot ceiling, the spacing of the edge scrapes, and no oscillator screeches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CEILING, bedRms, ceilingFor, trimFor } from '../src/l01/oneShotCeiling.js';
import { ONESHOT_LEVELS, COLLAPSE_LEVEL } from '../src/l01/oneShotLevels.js';
import { CREATURE_CUES, EDGE_GAP, EDGE_JITTER, edgeGap } from '../src/l01/creatureVoice.js';
import { SCARE_SOUNDS } from '../src/l01/scareSounds.js';

const BEDS = [bedRms({}), bedRms({ drone: 0.4 }), bedRms({ drone: 0.85, grain: 0.55 })];

test('every creature and scare one-shot is registered with a measured level', () => {
  const names = [...Object.keys(CREATURE_CUES), 'growl', 'clatter', 'scuttle', 'flicker', 'thud',
    ...['hiss', 'warn', 'roar', 'step', 'debris', 'buzz'].map((n) => `cue:${n}`), 'rats', 'bats'];
  for (const n of names) assert.ok(ONESHOT_LEVELS[n] > 0, `${n} has no measured level (run tools/dejump-measure.mjs)`);
});

test('no registered one-shot comes in more than 6 dB over the beds, or louder than the collapse', () => {
  for (const bed of BEDS) for (const [n, loud] of Object.entries(ONESHOT_LEVELS)) for (const gain of [0.3, 1, 2]) {
    const level = loud * gain * trimFor(n, gain, bed);
    assert.ok(20 * Math.log10(level / bed) <= CEILING.overBedDb + 0.01, `${n} at gain ${gain}: ${(20 * Math.log10(level / bed)).toFixed(1)} dB over the bed`);
    assert.ok(level <= COLLAPSE_LEVEL + 1e-9, `${n} louder than the collapse`);
  }
});

test('the ceiling follows the beds: more dread lets a one-shot sit higher, a hush never drops it below the room tone', () => {
  assert.ok(ceilingFor(BEDS[2]) > ceilingFor(BEDS[0]));
  assert.equal(ceilingFor(0.001), ceilingFor(bedRms({})));
  assert.ok(ceilingFor(10) <= COLLAPSE_LEVEL);
});

test('edge scrapes come much further apart, with jitter', () => {
  assert.ok(EDGE_GAP[0] >= 8 && EDGE_JITTER > 0);
  const gaps = Array.from({ length: 200 }, () => edgeGap());
  assert.ok(Math.min(...gaps) >= EDGE_GAP[0] * (1 - EDGE_JITTER) - 1e-9 && Math.max(...gaps) <= EDGE_GAP[1] * (1 + EDGE_JITTER) + 1e-9);
  assert.ok(new Set(gaps.map((g) => g.toFixed(2))).size > 50);
});

test('no sawtooth or square-wave screeches left in the creature, scare or fauna sounds; fades of 150 ms or more', () => {
  for (const f of ['creatureCues.js', 'scareSounds.js', 'fauna.js']) {
    const src = readFileSync(new URL(`../src/l01/${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /type = '(sawtooth|square)'/, f);
  }
  assert.ok(SCARE_SOUNDS.attack >= 0.15);
  const main = readFileSync(new URL('../src/l01/main.js', import.meta.url), 'utf8');
  assert.doesNotMatch(main, /type = '(sawtooth|square)'/, 'main.js');
  assert.match(main, /bluff-warning'\) \{\s*audio\.warn\(\)/, 'the bluff warning is the breath and grunt, not the hiss');
});
