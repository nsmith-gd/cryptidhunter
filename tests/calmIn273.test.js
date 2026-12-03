// #273 No abrupt sound in the first minutes: the calm-in, the pause duck, the one-time handover, voice envelopes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calmIn, tunnelMix, CALM_IN, PAUSE_DUCK } from '../src/l01/calmIn.js';
import { SoundPlayer, SOUND, ramp } from '../src/l01/soundPlayer.js';
import { TunnelAmbience } from '../src/l01/tunnelAmbience.js';

test('calm-in: nothing in the first 20 s, then rarer and softer, then normal', () => {
  const c = calmIn();
  assert.equal(c.allow(() => 0), false, 'before control starts');
  c.start(); c.update(CALM_IN.quiet - 0.1);
  assert.equal(c.level(), 0); assert.equal(c.allow(() => 0), false); assert.equal(c.gain(), 0);
  c.update(CALM_IN.ramp * 0.2 + 0.1);
  assert.ok(Math.abs(c.level() - 0.2) < 0.01);
  assert.equal(c.allow(() => 0.1), true); assert.equal(c.allow(() => 0.5), false, 'only some get through early on');
  assert.ok(c.gain() > CALM_IN.minGain && c.gain() < 0.6, 'and softer');
  c.start(); c.update(CALM_IN.ramp);   // start() again doesn't reset it
  assert.equal(c.level(), 1); assert.equal(c.allow(() => 0.99), true); assert.equal(c.gain(), 1);
});

function fakeSound() {
  const fades = [];
  return { fades, fade(bus, to, secs) { fades.push({ bus, to, secs }); } };
}

test('the handover crossfade happens once only; Esc and click back in never restart it', () => {
  let t = 0; const s = fakeSound(), mix = tunnelMix(s, { now: () => t });
  assert.equal(mix.handover(2), true);
  assert.deepEqual(s.fades.find((f) => f.bus === 'ambience'), { bus: 'ambience', to: 1, secs: 2 });
  for (let i = 0; i < 3; i++) { t += 5; mix.pause(true); t += 2; mix.pause(false); assert.equal(mix.handover(2), false); }
  assert.equal(mix.state.handovers, 1);
  assert.equal(s.fades.filter((f) => f.bus === 'ambience' && f.secs === 2).length, 1);
});

test('pause ducks the tunnel buses over 0.3 s, never to silence, and brings them back the same way', () => {
  let t = 10; const s = fakeSound(), mix = tunnelMix(s, { now: () => t });
  mix.pause(true); assert.equal(s.fades.length, 0, 'nothing to duck before the tunnel starts');
  mix.handover(2); t += 5; s.fades.length = 0;
  mix.pause(true);
  assert.deepEqual(s.fades.map((f) => f.bus).sort(), [...PAUSE_DUCK.buses].sort());
  assert.ok(s.fades.every((f) => f.to === PAUSE_DUCK.level && f.to > 0.2 && f.secs === 0.3));
  mix.pause(true); assert.equal(s.fades.length, 3, 'a second Esc does nothing more');
  s.fades.length = 0; mix.pause(false);
  assert.ok(s.fades.every((f) => f.to === 1 && f.secs === 0.3));
});

test('back in before the first crossfade ends: the tunnel carries on coming up at its pace', () => {
  let t = 0; const s = fakeSound(), mix = tunnelMix(s, { now: () => t });
  mix.handover(2); t = 0.5; mix.pause(true); t = 0.8; s.fades.length = 0; mix.pause(false);
  const amb = s.fades.find((f) => f.bus === 'ambience');
  assert.ok(Math.abs(amb.secs - 1.2) < 1e-9, amb.secs);
});

// A fake Web Audio context with automation, to see the envelopes.
function autoCtx() {
  const param = (v = 1) => ({ value: v, ev: [], setValueAtTime(x, t) { this.ev.push(['set', x, t]); this.value = x; }, linearRampToValueAtTime(x, t) { this.ev.push(['ramp', x, t]); }, cancelScheduledValues(t) { this.ev.push(['cancel', t]); } });
  const node = (extra = {}) => ({ connect(n) { return n; }, disconnect() {}, gain: param(), ...extra });
  return class {
    constructor() { this.state = 'running'; this.currentTime = 3; this.sampleRate = 8000; this.destination = node(); this.listener = {}; this.stops = []; }
    createGain() { return node(); }
    createPanner() { return node({ positionX: param(), positionY: param(), positionZ: param() }); }
    createBufferSource() { const ctx = this; return node({ start() {}, stop(t) { ctx.stops.push(t); } }); }
    decodeAudioData() { return Promise.resolve({ duration: 2, sampleRate: 8000, getChannelData: () => new Float32Array(16000) }); }
  };
}

test('voices never click: loops fade in, slices get a release, a stopped voice fades out', async () => {
  const s = new SoundPlayer({ AudioContextCtor: autoCtx(), fetchFn: () => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) }), now: () => 0 });
  s.unlock(); await s.load('room-tone', 'dungeon'); await s.load('drips', 'basement-drips');
  const loop = s.play({ cue: 'room-tone', file: 'dungeon', loop: true });
  assert.deepEqual(loop.env.gain.ev.slice(-2), [['set', 0, 3], ['ramp', 1, 3 + SOUND.env.loopIn]]);
  const slice = s.play({ cue: 'drips', file: 'basement-drips', offset: 0.5, duration: 0.4 });
  const ev = slice.env.gain.ev;
  assert.deepEqual(ev[ev.length - 1], ['ramp', 0, 3 + 0.4]);
  assert.ok(ev.some((e) => e[0] === 'ramp' && e[1] === 1 && e[2] === 3 + SOUND.env.attack));
  s.stop(loop);
  assert.deepEqual(loop.env.gain.ev.slice(-1), [['ramp', 0, 3 + SOUND.env.stop]]);
  assert.ok(s.ctx.stops.at(-1) > 3 + SOUND.env.stop, 'the source stops after its fade');
  assert.equal(s.byId(null), slice);
  const p = { value: 0 }; ramp(p, 0, [[0, 0], [1, 0.7]]); assert.equal(p.value, 0.7, 'no automation: set straight');
});

test('tunnel drips wait for the calm-in', () => {
  const played = [];
  const sound = { running: true, onsets: new Map(), byId: () => ({}), play: (o) => { played.push(o); return {}; }, stop() {}, whenReady() {}, load() {} };
  const c = calmIn(), amb = new TunnelAmbience({ sound, gate: c, rand: () => 0.5 });
  c.start();
  for (let i = 0; i < 60 * 19; i++) { c.update(1 / 60); amb.update(1 / 60, { pos: { x: 0, z: 0 }, down: true }); }
  assert.equal(played.filter((o) => o.cue === 'drips').length, 0, 'no drips in the first 19 s');
  for (let i = 0; i < 60 * 40; i++) { c.update(1 / 60); amb.update(1 / 60, { pos: { x: 0, z: 0 }, down: true }); }
  const drips = played.filter((o) => o.cue === 'drips');
  assert.ok(drips.length > 3, drips.length);
  assert.ok(drips[0].volume < drips.at(-1).volume, 'the first ones are softer');
});
