// #316 The desk computer's HUNTS and SHOP apps in gyms/apartment.html (same cards and rows as the start screen).
import { createServer } from 'vite';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2] ?? '.ballast/media/t316';
const prefix = process.argv[3] ?? 'after';
const server = await createServer({ server: { port: 4817 }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
for (const [w, h] of [[1920, 1080], [1280, 720]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto('http://localhost:4817/gyms/apartment.html');
  await page.waitForFunction(() => window.__apt?.screens, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  for (const app of ['hunts', 'shop']) {
    await page.evaluate((a) => { const s = window.__apt.screens; s.show('computer'); s.openApp?.(a); }, app);
    await page.waitForTimeout(400);
    if (app === 'shop') await page.hover('#st-use .cs-row').catch(() => {});
    await page.screenshot({ path: `${out}/${prefix}-computer-${app}-${h}p.png` });
  }
  await page.close();
}
await browser.close(); await server.close();
