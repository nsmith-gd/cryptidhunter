// #448 Sleeping in the tent on Lake Simcoe runs the night's clock to first light (6 AM), stepping the world the
// whole way, so the Igopogo keeps its schedule (it surfaces and dives through the night) rather than skipping it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SIMCOE_CLOCK, simcoeU } from '../src/maps/simcoeNight.js';
import { IgopogoSchedule } from '../src/cryptids/igopogo.js';

// The sleep overlay is a DOM node: a minimal stand-in for node.
globalThis.document ??= { createElement: () => ({ style: {}, append() {} }), body: { append() {}, appendChild() {} } };
const { FieldCamp, CAMP_KIT } = await import('../src/survival/fieldCamp.js');

// The hunt clock as main.js runs it (huntLoop.js): elapsed seconds -> minutes, dawned at the end.
const clock = (C) => ({ C, elapsed: 0, dawned: false,
  get minutes() { return C.startMin + Math.min(1, this.elapsed / C.seconds) * (C.endMin - C.startMin); },
  update(dt) { this.elapsed += dt; if (!this.dawned && this.elapsed >= C.seconds) this.dawned = true; } });

function rig() {
  const C = SIMCOE_CLOCK, hunt = clock(C);
  const player = { position: { x: 0, z: 0 } };
  const survival = { fatigue: { value: 60, asleep: false }, health: { value: 100, bleeding: [] }, thermo: { core: 37, wetness: 0, lethal: false },
    nutrition: { energy: 80 }, hydration: { enabled: false } };
  const fc = new FieldCamp({ scene: null, player, survival, notify: () => {} });
  fc.tent = { x: 0, z: 0 }; fc.sleepUntil = 'dawn'; fc.nightSpeed = C.sleepSpeed;
  fc.getClock = () => ({ dawned: hunt.dawned, elapsed: hunt.elapsed, dawnSeconds: C.seconds });
  const igo = new IgopogoSchedule({ seed: 7, zones: [{ id: 'bay', x: 0, z: -60, r: 8 }, { id: 'point', x: 40, z: -50, r: 8 }] });
  // main.js simulate(): asleep, every world system runs timeScale steps per step (the clock, the Igopogo, the camp)
  let steps = 0;
  const frame = (dt = 1 / 60) => {
    const n = fc.sleeping ? fc.timeScale : 1;
    for (let i = 0; i < n; i++) { steps++; fc.update(dt); hunt.update(dt); igo.update(hunt.elapsed, () => 0); if (!fc.sleeping) break; }
  };
  return { C, hunt, fc, igo, frame, get steps() { return steps; } };
}

test('asleep at 9 PM, you wake at first light, 6 AM, to the dawn grade; the night passes faster than the usual dawn sleep', () => {
  const r = rig();
  r.hunt.elapsed = (r.C.nightMin - r.C.startMin) / (r.C.endMin - r.C.startMin) * r.C.seconds;   // 9:00 PM
  assert.equal(Math.round(r.hunt.minutes), 21 * 60);
  assert.ok(r.fc.sleep(), 'falls asleep in the tent');
  assert.equal(r.fc.timeScale, r.C.sleepSpeed); assert.ok(r.C.sleepSpeed > CAMP_KIT.dawnSpeed);
  let frames = 0; while (r.fc.sleeping && frames < 1e5) { r.frame(); frames++; }
  assert.equal(r.fc.sleeping, false);
  assert.equal(r.fc.sleepLog.at(-1).woke, 'first light');
  assert.equal(r.hunt.minutes, 30 * 60, 'the clock reads 6:00 AM');
  assert.equal(simcoeU(r.hunt.minutes), 3, 'the dawn grade');
  assert.ok(frames / 60 < 30, `about ${(frames / 60).toFixed(0)} s of real time asleep`);
});

test('the Igopogo keeps its schedule through the night: it rises and dives while you sleep, stepped, not skipped', () => {
  const r = rig();
  while (r.hunt.elapsed < 180) r.frame();   // awake to about 9 PM (the schedule stepped all the way)
  const windowsBefore = r.igo.windows.length, sleptFrom = r.hunt.elapsed;
  r.fc.sleep();
  while (r.fc.sleeping) r.frame();
  const slept = r.igo.windows.filter((w) => w.start >= sleptFrom);
  assert.ok(slept.length >= 3, `${slept.length} windows while you slept`);
  assert.ok(r.igo.windows.length > windowsBefore);
  // each window ran its length (nobody was on the shore to cut it short) and they follow one another in time
  for (const w of slept) assert.ok(w.end - w.start >= 20 && !w.cut, JSON.stringify(w));
  for (let i = 1; i < slept.length; i++) assert.ok(slept[i].start > slept[i - 1].end);
  // the same schedule stepped awake over the same span gives the same windows (sleep only runs it faster)
  const awake = new IgopogoSchedule({ seed: 7, zones: r.igo.zones });
  for (let t = 0; t <= r.hunt.elapsed; t += 1 / 60) awake.update(t, () => 0);
  assert.deepEqual(awake.windows.map((w) => w.start), r.igo.windows.map((w) => w.start));
});
