// #283 The 60 Hz verdict: PASS, a named FAIL, or INCOMPLETE; the recorder's summary and its live verdict agree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verdict60, Hist, pct, GATE_60 } from '../src/profiling/verdict.js';
import { ProfilingRecorder, validateBundle } from '../src/profiling/recorder.js';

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

test('the recorder: summary.json, the live verdict and the manifest agree', () => {
  let t = 0;
  const rec = new ProfilingRecorder({ now: () => t, utc: () => new Date(0), requiredAreas: ['start', 'chase'], overhead: { diff_pct: 1.2 } });
  rec.start();
  for (let i = 0; i < 300; i++) { t += 16.7; rec.frame(16.7, 6, i < 200 ? 'start' : 'chase'); }
  t += 130; rec.frame(130, 90, 'chase');
  rec.setSegment('paused'); for (let i = 0; i < 50; i++) rec.frame(500, 1, 'start'); rec.setSegment('active');   // paused frames don't count
  const live = rec.verdict().verdict;
  const b = rec.exportBundle();
  assert.deepEqual(validateBundle(b.files), []);
  const s = JSON.parse(b.files['summary.json']), m = JSON.parse(b.files['manifest.json']);
  assert.equal(s.verdict, live);
  assert.equal(m.verdict, live);
  assert.match(live, /^INCOMPLETE: 0\.1 min of 15 min \(failing so far: 1 stall >100 ms \(chase 130 ms\)/);
  assert.equal(s.gate_60hz.areas.chase.frames, 101);
  assert.equal(m.profiling_overhead.measured.diff_pct, 1.2);
  assert.equal(m.profiling_overhead.this_run.frame_calls, 301);
  assert.equal(GATE_60.p95WorkMs, 13.33);
});
