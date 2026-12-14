import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { buildDreadAudio, DAY_SOUND } from '../src/hunt/dread.js';
import { woodsSoundInto } from '../src/wildlife/woodsLife.js';
import { ORO_CLIPS, audioRoot, clipUrl } from '../src/wildlife/woodsClips.js';
import { oroWaterNear } from '../src/maps/oroMedonte.js';

// #414 The woods sound recorded, not made up: CC0 clips for the critters, distant birds and canopy gusts, a creek near water.

function fakeAudio() {
  const param = (v) => ({ value: v, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(x) { this.target = x; } });
  const log = { clips: [], osc: 0 };
  const node = (extra = {}) => ({ gain: param(1), frequency: param(0), Q: param(1), pan: param(0), playbackRate: param(1), connect: (n) => n, disconnect() {}, start() {}, stop() {}, ...extra });
  const ctx = {
    sampleRate: 8000, currentTime: 0, destination: node(), log,
    createGain: () => node(), createBiquadFilter: () => node(), createStereoPanner: () => node(),
    createOscillator: () => { log.osc++; return node(); },
    createBufferSource: () => { const n = node(); Object.defineProperty(n, 'buffer', { set(b) { if (b?.name) log.clips.push(b.name); }, get() { return null; } }); return n; },
    createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n), length: n }),
  };
  return ctx;
}
const fakeBank = (loaded = true) => {
  const buf = (name) => ({ name, duration: 3 });
  return { get: (n) => (loaded ? buf(n) : null), pick: (g, r = Math.random) => (loaded ? buf(ORO_CLIPS[g][Math.floor(r() * ORO_CLIPS[g].length)]) : null), loaded: 0 };
};
const seeded = (s = 5) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

test('#414 every clip is in public/audio/oro and listed with its licence in the credits', () => {
  const credits = readFileSync(new URL('../CREDITS.md', import.meta.url), 'utf8');
  for (const name of new Set(Object.values(ORO_CLIPS).flat())) {
    assert.ok(existsSync(new URL(`../public/audio/oro/${name}.ogg`, import.meta.url)), name);
    const line = credits.split('\n').find((l) => l.includes(`${name}.ogg`));
    assert.ok(line && /CC0/.test(line) && /freesound\.org\/people\//.test(line), `credits line for ${name}`);
  }
});

test('#414 the clips load from the site root and from the gyms/ pages', () => {
  assert.equal(audioRoot('./', '/cryptidhunter/gyms/oro-medonte.html'), '../');
  assert.equal(audioRoot('./', '/cryptidhunter/index.html'), './');
  assert.equal(audioRoot('/', '/gyms/oro-medonte.html'), '/');
  assert.equal(clipUrl('creek-loop', '../'), '../audio/oro/creek-loop.ogg');
});

test('#414 a calm day: distant birds now and then, recorded gusts with quiet stretches, no tones; birds gone by dark', () => {
  const ctx = fakeAudio(), a = buildDreadAudio(ctx, ctx.destination, { daylight: true, random: seeded(), bank: fakeBank() });
  const built = ctx.log.osc; a.setTime(15 * 60); a.set(0); a.scheduleUntil(600);
  assert.equal(ctx.log.osc, built, 'nothing tonal');
  assert.ok(a.birds.length >= 20 && a.birds.length <= 90, `${a.birds.length} bird calls in 10 min`);
  const gg = a.gusts.slice(1).map((t, i) => t - a.gusts[i]);
  assert.ok(a.gusts.length >= 8 && Math.min(...gg) >= 3 + DAY_SOUND.gustGap[0] - 1e-6, `gusts ${a.gusts.length}, shortest gap ${Math.min(...gg)}`);
  assert.ok(ctx.log.clips.some((c) => c.startsWith('gust-')) && ctx.log.clips.includes('creek-loop'));
  const n = a.birds.length; a.setTime(19 * 60 + 35); a.scheduleUntil(900);
  assert.equal(a.birds.length, n, 'no songbirds after dusk');
});

test('#414 the creek comes up near water and is silent away from it', () => {
  const ctx = fakeAudio(), a = buildDreadAudio(ctx, ctx.destination, { daylight: true, bank: fakeBank() });
  a.setWater(Infinity); assert.equal(a.creek, 0);
  a.setWater(DAY_SOUND.creekFar + 5); assert.equal(a.creek, 0);
  a.setWater(2); assert.ok(a.creek > 0.15 && a.creek <= DAY_SOUND.creek);
  a.setWater(2, { lake: true }); assert.ok(a.creek < DAY_SOUND.creek * 0.5, 'the lake shore is quieter');
  const near = oroWaterNear(192, -44), far = oroWaterNear(0, 0);
  assert.ok(near.creek < 5 && far.creek === Infinity && far.lake > 100, JSON.stringify({ near, far }));
});

test('#414 critters: a bird flushes with wings and leaves, a squirrel skitters and chatters; synth only until the clips load', () => {
  const player = { position: { x: 0, z: 0 }, yaw: 0 }, at = { x: 3, z: -6 };
  let ctx = fakeAudio(); const r = seeded(9), got = new Set();
  for (let i = 0; i < 12; i++) for (const k of ['flush', 'bolt', 'bound', 'burst']) woodsSoundInto(ctx, ctx.destination, k, at, player, { random: r, bank: fakeBank(), t0: 0 }).forEach((g) => got.add(`${k}:${g}`));
  for (const want of ['flush:wings', 'flush:rustle', 'flush:alarm', 'bolt:skitter', 'bolt:squirrel', 'bound:skitter', 'burst:wings']) assert.ok(got.has(want), want);
  assert.equal(ctx.log.osc, 0, 'no made-up calls');
  ctx = fakeAudio();
  assert.deepEqual(woodsSoundInto(ctx, ctx.destination, 'bolt', at, player, { bank: fakeBank(false), t0: 0 }), [], 'falls back to the synth rustle');
  assert.equal(ctx.log.osc, 0);
});
