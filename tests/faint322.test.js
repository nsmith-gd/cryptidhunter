// #322 Fainting: fear held at 100, or hunger, thirst or body heat at the bottom.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Faint, FAINT } from '../src/l01/faint.js';

const run = (f, secs, s) => { let r; for (let t = 0; t < secs - 1e-9; t += 0.1) { r = f.update(0.1, s); if (r.fainted) break; } return r; };

test('fear at 100 held for 8 s (#331): a warning to get into light or back away, then you faint from terror', () => {
  const f = new Faint();
  const w = run(f, 6, { fear: 100 });
  assert.equal(w.warning.cause, 'terror'); assert.match(w.warning.text, /faint\. Get into light or back away/);
  assert.ok(w.progress > 0.7 && w.progress < 0.8, `the edges close over all 8 s (${w.progress})`);
  assert.equal(run(f, 2.2, { fear: 95 }).fainted, 'terror');
});

test('fear dropping below 90 in that time resets the countdown', () => {
  const f = new Faint();
  run(f, 7.5, { fear: 100 });
  assert.equal(run(f, 0.5, { fear: 85 }).warning, null);
  assert.equal(run(f, 7.5, { fear: 99 }).fainted, null);   // 99 isn't the peak: nothing armed
  assert.equal(run(f, 7.5, { fear: 100 }).fainted, null);  // a fresh 8 s
  assert.equal(run(f, 0.6, { fear: 100 }).fainted, 'terror');
});

test('hunger, thirst or cold at the bottom: about 5 s of warning that names the fix, then a faint naming the cause', () => {
  for (const [k, s] of [['hunger', { hunger: 0 }], ['thirst', { thirst: 0 }], ['cold', { cold: true }]]) {
    const f = new Faint(), fixes = { [k]: `FIX-${k}` };
    const w = run(f, FAINT.leadIn - 0.5, { ...s, fixes });
    assert.equal(w.warning.cause, k); assert.match(w.warning.text, new RegExp(`FIX-${k}`));
    assert.equal(run(f, 1, { ...s, fixes }).fainted, k);
  }
});

test('fix it in time (eat, drink, warm up) and the lead-in resets', () => {
  const f = new Faint();
  run(f, 4, { hunger: 0 });
  assert.equal(run(f, 0.2, { hunger: 3 }).warning, null);
  assert.equal(run(f, 4, { hunger: 0 }).fainted, null);
});

test('no warning at all while fed, watered, warm and below the peak of fear', () => {
  const f = new Faint();
  const r = run(f, 30, { fear: 92, hunger: 10, thirst: 10, cold: false });
  assert.equal(r.warning, null); assert.equal(r.fainted, null);
});

test('while fear is falling (torch on, a lamp, it breaking off) the terror countdown holds', () => {
  const f = new Faint();
  run(f, 3, { fear: 100 });
  let v = 100; for (let i = 0; i < 40; i++) { v -= 0.2; f.update(0.1, { fear: v, easing: true }); }   // the torch's 2/s for 4 s
  assert.equal(f.fainted, null);
  assert.ok(v > 90 && f.terror != null);
});
