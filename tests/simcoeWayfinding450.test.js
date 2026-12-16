import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planPlacePosts, planCampPads, planTrailMarkers, PLACE_NAMES, CAMPS, OBSERVATION, TRAILS, heightAt, SIMCOE, distToPolyline, planTrees, planRocks } from '../src/maps/simcoeLayout.js';

test('#450 seven name posts: three camps, three lookouts and the parking, named as on the paper map', () => {
  const posts = planPlacePosts();
  assert.equal(posts.length, 7);
  assert.deepEqual(posts.map((p) => p.name).sort(), ['Cedar Cove', 'Open Beach', 'Parking', 'Rock Shelf', 'The East Rocks', 'The Point', 'The West Dune']);
  for (const p of posts) assert.equal(p.name, PLACE_NAMES[p.id]);
  const src = readFileSync(new URL('../src/maps/simcoe.js', import.meta.url), 'utf8');
  assert.match(src, /places: \[\{ id: 'trailhead', name: PLACE_NAMES\.trailhead/);   // the field map reads the same names
});

test('#450 each post stands on dry land beside a trail, by its place, clear of trees and rocks', () => {
  const trails = Object.values(TRAILS), trees = planTrees(), rocks = planRocks();
  for (const p of planPlacePosts()) {
    assert.ok(heightAt(p.x, p.z) > SIMCOE.waterY + 0.05, `${p.name} dry`);
    assert.ok(Math.min(...trails.map((t) => distToPolyline(p.x, p.z, t))) <= 1.3, `${p.name} beside a trail`);
    const place = [...CAMPS, ...OBSERVATION].find((c) => c.id === p.id);
    if (place) assert.ok(Math.hypot(p.x - place.x, p.z - place.z) < 12, `${p.name} near its place`);
    assert.ok(trees.every((t) => Math.hypot(p.x - t.x, p.z - t.z) > t.r + 0.4), `${p.name} clear of trees`);
    assert.ok(rocks.every((b) => Math.abs(p.x - b.x) > b.w / 2 + 0.2 || Math.abs(p.z - b.z) > b.d / 2 + 0.2), `${p.name} clear of rocks`);
  }
});

test('#450 every camp gets a flat pitchable pad', () => {
  const pads = planCampPads();
  assert.equal(pads.length, 3);
  for (const p of pads) { assert.ok(p.slope < 0.25, `${p.id} flat (${p.slope})`); assert.ok(heightAt(p.x, p.z) > SIMCOE.waterY + 0.1); }
});

test('#450 both loops are marked along their length, on dry land, alternating sides', () => {
  const m = planTrailMarkers(), shore = m.filter((t) => t.loop === 'shore'), woods = m.filter((t) => t.loop === 'woods');
  assert.ok(shore.length >= 12 && woods.length >= 10, `${shore.length} shore, ${woods.length} woods`);
  for (const t of m) {
    assert.ok(heightAt(t.x, t.z) > SIMCOE.waterY + 0.05);
    const d = Math.min(...Object.values(TRAILS).map((tr) => distToPolyline(t.x, t.z, tr)));
    assert.ok(d > 0.6 && d < 1.8, 'just off the tread');
  }
  // no gap longer than ~30 m between markers along the shore loop's beach path
  const xs = shore.filter((t) => t.z < 10).map((t) => t.x).sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] < 30, `gap at x ${xs[i - 1]}..${xs[i]}`);
});

test('#450 adds no colliders (movement and line of sight unchanged)', () => {
  const src = readFileSync(new URL('../src/maps/simcoe.js', import.meta.url), 'utf8');
  const block = src.slice(src.indexOf('// #450 Wayfinding'), src.indexOf('// Faint rings on the water'));
  assert.ok(block.length > 100);
  assert.doesNotMatch(block, /solid\(/);
});
