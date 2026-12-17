// #482 Pacing the chase: two spare batteries in the Oro-Medonte kit (shown on the torch slot), and fatigue that builds
// steadily while you're hunted: fear and sprinting add to it, but capped, so 50 -> 100 takes at least ~4 minutes of
// sustained running, with no jumps; uphill sprinting still costs stamina twice over (and can still sprain).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Fatigue, FATIGUE } from '../src/survival/fatigue.js';
import { Exhaustion } from '../src/survival/exhaustion.js';
import { PLAYER, SLOPE } from '../src/player.js';
import { CAMP } from '../src/hunt/camp.js';

globalThis.addEventListener ??= () => {};
const { FLASHLIGHT } = await import('../src/flashlight.js');

// A hunted run: sprint whenever the bar allows (the real stamina rules), walk while it refills, full fear the whole way.
function run({ fear = 100, start = 50, secs = 900, uphill = false } = {}) {
  const player = { velocity: { x: 0, z: 0 }, position: { x: 0, z: 0 }, loadFactor: 1, stamina: 1, exhausted: false, sprinting: false, staminaDraining: null };
  const fatigue = new Fatigue({ player, start }); fatigue.fearLevel = () => fear;
  const ex = new Exhaustion({ fatigue, player, hydration: { value: 80 }, rand: () => 0.99, canSprain: () => false });
  const dt = 1 / 30; let t = 0, since = 9, worst = 0, last = fatigue.value, reached = null, flats = 0;
  while (t < secs) {
    const cap = Math.max(0.5, 1 - fatigue.penalty);
    player.sprinting = !player.exhausted && !player.spent && player.stamina > 0;
    player.staminaDraining = player.sprinting ? 'sprint' : null;
    player.velocity.x = player.sprinting ? 6 : 3.5;
    if (player.sprinting) {
      since = 0; player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * PLAYER.sprintDrainMul * (uphill ? SLOPE.sprintUphillMul : 1) * dt);
      if (player.stamina === 0) { player.exhausted = true; flats++; }
    } else { since += dt; if (since >= PLAYER.staminaRegenDelay) player.stamina = Math.min(cap, player.stamina + PLAYER.staminaRegenMove * dt); if (player.exhausted && player.stamina >= PLAYER.staminaRecover) player.exhausted = false; }
    fatigue.update(dt); ex.update(dt); t += dt;
    worst = Math.max(worst, (fatigue.value - last) / dt); last = fatigue.value;
    if (reached == null && fatigue.value >= 99.5) reached = t;
  }
  return { reached, worst, flats, fatigue };
}

test('hunted, sprinting on and off at full fear: 50 -> 100 takes at least about 4 minutes, and never jumps', () => {
  const r = run();
  assert.ok(r.reached != null && r.reached >= 240, `reached 100 after ${r.reached?.toFixed(0)} s`);
  assert.ok(r.flats > 5, `ran the bar flat ${r.flats} times`);
  assert.ok(r.worst <= FATIGUE.awake + FATIGUE.extraCap + 1e-6, `fastest build ${r.worst.toFixed(3)}/s`);
});

test('fear and sprinting both still add to it (just capped together)', () => {
  const calm = new Fatigue({ player: { velocity: { x: 3, z: 0 }, loadFactor: 1 }, start: 50 });
  const scared = new Fatigue({ player: { velocity: { x: 3, z: 0 }, loadFactor: 1 }, start: 50 }); scared.fearLevel = () => 100;
  const sprint = new Fatigue({ player: { velocity: { x: 6, z: 0 }, loadFactor: 1, sprinting: true }, start: 50 });
  const both = new Fatigue({ player: { velocity: { x: 6, z: 0 }, loadFactor: 1, sprinting: true }, start: 50 }); both.fearLevel = () => 100;
  for (const f of [calm, scared, sprint, both]) for (let i = 0; i < 600; i++) f.update(0.1);
  assert.ok(scared.value > calm.value + 1 && sprint.value > calm.value + 2, `${calm.value} ${scared.value} ${sprint.value}`);
  assert.ok(both.value > sprint.value && both.value - calm.value <= FATIGUE.extraCap * 60 + 1e-6, `${both.value}`);
  assert.ok(/fear/.test(both.driverText()) && /exertion/.test(both.driverText()) && Math.abs(both.drivers.fear - FATIGUE.fear) < 1e-9, both.driverText());
  const pushed = new Fatigue({ player: { velocity: { x: 6, z: 0 }, loadFactor: 1, sprinting: true }, start: 80 }); pushed.fearLevel = () => 100; pushed.push(6); pushed.update(0.1);
  assert.ok(pushed.drivers.capped && /capped/.test(pushed.driverText()) && /to come/.test(pushed.driverText()), pushed.driverText());
});

test('a rest clears what was still to seep in; uphill sprinting still drains stamina twice over and can still sprain', () => {
  const f = new Fatigue({ start: 80 }); f.push(4); f.resting = 0.5; f.update(0.1);
  assert.equal(f.owed, 0);
  assert.equal(SLOPE.sprintUphillMul, 2);
  const flat = run({ secs: 60 }), up = run({ secs: 60, uphill: true });
  assert.ok(up.flats > flat.flats, `flat bars ${flat.flats} vs uphill ${up.flats}`);
  assert.match(readFileSync(new URL('../src/survival/terrainInjury.js', import.meta.url), 'utf8'), /sprain/i);
});

test('two spare batteries in the starting kit, shown under the torch slot; F4 shows what drives fatigue', () => {
  assert.equal(FLASHLIGHT.startSpares, 2);
  assert.equal(CAMP.starter.spareBatteries, 2);   // the packed kit the trip starts from
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /toolSub = \{ flashlight: \(\) => `spares \$\{flashlight\.spares\}/);
  assert.match(main, /aiDebug\.extra = \(\) => \[survival\.fatigue\.driverText\(\)/);
  assert.match(main, /survival\.fatigue\.fearLevel = \(\) => fear\.value/);
});
