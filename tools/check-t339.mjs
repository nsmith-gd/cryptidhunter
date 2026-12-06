// #339 Choose the trip. Run: npx vite build --base=./ && node tools/check-t339.mjs [outDir]
//   A tunnel.html?play&cleared opens on the accepted debrief: the lead and 'Drive to Oro-Medonte · $75'
//   B the button lands at index.html?map=oromedonte (the car); committing the hunt charges $75 once
//   C walk to the car, E, E: the end card shows the photos taken, the $75 trip and the $600 cap
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t339';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4639);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
let failed = false;
const check = (name, ok, s) => { if (!ok) failed = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s).slice(0, 700)}`); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/tunnel.html?play&cleared`);
await page.waitForSelector('#l01-drive', { state: 'visible' });
await page.waitForTimeout(800);
const A = await page.evaluate(() => ({ lead: document.querySelector('.l01-deb-lead')?.textContent, button: document.querySelector('#l01-drive')?.textContent }));
check('A the accepted debrief: lead and Drive button', /Sidehill Gouger/.test(A.lead) && A.button === 'Drive to Oro-Medonte · $75', A);
await page.screenshot({ path: `${out}/debrief-drive.png` });
await Promise.all([page.waitForURL(/index\.html\?map=oromedonte/), page.click('#l01-drive')]);
await page.waitForFunction(() => window.__game?.expedition && document.querySelector('#prep-panel'));
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/oro-prep.png` });
const before = await page.evaluate(() => ({ cash: __game.camp.ledger.cash, trip: __game.expedition.tripCents, map: __game.mapId, prep: document.querySelector('#prep-panel').textContent.slice(0, 200) }));
await page.click('#prep-panel [data-act="commit"]');
await page.waitForFunction(() => __game.hunt.stage === 'search');
await page.mouse.click(640, 360); await page.mouse.click(640, 360);   // extra clicks into the game charge nothing more
const B = await page.evaluate((b) => ({ ...b, after: __game.camp.ledger.cash, committed: __game.expedition.committed, again: __game.expedition.commit() }), before);
B.afterAgain = await page.evaluate(() => __game.camp.ledger.cash);
check('B Oro-Medonte loads and the $75 trip is charged once', B.map === 'oromedonte' && B.trip === 7500 && B.committed && B.cash - B.after === 7500 && B.afterAgain === B.after, B);
await page.evaluate(() => { const g = __game, p = g.player, x = g.map.exit?.x ?? 0, z = g.map.exit?.z ?? 0; p.position.set(x + 1, g.map.heightAt(x + 1, z), z); g.hunt.elapsed = 999; });
await page.waitForTimeout(800);
await page.keyboard.press('KeyE'); await page.waitForTimeout(400); await page.keyboard.press('KeyE');
await page.waitForFunction(() => __game.hunt.stage === 'ended', null, { timeout: 20000 }).catch(() => {});
await page.waitForTimeout(800);
const C = await page.evaluate(() => ({ stage: __game.hunt.stage, text: __game.hunt.resultsText() }));
check('C drive away: the end card shows the photos, the $75 trip and the $600 cap', C.stage === 'ended' && /Taken/.test(C.text) && /Expenses \(trip\)\s+-\$75/.test(C.text) && /Payout cap\s+\$600 this trip/.test(C.text), C.text.split('\n').filter((l) => /Taken|Expenses|cap|Closing/.test(l)));
await page.screenshot({ path: `${out}/oro-end-card.png` });
check('no page errors', errors.length === 0, errors);
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
