// L01 food along the route (#166), the director's check in the real build: tunnel.html?play&seed=101.
// Walks (real movement along the tunnel grid) to the junction locker and the pump-room crate, presses
// E on each (the real key), then Z, and watches HUNGER rise over the next seconds. Captures each find,
// the pack line with the counts, and the HUNGER bar before and after eating.
// Run: npm run check:t166 [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t166';
mkdirSync(out, { recursive: true });
const PORT = 4451;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const results = [];
const check = (name, ok, s) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`);
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101`);
await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch { /* */ } });
await page.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101`);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
await page.evaluate(() => {
  const L = window.__l01;
  L.renderer.setAnimationLoop(null);
  while (L.overlayStage === 'setup') document.querySelector('#l01-overlay').click();      // past the newsletter
  L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden');
  const W = 64, CELL = 4, g = L.layout.grid, P = L.player;
  const open = (x, y) => g[y * W + x] > 0;
  const toWorld = (c) => ({ x: (c.x - 32 + 0.5) * CELL, z: (c.y - 24 + 0.5) * CELL });
  const here = () => ({ x: Math.floor(P.position.x / CELL + 32), y: Math.floor(P.position.z / CELL + 24) });
  const bfs = (a, b) => {
    const prev = new Map(), key = (c) => c.y * W + c.x, q = [a]; prev.set(key(a), null);
    while (q.length) { const c = q.shift(); if (c.x === b.x && c.y === b.y) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = { x: c.x + dx, y: c.y + dy }; if (!open(n.x, n.y) || g[key(n)] >= 2 || prev.has(key(n))) continue; prev.set(key(n), c); q.push(n); } }
    const path = []; for (let c = b; c; c = prev.get(key(c))) path.unshift(c); return path;
  };
  window.T = {
    hold(keys) { L.input.keys.clear(); for (const k of keys) L.input.keys.add(k); },
    steps(n) { for (let i = 0; i < n; i++) L.sim.step(); },
    walkTo(cell) {
      for (const c of bfs(here(), cell).slice(1)) { const w = toWorld(c);
        for (let i = 0; i < 600; i++) { const dx = w.x - P.position.x, dz = w.z - P.position.z; if (Math.hypot(dx, dz) < 0.9) break; P.yaw = Math.atan2(-dx, -dz); P.pitch = -0.05; T.hold(['KeyW']); L.sim.step(); } }
      T.hold([]); T.steps(20);
    },
    /** Step toward a world point until the E prompt names `word` (or 4 s pass). */
    approach(p, word) {
      let prompt = '';
      for (let i = 0; i < 240 && !new RegExp(word).test(prompt); i++) {
        const dx = p.x - P.position.x, dz = p.z - P.position.z, d = Math.hypot(dx, dz);
        P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(p.y - 1.6, Math.max(0.3, d));
        T.hold(d > 1.3 ? ['KeyW'] : []); L.sim.step(); L.sim.frame(0); prompt = document.querySelector('#l01-prompt').textContent;
      }
      T.hold([]); return prompt;
    },
    pack: () => document.querySelector('#l01-pack').textContent,
    toast: () => document.querySelector('#l01-toast').textContent,
  };
});
const shot = async (name) => { await page.evaluate(() => window.__l01.sim.frame(0)); await page.waitForTimeout(600); await page.screenshot({ path: `${out}/${name}.png` }); };

// The trail snack in the locker at the heron-mural junction.
const snackPrompt = await page.evaluate(() => { T.walkTo({ x: 31, y: 10 }); const p = __l01.scene.getObjectByName('food:trailSnack').getWorldPosition(new __l01.THREE.Vector3()); return T.approach(p, 'trail snack'); });
await shot('01-junction-locker-trail-snack');
await page.keyboard.press('KeyE');
const snack = await page.evaluate(() => { T.steps(2); __l01.sim.frame(0); return { food: { ...__l01.nutrition.food }, toast: T.toast(), pack: T.pack() }; });
check('junction: E on the old locker takes the trail snack', /trail snack/.test(snackPrompt) && snack.food.trailSnack === 1 && /locker/.test(snack.toast) && /trail snack ×1/.test(snack.pack), { prompt: snackPrompt, ...snack });

// The chocolate bar on the crate in the pump room.
const barPrompt = await page.evaluate(() => { T.walkTo({ x: 15, y: 23 }); const p = __l01.scene.getObjectByName('food:chocolateBar').getWorldPosition(new __l01.THREE.Vector3()); return T.approach(p, 'chocolate'); });
await shot('02-pump-room-crate-chocolate-bar');
await page.keyboard.press('KeyE');
const bar = await page.evaluate(() => { T.steps(2); __l01.sim.frame(0); return { food: { ...__l01.nutrition.food }, toast: T.toast(), pack: T.pack() }; });
check('pump room: E on the crate takes the chocolate bar', /chocolate/.test(barPrompt) && bar.food.chocolateBar === 1 && /chocolate bar ×1/.test(bar.pack), { prompt: barPrompt, ...bar });
check('the pack line (bottom left) shows a count for each food', /packed lunch/.test(bar.pack) && /trail snack ×1/.test(bar.pack) && /chocolate bar ×1/.test(bar.pack), { pack: bar.pack });

// Z eats; HUNGER climbs over the next few seconds and the toast says how much.
await page.evaluate(() => { __l01.nutrition.energy = 45; T.steps(2); });   // hungry, as after a long walk
const before = await page.evaluate(() => __l01.nutrition.energy);
await shot('03-hungry-before-eating');
await page.keyboard.press('KeyZ');
const series = await page.evaluate(() => { const s = []; for (let t = 0; t <= 9; t++) { s.push(+__l01.nutrition.energy.toFixed(1)); T.steps(60); } return { s, toast: T.toast(), food: { ...__l01.nutrition.food }, hud: document.querySelector('#l01-hud').innerText }; });
await shot('04-after-eating-hunger-refilled');
const rose = series.s.at(-1) - before, gradual = series.s[1] < series.s.at(-1) - 3;
check('Z eats: the toast says what you ate and how much HUNGER it gives back; the HUNGER bar climbs over a few seconds', /You eat your/.test(series.toast) && /\+\d+ HUNGER/.test(series.toast) && rose > 15 && gradual,
  { before: +before.toFixed(1), series: series.s, toast: series.toast, food: series.food });
check('no page errors', errors.length === 0, errors.slice(0, 3));

writeFileSync(`${out}/results.txt`, results.join('\n') + '\n');
console.log(results.join('\n'));
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
