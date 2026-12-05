// #308 The hub screens' text must read at arm's length: every text colour against the solid panel it sits on is at
// least 4.5:1 (WCAG AA), and the three screens colour text only with the shared surfaces' inks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hubTextPairs, contrast, SURFACES, HUB_TYPE_CSS } from '../src/ui/hubType.js';
import { CAMP_CSS } from '../src/l01/basecamp.js';
import { DESK_CSS } from '../src/l01/debrief.js';
import { CASE_BOARD_CSS } from '../src/hunt/mapSelect.js';

test('contrast: known WCAG values', () => {
  assert.equal(contrast('#000000', '#ffffff').toFixed(1), '21.0');
  assert.equal(contrast('#777777', '#777777'), 1);
});

test('every hub text/panel pair is 4.5:1 or better', () => {
  const pairs = hubTextPairs();
  assert.ok(pairs.length >= 20);
  const low = pairs.filter((p) => p.ratio < 4.5);
  for (const p of pairs) console.log(`${p.surface.padEnd(12)} ${p.role.padEnd(6)} ${p.ink} on ${p.panel}  ${p.ratio.toFixed(2)}:1`);
  assert.deepEqual(low.map((p) => `${p.surface}.${p.role} ${p.ink} on ${p.panel} = ${p.ratio.toFixed(2)}`), []);
});

test('the three screens colour text only with surface inks', () => {
  const inks = new Set(Object.values(SURFACES).flatMap((s) => Object.values(s.ink)).map((c) => c.toLowerCase()));
  for (const [name, css] of [['home', CAMP_CSS], ['results', DESK_CSS], ['hunts', CASE_BOARD_CSS]]) {
    const used = [...css.matchAll(/(?<![-\w])color:\s*(#[0-9a-fA-F]{6})/g)].map((m) => m[1].toLowerCase());
    assert.ok(used.length > 3, name);
    assert.deepEqual(used.filter((c) => !inks.has(c)), [], `${name} colours text outside the shared inks`);
    assert.ok(css.includes(HUB_TYPE_CSS), `${name} carries the shared type block`);
    assert.doesNotMatch(css.replace(/background[^;]*;/g, ''), /opacity:\s*0\.[0-8]/, `${name} fades text`);
  }
});

test('body text is 18 px or more at 1080p (font pixel x2, em 9 pixels)', () => {
  assert.match(HUB_TYPE_CSS, /--hp: 2px/);
  assert.match(HUB_TYPE_CSS, /font-size: calc\(var\(--hp\) \* 9\)/);
});
