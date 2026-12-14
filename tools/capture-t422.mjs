// #422 Gouger danger and stealth, in the gym: (1) sprint at it from 7 m (the bluff charge: rear, rush, peel off),
// (2) crouch-creep at it from 15 m across open ground, (3) the same through the meadow's tall grass. Stills of the
// rear-up and the charge, the hidden eye, and log.json with each run's closest approach and what it did.
// Run: npx vite build --base=./ && node tools/capture-t422.mjs <outDir>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = '.ballast/media/t422'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4722);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(300000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const log = {};
const ONLY = process.env.RUNS;
try {
  await page.addInitScript(() => {
    let locked = null;
    Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
    Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
    Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  });
  console.log('loading'); await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?debugai`);
  await page.waitForFunction(() => window.__game?.gym361 && document.querySelector('#og-ro b'));
  await page.waitForTimeout(1500);
  await page.click('#overlay');
  await page.waitForFunction(() => __game.input.locked);
  await page.evaluate(() => { const el = document.getElementById('oro-gym'); if (el) el.style.display = 'none'; }); console.log('in game');
  // Find a run-up through tall grass (cover >= 0.45 m along 16 m) and one across open ground near the meadow.
  log.spots = await page.evaluate(() => {
    const g = __game, f = g.map.flora, h = g.map.heightAt, m = g.map.landmarks?.meadow ?? { x: -20, z: -170 };
    const lineCover = (x, z, a, n = 16, want = null) => { let lo = 9; for (let s = 0; s <= n; s += 1) { lo = Math.min(lo, f.coverAt(x - Math.sin(a) * s, z - Math.cos(a) * s, 0.9)); if (want === 'tall' && lo < 0.45) break; } return lo; };
    const slope = (x, z) => Math.hypot(h(x + 1, z) - h(x - 1, z), h(x, z + 1) - h(x, z - 1)) / 2;
    let grass = null, open = null, n = 0, tall = 0;
    for (let dx = -36; dx <= 36; dx += 2) for (let dz = -36; dz <= 36; dz += 2) {
      const x = m.x + dx, z = m.z + dz, c0 = f.coverAt(x, z, 0.9); n++; if (c0 >= 0.45) tall++;
      if (grass && open) continue;
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4;
        if (!grass && c0 >= 0.45 && slope(x, z) < 0.2) { const lc = lineCover(x, z, a, 17, 'tall'); if (lc >= 0.45) grass = { x, z, a, lc }; }
        if (!open && c0 < 0.12 && slope(x, z) < 0.2 && !g.map.waterAt?.(x, z)) { const lc = lineCover(x, z, a); if (lc < 0.12) open = { x, z, a, lc }; }
      }
    }
    return { grass, open, tallShare: tall / n, meadow: m };
  });
  console.log('spots', JSON.stringify(log.spots));
  const keys = (on, ...codes) => page.evaluate(([on, codes]) => { for (const c of codes) on ? __game.input.keys.add(c) : __game.input.keys.delete(c); }, [on, codes]);
  const stand = (s, d) => page.evaluate(([s, d]) => {
    const g = __game, p = g.player; p.position.set(s.x, g.map.heightAt(s.x, s.z), s.z); p.velocity.set(0, 0, 0); p.yaw = s.a; p.pitch = -0.05;
    g.gougerAhead(d); const G = g.gym340.gouger; G.perception?.reset?.();
  }, [s, d]);
  const sample = () => page.evaluate(() => { const g = __game, G = g.gym340.gouger, p = g.player.position;
    return { d: +Math.hypot(G.agent.x - p.x, G.agent.z - p.z).toFixed(2), state: g.gym340.gougerState(G), rear: +(G.rear ?? 0).toFixed(2), fear: +g.fear.value.toFixed(1), hidden: !!g.player.inCover, v: +Math.hypot(g.player.velocity.x, g.player.velocity.z).toFixed(2), stumble: +(g.player.stumbleFor ?? 0).toFixed(2), approach: g.approach.last }; });
  const aim = () => page.evaluate(() => { const g = __game, G = g.gym340.gouger, p = g.player; p.yaw = Math.atan2(-(G.agent.x - p.position.x), -(G.agent.z - p.position.z)); });

  // (1) The rush: sprint straight at it from 7 m (in the open, so it's plain to see).
  if (!ONLY || ONLY.includes('rush')) {
    const s = log.spots.open ?? log.spots.grass; await stand(s, 7); await aim(); await page.waitForTimeout(400);
    await page.evaluate(() => { const g = __game, G = g.gym340.gouger; window.__trace = []; window.__ti = setInterval(() => { const p = g.player.position;
      window.__trace.push({ t: +performance.now().toFixed(0), d: +Math.hypot(G.agent.x - p.x, G.agent.z - p.z).toFixed(2), state: g.gym340.gougerState(G), rear: +(G.rear ?? 0).toFixed(2), fear: +g.fear.value.toFixed(1), v: +Math.hypot(g.player.velocity.x, g.player.velocity.z).toFixed(2) }); }, 50); });
    // Hold the creature still at each beat for its still: rearing (fully up), mid-charge (~4 m off), just after it peels off.
    await page.evaluate(() => { const G = __game.gym340.gouger, u = G.update.bind(G); window.__hold = null; window.__beats = [];
      G.update = (...a) => { if (window.__hold) return; u(...a);
        const st = __game.gym340.gougerState(G), d = Math.hypot(G.agent.x - __game.player.position.x, G.agent.z - __game.player.position.z), b = window.__beats;
        if (!b.includes('rear') && /rearing/.test(st) && G.rear >= 0.95) { b.push('rear'); window.__hold = 'rear'; }
        else if (!b.includes('charge') && /charging/.test(st) && d < 4.5) { b.push('charge'); window.__hold = 'charge'; }
        else if (!b.includes('peel') && b.includes('rear') && !/BLUFF/.test(st)) { b.push('peel'); window.__hold = 'peel'; }
      }; });
    await keys(true, 'KeyW', 'ShiftLeft');
    for (const [beat, file] of [['rear', 'rush-1-rear'], ['charge', 'rush-2-charge'], ['peel', 'rush-3-peel']]) {
      await page.waitForFunction((beat) => window.__hold === beat || (window.__beats.includes(beat) && !window.__hold), beat, { polling: 100, timeout: 120000 }).catch(() => {});
      if (beat === 'rear') await keys(false, 'KeyW', 'ShiftLeft');
      if (await page.evaluate((beat) => window.__hold === beat, beat)) { await page.screenshot({ path: `${out}/${file}.png` }); await page.evaluate(() => { window.__hold = null; }); }
      else console.log('missed', beat);
    }
    await page.waitForTimeout(2500);
    const trace = await page.evaluate(() => { clearInterval(window.__ti); return window.__trace; });
    log.rush = trace; console.log('rush', JSON.stringify(trace.filter((t, i) => i % 4 === 0).slice(0, 40)));
  }
  // (2)/(3) Crouch-creep from 15 m: open ground, then through the tall grass.
  for (const [name, spot] of [['open', log.spots.open], ['grass', log.spots.grass]]) {
    if (ONLY && !ONLY.includes(name) || !spot) continue;
    await stand(spot, 15); await page.waitForTimeout(300);
    await keys(true, 'ControlLeft'); await page.waitForTimeout(500); await aim(); await keys(true, 'KeyW');
    let last = null, shot = false;
    for (let i = 0; i < 400; i++) {
      await aim(); last = await sample();
      if (!shot && last.d < 9) { shot = true; await page.screenshot({ path: `${out}/creep-${name}.png` }); }
      if (last.approach || last.d < 1.2) break;
      await page.waitForTimeout(150);
    }
    await keys(false, 'KeyW', 'ControlLeft');
    if (!shot) await page.screenshot({ path: `${out}/creep-${name}.png` });
    log[name] = last; console.log(name, JSON.stringify(last));
  }
} finally {
  writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
  await browser.close();
  try { process.kill(-server.pid); } catch {}
}
