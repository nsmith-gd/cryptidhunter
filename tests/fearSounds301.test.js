// #301 Hear your fear: the pure model under the heartbeat, breathing and band cues.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEAR_SOUND as T, fearBandOf, heartFor, breathFor, FearModel } from '../src/l01/fearSounds.js';

test('no heartbeat while calm; it starts faintly at the uneasy band and grows faster and louder to terrified', () => {
  assert.equal(heartFor(20).gain, 0);
  const u = heartFor(T.bands.uneasy + 1), m = heartFor(60), t = heartFor(95);
  assert.ok(u.gain > 0 && u.gain < t.gain / 3, `faint at uneasy: ${u.gain}`);
  assert.ok(m.bpm > u.bpm && t.bpm > m.bpm && t.gain > m.gain && m.gain > u.gain);
  assert.ok(t.bpm >= 110, `fast when terrified: ${t.bpm}`);
});

test('the warning hiss makes it jump (faster and harder), easing back over a few seconds', () => {
  const f = new FearModel();
  f.update(0.1, { fear: 60 });
  const before = f.heart;
  f.startle(); f.update(0.1, { fear: 60 });
  assert.ok(f.heart.bpm > before.bpm + 20 && f.heart.gain > before.gain);
  for (let i = 0; i < 80; i++) f.update(0.1, { fear: 60 });
  assert.ok(Math.abs(f.heart.bpm - before.bpm) < 1);
});

test('breathing gets shallower and quicker with fear, and settles when you step into a light', () => {
  const calm = breathFor(0), scared = breathFor(1);
  assert.ok(scared.rate > calm.rate * 2 && scared.depth < calm.depth);
  const f = new FearModel();
  for (let i = 0; i < 100; i++) f.update(0.1, { fear: 85 });
  const dark = f.breathing;
  for (let i = 0; i < 40; i++) f.update(0.1, { fear: 85, inLight: true });   // 4 s in the light, same fear
  assert.ok(f.breathing.rate < dark.rate - 8, `settles in light: ${dark.rate} -> ${f.breathing.rate}`);
});

test('a low sting when you move up a band, an exhale when you drop back to calm, with no flapping at an edge', () => {
  const f = new FearModel(), cues = [];
  const run = (fear, secs) => { for (let t = 0; t < secs; t += 0.1) cues.push(...f.update(0.1, { fear })); };
  run(10, 5); run(45, 5); run(80, 5); run(20, 6);
  assert.deepEqual(cues, ['sting:uneasy', 'sting:terrified', 'exhale']);
  // Hovering on the uneasy edge: one band change, not a stream of stings.
  const g = new FearModel(), c2 = [];
  for (let t = 0; t < 30; t += 0.1) c2.push(...g.update(0.1, { fear: T.bands.uneasy + 2 * Math.sin(t * 3) + 2 }));
  assert.ok(c2.length <= 1, JSON.stringify(c2));
  assert.equal(fearBandOf(T.bands.uneasy + 1, 'calm'), 'calm');   // inside the hysteresis
  assert.equal(fearBandOf(T.bands.uneasy + T.hyst, 'calm'), 'uneasy');
});
