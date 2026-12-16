// #448 step 3: sleeping in the tent on Lake Simcoe runs the night on to first light (about 6 AM), and the Igopogo's
// timetable keeps running while you sleep (its windows still happen; the clock and the timetable move together).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FieldCamp, CAMP_KIT } from '../src/survival/fieldCamp.js';
import { IgopogoSchedule } from '../src/cryptids/igopogo.js';
import { SURFACING } from '../src/maps/simcoeLayout.js';
import { SIMCOE_CLOCK as C, simcoeU } from '../src/maps/simcoeNight.js';

const el = () => ({ style: {}, append() {}, appendChild() {}, set textContent(v) { this.t = v; }, set innerHTML(v) { this.t = v; } });
globalThis.document ??= { createElement: el, body: el() };

const minsAt = (elapsed) => C.startMin + Math.min(1, elapsed / C.seconds) * (C.endMin - C.startMin);

/** The game's loop in miniature (main.js simulate): while asleep every world system steps timeScale times per frame. */
function rig(startMin) {
  const player = { position: { x: 0, z: 0 } };
  const survival = { fatigue: { value: 60 }, thermo: { wetness: 0, core: 37, lethal: false }, nutrition: { energy: 80 }, health: null, hydration: null };
  const camp = new FieldCamp({ scene: { add() {} }, player, survival });
  camp.tent = { x: 0, z: 0 };
  camp.sleepUntil = 'dawn';
  const hunt = { elapsed: (startMin - C.startMin) / (C.endMin - C.startMin) * C.seconds };
  camp.getClock = () => ({ dawned: hunt.elapsed >= C.seconds, elapsed: hunt.elapsed, dawnSeconds: C.seconds });   // as main.js wires it
  const sched = new IgopogoSchedule({ seed: 3, zones: SURFACING });
  sched.fastForward(0, hunt.elapsed);   // the evening so far
  const frame = (dt = 1 / 30) => {
    const n = camp.sleeping ? camp.timeScale : 1;
    for (let i = 0; i < n; i++) {
      hunt.elapsed += dt; sched.update(hunt.elapsed); camp.update(dt);
      if (!camp.sleeping) break;
    }
  };
  return { camp, hunt, sched, frame };
}

test('#448 asleep in the tent at 9 PM: you wake at first light, about 6 AM, to the dawn grade', () => {
  const r = rig(21 * 60);
  assert.ok(r.camp.sleep());
  let frames = 0;
  while (r.camp.sleeping && frames < 1e6) { r.frame(); frames++; }
  const mins = minsAt(r.hunt.elapsed);
  assert.ok(Math.abs(mins - 30 * 60) < 2, `woke at ${mins} min`);                // 6:00 AM
  assert.equal(simcoeU(mins), 3);                                                 // the dawn grade
  assert.match(r.camp.sleepLog.at(-1).woke, /first light/);
  // ×16: the rest of the night (9 PM -> 6 AM, 17.1 real minutes) passes in about a minute of play
  assert.ok(frames / 30 < (C.seconds * (9 / 10.5)) / CAMP_KIT.dawnSpeed + 2, `${(frames / 30).toFixed(1)} s`);
});

test('#448 the Igopogo keeps its timetable while you sleep: windows fall inside the slept span, as if you were awake', () => {
  const asleep = rig(21 * 60);
  const t0 = asleep.hunt.elapsed;
  asleep.camp.sleep();
  while (asleep.camp.sleeping) asleep.frame();
  const slept = asleep.sched.windows.filter((w) => w.start >= t0);
  assert.ok(slept.length >= 2, `${slept.length} windows while asleep`);
  // the same night awake, frame by frame: the same timetable (a quiet lake either way)
  const awake = rig(21 * 60);
  while (awake.hunt.elapsed < asleep.hunt.elapsed) awake.frame();
  assert.deepEqual(awake.sched.windows.filter((w) => w.start >= t0).map((w) => w.zone), slept.map((w) => w.zone));
});

test('#448 the dev key jump (+30 min) fast-forwards the timetable instead of skipping it', () => {
  const s = new IgopogoSchedule({ seed: 3, zones: SURFACING });
  const jump = 30 / (C.endMin - C.startMin) * C.seconds;   // 30 game minutes in real seconds
  s.fastForward(0, jump * 18);                            // nine hours on (dusk to dawn)
  const stepped = new IgopogoSchedule({ seed: 3, zones: SURFACING });
  for (let t = 1 / 30; t < jump * 18; t += 1 / 30) stepped.update(t);
  assert.ok(s.windows.length >= 2);
  assert.deepEqual(s.windows.map((w) => w.zone), stepped.windows.slice(0, s.windows.length).map((w) => w.zone));
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /igopogo\?\.schedule\.fastForward\(from, hunt\.elapsed\)/);
  assert.match(main, /fieldCamp\.getClock = \(\) => \(\{ dawned: hunt\.dawned, elapsed: hunt\.elapsed, dawnSeconds: hunt\.clockCfg\.seconds \}\)/);
});
