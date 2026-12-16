import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Dread, DREAD, buildDreadAudio, DAY_SOUND } from '../src/hunt/dread.js';
import { installLeaveGuard } from '../src/hunt/leaveGuard.js';

// #341 Oro-Medonte's first minute: on a daylight trip the dark and the torch add no dread, the afternoon only creeps
// up from time out and distance, the night chorus waits until 7:00 PM, and a running hunt asks before the page goes.

const ORO = { startMin: 14 * 60 + 30, endMin: 19 * 60 + 40, seconds: 1200 };   // 2:30 PM -> 7:40 PM in 20 real minutes
const minsAt = (t) => ORO.startMin + Math.min(1, t / ORO.seconds) * (ORO.endMin - ORO.startMin);

const make = ({ daylight = true, torch = false, at = { x: 0, z: 0 } } = {}) => {
  const d = new Dread({
    player: { position: at }, fear: { lampLight: () => 0 }, flashlight: { on: torch, battery: 1 },
    scene: {}, getHome: () => ({ x: 0, z: 0 }), half: 150,
    daylight: daylight ? { clock: () => minsAt(d.time), dusk: ORO.endMin } : null,
  });
  return d;
};
const run = (d, seconds) => { for (let i = 0; i < seconds * 10; i++) d.update(0.1); return d.value; };

test('daylight: torch off adds nothing before dusk (same dread as with it on)', () => {
  const off = run(make({ torch: false, at: { x: 0, z: -60 } }), 600);
  const on = run(make({ torch: true, at: { x: 0, z: -60 } }), 600);
  assert.ok(Math.abs(off - on) < 1e-9, `${off} vs ${on}`);
});

test('daylight: the first in-game hour around the car and trail stays near zero', () => {
  const secondsPerGameMin = ORO.seconds / (ORO.endMin - ORO.startMin);
  const v = run(make({ at: { x: 0, z: -40 } }), 60 * secondsPerGameMin);
  assert.ok(v < 8, `dread after an in-game hour ${v.toFixed(2)}`);
  assert.ok(v > 0, 'it still creeps up from time out');
});

test('daylight: before 6:30 PM signs and scares wait; afterwards they land', () => {
  const d = make();
  d.onClue(); d.onScare(40); d.update(0.1);
  assert.ok(d.value < 0.1, `afternoon value ${d.value}`);
  d.time = (DREAD.daylight.calmUntil - ORO.startMin) * ORO.seconds / (ORO.endMin - ORO.startMin) + 1;
  const before = d.value; d.onClue(); d.update(0.1);
  assert.ok(d.value - before >= DREAD.clueBump - 0.01, 'a sign after 6:30 PM counts');
});

test('daylight: after dusk the dark counts again; a night map is unchanged', () => {
  const late = make(); late.time = ORO.seconds + 10;
  const lateLit = make({ torch: true }); lateLit.time = ORO.seconds + 10;
  assert.ok(run(late, 60) - run(lateLit, 60) > DREAD.darkRate * 60 * 0.9);
  const night = run(make({ daylight: false }), 60), nightLit = run(make({ daylight: false, torch: true }), 60);
  assert.ok(night - nightLit > DREAD.darkRate * 60 * 0.9);
});

// A minimal WebAudio stand-in: enough to build the soundscape and read what it scheduled.
function fakeAudio() {
  const param = (v) => ({ value: v, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(x) { this.target = x; } });
  const node = (extra = {}) => ({ gain: param(1), frequency: param(0), Q: param(1), connect: (n) => n, disconnect() {}, start() {}, stop() {}, ...extra });
  const ctx = {
    sampleRate: 8000, currentTime: 0, destination: node(),
    createGain: () => node(), createBiquadFilter: () => node(), createOscillator: () => node(),
    createBufferSource: () => node(), createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n), length: n }),
  };
  return ctx;
}

test('daylight soundscape: no cricket chorus in the afternoon, undergrowth rustles at irregular gaps, crickets after 7:45 PM (#441: with the light)', () => {
  const ctx = fakeAudio();
  let seed = 3; const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const a = buildDreadAudio(ctx, ctx.destination, { daylight: true, random });
  a.setTime(15 * 60); a.set(0);
  assert.equal(a.crickets, 0);
  a.scheduleUntil(600);
  const calls = a.rustles, gaps = calls.slice(1).map((t, i) => t - calls[i]);
  assert.ok(calls.length >= 20, `${calls.length} rustles in 10 minutes`);
  assert.ok(Math.min(...gaps) >= DAY_SOUND.rustleGap[0] - 1e-6 && Math.max(...gaps) - Math.min(...gaps) > 4, `gaps ${gaps.map((g) => g.toFixed(1))}`);
  a.setTime(20 * 60); a.set(0); assert.ok(a.crickets > 0 && a.crickets < 0.5, `crickets at 8:00 ${a.crickets}`);
  a.setTime(20 * 60 + 20); a.set(0); assert.equal(a.crickets, 0.5);
  const night = buildDreadAudio(fakeAudio()); night.set(0);
  assert.equal(night.crickets, 0.5, 'a night map keeps its chorus');
});

test('leave guard: asks while the hunt runs, not before or after, and never for the game’s own reload', () => {
  let stage = 'briefing';
  const g = installLeaveGuard({ running: () => stage === 'search', target: {} });
  const ev = () => ({ prevented: false, preventDefault() { this.prevented = true; } });
  let e = ev(); g.onBeforeUnload(e); assert.equal(e.prevented, false);
  stage = 'search'; e = ev(); g.onBeforeUnload(e); assert.equal(e.prevented, true); assert.ok(e.returnValue);
  g.allow(); e = ev(); g.onBeforeUnload(e); assert.equal(e.prevented, false);
});

test('#419 the day bed has no made-up bird calls: nothing tonal is scheduled, and the wind sits low between gusts', () => {
  const ctx = fakeAudio(); let osc = 0; const mk = ctx.createOscillator; ctx.createOscillator = () => { osc++; return mk(); };
  let seed = 5; const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const a = buildDreadAudio(ctx, ctx.destination, { daylight: true, random });
  const built = osc; a.setTime(15 * 60); a.set(0); a.scheduleUntil(600);
  assert.equal(osc, built, `${osc - built} oscillators scheduled in 10 calm minutes`);
  assert.ok(DAY_SOUND.windBed <= 0.08 && DAY_SOUND.gustPeak[0] >= 2, 'a low bed, gusts well above it');
});
