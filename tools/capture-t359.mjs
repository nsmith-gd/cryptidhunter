// #359 Captures: every gym teleport in gyms/oro-medonte.html (HUD and panel hidden), plus a few named views.
// node tools/capture-t359.mjs <prefix> [outDir] [ids...]   (build first: npx vite build --base=./)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const prefix = process.argv[2] ?? 'after', out = process.argv[3] || '.ballast/media/t359', only = process.argv.slice(4);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4660);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(240000);
await page.addInitScript(() => { let locked = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gymTeleport && document.querySelector('#og-ro b'));
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked);
await page.evaluate(() => { const ro = document.querySelector('#og-ro'); let p = ro; while (p && p.parentElement !== document.body) p = p.parentElement; if (p) p.style.display = 'none';
  const st = document.createElement('style'); st.textContent = 'body > div:not(#overlay) { visibility: hidden !important; } canvas { visibility: visible !important; }'; document.head.append(st); });
const ids = only.length ? only : await page.evaluate(() => Object.keys(__game.gym350.SPOTS));
const log = [];
for (const id of ids) {
  const r = await page.evaluate((id) => { __game.gymTeleport(id); const p = __game.player.position; return { x: +p.x.toFixed(1), z: +p.z.toFixed(1), y: +p.y.toFixed(2) }; }, id);
  await page.waitForTimeout(1500);
  const r2 = await page.evaluate(() => { const p = __game.player.position; return { y: +p.y.toFixed(2), x: +p.x.toFixed(1), z: +p.z.toFixed(1) }; });
  log.push({ id, ...r, after: r2 });
  await page.screenshot({ path: `${out}/${prefix}-${id}.png` });
}
console.log(JSON.stringify(log));
await browser.close(); server.kill();
