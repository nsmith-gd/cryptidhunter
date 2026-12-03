// #253 captures: the briefing while the kit is being got together (the progress line, no "Click to start"
// yet), then once it is ready. Cards clicked through fast so the warm-up is still going at the briefing.
// Run: npm run build && node tools/capture-t253.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = '.ballast/media/t253', PORT = 4758;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(300000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/tunnel.html?play`);
await page.waitForFunction(() => /Click, Space or E/.test(document.body.innerText), null, { timeout: 240000 });
for (let i = 0; i < 4; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(150); }
await page.waitForFunction(() => { const e = document.getElementById('l01-warmup'); return e && /[3-9]\d%/.test(e.textContent); }, null, { timeout: 60000, polling: 50 }).catch(() => {});
const line = await page.evaluate(() => document.getElementById('l01-start')?.textContent);
await page.screenshot({ path: `${out}/t253-briefing-getting-kit-together.png` });
await page.mouse.click(480, 300);   // clicking early does nothing yet
const early = await page.evaluate(() => ({ locked: window.__l01.input.locked, hidden: document.getElementById('l01-overlay').classList.contains('hidden') }));
await page.waitForFunction(() => window.__l01.warmup.ready, null, { timeout: 60000 });
await page.screenshot({ path: `${out}/t253-briefing-click-to-start.png` });
console.log(JSON.stringify({ line, early, ready: await page.evaluate(() => document.getElementById('l01-start')?.textContent), report: await page.evaluate(() => window.__l01.warmup.report) }));
console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 3))}` : 'no page errors');
await browser.close(); server.kill();
