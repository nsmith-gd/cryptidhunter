// #394 Survival keys next to WASD: Ctrl crouch (and climb down a ledge), Q drink / fill, Z eat, X first aid, use item
// off Q; hints name the new keys; the leave guard asks while Ctrl is held (Ctrl+W); sprint lasts 40% longer on the
// flat; the Oro-Medonte gym always starts at the car.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACTIONS, normalizeSettings, keyFor } from '../src/settings/settings.js';
import { installLeaveGuard } from '../src/hunt/leaveGuard.js';
import { PLAYER } from '../src/player.js';

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('#394 default keys: Ctrl crouch, Q drink, Z eat, X first aid, use item on a free key; one key per action', () => {
  const s = normalizeSettings({}), k = (id) => keyFor(s, id);
  assert.equal(k('crouch'), 'ControlLeft');
  assert.equal(k('drink'), 'KeyQ');
  assert.equal(k('eat'), 'KeyZ');
  assert.equal(k('bandage'), 'KeyX');
  assert.ok(!['KeyQ', 'KeyZ', 'KeyX', 'ControlLeft'].includes(k('useItem')), `use item on ${k('useItem')}`);
  const codes = ACTIONS.map((a) => a.code);
  assert.equal(new Set(codes).size, codes.length, 'every default key is used once');
});

test('#394 the game listens on the new keys, and no hint names the old ones', () => {
  assert.match(src('src/survival/survival.js'), /'KeyQ'.*this\.drink\(\)/);
  assert.match(src('src/survival/survival.js'), /'KeyX'.*this\.bandage\(\)/);
  assert.match(src('src/gear/loadout.js'), new RegExp(`'${ACTIONS.find((a) => a.id === 'useItem').code}'\\) \\{ this\\.use\\(\\)`));
  assert.match(src('src/player.js'), /wantCrouch = inp\.down\('ControlLeft', 'ControlRight'\)/);
  assert.match(src('src/ledgeDown.js'), /input\.down\('ControlLeft', 'ControlRight'\)/);
  assert.match(src('src/main.js'), /survival\.beforeFirstAid = /, 'X bags evidence you aim at, otherwise first aid');
  for (const f of ['src/survival/survival.js', 'src/survival/hydration.js', 'src/survival/health.js', 'src/survival/fieldCamp.js', 'src/ui/statusModel.js',
    'src/hunt/shop.js', 'src/main.js', 'src/gyms/oroMedonteGym.js', 'index.html']) {
    const t = src(f);
    assert.ok(!/\(I\)|[Bb]andage[^.]*\(B\)|first aid \(B\)|press I\b|\bC crouch|B: first aid|\(tag launcher, Q\)|Q to (sleep|get up)/.test(t), `${f} still names an old key`);
  }
});

test('#394 the leave guard asks before the tab closes while Ctrl is held (Ctrl+W while crouch-walking)', () => {
  const keys = new Set(), target = { addEventListener() {} };
  const g = installLeaveGuard({ running: () => keys.has('ControlLeft') || keys.has('ControlRight'), target });
  assert.equal(g.shouldAsk(), false);
  keys.add('ControlLeft');
  const e = { preventDefault() { this.prevented = true; } };
  assert.ok(g.onBeforeUnload(e) && e.prevented);
  assert.match(src('src/main.js'), /installLeaveGuard\(\{ running: \(\) => .*input\.down\('ControlLeft', 'ControlRight'\)/);
});

test('#394 a flat sprint lasts ~40% longer (13.4 s per full bar)', () => {
  const secs = 1 / (PLAYER.staminaDrain * PLAYER.sprintDrainMul);
  assert.ok(Math.abs(secs - 13.44) < 0.1, `${secs.toFixed(2)} s`);
});

test('#394 the Oro-Medonte gym starts at the parked car unless a look spot is asked for', () => {
  assert.match(src('src/gyms/oroMedonteGym.js'), /if \(!id \|\| !SPOTS\[id\]\) id = 'car';/);
});
