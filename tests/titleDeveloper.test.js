// #221 the title shows four entries; the quick test and the gyms move to the Developer page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { menuHtml, developerHtml, MENU_ITEMS } from '../src/menu.js';

test('the title has just Continue, New career, Settings and Quit, in that order', () => {
  const h = menuHtml({});
  const order = ['continue-career', 'new-career', 'open-settings', 'quit-game'].map((id) => h.indexOf(`id="${id}"`));
  assert.ok(order.every((i) => i >= 0), 'all four entries');
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'stacked in order');
  assert.match(h, /CRYPTID HUNTER/);
  assert.doesNotMatch(h, /Something lives under the park|class="tag"/, 'just the title, no tagline');
});

test('the title has no quick test or gym list, only a quiet Developer link', () => {
  const h = menuHtml({});
  assert.doesNotMatch(h, /quick test|TEST AREAS|class="gym"/);
  for (const g of MENU_ITEMS.gyms) assert.ok(!h.includes(`id="${g.id}"`), g.id);
  assert.match(h, /<a id="developer-link" href="developer\.html">Developer<\/a>/);
});

test('the desktop playtest build leaves the Developer link off the title', () => {
  assert.doesNotMatch(menuHtml({ developer: false }), /developer-link/);
});

test('the Developer page lists the quick test and every gym with its description, and links back to the title', () => {
  const h = developerHtml();
  assert.match(h, /id="play-level1" href="tunnel\.html\?play"/);
  for (const g of MENU_ITEMS.gyms) { assert.ok(h.includes(`id="${g.id}" href="${g.href}"`), g.id); assert.ok(h.includes(g.sub), g.sub); }
  assert.match(h, /<a id="dev-back" href="\.\/">◀ Title<\/a>/);
});
