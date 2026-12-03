// Wall lamps count as light for fear (#220 follow-up, director). Run after `npm run build`: npm run check:t220
// Stand under a lit wall lamp, torch off: fear reads light and the HUD says IN LIGHT. Step 6 m away into
// the dark: no light. The creature's lure pools (LIGHT_POOLS) don't include the wall lamps.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const PORT = 4520;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [], results = [];
page.on('pageerror', (e) => errors.push(e.message));
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 400)); };
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
try {
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=1`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay'); await page.waitForFunction(() => __l01.input.locked);
  const r = await page.evaluate(() => {
    const g = __l01; if (g.flashlight.on) g.flashlight.toggle();
    const lamp = g.LAMP_POOLS.find((p) => !g.LIGHT_POOLS.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + p.r + 1) && g.creature.grid.isWalkable(p.x, p.z));
    g.player.position.set(lamp.x, 0, lamp.z); g.sim.step(); g.sim.step();
    const lit = g.fear.lampLight(), hud = !!document.getElementById('l01-inlight');
    // 6 m away along the wall, away from any lamp or story light
    let dark = null;
    for (const [dx, dz] of [[6, 0], [-6, 0], [0, 6], [0, -6]]) { const x = lamp.x + dx, z = lamp.z + dz; if (g.creature.grid.isWalkable(x, z) && !g.LAMP_POOLS.concat(g.LIGHT_POOLS).some((p) => Math.hypot(p.x - x, p.z - z) < p.r)) { g.player.position.set(x, 0, z); g.sim.step(); dark = g.fear.lampLight(); break; } }
    return { lamps: g.LAMP_POOLS.length, lamp: { x: +lamp.x.toFixed(1), z: +lamp.z.toFixed(1) }, lit: +lit.toFixed(2), hud, dark, creaturePools: g.LIGHT_POOLS.map((p) => p.name).filter((n) => n === 'wall-lamp').length };
  });
  check('standing under a lit wall lamp, torch off, fear reads light and the HUD says IN LIGHT', r.lamps > 20 && r.lit > 0 && r.hud, r);
  check('a few metres away, in the dark, it reads no light', r.dark === 0, r);
  check("the creature's lure pools don't include the wall lamps", r.creaturePools === 0, r);
} catch (e) { check('no exception', false, String(e)); }
check('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close(); server.kill();
const fails = results.filter((x) => x.startsWith('FAIL')).length;
console.log(`\n${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
