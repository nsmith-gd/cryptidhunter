// #408 Hear the Gouger: grazing sounds within 35 m, crashing within 50 m when it flees, each with a direction cue that
// points the right way; only when a sound plays; the first one brings one line of advice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GougerSounds, GOUGER_SOUNDS, soundMode, bearingTo, edgePoint } from '../src/cryptids/gougerSounds.js';
import { readFileSync } from 'node:fs';

const rig = (g, pos = { x: 0, z: 0 }, yaw = 0) => {
  const caps = [], notes = [];
  const gs = new GougerSounds({ getGouger: () => g, player: { position: pos, yaw }, captions: { say: (t, at) => caps.push({ t, at }) }, notify: (t) => notes.push(t), rand: () => 0.5, audio: false });
  return { gs, caps, notes };
};

test('ranges: grazing heard within 35 m, crashing within 50 m, silent beyond and when it freezes under your gaze', () => {
  assert.equal(GOUGER_SOUNDS.graze.reach, 35); assert.equal(GOUGER_SOUNDS.crash.reach, 50);
  assert.equal(soundMode('roam'), 'graze'); assert.equal(soundMode('flee'), 'crash'); assert.equal(soundMode('stalk', true), null);
  const near = rig({ state: 'roam', agent: { x: 30, z: 0, currentSpeed: 0 } }); near.gs.update(10);
  assert.ok(near.gs.heard.length >= 1 && near.gs.heard[0].mode === 'graze');
  const far = rig({ state: 'roam', agent: { x: 40, z: 0 } }); far.gs.update(10); assert.equal(far.gs.heard.length, 0);
  const fleeing = rig({ state: 'flee', agent: { x: 45, z: 0 } }); fleeing.gs.update(1); assert.ok(fleeing.gs.heard.some((h) => h.mode === 'crash'));
});

test('the cue points to where the sound came from, and only fires with a sound', () => {
  assert.ok(Math.abs(bearingTo({ x: 0, z: 0 }, 0, 10, 0) - Math.PI / 2) < 1e-6, 'east is right when facing north');
  assert.ok(Math.abs(bearingTo({ x: 0, z: 0 }, 0, -10, 0) + Math.PI / 2) < 1e-6);
  const r = edgePoint(Math.PI / 2, 1280, 720, 30); assert.ok(r.x > 1200 && Math.abs(r.y - 360) < 1);
  const back = edgePoint(Math.PI, 1280, 720, 30); assert.ok(back.y > 650);
  const { gs, caps, notes } = rig({ state: 'roam', agent: { x: -25, z: 5 } });   // to your left, looking north
  gs.update(0.5); assert.equal(caps.length, 0, 'no sound yet, no mark');
  gs.update(5);
  assert.ok(caps.length >= 1 && gs.heard.at(-1).bearing < 0, 'left');
  assert.equal(notes.length, 1); assert.equal(notes[0], 'You hear something grazing. Sounds point the way, like signs do.');
  gs.update(10); assert.equal(notes.length, 1, 'the line shows once');
});

test('wired into Level 2 only, updated during the hunt', () => {
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(src, /mapId === 'oromedonte' \? new GougerSounds/);
  assert.match(src, /gougerSounds\?\.update\(dt\)/);
});
