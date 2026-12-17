// #495 Lake Simcoe carries Level 2's kit: six-slot hotbar, spare batteries slotted under the torch, tent and fire kit icons
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ICONS, iconSvg } from '../src/ui/hotbarIcons.js';

test('#495 tent and fire kit have their own hotbar icons', () => {
  for (const id of ['tent', 'fireKit']) {
    assert.ok(ICONS[id], id);
    assert.notEqual(iconSvg(id), iconSvg('generic'), id);
  }
});

test('#495 Simcoe uses the Level 2 hands loadout', () => {
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(src, /LEVEL2_KIT = mapId === 'oromedonte' \|\| mapId === 'simcoe'/);
  assert.match(src, /cameraSlot: LEVEL2_KIT/);
  assert.match(src, /keep = \(loadout\.owned\.spareBatteries/);
  assert.match(src, /steady\.start\('drink'\)/);
});
