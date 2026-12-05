import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGrid, PLACES } from '../src/l01/tunnelLayout.js';
import { trailRoute, trailMarks, isJunction, TRAIL } from '../src/l01/exitTrail.js';

const g = buildGrid();
const key = (c) => `${c.x},${c.y}`;

test('the trail runs from the collapse to the ladder through the pump room, dry except the flooded stretches', () => {
  const r = trailRoute(g);
  assert.ok(r && r.length > 50);
  assert.deepEqual(r[0], TRAIL.from);
  assert.deepEqual(r.at(-1), TRAIL.to);
  assert.ok(r.some((c) => c.x === PLACES.pumpRoom.x && c.y === PLACES.pumpRoom.y), 'passes the pump room');
  // #319 the only water on it: the flooded stretch before the pump room and the back way out of the alcove (no dry way round either).
  const flooded = new Set([...[14, 15, 16, 17, 18, 19].map((y) => `14,${y}`), '34,21', '34,22']);
  for (const c of r) assert.ok(g[c.y * 64 + c.x] === 1 || flooded.has(key(c)), `cell ${key(c)} is dry tunnel or the flooded stretch`);
  for (let i = 1; i < r.length; i++) assert.equal(Math.abs(r[i].x - r[i - 1].x) + Math.abs(r[i].y - r[i - 1].y), 1, 'one step at a time');
});

test('every chevron points to the next trail cell; nothing is painted off the route', () => {
  const r = trailRoute(g), on = new Set(r.map(key)), m = trailMarks(g);
  const next = new Map(r.slice(0, -1).map((c, i) => [key(c), r[i + 1]]));
  for (const x of m) {
    assert.ok(on.has(key(x.cell)), `mark at ${key(x.cell)} is on the route`);
    const n = next.get(key(x.cell));
    assert.deepEqual({ x: x.cell.x + x.dx, y: x.cell.y + x.dy }, n, `mark at ${key(x.cell)} points to the next cell`);
  }
});

test('following only the arrows from the collapse reaches the ladder without a wrong turn', () => {
  const m = trailMarks(g).filter((x) => x.kind === 'chevron'), at = new Map(m.map((x) => [key(x.cell), x]));
  let c = { ...TRAIL.from }, steps = 0;
  while (key(c) !== key(TRAIL.to) && steps < 500) { const x = at.get(key(c)); assert.ok(x, `an arrow at ${key(c)}`); c = { x: c.x + x.dx, y: c.y + x.dy }; steps++; }
  assert.equal(key(c), key(TRAIL.to));
});

test('every junction on the route (outside the rooms) has an EXIT stencil pointing the way out', () => {
  const r = trailRoute(g), st = trailMarks(g).filter((x) => x.kind === 'stencil'), at = new Map(st.map((x) => [key(x.cell), x]));
  for (const key0 of ['32,10', '14,10', '40,20', '40,32', '52,32']) {
    const s = at.get(key0); assert.ok(s, `stencil at junction ${key0}`);
    const i = r.findIndex((c) => key(c) === key0); assert.deepEqual({ x: r[i].x + s.dx, y: r[i].y + s.dy }, r[i + 1]);
  }
  assert.ok(isJunction(g, { x: 40, y: 20 }));
});
