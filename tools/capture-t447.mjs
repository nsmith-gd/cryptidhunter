// #447 Level 3 from the Developer page: the start at the pull-off (tent and fire kit in slots 1-2), the field map title, walking back to the van and the road exit's debrief ($150 trip, $1,200 cap).
// (2) crouch-creep at it from 15 m across open ground, (3) the same through the meadow's tall grass. Stills of the
// rear-up and the charge, the hidden eye, and log.json with each run's closest approach and what it did.
// Run: npx vite build --base=./ && node tools/capture-t422.mjs <outDir>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = '.ballast/media/t447'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4747);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(300000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const log = {};
const ONLY = process.env.RUNS;
try {
  await page.addInitScript(() => {
    let locked = null;
    Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
    Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
    Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  });
  await page.goto(`http://localhost:${PORT}/developer.html`);
  await page.waitForTimeout(1500);
  log.entry = await page.evaluate(() => { const a = [...document.querySelectorAll('a')].find((x) => /Level 3/.test(x.textContent)); return a ? { text: a.textContent.trim(), href: a.getAttribute('href') } : null; });
  console.log('entry', JSON.stringify(log.entry));
  await page.screenshot({ path: `${out}/1-developer-page.png` });
  await page.goto(`http://localhost:${PORT}/${log.entry?.href ?? 'index.html?map=simcoe&dev'}`);
  await page.waitForFunction(() => window.__game?.hunt, null, { timeout: 240000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${out}/2-briefing.png` });
  log.start = await page.evaluate(() => { const g = __game, p = g.player.position, ex = g.hunt.constructor ? null : null;
    return { map: g.mapId, slots: g.loadout.slots.slice(0, 2), player: { x: +p.x.toFixed(1), z: +p.z.toFixed(1) }, stage: g.hunt.stage, trip: g.expedition?.tripCents, overlay: !document.getElementById('overlay')?.classList.contains('hidden') }; });
  console.log('start', JSON.stringify(log.start));
  // set off: commit the prep panel if it's there, then click into play
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /COMMIT/i.test(x.textContent) && x.offsetParent); b?.click(); });
  await page.waitForTimeout(1000);
  await page.click('#overlay').catch(() => {});
  await page.waitForTimeout(1500);
  log.after = await page.evaluate(() => ({ stage: __game.hunt.stage, locked: __game.input.locked, money: __game.camp.state.money }));
  console.log('after start', JSON.stringify(log.after));
  await page.screenshot({ path: `${out}/3-start-at-car.png` });
  // field map
  await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM' })));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/4-field-map.png` });
  log.mapTitle = await page.evaluate(() => document.body.innerText.match(/LAKE SIMCOE|PINE HOLLOW/)?.[0] ?? null);
  await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM' })));
  await page.waitForTimeout(800);
  // walk off a bit, let the minimum time pass, then walk back into the van's ring
  await page.evaluate(() => { const g = __game; g.hunt.elapsed = Math.max(g.hunt.elapsed, 200); });
  await page.evaluate(() => { const g = __game, p = g.player; p.position.x += 25; });
  await page.waitForTimeout(800);
  await page.evaluate(() => { const g = __game, p = g.player, ex = g.hunt; const E = window.__exit ?? null; });
  await page.evaluate(() => { const g = __game, p = g.player; const e = g.map.exit; p.position.set(e.x, g.map.heightAt ? g.map.heightAt(e.x, e.z) : 0, e.z); });
  await page.waitForTimeout(1500);
  log.zone = await page.evaluate(() => __game.hunt.inZone);
  await page.screenshot({ path: `${out}/5-at-the-van.png` });
  for (let i = 0; i < 2; i++) { await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH' }))); await page.waitForTimeout(1500); }
  log.end = await page.evaluate(() => ({ stage: __game.hunt.stage, outcome: __game.hunt.outcome, text: document.body.innerText.match(/DEBRIEF[\s\S]{0,600}/)?.[0] ?? null }));
  console.log('end', JSON.stringify(log.end));
  await page.screenshot({ path: `${out}/6-debrief.png` });
} finally {
  writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
  await browser.close();
  try { process.kill(-server.pid); } catch {}
}
