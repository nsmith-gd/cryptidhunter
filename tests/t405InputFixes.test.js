// #405 Oro-Medonte input fixes: the gym panel on F1 (H drives out again), Ctrl+W caught by fullscreen Keyboard Lock
// where the browser has it (leaveGuard the backstop), a Crouch: toggle setting, and tiredness as a steady vignette.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { requestKeyboardLock, KEYBOARD_LOCK_KEYS } from '../src/input.js';
import { normalizeSettings, DEFAULT_SETTINGS, ACTIONS } from '../src/settings/settings.js';
import { vignetteStyle, EXHAUST } from '../src/survival/exhaustion.js';

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('#405 the gym panel toggles on F1, never H; H stays Drive home', () => {
  const g = src('src/gyms/oroMedonteGym.js');
  assert.match(g, /e\.code === 'F1' && !e\.repeat\) \{ e\.preventDefault\(\); e\.stopImmediatePropagation\(\); panel\.style\.display/);
  assert.ok(!/e\.code === 'KeyH'/.test(g), 'the gym no longer grabs H');
  assert.match(g, /F1 hides \/ shows this panel/);
  assert.equal(ACTIONS.find((a) => a.id === 'driveHome').code, 'KeyH');
});

test('#405 play asks for fullscreen and locks W A S D + Ctrl where Keyboard Lock exists; elsewhere nothing happens', async () => {
  const calls = [];
  const nav = { keyboard: { lock: (k) => { calls.push(['lock', k]); return Promise.resolve(); } } };
  const doc = { fullscreenElement: null, documentElement: { requestFullscreen: () => { calls.push(['fullscreen']); return Promise.resolve(); } } };
  assert.equal(requestKeyboardLock(doc, nav), 'requested');
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(calls, [['fullscreen'], ['lock', ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ControlLeft']]]);
  assert.deepEqual(KEYBOARD_LOCK_KEYS, ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ControlLeft']);
  assert.equal(requestKeyboardLock({ documentElement: { requestFullscreen: () => { throw new Error('no'); } } }, {}), 'unsupported', 'no Keyboard Lock: no fullscreen either');
  assert.match(src('src/input.js'), /requestLock\(\) \{ requestLockSafely\(this\.element\); this\.keyboardLock = requestKeyboardLock\(\); \}/);
  assert.match(src('src/main.js'), /installLeaveGuard\(\{ running: .*ControlLeft/, 'leaveGuard is still the backstop');
});

test('#405 Crouch: hold by default, toggle as an option (saved, and a real Ctrl tap latches it)', () => {
  assert.equal(DEFAULT_SETTINGS.crouchToggle, false);
  assert.equal(normalizeSettings({ crouchToggle: true }).crouchToggle, true);
  assert.equal(normalizeSettings({ crouchToggle: 'yes' }).crouchToggle, false);
  assert.match(src('src/settings/settingsPanel.js'), /check\('crouchToggle', 'Crouch: toggle'/);
  assert.match(src('src/player.js'), /wantCrouch = inp\.down\('ControlLeft', 'ControlRight'\) \|\| !!this\.crouchLatched/);
  assert.match(src('src/main.js'), /player\.crouchLatched = !player\.crouchLatched/);
});

test('#405 the tiredness vignette closes in steadily with fatigue, never fully black', () => {
  assert.equal(EXHAUST.vignetteFrom, 60); assert.equal(EXHAUST.vignetteTo, 100);
  let lastClear = 101, lastOp = -1;
  for (let k = 0; k <= 1.0001; k += 0.05) {
    const s = vignetteStyle(k), clear = +s.background.match(/0\) ([\d.]+)%/)[1], dark = +s.background.match(/,([\d.]+)\) 100%/)[1];
    assert.ok(clear <= lastClear && +s.opacity >= lastOp, `k ${k.toFixed(2)}`);
    assert.ok(dark < 0.95, 'never a full black');
    lastClear = clear; lastOp = +s.opacity;
  }
  assert.equal(vignetteStyle(0).opacity, '0');
  assert.ok(!/blink|eyelid/i.test(src('src/main.js').match(/setVignette\(exhaustion\.vignette\)[^\n]*/)[0]));
});
