// #288 Captures: the grate showing in game (with its toast), torch off, and the gym's guaranteed-window panel.
// Run: node tools/capture-t288.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t288';
mkdirSync(out, { recursive: true });
const PORT = 4789;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [];
const notes = {};

// 1. In game: after the reveal, wait 15 m up the grate passage, torch off; the grate window comes due.
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/tunnel.html?play&cleared&skipdebrief&seed=101`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  notes.grate = await page.evaluate(() => {
    const L = window.__l01, P = L.player, ai = L.creature.ai;
    L.renderer.setAnimationLoop(null); L.input.locked = true;
    for (const el of document.querySelectorAll('.l01-screen')) el.style.display = 'none';
    const w = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
    const stepTo = (p, yaw = null, n = 1) => { for (let i = 0; i < n; i++) { P.position.set(p.x, L.map.heightAt(p.x, p.z), p.z); P.velocity.set(0, 0, 0); if (yaw != null) P.yaw = yaw; L.sim.step(); } };
    const pr = ai.tunnel.reveal.room, door = w(14, 21);
    for (let k = 0; k <= 30 && !ai.revealed; k++) stepTo({ x: door.x + (pr.x - door.x) * k / 30, z: door.z + (pr.z - door.z) * k / 30 }, Math.PI, 20);
    if (!ai.revealed) return { error: 'no reveal' };
    if (L.flashlight.on) L.flashlight.toggle();
    const v = L.creature.vantages.find((x) => x.key === 'grate');
    const at = { x: v.x, z: v.z - 15 }, n0 = L.trace.length;
    let show = null;
    for (let i = 0; i < 60 * 200 && !show; i++) {
      stepTo(at, Math.atan2(-(v.x - at.x), -(v.z - at.z)));
      if (i % 60 === 0) L.sim.frame(1);
      show = L.trace.slice(n0).find((e) => e.type === 'creature-showing' && e.vantage === 'grate');
    }
    // A few seconds on: it is settled under the light, the toast is up.
    for (let i = 0; i < 60 * 2; i++) { stepTo(at); }
    const m = ai.mesh.position; P.yaw = Math.atan2(-(m.x - at.x), -(m.z - at.z)); P.pitch = -0.04;
    L.sim.frame(0.016); L.renderer.render(L.scene, L.camera);
    return { show, toast: document.getElementById('l01-toast')?.textContent ?? null, state: ai.state };
  });
  await page.screenshot({ path: `${out}/ingame-grate-showing-torch-off.png` });
  await page.close();
}

// 2. The gym: tunnel-creature.html with the guaranteed-window sliders.
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/gyms/tunnel-creature.html`);
  await page.waitForTimeout(12000);
  const ok = await page.evaluate(() => {
    const el = document.getElementById('tc-wr');
    el?.closest('section, fieldset, div')?.scrollIntoView({ block: 'center' });
    return !!el;
  });
  notes.gym = { sliders: ok };
  await page.screenshot({ path: `${out}/gym-guaranteed-windows.png` });
  await page.close();
}

writeFileSync(`${out}/capture-t288.json`, JSON.stringify({ notes, errors }, null, 2));
console.log(JSON.stringify({ notes, errors }, null, 2).slice(0, 2000));
await browser.close(); server.kill();
