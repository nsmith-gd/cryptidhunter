// #320 Hunger and thirst on a 10-minute Level 1, the director's check: `tunnel.html?play`, play the main
// route at a normal pace (pausing at landmarks) for 10 minutes without eating or drinking. The first
// Hungry/Thirsty warning must come around the middle of the run (not in the first 2 minutes), and both
// reserves must be near empty by minute 10. Then: three clean places to drink on the route (the painted
// junction's new standpipe, the pump-room standpipe, the grate tap), each with an "E ·" prompt; the
// culvert still "too foul to drink"; and with ?survival=fast an empty thirst reserve costs health.
// Run: node tools/check-t320.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t320';
mkdirSync(out, { recursive: true });
const PORT = 4462;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
let browser = null;
const results = [], errors = [];
const check = (name, ok, s) => { const l = `${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`; results.push(l); console.log(l); };

async function open(query) {
  if (browser) await browser.close().catch(() => {});   // a fresh browser per section: after the long run a second page in the same one hangs on load
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/tunnel.html?${query}`, { timeout: 180000, waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__l01, null, { timeout: 180000 });
  await page.evaluate(() => {
    const L = window.__l01;
    L.renderer.setAnimationLoop(null);
    for (let i = 0; i < 6 && L.overlayStage === 'setup'; i++) document.querySelector('#l01-overlay').click();
    L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden');
    const W = 64, CELL = 4, g = L.layout.grid, P = L.player;
    const isOpen = (x, y) => g[y * W + x] > 0;
    const toWorld = (c) => ({ x: (c.x - 32 + 0.5) * CELL, z: (c.y - 24 + 0.5) * CELL });
    const here = () => ({ x: Math.floor(P.position.x / CELL + 32), y: Math.floor(P.position.z / CELL + 24) });
    const bfs = (a, b) => {
      const prev = new Map(), key = (c) => c.y * W + c.x, q = [a]; prev.set(key(a), null);
      while (q.length) { const c = q.shift(); if (c.x === b.x && c.y === b.y) break;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = { x: c.x + dx, y: c.y + dy }; if (!isOpen(n.x, n.y) || g[key(n)] >= 2 || prev.has(key(n))) continue; prev.set(key(n), c); q.push(n); } }
      const path = []; for (let c = b; c; c = prev.get(key(c))) path.unshift(c); return path;
    };
    // The watcher: the warnings as the HUD shows them, sampled every second of game time.
    window.R = { first: {}, samples: [] };
    let acc = 0;
    const step0 = L.sim.step.bind(L.sim);
    L.sim.step = () => {
      step0(); acc += 1 / 60;
      if (acc >= 1) {
        acc = 0; L.sim.frame(0);
        const warn = document.querySelector('#l01-warn')?.innerText ?? '', t = +(L.simTime / 60).toFixed(2);
        if (/Hungry|Very hungry/.test(warn) && R.first.hungry == null) R.first.hungry = { min: t, text: warn.split('\n').find((x) => /ungry/.test(x)) };
        if (/Thirsty|Dehydrated/.test(warn) && R.first.thirsty == null) R.first.thirsty = { min: t, text: warn.split('\n').find((x) => /Thirsty|Dehydrated/.test(x)) };
        if (Math.round(L.simTime) % 60 === 0) R.samples.push({ min: Math.round(L.simTime / 60), hunger: Math.round(L.nutrition.energy), thirst: Math.round(L.hydration.value) });
      }
    };
    window.T = {
      hold(keys) { L.input.keys.clear(); for (const k of keys) L.input.keys.add(k); },
      steps(n) { for (let i = 0; i < n; i++) L.sim.step(); },
      walkTo(cell) {
        for (const c of bfs(here(), cell).slice(1)) { const w = toWorld(c);
          for (let i = 0; i < 600; i++) { const dx = w.x - P.position.x, dz = w.z - P.position.z; if (Math.hypot(dx, dz) < 0.9) break; P.yaw = Math.atan2(-dx, -dz); P.pitch = -0.05; T.hold(['KeyW']); L.sim.step(); } }
        T.hold([]); T.steps(20);
      },
      dwell(secs) { for (let i = 0; i < secs * 60; i++) { P.yaw += 0.01; L.sim.step(); } },
      approach(p, word) {
        let prompt = '';
        for (let i = 0; i < 300 && !new RegExp(word).test(prompt); i++) {
          const dx = p.x - P.position.x, dz = p.z - P.position.z, d = Math.hypot(dx, dz);
          P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(p.y - 1.6, Math.max(0.3, d));
          T.hold(d > 1.3 ? ['KeyW'] : []); L.sim.step(); L.sim.frame(0); prompt = document.querySelector('#l01-prompt').textContent;
        }
        T.hold([]); return prompt;
      },
      drinkAt(spout, word) {
        const prompt = T.approach(spout(), word), before = L.hydration.value;
        if (/^E ·/.test(prompt)) { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); T.steps(60 * 7); }
        return { prompt, before: Math.round(before), after: Math.round(L.hydration.value), toast: document.querySelector('#l01-toast')?.textContent ?? '' };
      },
    };
  });
  return page;
}
const aim = (page) => page.evaluate(() => { const L = __l01, s = L.water.junctionSpout(); for (let k = 0; k < 40; k++) { L.sim.frame(0); const v = s.clone().project(L.camera); if (Math.abs(v.x) < 0.05 && v.z < 1) break; L.player.yaw += (v.z < 1 ? -v.x : 1) * 0.4; L.player.velocity.set(0, 0, 0); L.sim.step(); } });
const shot = async (page, name) => { await page.evaluate(() => window.__l01.sim.frame(0)); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/${name}.png` }); };

try {
  // ---- 1. Ten minutes on the main route, never eating or drinking ----
  if (!process.env.SKIP1) {
    const page = await open('play');
    const run = await page.evaluate(() => {
      const L = __l01, legs = [
        [{ x: 32, y: 10 }, 45],   // down to the painted junction, look at the mural
        [{ x: 14, y: 23 }, 60],   // west and down to the pump room
        [{ x: 27, y: 24 }, 70],   // the warm alcove
        [{ x: 40, y: 20 }, 40],   // the lower junction
        [{ x: 58, y: 20 }, 80],   // the grate
        [{ x: 40, y: 20 }, 30],
        [{ x: 58, y: 42 }, 0],    // the exit shaft
      ];
      for (const [c, d] of legs) { T.walkTo(c); T.dwell(d); if (L.simTime > 600) break; }
      while (L.simTime < 600) T.dwell(10);
      return { minutes: +(L.simTime / 60).toFixed(1), first: R.first, samples: R.samples, end: { hunger: Math.round(L.nutrition.energy), thirst: Math.round(L.hydration.value) }, pace: L.L01_PACE };
    });
    writeFileSync(`${out}/t320-ten-minute-run.json`, JSON.stringify(run, null, 1));
    console.log(run.samples.map((s) => `${s.min} min: hunger ${s.hunger}, thirst ${s.thirst}`).join('\n'));
    const firstMin = Math.min(run.first.hungry?.min ?? 99, run.first.thirsty?.min ?? 99);
    check('no Hungry/Thirsty warning in the first 2 minutes; the first comes around the middle (3.5-6.5 min)', firstMin > 3.5 && firstMin < 6.5, run.first);
    check('both warn before the 10 minutes are up', run.first.hungry && run.first.thirsty && run.first.hungry.min < 10 && run.first.thirsty.min < 10, run.first);
    check('director, cycle 4: hunger drains slower than thirst (water is felt first); thirst low by minute 10 (25 or under)', run.end.thirst <= 25 && run.end.hunger > run.end.thirst && run.first.thirsty.min < run.first.hungry.min, { end: run.end, first: run.first });
    check('the pace is the director\'s starting point: hunger x1.1, thirst x1.2', run.pace?.hunger === 1.1 && run.pace?.thirst === 1.2, run.pace);
    check('but not yet empty at 10 minutes (no health loss on a normal run)', run.end.hunger > 0 && run.end.thirst > 0, run.end);
    await page.close();
  }
  // ---- 2. Three clean places to drink on the route, and the foul culvert ----
  {
    const page = await open('play');
    const d = await page.evaluate(() => {
      const L = __l01, r = {};
      L.hydration.value = 40;
      T.walkTo({ x: 32, y: 10 }); r.junction = T.drinkAt(L.water.junctionSpout, 'standpipe');
      return r;
    });
    await page.evaluate(() => { const L = __l01, P = L.player, s = L.water.junctionSpout(); P.position.set(s.x + 7, 0, s.z - 2.2); P.yaw = Math.atan2(-(s.x - P.position.x), -(s.z - P.position.z)); P.pitch = -0.1; L.flashlight.on = false; L.player.velocity.set(0, 0, 0); L.sim.step(); });
    await aim(page); await shot(page, 't320-junction-standpipe-from-the-junction');
    Object.assign(d, await page.evaluate(() => {
      const L = __l01, r = {};
      L.hydration.value = 40; T.walkTo({ x: 13, y: 23 }); r.pumpRoom = T.drinkAt(L.water.spout, 'standpipe');
      L.hydration.value = 40; T.walkTo({ x: 57, y: 19 }); r.grate = T.drinkAt(L.water.tapSpout, 'tap');
      { const c = { x: (18 - 32 + 0.5) * 4, z: (36 - 24 + 0.5) * 4 }; L.player.position.set(c.x, L.map.heightAt(c.x, c.z), c.z); L.player.velocity.set(0, 0, 0); T.steps(30); }
      let prompt = ''; for (let i = 0; i < 120 && !/foul|culvert/.test(prompt); i++) { L.player.pitch = -0.9; L.player.yaw += 0.05; L.sim.step(); L.sim.frame(0); prompt = document.querySelector('#l01-prompt').textContent; }
      if (/culvert/.test(prompt)) { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); T.steps(3); }
      r.culvert = { prompt, toast: document.querySelector('#l01-toast')?.textContent ?? '' };
      const pools = L.LIGHT_POOLS?.filter((p) => /junction-glow/.test(p.name)) ?? [];
      r.glowIsPool = pools.length > 0;
      return r;
    }));
    writeFileSync(`${out}/t320-water-stops.json`, JSON.stringify(d, null, 1));
    for (const k of ['junction', 'pumpRoom', 'grate']) check(`clean water at the ${k}: an "E ·" prompt, and drinking brings THIRST back`, /^E ·/.test(d[k].prompt) && d[k].after > d[k].before + 10, d[k]);
    check('the culvert is still too foul to drink', /Too foul/.test(d.culvert.toast), d.culvert);
    check('the junction standpipe\'s little bulb only shows it (not a pool of light that eases fear or calls it)', !d.glowIsPool, { glowIsPool: d.glowIsPool });
    await page.close();
  }
  // ---- 3. ?survival=fast: thirst on the empty-reserve path (since #322: empty means a faint after a warning) ----
  {
    const page = await open('play&survival=fast');
    const f = await page.evaluate(() => {
      const L = __l01; L.nutrition.energy = 100;
      const t0 = L.simTime; let emptyAt = null;
      const keep = () => { L.nutrition.energy = 100; L.fear.value = 0; };   // only thirst in play
      for (let i = 0; i < 60 * 150 && L.faintState.warning?.cause !== 'thirst'; i++) { keep(); L.sim.step(); if (emptyAt == null && L.hydration.value <= 0.01) emptyAt = L.simTime - t0; }
      L.sim.frame(0);
      const empty = { emptyAt: emptyAt && +emptyAt.toFixed(0), warn: document.querySelector('#l01-warn').innerText.split('\n')[0] };
      L.hydration.drinkSource('test', 2.5); for (let i = 0; i < 60 * 8; i++) { keep(); L.sim.step(); }
      return { ...empty, afterDrinking: { thirst: Math.round(L.hydration.value), fainted: L.ended, warning: L.faintState.warning } };
    });
    check('?survival=fast: thirst runs out in about a minute; empty, it warns you\'re about to faint and names where to drink', f.emptyAt != null && f.emptyAt < 120 && /faint: you're parched\. Drink/.test(f.warn), f);
    check('drinking in time stops it: no faint', f.afterDrinking.thirst > 0 && !f.afterDrinking.fainted && f.afterDrinking.warning == null, f.afterDrinking);
    await page.close();
  }
} finally {
  check('no page errors', errors.length === 0, errors.slice(0, 3));
  writeFileSync(`${out}/t320-checks.txt`, results.join('\n') + '\n');
  await browser?.close(); process.kill(-server.pid);
}
