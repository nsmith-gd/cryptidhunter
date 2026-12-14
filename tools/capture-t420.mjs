import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2], PORT = Number(process.env.PORT ?? 4922); mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(300000);
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai`);
await page.waitForFunction(() => window.__game?.gymTeleport); await page.waitForTimeout(1500); await page.click('#overlay'); await page.waitForTimeout(1500);
for (const spot of (process.env.SPOTS ?? 'meadow,overlook').split(',')) for (const [on, dens] of [[false, 1], [true, 1], [true, 0], [false, 0]]) {
  const st = await page.evaluate(([s, on, dens]) => { const g = __game; g.gym361?.holdClock(g.gym361.LOOK_TIME.day); g.kitCull?.setEnabled(on); g.woods?.setDensity(dens); g.gymTeleport(s); g.player.velocity.set(0, 0, 0); const p = document.querySelector('#oro-gym'); if (p) p.style.display = 'none'; return g.kitCull?.stats; }, [spot, on, dens]);
  await page.waitForTimeout(9000);
  await page.screenshot({ path: `${out}/${spot}-${on ? 'near-only' : 'draw-all'}-critters${dens}.jpg`, quality: 85 });
  console.log(spot, on ? 'near-only' : 'draw-all', 'critters', dens, '|', (await page.textContent('#og-fps')).replace(/\n/g, ' | '));
}
await browser.close(); await server.close();
