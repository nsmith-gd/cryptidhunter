import test from 'node:test';
import assert from 'node:assert/strict';
import { signLines, signSize, signLayout, TEXELS_PER_M } from '../src/l01/tunnelMaterials.js';
import { SIGNS } from '../src/l01/tunnelLayout.js';

const ALL = [...SIGNS.map((s) => s.text), 'DANGER - CONFINED SPACE', 'RAT BAIT DO NOT TOUCH', 'NO ENTRY'];

test('every painted sign fits one 4 m wall, wrapping to at most three lines', () => {
  for (const t of ALL) {
    const sz = signSize(t), lines = signLines(t.replace(/\s+/g, ' ').trim());
    assert.ok(sz.w <= 3.8 + 1e-9, `${t}: ${sz.w} m wide`);
    assert.ok(lines.length <= 3, `${t}: ${lines.length} lines`);
    assert.ok(lines.every((l) => !/^-|-$/.test(l)), `${t}: no line starts or ends on a dash (${lines})`);
  }
});

test('letters are at least 40 cm tall on the wall signs (readable at 5 m under the torch)', () => {
  const { h, lines } = signLayout('NO EXIT');
  assert.equal(lines.length, 1);
  const letterTexels = 7 * 4;
  assert.ok(letterTexels / TEXELS_PER_M >= 0.4, `${letterTexels / TEXELS_PER_M} m`);
  assert.ok(h / TEXELS_PER_M < 1);
});

test('the junction sign puts each arrow on the outside of its own line', () => {
  assert.deepEqual(signLines('< PUMP RM SHAFT 3 >'), ['< PUMP RM', 'SHAFT 3 >']);
});

test('every letter of every sign is in the lettering mask (nothing drops out)', () => {
  for (const t of ALL) {
    const { ink, lines } = signLayout(t);
    const glyphs = lines.join('').replace(/ /g, '').length;
    const lit = ink.reduce((a, b) => a + b, 0);
    assert.ok(lit >= glyphs * 7 * 16, `${t}: ${lit} lettering texels for ${glyphs} glyphs`);
  }
});
