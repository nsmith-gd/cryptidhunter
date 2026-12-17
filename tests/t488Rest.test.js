// #488 Fatigue builds more slowly on a walk; sitting runs the world at no more than 3x, and a lit campfire rests faster.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Fatigue, FATIGUE } from '../src/survival/fatigue.js';
import { Exhaustion, EXHAUST } from '../src/survival/exhaustion.js';
import { restNoteText } from '../src/survival/restNote.js';
import { ORO_LEAD_TRAIL, oroHeight } from '../src/maps/oroMedonte.js';

const mover = (o = {}) => ({ velocity: { x: 0, z: 0 }, loadFactor: 1.07, ...o });

/** Walk the hiking trail from the car to the upper campsite (3 m/s on the flat, slower uphill), then stand `stop` s. */
function walkTrail(stopSeconds) {
  const p = mover(), f = new Fatigue({ player: p, start: FATIGUE.start });
  const T = ORO_LEAD_TRAIL;
  for (let i = 1; i < T.length; i++) {
    const a = T[i - 1], b = T[i], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z));
    for (let k = 0; k < n; k++) {
      const x0 = a.x + (b.x - a.x) * k / n, z0 = a.z + (b.z - a.z) * k / n, x1 = a.x + (b.x - a.x) * (k + 1) / n, z1 = a.z + (b.z - a.z) * (k + 1) / n;
      const d = Math.hypot(x1 - x0, z1 - z0), grade = (oroHeight(x1, z1) - oroHeight(x0, z0)) / d, speed = 3 * (grade > 0 ? Math.max(0.5, 1 - grade * 1.2) : 1);
      Object.assign(p, { velocity: { x: speed, z: 0 }, grade, staminaDraining: grade > 0.15 ? 'uphill' : null });
      f.update(d / speed);
    }
  }
  Object.assign(p, { velocity: { x: 0, z: 0 }, staminaDraining: null });
  for (let t = 0; t < stopSeconds; t++) f.update(1);
  return f.value;
}

test('#488 a walk up the trail to the far camp, with stops to read signs, ends around 50 (was ~75)', () => {
  const v = walkTrail(240);
  assert.ok(v > 42 && v < 56, `fatigue ${v.toFixed(1)}`);
});

test('#488 sprinting still builds it quickly: at least three times a walk', () => {
  const walk = new Fatigue({ player: mover({ velocity: { x: 3, z: 0 } }), start: 40 }), run = new Fatigue({ player: mover({ velocity: { x: 6, z: 0 }, sprinting: true, staminaDraining: 'sprint' }), start: 40 });
  for (let i = 0; i < 600; i++) { walk.update(0.1); run.update(0.1); }
  assert.ok(run.value - 40 >= 2.9 * (walk.value - 40), `walk +${(walk.value - 40).toFixed(1)}, sprint +${(run.value - 40).toFixed(1)}`);
  assert.ok(FATIGUE.awake * (FATIGUE.drainMul - 1) >= 0.05 - 1e-9, 'a sprint adds at least what it did');
});

// Oro-Medonte trip clock: 5:30 PM to 9:40 PM over 20 real minutes
function sitter(byFire) {
  const f = new Fatigue({ player: mover(), start: 77 });
  const x = new Exhaustion({ fatigue: f, player: mover() });
  x.minutesPerSecond = 250 / 1200; x.fireNear = () => byFire; x.onSeat = true;
  return { f, x };
}

test('#488 sitting runs the world at no more than 3x; by a lit fire fatigue falls faster than sat away from one', () => {
  assert.ok(EXHAUST.rest.speed <= 3);
  const fire = sitter(true), wood = sitter(false);
  for (let i = 0; i < 100; i++) for (const s of [fire, wood]) { s.x.update(0.1); s.f.update(0.1); }
  assert.equal(fire.x.timeScale, EXHAUST.rest.speed); assert.equal(wood.x.timeScale, EXHAUST.rest.speed);
  assert.ok(fire.x.byFire && !wood.x.byFire);
  const dFire = 77 - fire.f.value, dWood = 77 - wood.f.value;
  assert.ok(dFire > 2 * dWood && dWood > 0, `fire -${dFire.toFixed(1)}, woods -${dWood.toFixed(1)}`);
  // away from a fire the sit costs the daylight it did: a full sit is still rest.gameMinutes of trip clock
  assert.ok(Math.abs(wood.x.restRate - (100 - EXHAUST.rest.floor) / (EXHAUST.rest.gameMinutes / (250 / 1200))) < 1e-9);
  // and at 3x a real second, a full sit by the fire takes a readable while (not a blink): over 10 real seconds
  const realSeconds = (100 - EXHAUST.rest.floor) / fire.x.restRate / EXHAUST.rest.speed;
  assert.ok(realSeconds > 10, `${realSeconds.toFixed(1)} s`);
});

test('#488 the resting note says by the fire or not, with the clock and the rate', () => {
  assert.equal(restNoteText({ byFire: true, minutes: 18 * 60 + 42, speed: 3 }).title, 'Resting by the fire · time passing');
  assert.equal(restNoteText({ byFire: false, minutes: 18 * 60 + 42, speed: 3 }).title, 'Resting · time passing');
  assert.match(restNoteText({ byFire: true, minutes: 18 * 60 + 42, speed: 3 }).line, /6:42 PM.*×3/);
});
