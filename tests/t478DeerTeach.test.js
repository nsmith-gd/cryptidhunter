// #478 The trailhead deer track: the same fresh, even-paired deer track crosses the hiking trail 10-20 m from the car on
// every trip; reading it teaches deer vs Gouger, and the first deer read leaves a one-time tip in the journal.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { layTeachingDeerTrack, TEACH } from '../src/clues/deerTracks.js';
import { DEER_READ, DEER_TIP } from '../src/wildlife/woodsLife.js';
import { Journal } from '../src/journal/journal.js';
import { buildDeerTrack } from '../src/clues/clueTypes.js';
import { TrailReader } from '../src/clues/trailReader.js';
const any = new Proxy(function () {}, { get: (t, k) => (k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, set: () => true });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => any, style: {}, addEventListener() {} }) };
const { ORO_LEAD_TRAIL, ORO_TRAILS } = await import('../src/maps/oroMedonte.js');
const { distToPolyline } = await import('../src/maps/forest.js');

const fakeClues = () => { const list = []; let id = 1; return { list, spawn: (type, o) => { const c = { id: id++, type, ...o, x: o.position.x, z: o.position.z, age: 5, lifetime: 100 }; list.push(c); return c; } }; };

test('#478 a fixed track of 6-8 even deer pairs crosses the trail 10-20 m from the car, the same every trip', () => {
  const a = fakeClues(), b = fakeClues();
  layTeachingDeerTrack(a, ORO_LEAD_TRAIL); layTeachingDeerTrack(b, ORO_LEAD_TRAIL);
  assert.ok(a.list.length >= 6 && a.list.length <= 8);
  assert.deepEqual(a.list.map((c) => [c.x, c.z]), b.list.map((c) => [c.x, c.z]), 'no seed: the same spot every trip');
  const car = ORO_LEAD_TRAIL[0];
  for (const c of a.list) {
    assert.equal(c.type, 'deerTrack'); assert.ok(c.data.pair && c.data.fresh && c.data.teach);
    const d = Math.hypot(c.x - car.x, c.z - car.z); assert.ok(d >= 9 && d <= 21, `${d.toFixed(1)} m from the car`);
    assert.ok(c.lifetime > 1e6 && c.age === 0, 'fresh, and it stays');
  }
  // it crosses: prints on both sides of the trail's centre line, the middle ones on the tread
  const side = (c) => { const p = ORO_LEAD_TRAIL; let best = null, bd = Infinity; for (let i = 1; i < p.length; i++) { const q = p[i - 1], r = p[i], ex = r.x - q.x, ez = r.z - q.z, t = Math.max(0, Math.min(1, ((c.x - q.x) * ex + (c.z - q.z) * ez) / (ex * ex + ez * ez))), d = Math.hypot(c.x - q.x - ex * t, c.z - q.z - ez * t); if (d < bd) { bd = d; best = Math.sign(ex * (c.z - q.z) - ez * (c.x - q.x)); } } return best; };
  assert.ok(new Set(a.list.map(side)).size === 2, 'prints both sides of the centre line');
  assert.ok(a.list.filter((c) => distToPolyline(c.x, c.z, ORO_TRAILS[0]) < 1.2).length >= 2, 'on the tread');
  assert.ok(TEACH.stride > 0.8 && TEACH.stride < 1.1);
});

test('#478 the fresh track stands out: dark, opaque, a damp dent; four even hooves per pair', () => {
  const g = buildDeerTrack({ pair: true, fresh: true, scale: 1.6 }), plain = buildDeerTrack({ pair: true });
  const hooves = g.children.filter((m) => m.name !== 'deer-dent');
  assert.equal(hooves.length, 4);
  assert.ok(g.getObjectByName('deer-dent'));
  assert.ok(hooves[0].material.opacity > plain.children[0].material.opacity);
  const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  assert.ok(lum(hooves[0].material.color) < lum(plain.children[0].material.color), 'darker than an old deer print');
  const xs = hooves.map((m) => Math.abs(m.position.x)).sort(); assert.ok(Math.abs(xs[0] - xs[1]) < 1e-9 && Math.abs(xs[2] - xs[3]) < 1e-9, 'even');
});

test('#478 reading it teaches the difference; never "not your quarry"', () => {
  assert.equal(DEER_READ, "Deer: two even hoof halves, the same size on both sides. A Gouger's pair is lopsided, with the short side uphill.");
  assert.ok(!/not your quarry/i.test(DEER_READ) && !/not your quarry/i.test(DEER_TIP));
  const tr = Object.create(TrailReader.prototype);
  assert.equal(tr.hintFor({ type: 'deerTrack' }), DEER_READ);
});

test('#478 the first deer read leaves a one-time tip in the journal', () => {
  const j = new Journal(), seen = [];
  j.on((ev, x) => seen.push(ev));
  j.record({ id: 1, type: 'deerTrack', age: 1, data: { pair: true } });
  assert.equal(j.tips.length, 1); assert.equal(j.tips[0].text, DEER_TIP); assert.ok(seen.includes('tip'));
  j.record({ id: 2, type: 'deerTrack', age: 1, data: { pair: true } });
  assert.equal(j.tips.length, 1, 'only once');
  const k = new Journal(); k.record({ id: 3, type: 'hair', age: 1, data: {} }); assert.equal(k.tips.length, 0, 'not for the Gouger\'s sign');
});
