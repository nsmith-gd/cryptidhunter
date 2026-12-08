// #386 Lake captures. Run: npx vite build --base=./ && node tools/capture-t386.mjs <outDir> <tag> [distDir] [port]
//   shoreUnder:    just under the surface off Lake shore (eyes 0.25 m under), looking out over the bed
//   overlookUnder: just under the surface off Lake overlook, looking out into the lake
//   shallowsDown:  standing in the shallows at the shore, looking down into the water
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = '.ballast/media/t386', tag = 'after', dist = '', port = '4811'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const server = spawn('npx', ['vite', 'preview', '--port', port, '--strictPort', ...(dist ? ['--outDir', dist] : [])], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 8000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(240000); page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${port}/gyms/oro-medonte.html?look=shore`);
await page.waitForFunction(() => window.__game?.gymTeleport, null, { timeout: 120000 }).catch((e) => { console.log("PAGE ERRORS", JSON.stringify(errors)); throw e; });
await page.waitForTimeout(1500); await page.mouse.click(150, 450); await page.waitForTimeout(500);
for (const shot of ['overlookUnder', 'shoreUnder', 'overlookUnder', 'shallowsDown']) {
  const info = await page.evaluate((shot) => {
    const g = __game, m = g.map, el = document.getElementById('oro-gym'); if (el) el.style.display = 'none';
    const lake = m.lake, from = shot === 'overlookUnder' ? (m.overlook ?? lake) : { x: 186, z: 24 };
    // walk from the start toward the lake centre until the water is deep enough
    const want = shot === 'shallowsDown' ? 0.55 : 1.08, dx = lake.x - from.x, dz = lake.z - from.z, L = Math.hypot(dx, dz);
    let p = null;
    for (let t = 0; t < L; t += 0.25) { const x = from.x + dx / L * t, z = from.z + dz / L * t, w = m.waterAt(x, z); if (w && w.kind === 'lake' && w.depth >= want) { p = { x, z, w }; break; } }
    const gy = m.heightAt(p.x, p.z);
    g.gym350.SPOTS.probe = { name: 'p', x: p.x, z: p.z, look: [lake.x, lake.z], pitch: shot === 'shallowsDown' ? -0.75 : -0.08, exact: true };
    g.gymTeleport('probe'); g.loadout?.hands?.stowAll?.('capture');
    g.player.eyeOverride = shot === 'shallowsDown' ? null : p.w.surface - 0.25 - gy;
    if (g.player.eyeOverride != null) g.player.eyeHeight = g.player.eyeOverride;
    for (let i = 0; i < 60; i++) { if (shot !== 'shallowsDown') g.player.eyeOverride = g.player.eyeHeight = p.w.surface - 0.25 - gy; g.sim.step(); }
    g.player.pitch = shot === 'shallowsDown' ? -0.75 : -0.08;
    g.sim.frame(0);
    return { x: p.x.toFixed(1), z: p.z.toFixed(1), depth: p.w.depth.toFixed(2), cam: g.camera.position.y.toFixed(2), surface: p.w.surface, mode: g.lake?.aquatic.mode };
  }, shot);
  await page.screenshot({ path: `${out}/${tag}-${shot}.png` });
  console.log('saved', tag, shot, JSON.stringify(info));
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
await browser.close();
server.kill();
