// #341 Oro-Medonte's first minute, in the BUILT game, from the Developer page with F4 closed:
//   A the trip starts with the torch OFF, the camera's quick slot selected and the AI panel closed
//   B no label, awareness meter, HUD state line or debug path gives the Gouger away (F4 brings them back)
//   C 10 in-game minutes walking the trail in daylight with the torch off: fear and dread stay low
//   D no cricket chorus: the day bed's crickets are at 0, bird calls come at irregular gaps
//   E a left click takes no bait out of the pack (bait only with bait selected); C crouches, Ctrl doesn't
//   F 'Leave the hunt?': closing or reloading asks while the hunt runs
// Run: npx vite build --base=./ && node tools/check-t341.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t341';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4641);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const lines = [];
let failed = false;
const check = (name, ok, s) => { if (!ok) failed = true; lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(lines.at(-1).slice(0, 900)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});

// Developer page › Level 2 · Oro-Medonte.
await page.goto(`http://localhost:${PORT}/developer.html`);
await page.waitForSelector('#gym-level2');
await Promise.all([page.waitForURL(/map=oromedonte/), page.click('#gym-level2')]);
await page.waitForFunction(() => window.__game?.hunt && document.querySelector('#prep-panel'));
await page.waitForTimeout(1200);
await page.screenshot({ path: `${out}/01-prep.png` });
await page.click('#prep-panel [data-act="commit"]').catch(() => {});
await page.waitForFunction(() => __game.hunt.stage === 'search');
await page.mouse.click(640, 360);   // into the game (pointer lock; starts the sound)
await page.waitForTimeout(1500);
const A = await page.evaluate(() => { const g = __game; return {
  url: location.search, torch: g.flashlight.on, slot: g.loadout.active, slotHud: document.querySelector('#loadout .slot.active')?.textContent,
  aiPanel: g.aiDebug.visible, panelShown: getComputedStyle(document.getElementById('ai-debug')).display, clock: g.hunt.clock.textContent }; });
check('A torch off, camera slot selected, AI panel closed', !A.torch && A.slot === -1 && /Camera/.test(A.slotHud) && !A.aiPanel && A.panelShown === 'none', A);

// Walk the trail: car -> lower campsite -> back, at a walking pace, driving the sim (10 in-game minutes).
const walk = await page.evaluate(async () => {
  const g = __game, P = g.player, T = g.map.trails[0];
  g.sim.paused = true;
  const pts = [...T, ...T.slice(0, -1).reverse()];
  const C = g.hunt.clockCfg, perMin = C.seconds / (C.endMin - C.startMin), steps = Math.round(10 * perMin * 60);
  const seg = []; let total = 0;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); seg.push(l); total += l; }
  const startMin = g.hunt.clockMinutes, samples = [];
  let maxFear = 0, maxDread = 0, labelShown = 0, barShown = 0, hudLeak = 0, pathShown = 0;
  for (let s = 0; s < steps; s++) {
    let d = (s / steps) * total, i = 0;
    while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
    const a = pts[i], b = pts[i + 1], k = Math.min(1, d / seg[i]), x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
    P.position.set(x, g.map.heightAt(x, z), z); P.velocity?.set?.(0, 0, 0); P.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z));
    g.sim.step();
    maxFear = Math.max(maxFear, g.fear.value); maxDread = Math.max(maxDread, g.dread.value);
    if (s % 30 === 0) {
      for (const l of g.aiDebug.labels.values()) if (l.visible) labelShown++;
      for (const c of g.cryptids.cryptids) if (c.awarenessBar?.visible) barShown++;
      if (/Sidehill Gouger:|RETURN|ROAM/.test(document.getElementById('hud').textContent)) hudLeak++;
      g.scene.traverse((o) => { if (/^debug-path/.test(o.name) && o.visible) pathShown++; });
    }
    if (s % 600 === 0) samples.push({ min: +(g.hunt.clockMinutes - startMin).toFixed(1), fear: +g.fear.value.toFixed(2), dread: +g.dread.value.toFixed(2), torch: g.flashlight.on });
    if (s % 120 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  samples.push({ min: +(g.hunt.clockMinutes - startMin).toFixed(1), fear: +g.fear.value.toFixed(2), dread: +g.dread.value.toFixed(2), torch: g.flashlight.on });
  g.sim.paused = false;
  return { steps, gameMinutes: +(g.hunt.clockMinutes - startMin).toFixed(1), maxFear: +maxFear.toFixed(2), maxDread: +maxDread.toFixed(2), labelShown, barShown, hudLeak, pathShown, samples, fearBar: document.body.innerText.match(/FEAR[^\n]*/)?.[0] };
});
check('C 10 in-game minutes on the trail, torch off: fear and dread stay low', walk.gameMinutes >= 10 && walk.maxFear < 5 && walk.maxDread < 3 && !walk.samples.some((s) => s.torch), walk);
check('B nothing over or about the Gouger while F4 is closed (label, meter, HUD line, path)', !walk.labelShown && !walk.barShown && !walk.hudLeak && !walk.pathShown, walk);
await page.screenshot({ path: `${out}/02-trail-daylight-torch-off.png` });

// The sound: the day bed.
const D = await page.evaluate(async () => {
  const a = __game.dread.audio();
  if (!a) return { audio: false };
  a.scheduleUntil(a.master.context.currentTime + 120);
  const calls = a.rustles, gaps = calls.slice(1).map((t, i) => +(t - calls[i]).toFixed(2));
  return { audio: true, daylight: a.daylight, crickets: a.crickets, rustles: calls.length, gaps };
});
check('D no cricket chorus in daylight; undergrowth rustles at irregular gaps', D.audio && D.daylight && D.crickets === 0 && D.rustles >= 5 && new Set(D.gaps.map((g) => Math.round(g))).size >= 3, D);

// Left click with the camera lowered: no bait. Then bait selected (2): a click sets one, as before.
const E1 = await page.evaluate(() => ({ bait: __game.bait.carried, lures: __game.bait.lures().length }));
await page.mouse.click(640, 360); await page.waitForTimeout(300); await page.mouse.click(640, 360); await page.waitForTimeout(300);
const E2 = await page.evaluate(() => ({ bait: __game.bait.carried, lures: __game.bait.lures().length, last: __game.loadout.log.at(-1), msg: document.getElementById('loadout-msg').textContent }));
check('E left click with the camera selected takes no bait', E2.bait === E1.bait && E2.lures === E1.lures, { before: E1, after: E2 });
await page.screenshot({ path: `${out}/03-click-camera-slot.png` });
const baitSlot = await page.evaluate(() => __game.loadout.slots.indexOf('bait'));
if (baitSlot >= 0) {
  await page.keyboard.press(`Digit${baitSlot + 1}`); await page.waitForTimeout(200);
  await page.mouse.click(640, 360); await page.waitForTimeout(400);
  const E3 = await page.evaluate(() => ({ bait: __game.bait.carried, lures: __game.bait.lures().length, active: __game.loadout.activeItem }));
  check('E with bait selected a click sets bait (unchanged rule)', E3.active === 'bait' && E3.bait === E2.bait - 1, E3);
  await page.keyboard.press('Digit0'); await page.waitForTimeout(200);
}
// Crouch: C holds a crouch, Ctrl does nothing.
await page.keyboard.down('KeyC'); await page.waitForTimeout(500);
const cDown = await page.evaluate(() => __game.player.crouching);
await page.keyboard.up('KeyC'); await page.waitForTimeout(500);
const cUp = await page.evaluate(() => __game.player.crouching);
await page.keyboard.down('ControlLeft'); await page.waitForTimeout(500);
const ctrl = await page.evaluate(() => __game.player.crouching);
await page.keyboard.up('ControlLeft');
const hint = await page.evaluate(() => document.querySelector('#overlay')?.innerText.match(/[^\n]*crouch[^\n]*/)?.[0]);
check('E C crouches, Ctrl does not; the hint says C crouch', cDown && !cUp && !ctrl && /C crouch/.test(hint) && !/Ctrl/.test(hint), { cDown, cUp, ctrl, hint });

// F4 opens the panel: the label and the HUD line come back (for the developer).
await page.evaluate(() => { const g = __game, c = g.cryptids.cryptids[0], P = g.player;
  const x = c.agent.x + 12, z = c.agent.z + 12; P.position.set(x, g.map.heightAt(x, z), z); P.yaw = Math.atan2(12, 12); P.pitch = 0; });
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/04-near-gouger-f4-closed.png` });
await page.keyboard.press('F4'); await page.waitForTimeout(800);
const B2 = await page.evaluate(() => ({ panel: __game.aiDebug.visible, labels: [...__game.aiDebug.labels.values()].filter((l) => l.visible).length, hud: /Sidehill Gouger:/.test(document.getElementById('hud').textContent) }));
await page.screenshot({ path: `${out}/05-near-gouger-f4-open.png` });
check('B F4 brings the panel, the label and the HUD line back', B2.panel && B2.labels > 0 && B2.hud, B2);
await page.keyboard.press('F4');

// Leave the hunt?
const F = await page.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); dispatchEvent(e); return { asked: e.defaultPrevented, stage: __game.hunt.stage }; });
let dialog = null;
page.once('dialog', async (d) => { dialog = d.type(); await d.dismiss(); });
await page.reload({ timeout: 3000 }).catch(() => {});
await page.waitForTimeout(500);
check("F 'Leave the hunt?' asks while the hunt runs", F.asked && F.stage === 'search', { ...F, reloadDialog: dialog });

check('no page errors', errors.length === 0, errors);
writeFileSync(`${out}/check.txt`, lines.join('\n') + '\n');
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
