// #418 Signs: readable read-outs (step 1).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CSS, HINT_STYLE } from '../src/clues/trailReader.js';

const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('#418 the sign read-out is large text on a dark, mostly opaque panel', () => {
  assert.ok(HINT_STYLE.fontPx >= 17, 'at least 17 px');
  assert.match(CSS, new RegExp(`font: ${HINT_STYLE.fontPx}px`));
  const [r, g, b, a] = HINT_STYLE.panel.match(/[\d.]+/g).map(Number);
  assert.ok(a >= 0.75, 'panel at least 75% opaque');
  const ink = HINT_STYLE.ink.match(/[0-9a-f]{2}/gi).map((h) => parseInt(h, 16));
  // the worst case: the panel over pure white ground (sunlit snow, pale rock)
  const over = [r, g, b].map((c) => c * a + 255 * (1 - a));
  assert.ok(contrast(ink, over) >= 7, `contrast ${contrast(ink, over).toFixed(1)} over white`);
});
