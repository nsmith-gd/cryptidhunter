// #358 Captures: the stream in its channel seen from the bank, and the lake shelving away from the shore.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t358', PORT = 4659;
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
await page.evaluate(() => { const ro = document.querySelector('#og-ro'); let p = ro; while (p && p.parentElement !== document.body) p = p.parentElement; if (p) p.style.display = 'none'; });
const shot = async (name, fn) => { await page.evaluate(fn); await page.waitForTimeout(1200); await page.screenshot({ path: `${out}/${name}.png` }); };
// On the stream's east bank, 6 m off, looking down into the channel and up it.
for (const [name, t, side] of [['stream-channel-bank', 0.35, 1], ['stream-channel-bank-2', 0.6, -1]]) await shot(name, `(() => { const g = __game, c = g.map.creek, a = c[1], b = c[2], t = ${t};
  const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, l = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / l * ${side}, nz = (b.x - a.x) / l * ${side};
  const p = g.player, px = x + nx * 6, pz = z + nz * 6; p.position.set(px, g.map.heightAt(px, pz), pz); p.velocity.set(0, 0, 0);
  const lx = x - nx * 2 + (a.x - b.x) / l * 8, lz = z - nz * 2 + (a.z - b.z) / l * 8; p.yaw = Math.atan2(-(lx - px), -(lz - pz)); p.pitch = -0.35; })()`);
await shot('lake-shore-wading-in', `(() => { __game.gymTeleport('shore'); const p = __game.player; p.pitch = -0.15; })()`);
await browser.close(); server.kill();
