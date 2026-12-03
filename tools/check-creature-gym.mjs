// #202: drives gyms/tunnel-creature.html headless: presses every force button, then pushes swipe damage
// and cooldown and checks health never drops below the floor. node tools/check-creature-gym.mjs <outDir> (after vite build)
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'node:child_process';
const out = process.argv[2];
const srv = spawn('npx', ['vite', 'preview', '--port', '4202', '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const pg = await b.newPage({ viewport: { width: 1600, height: 900 } });
const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
await pg.goto('http://localhost:4202/gyms/tunnel-creature.html', { waitUntil: 'load' });
await pg.waitForFunction(() => window.__tcGym, null, { timeout: 60000 });
// dismiss any start screen

await pg.evaluate(() => { const i = window.__l01.input; Object.defineProperty(i, 'locked', { get: () => true, set() {}, configurable: true }); for (const e of document.querySelectorAll('#l01-overlay, .l01-screen, #back-to-menu')) e.style.display = 'none'; }); await pg.waitForTimeout(1500);
const st = () => pg.evaluate(() => { const g = window.__tcGym, d = g.drv, L = window.__l01; return { active: d.active && `${d.active.kind}:${d.active.phase}`, ai: L.creature.ai.state, vis: L.creature.ai.mesh.visible, health: Math.round(L.health), fear: Math.round(L.fear.value), t: L.simTime.toFixed(1), ev: d.events.map((e) => e.type).join(',') }; });
console.log('start', await st());
await pg.evaluate(() => { window.__tcGym.drv.auto = false; });
for (const f of ['stalk', 'lamp-out', 'debris', 'crossing', 'growl', 'warning', 'charge:pull-up', 'charge:swipe']) {
  await pg.click(`[data-force="${f}"]`);
  await pg.waitForTimeout(500);
  console.log(f, await st());
  await pg.screenshot({ path: `${out}/gym-${f.replace(':', '-')}.png` });
  await pg.waitForTimeout(3500);
}
// floor test: big damage, zero cooldown, several swipes
await pg.evaluate(() => { const B = window.__tcGym.B; B.swipeDamage = 100; B.swipeCooldown = 0; B.healthFloor = 30; window.__l01.health = 100; });
const hs = [];
for (let i = 0; i < 4; i++) { await pg.click('[data-force="charge:swipe"]'); await pg.waitForTimeout(4500); hs.push(Math.round(await pg.evaluate(() => window.__l01.health))); }
console.log('health after 4 swipes at damage 100, floor 30:', hs);
await pg.screenshot({ path: `${out}/gym-floor-test.png` });
console.log('errors', errs.slice(0, 5));
await b.close(); srv.kill();
