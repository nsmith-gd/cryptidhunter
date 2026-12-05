// #321 Fear climbs faster when you're hungry or thirsty.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nervesFor, NERVES } from '../src/l01/frayedNerves.js';
import { heartFor, FearModel, FEAR_SOUND } from '../src/l01/fearSounds.js';
import { Fear, FEAR } from '../src/hunt/fear.js';

const fearIn = ({ torch = false } = {}) => new Fear({ scene: { traverse() {} }, player: { position: { x: 0, z: 0 } }, flashlight: { on: torch }, camera: {}, getThreats: () => [] });

test('x1.25 with one reserve low, x1.5 with both, x1 when fed and watered', () => {
  assert.equal(nervesFor(60, 60).mul, 1);
  assert.equal(nervesFor(20, 60).mul, NERVES.one);
  assert.equal(nervesFor(60, 20).mul, NERVES.one);
  assert.equal(nervesFor(20, 20).mul, NERVES.both);
  assert.equal(nervesFor(20, 20).reason, 'hungry and thirsty: your nerves are fraying');
});

test('the dark climb and scares are bigger; the torch eases fear exactly as before', () => {
  const a = fearIn(), b = fearIn(); b.riseMul = 1.5;
  for (let i = 0; i < 100; i++) { a.update(0.1); b.update(0.1); }   // 10 s in the dark
  assert.ok(Math.abs(b.value / a.value - 1.5) < 1e-6, `${a.value} vs ${b.value}`);
  const c = fearIn(), d = fearIn(); d.riseMul = 1.5; c.scare(10); d.scare(10);
  assert.equal(d.value, 15);
  const e = fearIn({ torch: true }), f = fearIn({ torch: true }); e.value = f.value = 50; f.riseMul = 1.5;
  for (let i = 0; i < 50; i++) { e.update(0.1); f.update(0.1); }
  assert.equal(e.value, f.value); assert.ok(Math.abs(e.value - (50 - FEAR.torchFall * 5)) < 1e-9);
});

test('the heartbeat picks up while your nerves are frayed', () => {
  assert.ok(heartFor(60, 0, FEAR_SOUND, 1).bpm > heartFor(60).bpm + 10);
  const m = new FearModel();
  for (let i = 0; i < 50; i++) m.update(0.1, { fear: 60 });
  const before = m.heart.bpm;
  for (let i = 0; i < 50; i++) m.update(0.1, { fear: 60, frayed: 1 });
  assert.ok(m.heart.bpm > before + 10, `${before} -> ${m.heart.bpm}`);
});
