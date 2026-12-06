// #336 The BUILT game (dist/, base ./): developer.html lists Level 2, and index.html?map=oromedonte opens straight
// into Oro-Medonte at the car. node tools/capture-t336.mjs (run `npx vite build --base=./` first)
import { preview } from 'vite';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = '.ballast/media/t336';
const server = await preview({ preview: { port: 4836 }, build: { outDir: 'dist' }, logLevel: 'error' });
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => { Element.prototype.requestPointerLock = function () { const el = this; Object.defineProperty(document, 'pointerLockElement', { get: () => el, configurable: true }); document.dispatchEvent(new Event('pointerlockchange')); }; });
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto('http://localhost:4836/developer.html');
await page.waitForTimeout(1500);
const entry = await page.$eval('#gym-level2', (a) => ({ text: a.textContent, href: a.getAttribute('href') }));
const slope = await page.$eval('#gym-oro-slope', (a) => ({ text: a.textContent, pending: a.classList.contains('pending') }));
await page.screenshot({ path: `${out}/developer-page.png`, fullPage: true });
await page.click('#gym-level2');
await page.waitForFunction(() => window.__game?.overlay, null, { timeout: 90000 });
await page.waitForTimeout(3000);
await page.screenshot({ path: `${out}/level2-start-screen.png` });
await page.mouse.click(640, 600);
await page.waitForTimeout(6000);
const url = page.url();
const body = await page.evaluate(() => document.body.innerText);
await page.screenshot({ path: `${out}/level2-arrival.png` });
console.log(JSON.stringify({ entry, slope, url, hasObjective: /Sidehill Gouger/.test(body) && /dusk/i.test(body), mainMenu: /PLAY|CONTINUE/.test(body.slice(0, 200)), errs }, null, 1));
console.log(body.slice(0, 600));
console.log('committed', await page.evaluate(() => window.__game.expedition.committed), 'overlay hidden', await page.evaluate(() => window.__game.overlay.classList.contains('hidden')));
await browser.close(); server.httpServer.close();
