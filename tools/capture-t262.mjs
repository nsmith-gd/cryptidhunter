// #262 The creature leaves its den by its bolt hole, on the ground (it used to sink through the floor).
// Run: node tools/capture-t262.mjs <label> [outDir] [projectDir]  (after npx vite build in projectDir)
// In the tunnel creature gym: you stand in the pump-room spur 7 m from the nest; it is in its den, in sight,
// and retreats. Films five frames from your view and five from a side view, and logs the lowest its feet go.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const label = process.argv[2] || 'after';
const out = process.argv[3] || '.ballast/media/t262';
const cwd = process.argv[4] || process.cwd();
mkdirSync(out, { recursive: true });
const PORT = 4562 + (label === 'before' ? 1 : 0);
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', cwd });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(240000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const TIMES = [0, 0.3, 0.6, 0.9, 1.4];
try {
  await page.goto(`http://localhost:${PORT}/gyms/tunnel-creature.html`);
  await page.waitForFunction(() => window.__l01 && window.__tcGym);
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
  await page.waitForFunction(() => __l01.input.locked);
  await page.evaluate(() => { __tcGym.drv.auto = false; const a = document.getElementById('tc-auto'); if (a) a.checked = false; document.getElementById('tc-gym')?.style.setProperty('display', 'none'); });
  for (const view of ['player', 'side']) {
    await page.evaluate(({ view }) => {
      const g = __l01, cr = g.creature, ai = cr.ai, d = cr.dens[2];   // (20,28): the nest at the dead end of the pump-room spur
      const eye = view === 'player' ? { x: d.x, z: d.z - 7 } : { x: d.x - 1.6, z: d.z - 2.4 };
      const look = view === 'player' ? { x: d.x, z: d.z + 1.5, y: 0.5 } : { x: d.x + 1.4, z: d.z + 1.6, y: 0.45 };
      if (!g.flashlight.on) g.flashlight.toggle();   // torch on, so the den is lit
      g.input.keys.clear();
      window.__hold = () => { const p = g.player; p.position.set(eye.x, 0, eye.z); p.velocity?.set(0, 0, 0); const e = g.camera.position; p.yaw = Math.atan2(-(look.x - eye.x), -(look.z - eye.z)); p.pitch = Math.atan2(look.y - e.y, Math.hypot(look.x - e.x, look.z - e.z)); };
      cr.respawnAtVantage();
      for (let f = 0; f < 30; f++) { window.__hold(); g.sim.step(); }
      // It has just run home from you: at its nest, in sight, heading into its den.
      ai.agent.x = d.x + 0.3; ai.agent.z = d.z + 0.2; ai.agent.path = null; ai.agent.stop?.();
      ai.mesh.position.set(ai.agent.x, 0, ai.agent.z); ai.mesh.visible = true; ai.mesh.rotation.y = Math.PI;
      ai.restLeft = 30; ai.revealed = true; ai.setState('withdraw', 'you came to its nest');
      g.fear.value = 0; window.__t = 0; window.__low = 0; window.__log = [];
    }, { view });
    for (const T of TIMES) {
      const f = await page.evaluate((T) => {
        const g = __l01, ai = g.creature.ai;
        while (window.__t < T - 1e-6) { window.__hold(); g.sim.step(); window.__t += 1 / 60; if (ai.mesh.visible) window.__low = Math.min(window.__low, ai.mesh.position.y); window.__log.push(ai.state); }
        window.__hold(); g.sim.frame?.(0);
        return { t: +window.__t.toFixed(2), x: +ai.mesh.position.x.toFixed(2), z: +ai.mesh.position.z.toFixed(2), bolt: ai.bolt && { i: ai.bolt.i, done: ai.bolt.done }, state: ai.state, y: +ai.mesh.position.y.toFixed(2), visible: ai.mesh.visible, low: +window.__low.toFixed(2) };
      }, T);
      await page.waitForTimeout(100);
      await page.locator('canvas').first().screenshot({ path: `${out}/${label}-${view}-${T.toFixed(1)}.png` });
      console.log(label, view, JSON.stringify(f));
    }
  }
} finally { await browser.close(); server.kill(); }
if (errors.length) console.log('page errors', errors.slice(0, 3));
