// L01 food and water along the route (#186), the director's check: New Career (main menu, real click) -> the
// tunnels at a normal pace to the exit ladder. Every pickup on the route must show an 'E ·' prompt; the
// player eats (Z) when HUNGER falls to 60 and drinks (Q / the taps) when THIRST does, as a sensible
// player would; HUNGER and THIRST must never reach the warning band (50). The run pauses at each
// landmark (looking around, as a first-time player does) so it takes ~13 minutes, not a speedrun.
// Run: npm run check:t186 [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t186';
mkdirSync(out, { recursive: true });
const PORT = 4454;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const results = [];
const check = (name, ok, s) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`);
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
// New Career from the main menu (a fresh save, so it starts straight away).
await page.goto(`http://localhost:${PORT}/`);
await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch { /* */ } });
await page.goto(`http://localhost:${PORT}/`);
await page.waitForSelector('#new-career', { timeout: 120000 });
await Promise.all([page.waitForNavigation({ timeout: 120000 }), page.click('#new-career')]);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
const landed = await page.evaluate(() => location.pathname);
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

// The survival watcher: eat at 60, drink at 60 (bottle first), track the lowest values and every prompt seen.
await page.evaluate(() => {
  const L = __l01;
  window.W = { minH: 100, minT: 100, prompts: new Set(), ate: [], drank: [] };
  window.keep = () => {
    const n = L.nutrition, h = L.hydration;
    W.minH = Math.min(W.minH, n.energy); W.minT = Math.min(W.minT, h.value);
    if (n.energy <= 60 && n.foodLeft && !n.digesting.length) { const r = n.eat(); if (r) W.ate.push([+L.simTime.toFixed(0), r.name, Math.round(n.energy)]); }
    if (h.value <= 60 && (L.pack.waterL ?? 0) >= 0.25 && !h.absorbing.length) { h.drink(); W.drank.push([+L.simTime.toFixed(0), 'bottle', Math.round(h.value)]); }
  };
  const step0 = L.sim.step.bind(L.sim);
  L.sim.step = () => { step0(); keep(); };
  window.dwell = (secs) => { for (let i = 0; i < secs * 60; i++) { L.player.yaw += 0.01; L.sim.step(); } };
  // Pick up a thing: approach it until its E prompt shows, press E (the real handler), note the prompt.
  window.take = (obj, word) => {
    const p = obj.getWorldPosition ? obj.getWorldPosition(new L.THREE.Vector3()) : obj;
    const prompt = T.approach(p, word);
    if (/^E ·/.test(prompt)) { W.prompts.add(prompt); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); T.steps(3); }
    return prompt;
  };
  window.drinkAt = (spout, word, gulps = 2) => { const prompt = T.approach(spout(), word); if (/^E ·/.test(prompt)) { W.prompts.add(prompt); for (let i = 0; i < gulps; i++) { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); T.steps(90); } W.drank.push([+L.simTime.toFixed(0), word, Math.round(L.hydration.value)]); } return prompt; };
});
const shot = async (name) => { await page.evaluate(() => window.__l01.sim.frame(0)); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${name}.png` }); };
const sc = (n) => n;   // (screenshot helper names below)

const r = {};
r.granola = await page.evaluate(() => take(__l01.scene.getObjectByName('food:granolaBar'), 'granola'));
await shot('01-start-granola-bar-on-the-ledge');
r.bottle = await page.evaluate(() => { T.walkTo({ x: 32, y: 2 }); const p = __l01.water.bottle.getWorldPosition(new __l01.THREE.Vector3()); p.y = 0.15; return take(p, 'water bottle'); });
r.lunch = await page.evaluate(() => { const c = __l01.layout.lunch; T.walkTo(c); return take(__l01.map.props.lunch, 'lunch'); });
await page.evaluate(() => dwell(40));
r.snack = await page.evaluate(() => { T.walkTo({ x: 31, y: 10 }); return take(__l01.scene.getObjectByName('food:trailSnack'), 'trail snack'); });
r.bottle2 = await page.evaluate(() => { T.walkTo({ x: 33, y: 10 }); const p = __l01.water.bottle2.getWorldPosition(new __l01.THREE.Vector3()); p.y = 0.15; return take(p, 'water bottle'); });
await shot('02-junction-second-bottle-under-the-mural');
await page.evaluate(() => dwell(60));
r.chocolate = await page.evaluate(() => { T.walkTo({ x: 15, y: 23 }); return take(__l01.scene.getObjectByName('food:chocolateBar'), 'chocolate'); });
r.standpipe = await page.evaluate(() => { T.walkTo({ x: 13, y: 23 }); return drinkAt(__l01.water.spout, 'standpipe', 1); });
await page.evaluate(() => dwell(60));
r.soup = await page.evaluate(() => { T.walkTo({ x: 27, y: 24 }); return take(__l01.scene.getObjectByName('food:soupFlask'), 'soup'); });
await shot('03-alcove-flask-of-soup-on-the-steam-main');
await page.evaluate(() => dwell(90));
r.energy = await page.evaluate(() => { T.walkTo({ x: 57, y: 21 }); return take(__l01.scene.getObjectByName('food:energyBar'), 'energy bar'); });
await shot('04-grate-energy-bar-in-the-streetlight');
r.tap = await page.evaluate(() => { T.walkTo({ x: 57, y: 19 }); return drinkAt(__l01.water.tapSpout, 'tap', 1); });
await shot('05-grate-dripping-tap');
await page.evaluate(() => dwell(90));
const end = await page.evaluate(() => { T.walkTo({ x: 58, y: 42 }); dwell(30); const L = __l01; return { minutes: +(L.simTime / 60).toFixed(1), minH: +W.minH.toFixed(1), minT: +W.minT.toFixed(1), endH: Math.round(L.nutrition.energy), endT: Math.round(L.hydration.value), ate: W.ate, drank: W.drank, prompts: [...W.prompts], food: { ...L.nutrition.food }, waterL: L.pack.waterL, warn: document.querySelector('#l01-warn').innerText }; });

check('New Career on the main menu opens the tunnels', /tunnel\.html/.test(landed), { landed });
const want = { granola: 'granola', bottle: 'water bottle', lunch: 'lunch', snack: 'trail snack', bottle2: 'water bottle', chocolate: 'chocolate', standpipe: 'standpipe', soup: 'soup', energy: 'energy bar', tap: 'tap' };
const missing = Object.entries(want).filter(([k, w]) => !(/^E ·/.test(r[k] ?? '') && new RegExp(w).test(r[k])));
check('every pickup and tap on the route shows an "E ·" prompt (10: 7 food/bottles new and old, the standpipe, the tap)', missing.length === 0, { prompts: r, missing: missing.map(([k]) => k) });
check('at a normal pace (~13 min with looking around) HUNGER and THIRST never reach the warning band (50) when you use what is on the route', end.minH > 50 && end.minT > 50 && end.minutes >= 10, end);
check('no page errors', errors.length === 0, errors.slice(0, 3));
writeFileSync(`${out}/results.txt`, results.join('\n') + '\n');
console.log(results.join('\n'));
await browser.close();
server.kill();
process.exit(results.some((x) => x.startsWith('FAIL')) ? 1 : 0);
