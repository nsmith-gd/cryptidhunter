// Level 1 brought in line with Level 2: the charge that knocks you down, drains that lead somewhere else, the light
// stalk after the photo, and Level 2's HUD (bars, survival meters, hotbar, torch badge) with every meter live.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BLUFF, BLUFF_FAST, TUNNEL_MONSTER, VENT, GRATE_POP } from '../src/l01/tunnelMonster.js';
import { Knockdown, KNOCKDOWN } from '../src/l01/knockdown.js';
import { L01Hotbar } from '../src/l01/l01Hotbar.js';
import { hotbarCell } from '../src/gear/loadout.js';

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('the charge: a fixed line, it overruns you, a hit is health and a grace before the next', () => {
  assert.ok(BLUFF.chargeOverrun > 0 && BLUFF.chargeMaxDist > BLUFF.chargeOverrun);
  assert.ok(BLUFF.hitWithin > 0.5 && BLUFF.hitWithin < 2);
  assert.ok(BLUFF.hitDamage > 0 && BLUFF.hitDamage < 50);
  assert.ok(BLUFF.grace >= 15 && BLUFF_FAST.grace < BLUFF.grace);
  const brain = read('l01/tunnelMonster.js');
  assert.match(brain, /c\.chargeDir = \{/);          // the line is set as it rears up
  assert.match(brain, /log\('charge-hit'/);
  assert.doesNotMatch(brain, /seq\('Lunging'/);       // the old lunge is gone
  assert.doesNotMatch(brain, /seq\('Swiping'/);
});

test('knocked down: thrown along its run, eased, then control comes back', () => {
  const moved = { x: 0, z: 0 }, calls = { jolt: 0, stumble: null };
  const player = { position: { x: 0, y: 0, z: 0 }, moveAxis: (a, d) => { moved[a] += d; }, jolt: () => calls.jolt++, stumble: (s) => { calls.stumble = s; } };
  const kd = new Knockdown({ player });
  assert.equal(kd.override(1 / 30), false);
  kd.hit({ dirX: 3, dirZ: 4 });
  assert.equal(calls.jolt, 1); assert.equal(calls.stumble, KNOCKDOWN.down);
  let frames = 0; while (kd.override(1 / 30)) frames++;
  assert.ok(frames >= Math.floor(KNOCKDOWN.throwTime * 30) - 1);
  assert.ok(Math.abs(Math.hypot(moved.x, moved.z) - KNOCKDOWN.throw) < 1e-6);
  assert.ok(Math.abs(moved.x / moved.z - 0.75) < 1e-6);   // along (3, 4)
  assert.equal(kd.active, false);
});

test('drains lead somewhere else: never back up the grate it went down, a den well away', () => {
  assert.ok(VENT.reuse >= 60 && VENT.apart >= 8 && VENT.denFrom >= 15);
  assert.ok(VENT.popApart > 0 && VENT.popReach > GRATE_POP.near[1]);
  const brain = read('l01/tunnelMonster.js');
  assert.match(brain, /const ventDen = /);
  assert.match(brain, /log\('grate-gone'/);
  // the second rise filters out the grate it ducked into
  assert.match(brain, /filter\(\(x\) => x !== g && ventFree\(x\)/);
  assert.match(read('l01/main.js'), /'grate-gone'/);   // it reaches the trace
});

test('after the photo it stalks often but always well back (down the hall)', () => {
  const s = TUNNEL_MONSTER.stalk, a = s.afterPhoto;
  assert.ok(a.follow[0] > s.follow[0] && a.follow[1] > s.follow[1]);
  assert.ok(a.follow[0] * 0.8 >= TUNNEL_MONSTER.closest);
  assert.ok(a.chance > s.chance && a.cooldown < s.cooldown);
  assert.match(read('l01/tunnelMonster.js'), /c\.threatFast \|\| c\.firstPhoto\) && !c\.lightLure && tryStalk\(\)/);
});

test("Level 1 draws Level 2's HUD, and every meter is live", () => {
  const main = read('l01/main.js');
  assert.match(main, /new Hud\(player, flashlight, fear\)/);
  assert.match(main, /new SurvivalHud\(/);
  assert.match(main, /new L01Hotbar\(/);
  assert.match(main, /new Fatigue\(/);
  assert.match(main, /fatigue\.update\(dt\)/);
  assert.match(main, /player\.recoveryScale = /);
  assert.doesNotMatch(main, /updateStamina = function/);   // stamina runs down when you hurry
  assert.match(main, /torchIndicator\(flashlight, \{ style: 'left:auto;bottom:auto;right:10px;top:8px;' \}\)/);
  assert.doesNotMatch(main, /el\('l01-pack'\)/);
  // Level 2's Survival draws through the same view
  assert.match(read('survival/survival.js'), /new SurvivalHud\(this\)/);
});

test("Level 1's hotbar: Level 2's slots, Level 1's keys and kit", () => {
  const src = { photo: { film: 11, wantRaised: true }, flashlight: { on: true, battery: 0.1, spares: 1, batteryLife: 400 },
    nutrition: { foodLeft: 0 }, pack: { waterL: 0.5, dryChanges: 1 }, packLine: () => '' };
  const hb = Object.create(L01Hotbar.prototype); hb.src = src;
  const s = hb.slots();
  assert.deepEqual(s.map((x) => x.key), ['RMB', 'F', 'Z', 'Q', 'X', 'Tab']);
  assert.deepEqual(s.map((x) => x.id), ['camera', 'flashlight', 'food', 'waterBottle', 'dryClothes', 'generic']);
  assert.equal(s[0].on, true); assert.equal(s[0].count, 11);
  assert.equal(s[1].count, '10%'); assert.match(s[1].sub, /\[R\]/);
  assert.equal(s[2].dim, true);
  assert.equal(s[3].count, '0.5L');
  src.pack.waterL = null; assert.equal(hb.slots()[3].sub, 'by the stair');
  const html = hotbarCell('Z', 'food', false, 2);
  assert.match(html, /class="hb"/); assert.match(html, /<span class="n">Z<\/span>/); assert.match(html, /<svg/);
});
