// Tunnel Monster design sheet renders (#175). Run: node tools/capture-t175.mjs [outDir]
// Starts the Vite dev server, opens lookdev/tunnel-monster-sheet.html and saves every sheet view.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t175';
mkdirSync(out, { recursive: true });
const PORT = 4675;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 820, height: 1100 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/lookdev/tunnel-monster-sheet.html`);
await page.waitForFunction(() => window.__sheet, null, { timeout: 90000 });
const names = await page.evaluate(() => __sheet.names);
for (const n of names) {
  const el = await page.evaluate((n) => __sheet.shot(n), n);
  await page.waitForTimeout(150);
  await page.locator(el === 'trace' ? '#trace' : '#view').screenshot({ path: `${out}/${n}.png` });
  console.log('saved', n);
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close();
server.kill();
