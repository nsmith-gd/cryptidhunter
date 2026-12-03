// #223: settings saved from the title go into the one save file and never create a career.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Settings, DEFAULT_SETTINGS } from '../src/settings/settings.js';
import { SaveService, localStorageBackend, SAVE_KEY } from '../src/save/saveService.js';
import { savedCareer } from '../src/save/careerSummary.js';
import { menuHtml } from '../src/menu.js';

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test('settings stick across a reload and never make a career', () => {
  const store = mem();
  const s = new Settings(new SaveService(localStorageBackend(SAVE_KEY, store)));
  s.set({ brightness: 1.3, lookSensitivity: 2.1, fov: 88 });
  const again = new Settings(new SaveService(localStorageBackend(SAVE_KEY, store)));
  assert.equal(again.get('brightness'), 1.3); assert.equal(again.get('lookSensitivity'), 2.1); assert.equal(again.get('fov'), 88);
  assert.equal(savedCareer(store), null, 'Continue stays greyed out');
  again.replace({ ...DEFAULT_SETTINGS });
  assert.equal(new Settings(new SaveService(localStorageBackend(SAVE_KEY, store))).get('fov'), 70);
});

test('the title has SETTINGS', () => { assert.match(menuHtml({}), /id="open-settings"[^>]*>SETTINGS</); });
