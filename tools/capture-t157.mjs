// Lake Simcoe art pass captures (#157). Run: node tools/capture-t157.mjs [outDir]
// Framed like the director's "slurpee run" target: eye-level night shots with a practical light.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t157';
mkdirSync(out, { recursive: true });
const PORT = 4557;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = async (name, wait = 2500) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${name}.png` }); console.log('shot', name); };

await page.goto(`http://localhost:${PORT}/?map=simcoe&simpaused&nodebugai&nozones&seed=7`);
await page.waitForFunction(() => window.__game?.fieldCamp, null, { timeout: 180000 });
const P = await page.evaluate(() => {
  const g = __game;
  g.overlay.classList.add('hidden'); g.input.locked = true; g.hunt.start();
  window.steps = (n) => { for (let i = 0; i < n; i++) g.sim.step(); };
  window.__stand = (x, z, yaw = 0, pitch = -0.05) => { const p = g.player; p.position.set(x, g.map.heightAt(x, z), z); p.velocity.set(0, 0, 0); p.yaw = yaw; p.pitch = pitch; steps(2); g.night?.sky.position.set(x, g.map.heightAt(x, z) + 1.6, z); };
  window.__faceTo = (x, z, tx, tz, ty = null) => { const y = g.map.heightAt(x, z) + 1.6;
    __stand(x, z, Math.atan2(-(tx - x), -(tz - z)), ty == null ? -0.05 : Math.atan2(ty - y, Math.hypot(tx - x, tz - z))); };
  for (const el of document.body.children) if (el !== g.renderer.domElement) el.style.visibility = 'hidden';
  if (g.flashlight.on) g.flashlight.toggle();
  const m = g.map;
  return { point: m.observation[0], east: m.observation[2], zones: m.surfacing, camps: m.camps, park: m.landmarks.parking, kit: m.forestKit };
});
console.log('kit', JSON.stringify(P.kit));
await page.evaluate(({ o, z }) => __faceTo(o.x, o.z + 3, z.x, z.z, 0.5), { o: P.point, z: P.zones[1] });
await shot('01-the-point-long-view-over-the-bay');
await page.evaluate(({ o, z }) => __faceTo(o.x - 2, o.z + 1, z.x, z.z, 0.6), { o: P.point, z: P.zones[0] });
await shot('02-from-the-point-west-over-the-reeds');
await page.evaluate(({ c }) => __faceTo(c.x + 6, c.z + 7, c.x, c.z - 3, 0.4), { c: P.camps[0] });
await shot('03-cedar-cove');
await page.evaluate(({ c }) => __faceTo(c.x + 5, c.z + 6, c.x - 3, c.z - 6, 0.8), { c: P.camps[1] });
await shot('04-rock-shelf-granite-ridge');
await page.evaluate(({ c }) => __faceTo(c.x - 4, c.z + 5, c.x + 4, c.z - 22, 0.4), { c: P.camps[2] });
await shot('05-open-beach');
await page.evaluate(({ p }) => __faceTo(p.x - 4, p.z - 6, p.x + 4, p.z + 3, 1.0), { p: P.park });
await shot('06-parking-sodium-lamp-and-trailhead');
await page.evaluate(({ p }) => __faceTo(p.x - 18, p.z - 22, p.x - 30, p.z - 40, 2.5), { p: P.park });
await shot('07-woods-loop-birch-and-pine');
await page.evaluate(() => { const g = __game; g.flashlight.toggle(); });
await page.evaluate(({ p }) => __faceTo(p.x - 18, p.z - 22, p.x - 30, p.z - 40, 1.2), { p: P.park });
await shot('08-woods-by-flashlight');
await page.evaluate(() => { const g = __game; if (g.flashlight.on) g.flashlight.toggle(); g.player.update = () => {}; g.camera.position.set(-20, 30, 40); g.camera.lookAt(6, 2, -30); g.night?.sky.position.copy(g.camera.position); });
await shot('09-overview-from-above');
console.log('errors', JSON.stringify(errors));
await browser.close();
server.kill();
console.log('EXIT');
process.exit(0);
