// #456 Oro-Medonte friction: the heartbeat and breathing follow the fear you can see (not the hidden dread), every audio
// context can be paused with the Esc menu, and the trip starts with both hands empty.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDreadAudio } from '../src/hunt/dread.js';
import { Hands } from '../src/gear/hands.js';

function fakeAudio() {
  const param = (v) => ({ value: v, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(x) { this.target = x; } });
  const log = { osc: 0 };
  const node = (extra = {}) => ({ gain: param(1), frequency: param(0), Q: param(1), pan: param(0), playbackRate: param(1), connect: (n) => n, disconnect() {}, start() {}, stop() {}, ...extra });
  return {
    sampleRate: 8000, currentTime: 0, destination: node(), log,
    createGain: () => node(), createBiquadFilter: () => node(), createStereoPanner: () => node(),
    createOscillator: () => { log.osc++; return node(); },
    createBufferSource: () => node(), createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n), length: n }),
  };
}

test('calm (fear below scared): no heartbeat and no breathing, however much dread has built', () => {
  const ctx = fakeAudio(), a = buildDreadAudio(ctx, ctx.destination, { daylight: true, random: () => 0.5 });
  a.set(0.8, 0, 0);   // dread high, but you're calm
  const before = ctx.log.osc; ctx.currentTime = 0; a.tick(20);
  assert.equal(a.body.heart, 0); assert.equal(a.body.breath, 0);
  assert.equal(ctx.log.osc, before, 'not a single heartbeat thump scheduled in 20 s');
});

test('scared, or just hit: the heart pounds and you breathe hard; fear drops and they fade', () => {
  const ctx = fakeAudio(), a = buildDreadAudio(ctx, ctx.destination, { daylight: true, random: () => 0.5 });
  a.set(0, 0, 80); const n0 = ctx.log.osc; a.tick(5);
  assert.ok(a.body.heart > 0.6 && a.body.breath > 0.6); assert.ok(ctx.log.osc > n0 + 4, 'thumps scheduled');
  a.set(0, 5, 0); assert.equal(a.body.heart, 0, 'calm again: no more thumps (the volume eases out)');
  // without a body level (other maps): dread drives them as before
  a.set(0.8, 6); assert.ok(a.body.heart > 0);
});

test('the Esc menu pause reaches every audio context the game makes', async () => {
  const made = [];
  class Fake { constructor() { this.state = 'running'; made.push(this); } suspend() { this.state = 'suspended'; return Promise.resolve(); } resume() { this.state = 'running'; return Promise.resolve(); } }
  globalThis.AudioContext = Fake;
  const { gameAudio } = await import('../src/audio/audioRegistry.js');
  const a = new globalThis.AudioContext(), b = new globalThis.AudioContext();
  gameAudio.suspend(); assert.deepEqual([a.state, b.state], ['suspended', 'suspended']);
  const c = new globalThis.AudioContext(); assert.equal(c.state, 'suspended', 'a sound system started while paused stays quiet');
  gameAudio.resume(); assert.deepEqual([a.state, b.state, c.state], ['running', 'running', 'running']);
  delete globalThis.AudioContext;
});

test('the trip can start with both hands empty; 1 and 2 take the camera and flashlight out', () => {
  const h = new Hands({ right: null, left: null });
  assert.ok(h.empty);
  h.toggle('camera'); h.toggle('flashlight'); assert.ok(h.has('camera') && h.has('flashlight'));
});
