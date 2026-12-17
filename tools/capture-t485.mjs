// #485 The trail signs name the trailhead parking, never the car: the signs whose boards point home.
// Run: npx vite build --base=./ && node tools/capture-mmxqjdh6t.mjs <outDir> <prefix>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = 'captures'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4891);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(1800000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?seed=1&t=16:00`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
await page.addStyleTag({ content: 'body > div:not(#game-root):not(:has(canvas)) { visibility: hidden !important; } #oro-gym { display: none !important; }' });
const signs = await page.evaluate(() => window.__game.map.signs?.map?.((s) => ({ x: s.x, z: s.z, here: s.here, boards: s.boards.map((b) => ({ dir: b.dir, lines: b.lines.map((l) => `${l.name} ${Math.round(l.m)} m`), home: b.home })) })) ?? null);
console.log(JSON.stringify(signs));
const res = [];
for (const s of (signs ?? []).filter((s) => s.boards.some((b) => b.home)).sort((a, b) => (b.here ? 1 : 0) - (a.here ? 1 : 0)).slice(0, 3)) {
  const b = s.boards.find((b) => b.home);
  await page.evaluate(({ s, b }) => {
    const G = window.__game; G.gym361.holdClock(16 * 60); G.daylight?.snap?.();
    // stand 3.2 m out along the home board's arrow, a little to the side, looking back at the board
    const a = b.dir + 0.5, x = s.x + Math.sin(a) * 3.2, z = s.z + Math.cos(a) * 3.2, H = G.map.heightAt;
    G.player.position.set(x, H(x, z), z); G.player.velocity.set(0, 0, 0);
    G.player.yaw = Math.atan2(-(s.x - x), -(s.z - z)); G.player.pitch = 0.05;
  }, { s, b });
  await page.waitForTimeout(5000);
  const name = (s.here ?? `junction-${Math.round(s.x)}-${Math.round(s.z)}`).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  await page.screenshot({ path: `${out}/sign-${name}.png` });
  res.push({ name, boards: s.boards.map((x) => x.lines.join(' / ')) }); console.log('shot', name);
}
writeFileSync(`${out}/signs.json`, JSON.stringify({ all: signs, shot: res }, null, 1));
await browser.close(); server.kill();
console.log('errors', errors.length, errors.slice(0, 3));
