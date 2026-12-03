// #212: the dread drone's level and mix, the silences, and the cave-in fallback.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dreadLevel, dreadMix, Tension, TENSION } from '../src/l01/tension.js';

test('silent in a light pool, whatever the fear', () => {
  assert.equal(dreadLevel({ fear: 100, darkTime: 60, inLight: true }), 0);
  assert.deepEqual(dreadMix(0), { drone: 0, grain: 0 });
});

test('it builds with fear and with time out of the light; the grain joins past halfway', () => {
  assert.equal(dreadLevel({ fear: 0, darkTime: 0 }), 0);
  assert.ok(dreadLevel({ fear: 45 }) > 0.4 && dreadLevel({ fear: 45 }) < 0.6);
  assert.equal(dreadLevel({ fear: 100 }), 1);
  assert.ok(dreadLevel({ darkTime: 20 }) > 0.7, 'about 20 s in the dark, torch or not');
  assert.equal(dreadMix(0.3).grain, 0);
  assert.ok(dreadMix(0.9).grain > 0 && dreadMix(1).drone === TENSION.drone.max);
});

const fakeSound = () => {
  const voices = [], played = [];
  return { played, running: true, volumes: { ambience: 0.8 }, buses: { ambience: { gain: { value: 0.8 } } }, whenReady() {},
    byId: (id) => voices.find((v) => v.id === id) ?? null,
    play: (o) => { played.push(o); if (o.loop) { const v = { ...o, gain: { gain: { value: o.volume } } }; voices.push(v); return v; } return o.cue === 'collapse' ? {} : null; },
    stop: (v) => voices.splice(voices.indexOf(v), 1), voices };
};

test('the drone rises slowly in the dark and fades in the light', () => {
  const S = fakeSound(), t = new Tension({ sound: S });
  for (let i = 0; i < 60 * 20; i++) t.update(1 / 60, { fear: 0, darkTime: i / 60, inLight: false });
  const high = S.byId('dread-drone').gain.gain.value;
  assert.ok(high > 0.5, `drone ${high}`);
  assert.ok(S.byId('dread-grain').gain.gain.value > 0);
  for (let i = 0; i < 60 * 3; i++) t.update(1 / 60, { fear: 50, darkTime: 0, inLight: true });
  assert.equal(S.byId('dread-drone'), null, 'stopped once back in the light');
});

test('the cave-in plays at the stair and the beds duck almost to silence, once', () => {
  const S = fakeSound(); let rumbled = 0; const t = new Tension({ sound: S, rumble: () => rumbled++ });
  assert.ok(t.caveIn({ x: 1, z: 2 }));
  assert.equal(S.played[0].cue, 'collapse'); assert.equal(S.played[0].position.x, 1); assert.equal(rumbled, 0);
  for (let i = 0; i < 60; i++) t.update(1 / 60, { fear: 0, darkTime: 0, inLight: false });
  assert.ok(S.buses.ambience.gain.value < 0.1, `ambience ${S.buses.ambience.gain.value}`);
  for (let i = 0; i < 60 * 8; i++) t.update(1 / 60, { fear: 0, darkTime: 0, inLight: false });
  assert.ok(Math.abs(S.buses.ambience.gain.value - 0.8) < 1e-6, 'back up after the hush');
  assert.equal(t.silence('collapse'), false, 'each silence plays once');
  assert.equal(t.silence('culvert'), true);
});
