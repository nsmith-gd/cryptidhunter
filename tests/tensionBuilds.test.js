// #268: slow builds that end in silence, once per run, only in the dark.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TensionBuilds, BUILDS, routeShare, behind } from '../src/l01/tensionBuilds.js';
import { W, H, PLACES, cellToWorld, distances } from '../src/l01/tunnelLayout.js';

// A grid with the real route from the junction west along row 10 and down to the pump room, plus the culvert and grate legs.
const grid = new Uint8Array(W * H);
const open = (x0, y0, x1, y1) => { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) grid[y * W + x] = 1; };
const { junction: J, pumpRoom: P, culvert: C, grate: G } = PLACES;
open(P.x, J.y, J.x, J.y); open(P.x, J.y, P.x, P.y); open(P.x, P.y, P.x, C.y); open(P.x, C.y, C.x, C.y);
open(J.x, J.y, G.x, J.y); open(G.x, J.y, G.x, G.y);

const fakes = () => {
  const logs = [], emits = [], silences = [];
  const tension = { boost: 0, silence: (why, secs) => { silences.push({ why, secs }); return true; } };
  const ambience = { dripGapScale: 1 };
  const presence = { emit: (mode, file, o) => { emits.push({ mode, file, ...o }); return {}; } };
  const sound = { play: () => ({}) };
  const b = new TensionBuilds({ tension, ambience, presence, sound, grid, log: (t, d) => logs.push({ t, ...d }) });
  return { b, logs, emits, silences, tension, ambience };
};
const walk = (F, secs, { dark = () => true, pool = () => false, at }) => { for (let i = 0; i < secs * 20; i++) F.b.update(0.05, { pos: at(i / 20), yaw: 0, torch: !dark(i / 20), inLight: pool(i / 20) }); };
const along = (x) => cellToWorld({ x: Math.round(x), y: J.y });   // west along row 10 from the junction

test('the route share runs 0..1 from start to end and is -1 off the route', () => {
  const fa = distances(grid, J), fb = distances(grid, P);
  assert.equal(routeShare(fa, fb, J), 0);
  assert.equal(routeShare(fa, fb, P), 1);
  assert.ok(routeShare(fa, fb, { x: J.x - 6, y: J.y }) > 0.1);
  assert.equal(routeShare(fa, fb, { x: J.x + 4, y: J.y }), -1);
  assert.deepEqual(behind(grid, fb, { x: J.x - 6, y: J.y }, 4), { x: J.x - 2, y: J.y });
  assert.deepEqual(behind(grid, fb, { x: J.x - 2, y: J.y }, 5), { x: J.x + 3, y: J.y }, 'past the junction, still behind you');
});

test('in the dark, the junction-to-pump build rises, closes in from behind, knocks once, then goes silent with no sting', () => {
  const F = fakes();
  walk(F, 50, { at: (t) => along(J.x - 5 - t * 0.35) });
  const stages = F.logs.filter((l) => l.t === 'tension-build').map((l) => `${l.build}:${l.stage}`);
  assert.deepEqual(stages, ['pump-passage:start', 'pump-passage:knock', 'pump-passage:peak', 'pump-passage:release']);
  assert.equal(F.emits.length, BUILDS.steps.length);
  // Each breath nearer than the last, all from behind you (east, toward the junction).
  const d = F.emits.map((e) => Math.hypot(e.at.x - e.pos.x, e.at.z - e.pos.z));
  for (let i = 1; i < d.length; i++) assert.ok(d[i] < d[i - 1]);
  assert.ok(F.emits.every((e) => e.at.x > e.pos.x - 0.01 && e.tag === 'pump-passage'));
  assert.deepEqual(F.silences, [{ why: 'build:pump-passage', secs: BUILDS.hush }]);
  assert.equal(F.tension.boost, 0);
  assert.equal(F.ambience.dripGapScale, 1);
  assert.equal(F.b.state['pump-passage'], 'done');
});

test('the bed thickens and the drips thin as it rises', () => {
  const F = fakes(), seen = [];
  for (let i = 0; i < 25 * 20; i++) { F.b.update(0.05, { pos: along(J.x - 6) }); if (i % 100 === 0) seen.push([F.tension.boost, F.ambience.dripGapScale]); }
  for (let i = 2; i < seen.length; i++) assert.ok(seen[i][0] > seen[i - 1][0] && seen[i][1] > seen[i - 1][1]);
});

test('it runs at most once per run', () => {
  const F = fakes();
  walk(F, 50, { at: () => along(J.x - 6) });
  walk(F, 50, { at: () => along(J.x - 6) });
  assert.equal(F.logs.filter((l) => l.stage === 'start').length, 1);
});

test('only in the dark: the torch keeps it from starting, and switching it on lets it fall back', () => {
  const F = fakes();
  walk(F, 10, { dark: () => false, at: () => along(J.x - 6) });
  assert.equal(F.logs.length, 0);
  walk(F, 20, { dark: (t) => t < 10, at: () => along(J.x - 6) });
  assert.deepEqual(F.logs.filter((l) => l.t === 'tension-build').map((l) => l.stage), ['start', 'fallback']);
  assert.equal(F.silences.length, 0, 'no hush when it falls back');
  assert.equal(F.b.state['pump-passage'], 'fell back');
  assert.equal(F.tension.boost, 0);
});

test('walking through a light pool holds it; staying in the light lets it fall back', () => {
  const F = fakes();
  walk(F, 50, { pool: (t) => t > 8 && t < 9.5, at: () => along(J.x - 6) });
  assert.deepEqual(F.logs.filter((l) => l.t === 'tension-build').map((l) => l.stage), ['start', 'knock', 'peak', 'release']);
  const G = fakes();
  walk(G, 20, { pool: (t) => t > 8, at: () => along(J.x - 6) });
  assert.deepEqual(G.logs.filter((l) => l.t === 'tension-build').map((l) => l.stage), ['start', 'fallback']);
});

test('the culvert detour and the east passage have their own builds', () => {
  for (const [id, pos] of [['culvert', cellToWorld({ x: P.x, y: P.y + 3 })], ['east-passage', cellToWorld({ x: J.x + 8, y: J.y })]]) {
    const F = fakes();
    walk(F, 3, { at: () => pos });
    assert.equal(F.logs[0]?.build, id);
  }
});
