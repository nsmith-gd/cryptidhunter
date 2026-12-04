// #211: footstep cue choice, and cutting a multi-step clip into single steps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickFootstepCue, sliceSteps, Footsteps, FOOTSTEP_CUES } from '../src/l01/footsteps.js';

test('the surface and gait pick the cue: stair, then water, then crouch / sprint / walk', () => {
  assert.equal(pickFootstepCue({}), 'walk');
  assert.equal(pickFootstepCue({ sprinting: true }), 'sprint');
  assert.equal(pickFootstepCue({ crouching: true }), 'crouch');
  assert.equal(pickFootstepCue({ inWater: 'shallow', sprinting: true }), 'wet');
  assert.equal(pickFootstepCue({ inWater: 'deep' }), 'wet');
  assert.equal(pickFootstepCue({ onStair: true, crouching: true }), 'stair');
});

test('sliceSteps finds each step in a clip of separated thumps', () => {
  const sr = 8000, d = new Float32Array(sr * 3);
  const at = [0.2, 0.8, 1.4, 2.1];
  for (const t of at) for (let i = 0; i < 400; i++) d[Math.floor(t * sr) + i] = Math.sin(i * 0.7) * Math.exp(-i / 120);
  const s = sliceSteps(d, sr, { minGap: 0.3 });
  assert.equal(s.length, at.length);
  s.forEach((x, k) => { assert.ok(Math.abs(x.start - at[k]) < 0.03, `${x.start} vs ${at[k]}`); assert.ok(x.end > x.start && x.end - x.start <= 0.5); });
  assert.deepEqual(sliceSteps(new Float32Array(1000), sr), []);
});

test('one step per stride; none while standing still; faster when sprinting', () => {
  const f = new Footsteps({ ctx: () => null });
  const count = (state, secs) => { let n = 0; for (let t = 0; t < secs; t += 1 / 60) if (f.update(1 / 60, state)) n++; return n; };
  assert.equal(count({ speed: 0 }, 5), 0);
  const walk = count({ speed: 2.0 }, 10), sprint = count({ speed: 3.7, sprinting: true }, 10);
  assert.ok(Math.abs(walk - (2.0 * 10) / FOOTSTEP_CUES.walk.stride) <= 2, `walk ${walk}`);
  assert.ok(sprint > walk + 5, `sprint ${sprint} vs walk ${walk}`);
  assert.equal(count({ speed: 2.0, grounded: false }, 3), 0);
});

// #265 Per-gait one-shots on dry floor: 4-6 files each, picked at random and never the same twice running.
import { pickVariation } from '../src/l01/footsteps.js';
test('dry-floor gaits use 4-6 one-shot files each; stair and water keep their clips', () => {
  for (const k of ['walk', 'sprint', 'crouch']) {
    const n = FOOTSTEP_CUES[k].files?.length ?? 0;
    assert.ok(n >= 4 && n <= 6, `${k}: ${n} files`);
  }
  assert.equal(FOOTSTEP_CUES.stair.file, 'hollow-treads');
  assert.equal(FOOTSTEP_CUES.wet.file, 'wading-a');
});
test('pickVariation never repeats the previous file and reaches every file', () => {
  let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let prev = -1; const seen = new Set();
  for (let k = 0; k < 400; k++) { const i = pickVariation(5, prev, rand); assert.notEqual(i, prev); assert.ok(i >= 0 && i < 5); seen.add(i); prev = i; }
  assert.equal(seen.size, 5);
});
