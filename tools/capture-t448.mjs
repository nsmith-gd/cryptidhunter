// #448 Lake Simcoe's night in the real game: the Point over the lake at 7:30 PM (arrival, dusk), at 9 PM (the dev key ]
// three times: the moonlit night), and after sleeping in the tent to first light (about 6 AM: the dawn grade). HUD on, so
// the clock readout shows in the top right.
// Run: npx vite build --base=./ && node tools/capture-t448.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t448';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4748);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(300000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
let fails = 0; const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) fails++; };
const clock = () => page.evaluate(() => __game.hunt.clock.textContent);
const atPoint = () => page.evaluate(() => {
  const G = __game, P = G.player, o = G.map.observation.find((p) => p.id === 'point'), s = G.map.surfacing[0];
  P.position.set(o.x, G.map.heightAt(o.x, o.z), o.z); P.velocity.set(0, 0, 0);
  P.yaw = Math.atan2(-(s.x - o.x), -(s.z - o.z)); P.pitch = -0.04;
});
const settle = (ms = 2500) => page.waitForTimeout(ms);
try {
  await page.goto(`http://localhost:${PORT}/index.html?map=simcoe&dev&seed=4`);
  await page.waitForFunction(() => window.__game?.map?.placePosts);
  await settle(1500);
  if (await page.$('#prep-panel button[data-act="commit"]')) await page.click('#prep-panel button[data-act="commit"]');
  await page.waitForFunction(() => __game.input.locked, null, { timeout: 120000 });
  await atPoint(); await settle();
  const c1 = await clock(); check(/^7:3\d PM/.test(c1), `arrival: ${c1}`);
  await page.screenshot({ path: `${out}/1-point-7-30pm-dusk.png` });
  for (let i = 0; i < 3; i++) { await page.keyboard.press(']'); await page.waitForTimeout(400); }
  await atPoint(); await settle();
  const c2 = await clock(); check(/^9:0\d PM/.test(c2), `after ] x3: ${c2}`);
  await page.screenshot({ path: `${out}/2-point-9pm-night.png` });
  // Cedar Cove camp: pitch the tent, move the night on to 5:30 AM with ], step inside and sleep until first light.
  const t = await page.evaluate(() => {
    const G = __game, P = G.player, c = G.map.camps.find((x) => x.id === 'cedarCove'), F = G.fieldCamp;
    P.position.set(c.x, G.map.heightAt(c.x, c.z), c.z); P.yaw = 0; P.pitch = 0;
    for (const dyaw of [0, 1.57, 3.14, 4.71]) { P.yaw = dyaw; if (F.startPitch()) break; }
    if (!F.pitching) return { ok: false };
    F.pitching.left = 0.01; return { ok: true };
  });
  check(t.ok, 'tent pitch started at Cedar Cove');
  await page.waitForFunction(() => !!__game.fieldCamp.tent, null, { timeout: 120000 });
  for (let i = 0; i < 17; i++) { await page.keyboard.press(']'); await page.waitForTimeout(150); }
  const c3 = await clock(); check(/^5:3\d AM/.test(c3), `before sleeping: ${c3}`);
  const slept = await page.evaluate(() => { const G = __game, F = G.fieldCamp; G.player.position.set(F.tent.x, G.map.heightAt(F.tent.x, F.tent.z), F.tent.z); return F.use(); });
  check(slept, 'asleep in the tent');
  await page.waitForFunction(() => !__game.fieldCamp.sleeping, null, { timeout: 1500000, polling: 2000 });
  const woke = await page.evaluate(() => __game.fieldCamp.sleepLog.at(-1)?.woke);
  check(/first light/.test(woke ?? ''), `woke: ${woke}`);
  await atPoint(); await settle();
  const c4 = await clock(); check(/^6:0\d AM/.test(c4), `after sleeping: ${c4}`);
  await page.screenshot({ path: `${out}/3-point-6am-dawn-after-sleep.png` });
  const windows = await page.evaluate(() => __game.igopogo?.schedule.windows.length);
  check(windows > 0, `Igopogo windows over the night: ${windows}`);
  check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
} catch (e) { console.log('FAIL', e.message); fails++; }
await browser.close(); server.kill();
process.exit(fails ? 1 : 0);
