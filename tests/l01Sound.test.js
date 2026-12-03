import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SoundPlayer, findOnsets, pickVictim, SOUND } from '../src/l01/soundPlayer.js';
import { TunnelAmbience, dripDense, AMBIENCE } from '../src/l01/tunnelAmbience.js';
import { cellToWorld, PLACES } from '../src/l01/tunnelLayout.js';

// A minimal fake Web Audio context: enough nodes to route and count what plays.
function fakeCtx() {
  const node = (extra = {}) => ({ connect(n) { return n; }, disconnect() {}, gain: { value: 1 }, ...extra });
  const param = () => ({ value: 0 });
  return class {
    constructor() { this.state = 'running'; this.sampleRate = 8000; this.destination = node(); this.listener = { positionX: param(), positionY: param(), positionZ: param(), forwardX: param(), forwardY: param(), forwardZ: param(), upX: param(), upY: param(), upZ: param() }; this.started = []; }
    createGain() { return node(); }
    createPanner() { return node({ positionX: param(), positionY: param(), positionZ: param() }); }
    createBufferSource() { const ctx = this; return node({ start(...a) { ctx.started.push(a); }, stop() {} }); }
    decodeAudioData() { const d = new Float32Array(8000 * 2); for (const t of [0.3, 0.9, 1.5]) for (let i = 0; i < 200; i++) d[Math.floor(t * 8000) + i] = 0.5; return Promise.resolve({ duration: 2, sampleRate: 8000, getChannelData: () => d }); }
  };
}
const okFetch = () => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) });
const badFetch = () => Promise.resolve({ ok: false, status: 404 });

test('findOnsets finds the drips in a buffer', () => {
  const d = new Float32Array(8000 * 2); for (const t of [0.3, 0.9, 1.5]) for (let i = 0; i < 200; i++) d[Math.floor(t * 8000) + i] = 0.5;
  const on = findOnsets(d, 8000);
  assert.equal(on.length, 3);
  assert.ok(Math.abs(on[0] - 0.3) < 0.02 && Math.abs(on[2] - 1.5) < 0.02);
});

test('pickVictim: room when under budget, steals the least important, drops the least important', () => {
  const v = [{ priority: 3, loop: true }, { priority: 9 }, { priority: 5 }];
  assert.equal(pickVictim(v, 9, 4), -1);
  assert.equal(pickVictim(v, 4, 3), 1);
  assert.equal(pickVictim(v, 9, 3), null);
});

test('no audio context until a click or key unlocks it; buses hang off the master', () => {
  const s = new SoundPlayer({ AudioContextCtor: fakeCtx(), fetchFn: okFetch });
  assert.equal(s.ctx, null);
  assert.equal(s.play({ cue: 'drips', file: 'basement-drips' }), null);
  s.unlock();
  assert.ok(s.ctx && s.out('ambience') && s.out('effects') && s.out('creature') && s.master);
  s.setVolume('master', 0.5); assert.equal(s.master.gain.value, 0.5);
});

test('a clip loads, then plays positioned on its bus and shows in the playing list', async () => {
  let now = 0;
  const s = new SoundPlayer({ AudioContextCtor: fakeCtx(), fetchFn: okFetch, now: () => now });
  s.unlock();
  assert.equal(s.play({ cue: 'drips', file: 'basement-drips', bus: 'ambience', priority: 9 }), null, 'skipped while loading');
  await s.load('drips', 'basement-drips');
  assert.equal(s.onsets.get('drips/basement-drips').length, 3);
  const v = s.play({ cue: 'drips', file: 'basement-drips', bus: 'ambience', priority: 9, volume: 0.5, position: { x: 1, y: 2, z: 3 }, offset: 0.28, duration: 0.7 });
  assert.ok(v && v.panner && v.panner.positionZ.value === 3);
  assert.deepEqual(s.playing().map((r) => [r.cue, r.priority, r.bus]), [['drips', 9, 'ambience']]);
  now = 1; assert.equal(s.playing().length, 0, 'gone once it has finished');
});

test('a file that fails to load plays the synth fallback instead', async () => {
  const s = new SoundPlayer({ AudioContextCtor: fakeCtx(), fetchFn: badFetch });
  s.unlock();
  assert.equal(await s.load('room-tone', 'dungeon'), null);
  let synth = 0;
  const v = s.play({ cue: 'room-tone', file: 'dungeon', bus: 'ambience', priority: 3, loop: true, fallback: () => synth++, synthSecs: Infinity });
  assert.ok(v.synth && synth === 1);
  assert.equal(s.playing()[0].synth, true);
});

test('drips are denser in the culvert and pump room than at the junction', () => {
  assert.ok(dripDense(cellToWorld(PLACES.culvert)));
  assert.ok(dripDense(cellToWorld(PLACES.pumpRoom)));
  assert.ok(!dripDense(cellToWorld(PLACES.junction)));
});

test('ambience: room tone once down the stair, drips around the player at random times', async () => {
  let now = 0, r = 0;
  const rand = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  const s = new SoundPlayer({ AudioContextCtor: fakeCtx(), fetchFn: okFetch, now: () => now });
  const amb = new TunnelAmbience({ sound: s, rand });
  s.unlock();
  await s.load(AMBIENCE.roomTone.cue, AMBIENCE.roomTone.file); await s.load(AMBIENCE.drips.cue, AMBIENCE.drips.file);
  const count = (where, secs) => { const n0 = amb.drips; for (let t = 0; t < secs; t += 0.05) { now += 0.05; amb.update(0.05, { pos: where, down: true }); } return amb.drips - n0; };
  amb.update(0.01, { pos: { x: 0, z: 0 }, down: false });
  assert.equal(s.byId('room-tone'), null, 'no room tone on the stair');
  const j = count(cellToWorld(PLACES.junction), 120), c = count(cellToWorld(PLACES.culvert), 120);
  assert.ok(s.byId('room-tone')?.priority === 3, 'room tone plays at priority 3');
  assert.ok(j >= 15 && c > j * 1.8, `junction ${j} vs culvert ${c}`);
  const drip = s.voices.find((v) => v.cue === 'drips');
  assert.equal(drip?.priority ?? 9, 9);
  assert.ok(SOUND.maxVoices >= 8);
});
