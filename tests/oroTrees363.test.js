// #363 The Oro-Medonte tree set: the zone mixes and the species pick.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TREE_ZONES, pickSpecies, SPECIES, GROWN, TREE_H, SNAG_SHARE } from '../src/art/oroTreeKit.js';

const share = (zone, sp) => { let n = 0; for (let i = 0; i < 1000; i++) if (pickSpecies(zone, (i + 0.5) / 1000) === sp) n++; return n / 1000; };

test('every zone picks only known species, and every species grows somewhere', () => {
  const seen = new Set();
  for (const zone of Object.keys(TREE_ZONES)) for (let i = 0; i < 200; i++) { const sp = pickSpecies(zone, i / 200); assert.ok(SPECIES.includes(sp), sp); seen.add(sp); }
  assert.deepEqual([...seen].sort(), [...SPECIES].sort());
});

test('the zones read as the task asks: hardwood hills, pine and hemlock ridges, cedar and aspen wet, birch edges', () => {
  assert.ok(share('hills', 'maple') + share('hills', 'oak') + share('hills', 'beech') > 0.75);
  assert.ok(share('ridge', 'whitePine') + share('ridge', 'hemlock') > 0.7);
  assert.ok(share('wet', 'cedar') + share('wet', 'aspen') > 0.6);
  assert.ok(share('edge', 'birch') > 0.35);
});

test('a few dead snags stay; every species has 3 variants and a sapling with a nominal height', () => {
  assert.ok(SNAG_SHARE > 0 && SNAG_SHARE < 0.1);
  for (const sp of SPECIES) {
    for (let v = 0; v < 3; v++) assert.ok(TREE_H[`${sp}:${v}`] > 0, `${sp}:${v}`);
    assert.ok(TREE_H[`sapling:${sp}`] > 0 && TREE_H[`sapling:${sp}`] < 5);
    assert.ok(GROWN[sp][0] < GROWN[sp][1]);
  }
  assert.ok(GROWN.whitePine[1] > GROWN.maple[1], 'white pine stands above the hardwoods');
});
