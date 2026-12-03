// Look-development captures (#180). Run: npm run build && node tools/capture-lookdev.mjs [outDir] [view ...]
// A view is cam[:subject[:angle]], e.g. mid  chart  close:dweller:30  play:bigfoot:200.
// 1920x1080 viewport = the 960x540 render at an exact x2 upscale. Every art round captures here.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const [out = '.ballast/media/t180', ...views] = process.argv.slice(2);
const list = views.length ? views : ['mid', 'chart', 'close', 'play', 'slurpee', 'zellers'];
mkdirSync(out, { recursive: true });
const PORT = 4780;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
for (const v of list) {
  const [cam, subject = 'balls', angle = '30'] = v.split(':');
  await page.goto(`http://localhost:${PORT}/lookdev.html?clean&cam=${cam}&subject=${subject}&angle=${angle}`);
  await page.waitForFunction(() => window.__lookdev, null, { timeout: 60000 });
  await page.evaluate(() => window.__lookdev.ready);
  await page.waitForTimeout(800);
  const name = `lookdev-${cam}${subject !== 'balls' ? `-${subject}` : ''}`;
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log('saved', `${out}/${name}.png`);
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close();
server.kill();
