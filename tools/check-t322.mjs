// #322 Fainting, the director's check. (1) `tunnel.html?play&survival=fast`: ignore food and water until you
// faint; a warning naming the fix comes about 5 s first; the end screen reads YOU FAINTED and names the cause.
// (2) A fresh run: fear at its peak in the dark: the edges close in, the warning, then YOU FAINTED · terror.
// (3) The same, but step into a lamp in time: fear falls under 90, the countdown resets, no faint.
// (4) Cold: body temperature in the critical band (in the culvert): the lead-in names the warm alcove and dry
// clothes, then a faint naming cold. (5) The margin: a new player standing in the pump room's light through the
// whole reveal never gets near the terror faint.
// Run: node tools/check-t322.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t322';
mkdirSync(out, { recursive: true });
const PORT = 4464;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
let browser = null;
const results = [], errors = [], data = {};
const check = (name, ok, s) => { const l = `${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`; results.push(l); console.log(l); };

async function open(query) {
  if (browser) await browser.close().catch(() => {});
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/tunnel.html?${query}`, { timeout: 180000, waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__l01, null, { timeout: 180000 });
  await page.evaluate(() => {
    const L = window.__l01, P = L.player;
    L.renderer.setAnimationLoop(null);
    for (let i = 0; i < 6 && L.overlayStage === 'setup'; i++) document.querySelector('#l01-overlay').click();
    L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden');
    const cell = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
    const at = (p) => { P.position.set(p.x, L.map.heightAt(p.x, p.z), p.z); P.velocity.set(0, 0, 0); };
    const g = L.layout.grid, cands = [];
    for (let y = 3; y <= 10; y++) cands.push([32, y]); for (let x = 31; x >= 15; x--) cands.push([x, 10]);
    let dark = null;
    for (const [x, y] of cands) { if (!(g[y * 64 + x] > 0)) continue; const c = cell(x, y); at(c); L.sim.step(); L.sim.step(); if (L.fear.lampLight() < 0.05 && !L.inPool) { dark = c; break; } }
    // A lamp that stays lit (the entrance's daylight goes when the stair caves in): the junction mural's pool.
    const mural = L.LIGHT_POOLS.map((p) => ({ p, d: Math.hypot(p.x - cell(34, 10).x, p.z - cell(34, 10).z) })).sort((a, b) => a.d - b.d)[0].p;
    const H = {
      cell, at, dark, lamp: { x: mural.x, z: mural.z }, lampName: mural.name,
      warn: () => document.querySelector('#l01-warn')?.innerText.split('\n')[0] ?? '',
      end: () => (document.querySelector('#l01-end:not(.hidden)')?.innerText ?? '').replace(/\s+/g, ' ').trim(),
      /** Step at p (held still, torch off) until fainted or `secs` pass; note when the warning first showed. */
      hold(p, secs, each) {
        let warnAt = null, warnText = '', t0 = L.simTime, steps = 0;
        while (!L.ended && steps < secs * 60) { at(p); L.flashlight.on = false; L.sim.step(); steps++; each?.();
          if (warnAt == null && L.faintState.warning) { warnAt = L.simTime - t0; L.sim.frame(0); warnText = H.warn(); } }
        L.sim.frame(0);
        return { fainted: L.ended, cause: L.faint.fainted, t: +(L.simTime - t0).toFixed(1), warnAt: warnAt == null ? null : +warnAt.toFixed(1), warnText, end: H.end() };
      },
    };
    window.H = H;
  });
  return page;
}

try {
  // ---- 1. survival=fast: ignore food and water ----
  {
    const page = await open('play&survival=fast');
    const r = await page.evaluate(() => {
      const L = __l01, H = window.H; let shot = false;
      // Wait in the entrance lamp's light (fear stays low): only hunger and thirst can do it.
      return H.hold(H.lamp, 240, () => { if (!shot && L.faintState.warning && L.faintState.progress > 0.6) { shot = true; window.__shotNow = true; } });
    });
    data.survival = r;
    check('survival=fast, ignoring food and water: a warning naming the fix ~5 s before you faint', r.fainted && /You're going to faint: you're (parched|starving)\. (Drink|Eat|Find)/.test(r.warnText) && r.t - r.warnAt > 4.5 && r.t - r.warnAt < 5.6, r);
    check('the end screen reads YOU FAINTED and names the cause (thirst or hunger), with the tutorial retry', /YOU FAINTED/.test(r.end) && new RegExp(`Cause: ${r.cause}\\.`).test(r.end) && /(thirst|hunger)/.test(r.cause) && /start again at the tunnel entry/.test(r.end), r.end);
    await page.screenshot({ path: `${out}/t322-fainted-thirst-end-screen.png` });
  }
  // ---- 1b. the lead-in on screen (fast mode, stop at the warning) ----
  {
    const page = await open('play&survival=fast');
    await page.evaluate(() => { const L = __l01, H = window.H; while (!L.ended && !(L.faintState.warning && L.faintState.progress > 0.5)) { H.at(H.lamp); L.sim.step(); } L.sim.frame(0); });
    await page.screenshot({ path: `${out}/t322-lead-in-warning-parched.png` });
  }
  // ---- 2 and 3. terror ----
  {
    const page = await open('play');
    const r = await page.evaluate(() => {
      const L = __l01, H = window.H;
      L.fear.value = 97;   // as if it had been watching you in the dark: the dark climb takes it to the peak
      return H.hold(H.dark, 30, () => { if (L.faintState.warning?.cause === 'terror' && L.faintState.progress > 0.55 && !window.__terrorShot) { window.__terrorShot = true; throw 'shot'; } });
    }).catch(() => null);
    await page.evaluate(() => __l01.sim.frame(0));
    await page.screenshot({ path: `${out}/t322-terror-edges-closing-in.png` });
    const r2 = await page.evaluate(() => { const L = __l01, H = window.H, bpm = Math.round(L.fearAudio.model.heart.bpm); const x = H.hold(H.dark, 30); return { ...x, bpmDuringWarning: bpm }; });
    data.terror = r2;
    check('fear at its peak in the dark: "You\'re going to faint. Get into light or back away.", the heart pounding, then YOU FAINTED · terror', r2.fainted && r2.cause === 'terror' && /YOU FAINTED/.test(r2.end) && /Cause: terror\./.test(r2.end) && r2.bpmDuringWarning > 140, r2);
    await page.screenshot({ path: `${out}/t322-fainted-terror-end-screen.png` });
  }
  {
    const page = await open('play');
    const r = await page.evaluate(() => {
      const L = __l01, H = window.H;
      L.fear.value = 97;
      const a = H.hold(H.dark, 2.5);   // the countdown starts
      const warned = !!L.faintState.warning;
      const b = H.hold(H.lamp, 10);    // into the light
      return { warned, fear: Math.round(L.fear.value), fainted: b.fainted, warningAfter: L.faintState.warning, a };
    });
    data.averted = r;
    const t = await page.evaluate(() => {
      const L = __l01, H = window.H;
      L.fear.value = 100; L.faint.terror = null;
      let warned = false;
      for (let i = 0; i < 60 * 12 && !L.ended; i++) { H.at(H.dark); L.flashlight.on = true; L.sim.step(); warned ||= L.faintState.warning?.cause === 'terror'; }
      return { warned, fear: Math.round(L.fear.value), fainted: L.ended, warningAfter: L.faintState.warning };
    });
    data.torch = t;
    check('or switch the torch on in the dark: fear falls slowly, the countdown holds while it does, no faint', t.warned && !t.fainted && t.fear < 90 && t.warningAfter == null, t);
    check('step into a lamp in time: fear falls under 90, the countdown resets, no faint', r.warned && !r.fainted && r.warningAfter == null && r.fear < 90, r);
  }
  // ---- 4. cold ----
  {
    const page = await open('play');
    const r = await page.evaluate(() => {
      const L = __l01, H = window.H, deep = H.cell(23, 36);
      L.thermo.wetness = 100; L.thermo.core = 34.7;
      return H.hold(deep, 20);
    });
    data.cold = r;
    check('cold: body temperature in the critical band: a lead-in naming the warm alcove and dry clothes, then YOU FAINTED · cold', r.fainted && r.cause === 'cold' && /freezing\. Get out of the water and into the warm alcove, or change into dry clothes \(X\)/.test(r.warnText) && /Cause: cold\./.test(r.end), r);
  }
  // ---- 5. the margin: the reveal from the pump room's light ----
  {
    const page = await open('play&seed=1');
    const r = await page.evaluate(() => {
      const L = __l01, H = window.H, P = L.player;
      const R = L.creature.ai.tunnel.reveal;
      // Walk in from the north tunnel (the main route): the reveal goes off 7 m into the room, in the doorway's dark.
      const door = { x: R.room.x, z: R.room.z - 7 };
      const face = () => { const a = L.creature.ai.agent; P.yaw = Math.atan2(-(a.x - P.position.x), -(a.z - P.position.z)); };
      let maxFear = 0, warned = false, revealed = false, t = 0;
      const step = (p) => { H.at(p); L.flashlight.on = false; face(); L.sim.step(); t += 1 / 60; maxFear = Math.max(maxFear, L.fear.value); warned ||= !!L.faintState.warning; revealed ||= L.creature.events.some((e) => e.type === 'reveal'); };
      for (let i = 0; i < 60 * 8 && !revealed; i++) step(door);
      for (let i = 0; i < 60 * 1.5; i++) step(door);   // a moment's stare from the doorway
      // ...then into the pump room's light (the nearest lit spot), torch off, watching it.
      let spot = null, best = 1e9;
      for (let dx = -6; dx <= 6; dx += 0.5) for (let dz = -6; dz <= 6; dz += 0.5) {
        const x = R.room.x + dx, z = R.room.z + dz, pl = L.LIGHT_POOLS.find((q) => Math.hypot(q.x - x, q.z - z) < q.r * 0.8);
        const d = Math.hypot(x - door.x, z - door.z);
        if (pl && d < best && L.map.heightAt(x, z) < 0.5) { best = d; spot = { x, z, pool: pl.name }; }
      }
      const pool = { name: spot.pool };
      for (let i = 0; i < 60 * 40 && !L.ended; i++) step(spot);
      return { pool: pool?.name, spot, revealed, maxFear: Math.round(maxFear), endFear: Math.round(L.fear.value), warned, fainted: L.ended };
    });
    data.reveal = r;
    check('margin: standing in the pump room\'s light through the reveal, fear stays well short of the faint', r.revealed && !r.warned && !r.fainted && r.maxFear < 90, r);
  }
} finally {
  check('no page errors', errors.length === 0, errors.slice(0, 3));
  writeFileSync(`${out}/t322-checks.txt`, results.join('\n') + '\n');
  writeFileSync(`${out}/t322-runs.json`, JSON.stringify(data, null, 1));
  await browser?.close(); process.kill(-server.pid);
}
