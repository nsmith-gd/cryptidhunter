// #426 The dusk-into-night strip: meadow, trail and shore look spots at 6:00, 7:00, 7:40 and 8:15 PM (torch off, then
// on at 8:15). node tools/capture-t426.mjs <outDir> [prefix]
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2], pre = process.argv[3] ?? 'after', PORT = Number(process.env.PORT ?? 4926); mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(300000);
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai`);
await page.waitForFunction(() => window.__game?.gym361); await page.waitForTimeout(1500); await page.click('#overlay'); await page.waitForTimeout(1500);
const times = (process.env.TIMES ?? '18:00,19:00,19:40,20:15').split(',');
for (const spot of (process.env.SPOTS ?? 'meadow,trail,shore').split(',')) for (const t of times) for (const torch of t === times.at(-1) ? [false, true] : [false]) {
  await page.evaluate(([s, t, torch]) => { const g = __game, G = g.gym361; G.goLook(s, { t: G.parseT(t) }); g.flashlight.on = torch; g.flashlight.setLit?.(torch); const p = document.querySelector('#oro-gym'); if (p) p.style.display = 'none'; }, [spot, t, torch]);
  await page.waitForTimeout(5000);
  await page.screenshot({ path: `${out}/${pre}-${spot}-${t.replace(':', '')}${torch ? '-torch' : ''}.png` });
  console.log(spot, t, torch ? 'torch' : '');
}
await browser.close(); await server.close();
