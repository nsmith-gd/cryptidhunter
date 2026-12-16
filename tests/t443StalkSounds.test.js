// #443 Hear it before it strikes: while it stalks you unseen the Gouger snaps twigs and rustles from where it really is,
// more often as it closes and as the light fails, and the woods hush around it from 40 m.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { soundMode, stalkEvery, GougerSounds, GOUGER_SOUNDS } from '../src/cryptids/gougerSounds.js';
import { hushFor, HUSH } from '../src/hunt/dread.js';
import { ORO_CLIPS } from '../src/wildlife/woodsClips.js';

test('stalking unseen it snaps and rustles; watched it is silent', () => {
  assert.equal(soundMode('stalk', false), 'stalk');
  assert.equal(soundMode('stalk', true), null);
  assert.deepEqual(Object.keys(GOUGER_SOUNDS.stalk.mix).sort(), ['rustle', 'snap']);
  assert.equal(ORO_CLIPS.snap.length, 4);
});

test('more often as it closes in and as the light fails', () => {
  const far = stalkEvery(45, 0), near = stalkEvery(15, 0), nearDark = stalkEvery(15, 1);
  assert.ok(far[0] >= 9 && near[1] <= 5, `${far} ${near}`);
  assert.ok(nearDark[0] < near[0] && nearDark[1] < near[1]);
  assert.ok(stalkEvery(28, 0)[0] < far[0] && stalkEvery(28, 0)[0] > near[0]);
});

test('the sound comes from its real side, with a direction cue', () => {
  const said = [];
  const g = { state: 'stalk', perception: { observed: false }, agent: { x: 20, z: 0, currentSpeed: 1 }, night: 1 };   // 20 m to your right (yaw 0 looks -z)
  const s = new GougerSounds({ getGouger: () => g, player: { position: { x: 0, z: 0 }, yaw: 0 }, captions: { say: (t, at) => said.push({ t, at }) }, audio: false, rand: () => 0.5 });
  for (let i = 0; i < 100; i++) s.update(0.1);   // 10 s
  assert.ok(s.heard.length >= 2, `heard ${s.heard.length}`);
  for (const h of s.heard) { assert.equal(h.mode, 'stalk'); assert.ok(Math.abs(h.bearing - Math.PI / 2) < 0.01, `bearing ${h.bearing}`); }
  assert.ok(said.every((x) => x.at && x.at.x === 20));
  g.perception.observed = true; const n = s.heard.length;
  for (let i = 0; i < 100; i++) s.update(0.1);
  assert.equal(s.heard.length, n, 'silent while you look at it');
});

test('the woods hush: nothing past 40 m, total inside 20 m; stalking you, total out to about 48 m', () => {
  assert.equal(hushFor(HUSH.near + 5), 0);
  assert.equal(hushFor(HUSH.full - 1), 1);
  assert.ok(Math.abs(hushFor(30) - 0.5) < 1e-9);
  assert.equal(hushFor(42, true), 1);
  assert.equal(hushFor(46, true), 1); assert.equal(hushFor(60, true), 0);
});
