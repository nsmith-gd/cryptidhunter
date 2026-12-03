// L01 thirst (#167), the director's check in the real build: tunnel.html?play&seed=101. THIRST falls while
// you walk and faster while you sprint; the sealed bottle by the stair (E) and Q swallows; the flooded
// culvert refuses (too foul); the pump-room standpipe (E) refills the bar; warnings name cause and fix.
// Real movement along the tunnel grid and the real keys. Run: npm run check:t167 [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t167';
mkdirSync(out, { recursive: true });
const PORT = 4452;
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
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = { x: c.x + dx, y: c.y + dy }; if (!open(n.x, n.y) || g[key(n)] >= (window.WET ? 3 : 2) || prev.has(key(n))) continue; prev.set(key(n), c); q.push(n); } }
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


const st = () => page.evaluate(() => ({ v: +__l01.hydration.value.toFixed(2), band: __l01.hydration.band, hud: document.querySelector('#l01-hud').innerText, warn: document.querySelector('#l01-warn').innerText, pack: T.pack(), toast: T.toast() }));

// 1. THIRST on the HUD, falling while you walk and faster while you sprint.
const s0 = await st();
const walk = await page.evaluate(() => { const L = __l01, a = L.hydration.value; L.player.yaw = Math.PI; T.hold(['KeyW']); T.steps(60 * 6); T.hold([]); const walked = a - L.hydration.value;
  const b = L.hydration.value; T.hold(['KeyW', 'ShiftLeft']); T.steps(60 * 6); T.hold([]); return { walked: +walked.toFixed(3), sprinted: +(b - L.hydration.value).toFixed(3) }; });
check('THIRST shows under HUNGER with its band, and falls while you walk and faster while you sprint', /HUNGER[\s\S]*THIRST[\s\S]*hydrated/.test(s0.hud) && walk.walked > 0 && walk.sprinted > walk.walked * 2, { hud: s0.hud.replace(/\n/g, ' | '), ...walk });

// 2. The sealed bottle by the entrance stair: E picks it up, Q swallows 0.25 L, THIRST climbs.
const bottlePrompt = await page.evaluate(() => { T.walkTo({ x: 32, y: 2 }); const p = __l01.water.bottle.getWorldPosition(new __l01.THREE.Vector3()); p.y = 0.15; return T.approach(p, 'water bottle'); });
await shot('01-the-sealed-bottle-by-the-stair');
await page.keyboard.press('KeyE');
const picked = await page.evaluate(() => { T.steps(2); __l01.sim.frame(0); return { waterL: __l01.pack.waterL, pack: T.pack(), toast: T.toast() }; });
await page.evaluate(() => { __l01.hydration.value = 40; T.steps(2); });
const before = await st();
await page.keyboard.press('KeyQ');
const sw = await page.evaluate(() => { const s = []; for (let i = 0; i <= 7; i++) { s.push(+__l01.hydration.value.toFixed(1)); T.steps(60); } __l01.sim.frame(0); return { s, waterL: __l01.pack.waterL, toast: T.toast(), pack: T.pack() }; });
await shot('02-q-a-swallow-from-the-bottle');
check('the sealed bottle by the stair: E picks it up (1 L), the pack line shows the litres', /water bottle/.test(bottlePrompt) && picked.waterL === 1 && /water bottle 1\.00 L/.test(picked.pack), { prompt: bottlePrompt, ...picked });
check('Q takes a 0.25 L swallow: 0.75 L left on the pack line, THIRST climbs over a few seconds', sw.waterL === 0.75 && /0\.75 L/.test(sw.pack) && /swallow/.test(sw.toast) && sw.s.at(-1) > before.v + 6 && sw.s[1] < sw.s.at(-1), { before: before.v, series: sw.s, toast: sw.toast });

// 3. The flooded culvert is not drinkable.
const foul = await page.evaluate(() => { window.WET = true; T.walkTo({ x: 14, y: 33 }); window.WET = false; __l01.player.pitch = -0.6; T.steps(2); __l01.sim.frame(0); return { prompt: document.querySelector('#l01-prompt').textContent, inWater: __l01.thermo.inWater }; });
await page.keyboard.press('KeyE');
const foulToast = await page.evaluate(() => { T.steps(2); return T.toast(); });
await shot('03-the-culvert-too-foul-to-drink');
check('the flooded culvert: E says it is too foul to drink (and points to the standpipe)', foul.inWater !== 'dry' && /culvert water/.test(foul.prompt) && /Too foul to drink/.test(foulToast) && /standpipe/.test(foulToast), { ...foul, toast: foulToast });

// 4. The warning names the cause and the fix: no water left -> the standpipe.
const warn = await page.evaluate(() => { const L = __l01; L.pack.waterL = 0; L.hydration.value = 30; T.steps(2); L.sim.frame(0); return document.querySelector('#l01-warn').innerText; });
check('thirsty with an empty bottle: the warning names the cause and points to the standpipe', /Thirsty/.test(warn) && /standpipe in the pump room \(E\)/.test(warn), { warn });

// 5. The pump-room standpipe: E while looking at it drinks, as often as you like; THIRST refills.
const pipePrompt = await page.evaluate(() => { window.WET = true; T.walkTo({ x: 13, y: 23 }); window.WET = false; return T.approach(__l01.water.spout(), 'standpipe'); });
await shot('04-the-dripping-standpipe');
const p0 = await st();
for (let i = 0; i < 3; i++) { await page.keyboard.press('KeyE'); await page.evaluate(() => T.steps(30)); }
const refill = await page.evaluate(() => { const s = []; for (let i = 0; i <= 6; i++) { s.push(+__l01.hydration.value.toFixed(1)); T.steps(60); } __l01.sim.frame(0); return { s, toast: T.toast(), band: __l01.hydration.band, drinks: __l01.hydration.log.filter((x) => x.src === 'standpipe').length }; });
await shot('05-after-drinking-thirst-refilled');
check('the standpipe: E drinks (three times in a row), THIRST refills to hydrated', /standpipe/.test(pipePrompt) && refill.drinks === 3 && refill.s.at(-1) > p0.v + 40 && refill.band === 'hydrated' && /Cold and clean/.test(refill.toast), { prompt: pipePrompt, before: p0.v, series: refill.s, toast: refill.toast });
check('no page errors', errors.length === 0, errors.slice(0, 3));

writeFileSync(`${out}/results.txt`, results.join('\n') + '\n');
console.log(results.join('\n'));
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
