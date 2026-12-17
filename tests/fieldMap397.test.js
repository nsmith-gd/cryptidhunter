// #397 The paper map draws Oro-Medonte's real layout (trail, both ridges, stream, lake, campsites, meadow, cliffs, car),
// never a 'you are here', and pencils in every sign you read: numbered where it lay, joined in order, the last circled.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// A canvas stand-in that records what is drawn on it.
function fakeDom() {
  const ctx = () => {
    const log = { text: [], arcs: [], lines: 0, images: 0 };
    return new Proxy({ log, measureText: (t) => ({ width: t.length * 5 }) }, {
      get: (t, k) => (k in t ? t[k] : k === 'fillText' ? (s, x, y) => log.text.push({ s, x, y }) : k === 'arc' ? (x, y, r) => log.arcs.push({ x, y, r })
        : k === 'lineTo' ? () => { log.lines++; } : k === 'drawImage' ? () => { log.images++; log.text = []; log.arcs = []; } : () => {}),
      set: (t, k, v) => { t[k] = v; return true; },
    });
  };
  const el = () => { const c = { style: {}, append() {}, getContext() { return (this._g ??= ctx()); } }; return c; };
  globalThis.document = { createElement: el, head: { append() {} }, body: { append() {} }, getElementById: () => null };
  globalThis.addEventListener ??= () => {};
}

test('the map is drawn from the level: trail, both ridges, the stream, the lake, both campsites, meadow, cliffs, car', async () => {
  const { ORO_RIDGES, ORO_CLIFFS, ORO_PLACES } = await import('../src/maps/oroMedonte.js');
  assert.ok(ORO_RIDGES.length >= 2 && ORO_RIDGES.some((r) => /NORTH/.test(r.name)) && ORO_RIDGES.some((r) => /MIDDLE/.test(r.name)));
  assert.ok(ORO_CLIFFS.length >= 3 && ORO_CLIFFS.every((c) => c.pts.length > 4));
  for (const id of ['car', 'lowerCamp', 'upperCamp', 'meadow', 'shore']) assert.ok(ORO_PLACES[id], id);
  const src = readFileSync(new URL('../src/maps/oroMedonte.js', import.meta.url), 'utf8');
  assert.match(src, /ridges: ORO_RIDGES/); assert.match(src, /cliffs: ORO_CLIFFS/); assert.match(src, /creek: STREAM/); assert.match(src, /lake: \{ \.\.\.lk, name: 'Bass Lake' \}/);

  fakeDom();
  const { FieldMap } = await import('../src/nav/fieldMap.js');
  const map = { bounds: 360, ridges: ORO_RIDGES, cliffs: ORO_CLIFFS, creek: [{ x: 200, z: -340 }, { x: 192, z: -44 }], lake: { x: 240, z: -20, r: 60, name: 'Bass Lake' },
    trails: [[{ x: -20, z: 300 }, { x: -120, z: 140 }]], daylight: true,
    places: [{ id: 'car', name: 'Car', x: -20, z: 300 }, { id: 'lowerCamp', name: 'Lower campsite', x: -120, z: 140 }, { id: 'upperCamp', name: 'Upper campsite', x: 80, z: -210 }, { id: 'meadow', name: 'Meadow', x: -20, z: -170 }] };
  const fm = new FieldMap({ map, player: { yaw: 0 }, input: {}, home: 'car', title: 'ORO-MEDONTE WOODS' });
  const printed = fm.base.getContext().log.text.map((t) => t.s);
  for (const w of ['NORTH RIDGE', 'MIDDLE RIDGE', 'CLIFFS', 'Bass Lake', 'Lower campsite', 'Upper campsite', 'Meadow', 'TRAILHEAD PARKING', 'Hollow Creek'].slice(0, 8)) assert.ok(printed.includes(w), `${w} not on the map: ${printed.join(', ')}`);
  assert.ok(!printed.some((t) => /you are here/i.test(t)), 'never a you-are-here');
});

test('every sign you read is pencilled on: numbered in order, joined, the last one circled; no player dot', async () => {
  fakeDom();
  const { FieldMap } = await import('../src/nav/fieldMap.js');
  const player = { yaw: 0, position: { x: 999, z: 999 } };
  const fm = new FieldMap({ map: { bounds: 360, places: [] }, player, input: {}, title: 'T' });
  const g = fm.paper.getContext();
  fm.pencil({ x: 10, z: 20 }); fm.pencil({ x: 10.5, z: 20.4 });   // the same spot read twice: one mark
  fm.pencil({ x: 40, z: -30 }); fm.pencil({ x: -60, z: 80 });
  assert.deepEqual(fm.marks.map((m) => m.n), [1, 2, 3]);
  assert.deepEqual(g.log.text.map((t) => t.s), ['1', '2', '3']);
  const [lx, ly] = fm.project(-60, 80);
  assert.ok(g.log.arcs.length >= 1 && g.log.arcs.every((a) => Math.hypot(a.x - lx, a.y - ly) < 2), 'the circle is round the last sign');
  assert.ok(g.log.lines >= 2, 'joined in order');
  const [px, py] = fm.project(player.position.x, player.position.z);
  assert.ok(!g.log.arcs.some((a) => Math.hypot(a.x - px, a.y - py) < 4));
});

test('the game pencils each read sign and gives the trip-start hint', () => {
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(src, /ev === 'record' && entry\.position && !ORDINARY_SIGN\.has\(entry\.type\)\) fieldMap\.pencil/);   // #410 not deer
  assert.match(src, /M: map and compass\. The car is marked; you are not\./);
});
