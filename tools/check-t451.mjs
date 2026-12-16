// #451 The Igopogo gym in the real build: it loads on the Point at night with the panel; Skip brings it up; a photo of
// the head and neck registers as 'Igopogo' with a score; shore noise above diveNoise during a window makes it withdraw
// and the trace log print 'withdraw: noisy shore'; 16× speeds the clock; teleports land on the named places.
// Run: npx vite build --base=./ && node tools/check-t451.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t451';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4751);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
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
const until = (fn, ms = 120000) => page.waitForFunction(fn, null, { timeout: ms, polling: 200 });
const logText = () => page.evaluate(() => document.querySelector('#igo-log').textContent);
try {
  await page.goto(`http://localhost:${PORT}/gyms/igopogo.html?seed=7`);
  await until(() => window.__game?.igopogoGym && document.querySelector('#igo-ro b'));
  await page.waitForTimeout(1500);
  await page.click('#overlay');
  await until(() => __game.input.locked, 60000);
  const start = await page.evaluate(() => { const G = __game, P = G.player.position, pt = G.map.observation.find((o) => o.id === 'point'); return { d: Math.hypot(P.x - pt.x, P.z - pt.z), seed: document.querySelector('#igo-seed').value, ro: document.querySelector('#igo-ro').innerText }; });
  check(start.d < 2 && start.seed === '7', `starts on the Point, seed ${start.seed}`);
  check(/State/.test(start.ro) && /Next zone/.test(start.ro) && /rises in \d+ s/.test(start.ro) && /Heard there/.test(start.ro) && /Last photo/.test(start.ro), 'readouts: state, next zone with countdown, noise heard, last photo');
  await page.screenshot({ path: `${out}/1-on-the-point.png` });
  // skip: it comes up within a few seconds
  await page.evaluate(() => __game.igopogoGym.skipToWindow());
  await until(() => __game.igopogo.schedule.state === 'up' && __game.igopogo.riseLevel > 0.95, 90000);
  check(/surface/.test(await logText()), 'Skip to next window: it surfaces, and the log prints "surface"');
  // photograph the head and neck: aim at the head, raise the camera (right mouse), click
  await page.evaluate(() => {
    const G = __game, c = G.igopogo.subject().center, e = G.camera.position;
    G.player.yaw = Math.atan2(-(c.x - e.x), -(c.z - e.z)); G.player.pitch = Math.atan2(c.y - 0.5 - e.y, Math.hypot(c.x - e.x, c.z - e.z));
  });
  await page.waitForTimeout(400);
  await page.mouse.down({ button: 'right' }); await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/2-viewfinder-head-and-neck.png` });
  await page.mouse.down({ button: 'left' }); await page.waitForTimeout(80); await page.mouse.up({ button: 'left' });
  await page.waitForTimeout(800);
  await page.mouse.up({ button: 'right' }); await page.waitForTimeout(600);
  const shot = await page.evaluate(() => ({ last: __game.photo.log.at(-1), ro: document.querySelector('#igo-ro').innerText }));
  check(shot.last?.subject === 'Igopogo' && /Last photo\s+Igopogo · score \d+/.test(shot.ro), `photo from the Point registers: ${shot.ro.match(/Last photo\s+(.*)/)?.[1]}`);
  await page.screenshot({ path: `${out}/3-photo-registered.png` });
  // noise during a window: it withdraws, 'withdraw: noisy shore'
  if (await page.evaluate(() => __game.igopogo.schedule.state !== 'up')) { await page.evaluate(() => __game.igopogoGym.skipToWindow()); await until(() => __game.igopogo.schedule.state === 'up', 90000); }
  await page.evaluate(() => { const s = document.querySelector('#igo-gym input[data-i="10"]'); s.value = '0.9'; s.dispatchEvent(new Event('input', { bubbles: true })); });
  await until(() => __game.igopogo.schedule.state === 'down', 30000);
  const log = await logText();
  check(/withdraw @\w+: noisy shore/.test(log), `shore noise above diveNoise: it withdraws (${log.trim().split('\n').filter((l) => /withdraw/.test(l)).at(-1)})`);
  await page.waitForTimeout(800);
  const st = await page.evaluate(() => document.querySelector('#igo-ro').innerText.match(/State\s+(\w+)/)?.[1]);
  check(st === 'WARY', `after withdrawing it reads WARY (${st})`);
  await page.screenshot({ path: `${out}/4-withdraw-noisy-shore.png` });
  await page.evaluate(() => { const s = document.querySelector('#igo-gym input[data-i="10"]'); s.value = '0'; s.dispatchEvent(new Event('input', { bubbles: true })); });
  // clap: a burst heard at the zone
  await page.evaluate(() => __game.igopogoGym.clap()); await page.waitForTimeout(400);
  check(await page.evaluate(() => /CLAP/.test(document.querySelector('#igo-ro').innerText)), 'Clap makes a burst of noise (readout shows CLAP)');
  // 16×: the clock runs faster
  const t0 = await page.evaluate(() => __game.hunt.elapsed);
  await page.evaluate(() => document.querySelector('#igo-gym button[data-scale="16"]').click()); await page.waitForTimeout(3000);
  const t1 = await page.evaluate(() => __game.hunt.elapsed);
  await page.evaluate(() => document.querySelector('#igo-gym button[data-scale="1"]').click()); await page.waitForTimeout(3000);
  const t2 = await page.evaluate(() => __game.hunt.elapsed);
  check(t1 - t0 > 4 * (t2 - t1), `16× runs the clock faster (${(t1 - t0).toFixed(1)} s vs ${(t2 - t1).toFixed(1)} s in 3 s)`);
  // teleports
  const tps = await page.evaluate(() => ['westDune', 'eastRocks', 'openBeach', 'point'].map((id) => { __game.igopogoGym.teleport(id); const P = __game.player.position, p = [...__game.map.observation, ...__game.map.camps].find((q) => q.id === id); return Math.hypot(P.x - p.x, P.z - p.z) < 1; }));
  check(tps.every(Boolean), 'teleports: West Dune, East Rocks, Open Beach, the Point');
  await page.screenshot({ path: `${out}/5-panel-and-log.png` });
  check(errors.length === 0, `no page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
} catch (e) { console.log('FAIL', e.message); fails++; }
await browser.close(); server.kill();
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
