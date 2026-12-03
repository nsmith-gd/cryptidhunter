// L01 fear meter (#168), in the real play-test build (tunnel.html?play, a fresh session career):
// FEAR jumps when the stair caves in behind you, climbs with the torch off in the dark, climbs faster
// with the creature showing itself close by, falls with the torch on and falls faster in the grate's
// streetlight; above 35 the view sways. Run: npm run build && node tools/check-t168.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t168';
mkdirSync(out, { recursive: true });
const PORT = 4468;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 680 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`);

await page.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101`);
await page.evaluate(() => sessionStorage.clear());
await page.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101`);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
await page.waitForTimeout(800);
await page.click('#l01-overlay'); await page.waitForTimeout(200);    // the newsletter -> the briefing
await page.evaluate(() => {
  const L = __l01;
  L.renderer.setAnimationLoop(null);
  L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden');
  window.steps = (secs) => { for (let i = 0; i < Math.round(secs * 60); i++) L.sim.step(); L.sim.frame(0); };
  window.standAt = (cx, cy) => { const T = L.THREE; const x = (cx - 32 + 0.5) * 4, z = (cy - 24 + 0.5) * 4; L.player.position.set(x, 0, z); L.player.velocity?.set?.(0, 0, 0); };
  window.read = () => ({ fear: +L.fear.value.toFixed(1), band: document.querySelector('#l01-hud').innerText.split('\n').slice(0, 2).join(' '), torch: L.flashlight.on, lamp: +L.fear.lampLight().toFixed(2), collapsed: L.collapsed, sway: +(L.fear.swaySpeed ?? 0).toFixed(2) });
  // Keep the creature out of the way unless a step places it.
  L.creature.update = () => {}; L.creature.mesh.visible = false;
  steps(1);
});
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });

// 1. The stair collapse: walk away from the foot of the stair (torch on) -> the bar jumps.
const before = await page.evaluate(() => { standAt(32, 3); steps(0.5); return read(); });
const collapse = await page.evaluate(() => { standAt(32, 6); steps(1 / 60); const r = read(); steps(0.3); return r; });
await shot('01-stair-collapse-fear-jumps');
check('the stair caving in makes FEAR jump at once', collapse.collapsed && collapse.fear - before.fear >= 30, { before, collapse });

// 2. Torch off in the dark corridor: FEAR climbs (and the label moves on from calm).
const darkStart = await page.evaluate(() => { __l01.fear.value = 10; __l01.flashlight.toggle(); steps(1 / 60); return read(); });
const dark10 = await page.evaluate(() => { steps(10); return read(); });
await shot('02-torch-off-in-the-dark-fear-climbs');
check('torch off away from the beat lights: FEAR climbs', !darkStart.torch && darkStart.lamp === 0 && dark10.fear - darkStart.fear >= 30, { darkStart, dark10 });
const dark25 = await page.evaluate(() => { steps(15); return read(); });
check('it reaches terrified if you stay in the dark, and the view sways above 35', dark25.band.includes('terrified') && dark25.sway > 0, { dark25 });
await shot('03-terrified-in-the-dark');

// 3. Torch back on: FEAR falls.
const on0 = await page.evaluate(() => { __l01.fear.value = 60; __l01.flashlight.toggle(); steps(1 / 60); return read(); });
const on10 = await page.evaluate(() => { steps(10); return read(); });
check('torch back on: FEAR falls', on0.torch && on10.fear < on0.fear - 15, { on0, on10 });

// 4. Under the grate's streetlight (torch off): falls faster than the torch alone.
const g0 = await page.evaluate(() => { __l01.flashlight.toggle(); standAt(58, 20); __l01.fear.value = 60; steps(1 / 60); return read(); });
const g10 = await page.evaluate(() => { steps(10); return read(); });
await shot('04-under-the-grate-light-fear-falls');
check('standing in the grate light: FEAR falls faster than with the torch', g0.lamp > 0.5 && (g0.fear - g10.fear) > (on0.fear - on10.fear) + 20, { g0, g10, torchDrop: +(on0.fear - on10.fear).toFixed(1) });
const a10 = await page.evaluate(() => { standAt(27, 24); __l01.fear.value = 60; steps(10); return read(); });
check('the warm steam alcove calms you too (torch off)', a10.fear < 30, { a10 });

// 5. The creature showing itself close by, in the dark: FEAR climbs faster than the dark alone.
const c = await page.evaluate(() => {
  const L = __l01; standAt(32, 6); L.fear.value = 0; steps(1 / 60);
  // #189: it frightens you while it WATCHES you: out (lingering), close, and you not looking at it.
  const m = L.creature.mesh, p = L.player.position, ai = L.creature.ai; m.visible = true; m.position.set(p.x, 0, p.z - 9);
  ai.agent.x = p.x; ai.agent.z = p.z - 9; ai.agent.path = null; ai.setState('linger', 'check'); ai.lingerLeft = 99; ai.revealed = true; ai.windows = 99; ai.grateShown = true;
  L.player.yaw = Math.PI; L.player.pitch = 0;   // facing away from it
  const f0 = L.fear.value; steps(3); const near = L.fear.value - f0;
  m.visible = false; L.fear.value = 0; steps(3); const alone = L.fear.value;
  return { near: +near.toFixed(1), alone: +alone.toFixed(1) };
});
check('the creature watching you from close by makes FEAR climb faster than the dark alone (it never attacks)', c.near > c.alone * 2, c);
check('no page errors', errors.length === 0, errors);

console.log(results.join('\n'));
await browser.close();
server.kill();
process.exit(0);
