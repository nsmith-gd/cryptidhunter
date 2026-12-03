// #283 The 60 Hz verdict: PASS, a named FAIL, or INCOMPLETE; the recorder's summary and its live verdict agree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verdict60, Hist, pct, GATE_60, LiveVerdict } from '../src/profiler/verdict.js';
import { FrameRecorder } from '../src/profiler/frameRecorder.js';
import { buildBundle } from '../src/profiler/summary.js';
import { REQUIRED_AREAS } from '../src/profiler/tunnel.js';

const REQ = ['start', 'mural', 'pump room', 'grate', 'exit'];
const MIN = 60000;
/** n frames at 16.67 ms with the given work, in an area. */
const run = (area, n, work = 8, ms = 1000 / 60) => Array.from({ length: n }, () => ({ ms, work, area }));
/** A clean 16-minute run through every required area. */
const clean = () => REQ.flatMap((a) => run(a, Math.ceil(16 * 3600 / REQ.length)));

test('histogram percentiles match nearest rank to 0.01 ms', () => {
  const v = Array.from({ length: 1000 }, (_, i) => (i % 97) * 0.37 + (i === 500 ? 400 : 0));
  const h = new Hist(); v.forEach((x) => h.add(x));
  for (const p of [50, 95, 99, 100]) assert.ok(Math.abs(h.pct(p) - pct(v, p)) <= 0.01 + 1e-9, `p${p} ${h.pct(p)} vs ${pct(v, p)}`);
  assert.equal(h.countOver(25), v.filter((x) => x > 25).length);
});

test('a clean full run passes', () => {
  const v = verdict60({ frames: clean(), durationMs: 16 * MIN, required: REQ });
  assert.equal(v.verdict, 'PASS');
  assert.equal(v.status, 'PASS');
});

test('stalls and a hot area are named with where they happened', () => {
  const f = clean();
  f.push({ ms: 140, work: 120, area: 'chase' }, { ms: 112, work: 100, area: 'pump room' });
  for (let i = 0; i < 2000; i++) f.push({ ms: 1000 / 60, work: 14.1, area: 'mural' });
  for (let i = 0; i < 6000; i++) f[i].work = 14.1;                   // the start area's work runs hot too...
  const v = verdict60({ frames: f, durationMs: 17 * MIN, required: REQ });
  assert.equal(v.status, 'FAIL');
  assert.match(v.verdict, /^FAIL: 2 stalls >100 ms \(chase 140 ms, pump room 112 ms\); p95 14\.1 ms in (start|mural)/);
});

test('p99 interval and missed intervals each fail by name', () => {
  const f = clean(); const n = f.length;
  for (let i = 0; i < n * 0.02; i++) f[i * 50].ms = 34;             // 2% of intervals miss a refresh
  const v = verdict60({ frames: f, durationMs: 16 * MIN, required: REQ });
  assert.match(v.verdict, /p99 interval 34 ms/);
  assert.match(v.verdict, /2% missed intervals/);
});

test('a crash or a lost GPU context is a fail', () => {
  assert.match(verdict60({ frames: clean(), durationMs: 16 * MIN, required: REQ, crashed: 1 }).verdict, /^FAIL: crashed/);
  assert.match(verdict60({ frames: clean(), durationMs: 16 * MIN, required: REQ, contextLost: 1 }).verdict, /GPU context lost/);
});

test('short runs and runs that miss an area are INCOMPLETE, never PASS', () => {
  const short = verdict60({ frames: run('start', 600), durationMs: 10000, required: REQ });
  assert.equal(short.status, 'INCOMPLETE');
  assert.match(short.verdict, /^INCOMPLETE: 0\.2 min of 15 min; not reached: mural, pump room, grate, exit$/);
  const noExit = verdict60({ frames: clean().filter((x) => x.area !== 'exit'), durationMs: 16 * MIN, required: REQ });
  assert.equal(noExit.verdict, 'INCOMPLETE: not reached: exit');
  const shortAndFailing = verdict60({ frames: [...run('start', 600), { ms: 150, area: 'chase' }], durationMs: 10000, required: ['start'] });
  assert.match(shortAndFailing.verdict, /^INCOMPLETE: 0\.2 min of 15 min \(failing so far: 1 stall >100 ms \(chase 150 ms\)\)$/);
  assert.equal(verdict60({ frames: [] }).status, 'INCOMPLETE');
});

test('the tunnel recorder: the live verdict, summary.json and manifest.json agree; paused frames and lost ring frames', () => {
  Object.assign(globalThis, { screen: globalThis.screen ?? {}, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 });
  let t = 0;
  const segs = ['loading', ...REQUIRED_AREAS, 'chase', 'paused_hidden'];
  const rec = new FrameRecorder({ maxFrames: 500, now: () => t, segments: segs, playSegments: [...REQUIRED_AREAS, 'chase'] });
  rec.verdict60 = new LiveVerdict(rec, { required: REQUIRED_AREAS });
  rec.start();
  const frame = (seg, iv, upd = 3, rnd = 3) => { rec.setSegment(seg); t += iv; rec.frameStart(t); rec.addUpdate(upd); rec.addRender(rnd); rec.frameEnd(); };
  frame('descent_stair', 16.7);
  for (let i = 0; i < 300; i++) frame('descent_stair', 16.7);
  rec.verdict60.update();                                             // as the tunnel does about once a second
  for (let i = 0; i < 300; i++) frame('mural', 16.7, 6, 9);          // 15 ms of work: over budget in the mural
  frame('chase', 130, 60, 40);
  for (let i = 0; i < 50; i++) frame('paused_hidden', 500);           // the pause menu: not judged
  rec.event('crash', {}, 'session');
  const live = rec.verdict60.result();
  assert.equal(live.stats.frames, 601, 'every in-play frame, including the 300 that left the 500-frame ring');
  assert.match(live.verdict, /^INCOMPLETE: 0\.2 min of 15 min; not reached: pump_room_reveal, grate, exit \(failing so far: crashed; 1 stall >100 ms \(chase 130 ms\); p95 15 ms in mural/);
  const { summary, files } = buildBundle(rec, { baseName: 'x' });
  const manifest = JSON.parse(files.find((f) => f.name === 'manifest.json').text);
  assert.equal(summary.verdict, live.verdict);
  assert.equal(manifest.verdict, live.verdict);
  assert.ok(manifest.profiling_overhead, 'the manifest carries the measured cost of profiling');
  assert.equal(summary.gate_60hz.areas.mural.frames, 300);
  assert.equal(GATE_60.p95WorkMs, 13.33);
});
