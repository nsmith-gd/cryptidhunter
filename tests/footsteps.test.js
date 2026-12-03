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

test('#265: dry-floor gaits are 4–6 single clean steps each, at #211 strides', () => {
  for (const g of ['walk', 'sprint', 'crouch']) {
    const d = FOOTSTEP_CUES[g];
    assert.ok(Array.isArray(d.files) && d.files.length >= 4 && d.files.length <= 6, g);
    assert.equal(new Set(d.files).size, d.files.length);
    assert.ok(!d.files.some((f) => /concrete-(a|fast|soft)/.test(f)), 'old scrapey clips gone');
  }
  assert.equal(FOOTSTEP_CUES.walk.stride, 1.05); assert.equal(FOOTSTEP_CUES.sprint.stride, 1.35); assert.equal(FOOTSTEP_CUES.crouch.stride, 0.75);
  assert.equal(FOOTSTEP_CUES.stair.file, 'hollow-treads'); assert.equal(FOOTSTEP_CUES.wet.file, 'wading-a');
});

test('#265: never the same step twice running, and the overlay names the step', () => {
  const made = [];
  const node = () => ({ connect: (n) => n ?? node(), gain: { value: 1 }, playbackRate: { value: 1 }, start: () => {}, buffer: null });
  const ctx = { currentTime: 0, destination: {}, createGain: () => node(), createBufferSource: () => { const s = node(); made.push(s); return s; } };
  let r = 0; const seq = [0.1, 0.1, 0.1, 0.5, 0.5, 0.9];
  const F = new Footsteps({ ctx: () => ctx, rand: () => seq[r++ % seq.length] });
  F.loading = Promise.resolve(); F.out = node();
  F.clips.walk = { slices: [1, 2, 3, 4, 5].map((i) => ({ buffer: { id: i }, file: `step-${i}`, start: 0, end: 0.3 })) };
  let prev = null;
  for (let k = 0; k < 30; k++) { F.play('walk'); const f = F.file; assert.notEqual(f, prev); prev = f; assert.equal(F.cueName, `footsteps-walk/${f}`); }
  for (const s of made) assert.ok(s.playbackRate.value >= 0.96 && s.playbackRate.value <= 1.04);
});
