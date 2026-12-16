// #448 The dev key ] (+30 min on the Lake Simcoe clock) steps the Igopogo's timetable through the jump instead of
// skipping it: the same surfacings, in the same zones, as a night played frame by frame.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IgopogoSchedule } from '../src/cryptids/igopogo.js';
import { SURFACING } from '../src/maps/simcoeLayout.js';
import { SIMCOE_CLOCK as C } from '../src/maps/simcoeNight.js';

test('#448 eighteen ] presses (dusk to dawn) give the same Igopogo windows as the whole night played through', () => {
  const jump = 30 / (C.endMin - C.startMin) * C.seconds;
  const jumped = new IgopogoSchedule({ seed: 3, zones: SURFACING });
  let t = 0; for (let i = 0; i < 18; i++) { const to = Math.min(C.seconds, t + jump); jumped.fastForward(t, to); t = to; }
  const played = new IgopogoSchedule({ seed: 3, zones: SURFACING });
  for (let s = 1 / 30; s < t; s += 1 / 30) played.update(s);
  assert.ok(jumped.windows.length >= 2, `${jumped.windows.length} windows`);
  assert.deepEqual(jumped.windows.map((w) => w.zone), played.windows.slice(0, jumped.windows.length).map((w) => w.zone));
  // a bare jump (no fast-forward) would have missed them
  const skipped = new IgopogoSchedule({ seed: 3, zones: SURFACING });
  for (let i = 1; i <= 18; i++) skipped.update(Math.min(C.seconds, i * jump));
  assert.ok(skipped.windows.length < jumped.windows.length);
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /BracketRight[^]*?igopogo\?\.schedule\.fastForward\(from, hunt\.elapsed\)/);
});
