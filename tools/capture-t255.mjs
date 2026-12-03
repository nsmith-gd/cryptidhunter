// #255 captures: the title screen art.
//   title-1080 / title-768   the title at 1920x1080 and 1366x768 (fresh save: Continue greyed)
//   eyes-open / eyes-closed  a close crop of the tunnel mouth, before and during a blink (x4, nearest)
//   keys                     arrow keys move focus down the entries (focus ring on SETTINGS)
//   premise-1                New Career -> the first premise card with the neighbour's photo
// Run: node tools/capture-t255.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t255';
mkdirSync(out, { recursive: true });
const PORT = 4855;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [], log = {};
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
let t0 = Date.now();
await page.goto(`http://localhost:${PORT}/`);
await page.waitForFunction(() => window.__titleArt, null, { timeout: 30000 });
log.titleReadyMs = Date.now() - t0;
await page.screenshot({ path: `${out}/t255-title-1080.png` });
// Eyes: a close crop, open, then mid-blink.
const crop = async (name) => {
  const png = await page.evaluate(() => {
    const src = document.getElementById('title-art'), c = document.createElement('canvas'); c.width = 480; c.height = 240;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(src, 340, 380, 120, 60, 0, 0, 480, 240); return c.toDataURL('image/png');
  });
  writeFileSync(`${out}/t255-${name}.png`, Buffer.from(png.split(',')[1], 'base64'));
};
await crop('eyes-open');
await page.evaluate(() => window.__titleArt.blink());
await page.waitForTimeout(90);
await crop('eyes-closed');
// Count real blinks over 30 s of the title as it runs (the director's 30 s look).
await page.waitForTimeout(400);
const b0 = await page.evaluate(() => window.__titleArt.blinks);
await page.waitForTimeout(30000);
log.blinksIn30s = (await page.evaluate(() => window.__titleArt.blinks)) - b0;
// Keys: arrows move focus (fresh save: New career is focused first; Down goes to Settings).
await page.keyboard.press('ArrowDown');
log.focusAfterDown = await page.evaluate(() => document.activeElement?.id);
await page.screenshot({ path: `${out}/t255-keys.png` });
await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
log.focusAfterWrap = await page.evaluate(() => document.activeElement?.id);
await page.keyboard.press('ArrowUp');
await page.keyboard.press('Enter');   // Quit -> the quit screen
await page.waitForTimeout(400);
log.enterOnQuit = await page.evaluate(() => !!document.getElementById('quit-screen'));
await page.setViewportSize({ width: 1366, height: 768 });
await page.goto(`http://localhost:${PORT}/`);
await page.waitForFunction(() => window.__titleArt);
await page.screenshot({ path: `${out}/t255-title-768.png` });
// New career -> premise card 1.
await page.setViewportSize({ width: 1920, height: 1080 });
await page.goto(`http://localhost:${PORT}/`);
await page.waitForFunction(() => window.__titleArt);
await page.click('#new-career');
await page.waitForSelector('.l01-premise', { timeout: 180000 });
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/t255-premise-1.png` });
writeFileSync(`${out}/t255-checks.json`, JSON.stringify(log, null, 1));
console.log(JSON.stringify(log));
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close(); process.kill(-server.pid);
