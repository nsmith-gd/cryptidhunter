// #458 The hotbar: six numbered corner-bracket slots at the bottom (camera 1, flashlight 2, the four quick slots 3-6),
// an icon in each, a count where it stacks, bright thick brackets on whatever is in your hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ICONS, iconSvg } from '../src/ui/hotbarIcons.js';

function fakeDom() {
  const el = () => ({ style: {}, classList: { add() {} }, append() {}, innerHTML: '', textContent: '' });
  globalThis.document = { createElement: el, head: { append() {} }, body: { append() {} }, querySelector: () => null, getElementById: () => null };
  globalThis.addEventListener = () => {};
}

test('every icon is a 12 × 12 pixel grid', () => {
  for (const [id, rows] of Object.entries(ICONS)) { assert.equal(rows.length, 12, id); for (const r of rows) assert.equal(r.length, 12, `${id}: ${r}`); }
  assert.match(iconSvg('camera'), /crispEdges/);
  assert.equal(iconSvg('camera'), iconSvg('camera'), 'cached');
});

test('six slots: camera, flashlight, bait, trail camera, audio lure, spare battery; the held ones lit', async () => {
  fakeDom();
  const { Loadout } = await import('../src/gear/loadout.js');
  const gear = { bait: { carried: 3 }, trailCams: { carried: 2 }, audioLures: { carried: 1 }, flashlight: { spares: 1 }, nightVision: { on: false } };
  const lo = new Loadout({ owned: { bait: 3, trailCamera: 2, audioLure: 1, spareBatteries: 1 }, slots: ['bait', 'trailCamera', 'audioLure', 'spareBatteries'], gear, input: { locked: true }, cameraSlot: true });
  lo.toolCount = { camera: () => 24, flashlight: () => '100%' };
  lo.renderHotbar();
  const html = lo.el.innerHTML, cells = html.split('class="hb').slice(1);
  assert.equal(cells.length, 6);
  assert.deepEqual(cells.map((c) => /data-id="([^"]*)"/.exec(c)[1]), ['camera', 'flashlight', 'bait', 'trailCamera', 'audioLure', 'spareBatteries']);
  assert.deepEqual(cells.map((c) => /data-n="(\d)"/.exec(c)[1]), ['1', '2', '3', '4', '5', '6']);
  assert.ok(cells.every((c) => (c.match(/<i class="[abcd]"><\/i>/g) ?? []).length === 4), 'four corner brackets each');
  assert.ok(!cells[0].startsWith(' on') && !cells[1].startsWith(' on'), '#456 the trip starts with both hands empty');
  assert.match(cells[0], /class="ct">24</); assert.match(cells[2], /class="ct">3</);
  lo.hands.toggle('camera'); lo.renderHotbar();
  assert.ok(lo.el.innerHTML.split('class="hb').slice(1)[0].startsWith(' on'), '1 takes the camera out: its brackets light');
  lo.hands.toggle('camera'); lo.renderHotbar();
  assert.ok(!lo.el.innerHTML.split('class="hb').slice(1)[0].startsWith(' on'), 'camera put away: its brackets dim');
});
