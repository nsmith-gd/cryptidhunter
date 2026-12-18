// #471 The lookout deck look spots: four, named N/E/S/W in A-Z order, each its own heading, facing out from the deck.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DECK_SPOTS, DECK_AT, deckPose } from '../src/gyms/deckSpots.js';

test('#471 four deck spots, names in A-Z order, headings all different', () => {
  assert.deepEqual(DECK_SPOTS.map((d) => d.key), ['decknorth', 'deckeast', 'decksouth', 'deckwest']);
  const names = DECK_SPOTS.map((d) => d.name), sorted = [...names].sort((a, b) => a.localeCompare(b));
  assert.deepEqual(sorted, ['Lookout deck E', 'Lookout deck N', 'Lookout deck S', 'Lookout deck W']);
  assert.equal(new Set(DECK_SPOTS.map((d) => d.heading)).size, 4);
  assert.equal(DECK_AT, 19 * 60 + 16);
});

test('#471 each pose stands inside the deck and looks along its heading', () => {
  const deck = { x: 10, z: -240, y: 37, half: 2 };
  for (const d of DECK_SPOTS) {
    const p = deckPose(deck, d.heading);
    assert.ok(Math.abs(p.x - deck.x) <= deck.half && Math.abs(p.z - deck.z) <= deck.half, 'on the deck');
    const look = { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) };   // the gym's yaw: forward is (-sin, -cos)
    const want = { x: Math.sin(d.heading * Math.PI / 180), z: -Math.cos(d.heading * Math.PI / 180) };
    assert.ok(look.x * want.x + look.z * want.z > 0.999, `${d.name} faces its heading`);
    assert.ok((p.x - deck.x) * want.x + (p.z - deck.z) * want.z > 0, 'at the rail it looks out over');
  }
});
