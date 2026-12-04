// #264 The title / story-card bed against the tunnel: never louder than the tunnel you walk into, a short fade-in
// (no full-volume start), and the Settings master and music volumes on it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TitleBed, BED, TITLE_MIX, applyTitleVolumes } from '../src/l01/titleBed.js';
import { SOUND } from '../src/l01/soundPlayer.js';
import { AMBIENCE } from '../src/l01/tunnelAmbience.js';
import { FOOTSTEP_CUES } from '../src/l01/footsteps.js';

// A fake Web Audio graph that records every gain's value and scheduled ramps.
function fakeCtx() {
  const gains = [];
  const param = (v) => { const p = { value: v, events: [] }; p.cancelScheduledValues = () => { p.events.length = 0; }; p.setValueAtTime = (x, t) => { p.events.push(['set', x, t]); p.value = x; }; p.linearRampToValueAtTime = (x, t) => p.events.push(['ramp', x, t]); return p; };
  const node = (extra = {}) => ({ connect(n) { (this.to ??= []).push(n); return n; }, disconnect() {}, ...extra });
  return {
    gains, currentTime: 5, sampleRate: 48000, state: 'running',
    createGain() { const g = node({ gain: param(1) }); gains.push(g); return g; },
    createBiquadFilter: () => node({ frequency: param(0), Q: param(1), gain: param(0) }),
    createBufferSource: () => node({ playbackRate: param(1), start() {}, stop() {} }),
    createStereoPanner: () => node({ pan: param(0) }),
  };
}
function fakeSound() {
  const ctx = fakeCtx(), buses = { music: ctx.createGain(), effects: ctx.createGain() };
  const buffers = new Map(), volumes = {};
  return { ctx, buffers, volumes, out: (b) => buses[b], load(cue, file) { buffers.set(`${cue}/${file}`, { duration: 30 }); return Promise.resolve(); }, setVolume(b, v) { volumes[b] = v; } };
}

test('the bed fades in over 1.5-2 s from silence (never a full-volume start)', async () => {
  const sound = fakeSound(), bed = new TitleBed({ sound, rand: () => 0.5 });
  assert.ok(BED.fadeIn >= 1.5 && BED.fadeIn <= 2, `fade-in ${BED.fadeIn} s`);
  assert.equal(await bed.start(), true);
  const g = bed.out.gain;
  assert.deepEqual(g.events[0], ['set', 0, 5], 'starts silent');
  assert.deepEqual(g.events.at(-1), ['ramp', 1, 5 + BED.fadeIn], 'ramps to full over the fade-in');
  for (const t of bed.timers) clearTimeout(t);
});

test('the bed\'s loudest layer, on its bus, is under the tunnel\'s room tone and walking footsteps on theirs', () => {
  const bed = Math.max(BED.room.gain, BED.drips.gain, BED.rumble.gain, BED.gust.gain) * SOUND.buses.music;
  const roomTone = AMBIENCE.roomTone.volume * SOUND.buses.ambience, steps = FOOTSTEP_CUES.walk.gain * SOUND.buses.effects;
  assert.ok(bed <= Math.min(roomTone, steps), `bed ${bed.toFixed(3)} vs room tone ${roomTone.toFixed(3)}, footsteps ${steps.toFixed(3)}`);
  assert.ok(BED.paper.gain * SOUND.buses.effects <= bed, 'the page-turn is never louder than the bed');
});

test('measured offline: the title\'s loudest 3 s sits at least the margin under the tunnel (room tone + footsteps)', () => {
  const m = JSON.parse(readFileSync(new URL('../docs/audio/t264-loudness.json', import.meta.url), 'utf8')).after;
  assert.ok(m.title.shortTermMaxLUFS <= m.tunnel.integratedLUFS - TITLE_MIX.margin, `title short-term max ${m.title.shortTermMaxLUFS} vs tunnel ${m.tunnel.integratedLUFS} LUFS`);
  assert.ok(m.title.momentaryMaxLUFS <= m.tunnel.momentaryMaxLUFS, 'no 400 ms moment louder than the tunnel\'s');
  assert.ok(m.title.truePeakDBTP <= m.tunnel.truePeakDBTP, 'true peak under the tunnel\'s');
});

test('the menu bed follows the Settings master and music volumes', () => {
  const sound = fakeSound();
  applyTitleVolumes(sound, { masterVolume: 1, musicVolume: 1 }, SOUND);
  assert.equal(sound.volumes.master, SOUND.master); assert.equal(sound.volumes.music, SOUND.buses.music);
  applyTitleVolumes(sound, { masterVolume: 0.5, musicVolume: 0.25, effectsVolume: 0 }, SOUND);
  assert.equal(sound.volumes.master, SOUND.master * 0.5); assert.equal(sound.volumes.music, SOUND.buses.music * 0.25); assert.equal(sound.volumes.effects, 0);
  applyTitleVolumes(sound, { musicVolume: 0 }, SOUND);
  assert.equal(sound.volumes.music, 0, 'music at 0 silences the bed');
  // ...and the menu really uses it (not its own copy of the rule).
  const menu = readFileSync(new URL('../src/menu.js', import.meta.url), 'utf8');
  assert.match(menu, /settings\.onChange\(\(st\) => applyTitleVolumes\(sound, st, SOUND\)\)/);
  // The bed plays on the music bus.
  const s2 = fakeSound(), bed = new TitleBed({ sound: s2 });
  return bed.start().then(() => { assert.ok(bed.out.to.includes(s2.out('music'))); bed.stop(0); });
});
