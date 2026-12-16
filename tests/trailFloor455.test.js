// #455 The trail floor: no painted stone discs or root bars in the tread shader, a clumped (not Bayer) tread blend, and
// Oro's slabs as rounded half-buried stones on a warm granite ramp.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ORO_GRANITE, GRANITE } from '../src/art/saguenayTex.js';

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

test('#455 the tread shader paints no stones or roots, and blends the trail edge in clumps', () => {
  const s = src('src/art/oroTerrainMaterial.js');
  assert.doesNotMatch(s, /stones worn out of the tread: one cell/);
  assert.doesNotMatch(s, /float a0 = cell \* 2\.5/);           // the straight root bars
  assert.match(s, /vec3 g = clump < wear \? tread/);
  assert.match(s, /float tSel = vTrail < 4\.0 \? clump : th;/);
  assert.match(s, /w\[0\] \+ w\[1\] \+ w\[5\] > 0\.5 \* sum/);  // no straight border where the tread splat wins
});

test('#455 Oro granite is warm (red >= blue in the lit values), the Saguenay ramp it replaces is lavender', () => {
  for (const c of ORO_GRANITE.slice(3)) { const [r, , b] = rgb(c); assert.ok(r >= b, c); }
  assert.ok(GRANITE.slice(3).every((c) => { const [r, , b] = rgb(c); return b > r; }));
  const k = src('src/art/oroTreeKit.js');
  assert.match(k, /m\[`granite\$\{v\}`\] = pixelMaterial\(graniteTexture\(v, \{ ramp: ORO_GRANITE/);
  assert.match(k, /this\.define\(`slab:\$\{v\}`, \{ granite2: \[g\], graniteLit: \[capFaces/);
});
