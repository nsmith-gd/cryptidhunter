// #245 round 8: the round 7 in-game capture (tools/capture-t237-game.mjs), unchanged but for the round and output.
// #190/#196/#219/#230 in-game capture: Level 1's own tunnels, lights and pixel pipeline, the creature at the
// streetlight-grate vantage (where the level asks you to photograph it), seen from 10 m at eye height.
// Run: node tools/capture-t234-game.mjs [outDir] [round]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t263';
const round = process.argv[3] || 'r11';
mkdirSync(out, { recursive: true });
const PORT = 4757;
const server = spawn("npx", ["vite", "--port", String(PORT), "--strictPort"], { stdio: "ignore", detached: true });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
// The L01 "grate photo window" beat (tools/shots-l01.mjs 05): standing 10 m down the tunnel at the
// cell (55,20), the creature at the edge of the streetlight under the grate, torch per TORCH (default off).
await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&creature=${process.env.LOOK || 'a'}&rows=540`);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
const info = await page.evaluate(({ torch }) => {
  const L = window.__l01, CELL = 4;
  L.renderer.setAnimationLoop(null);
  for (const el of document.querySelectorAll('.l01-screen, #l01-hud, #l01-warn, #l01-pack, #l01-gym, #l01-cross, #l01-toast, #l01-prompt, #back-to-menu')) el.style.display = 'none';
  L.input.locked = true;
  const w = (c) => ({ x: (c.x - 32 + 0.5) * CELL, z: (c.y - 24 + 0.5) * CELL });
  const P = L.player, cam = w({ x: 55, y: 20 }), look = w({ x: 58, y: 20 });
  P.position.set(cam.x, 0, cam.z);
  P.yaw = Math.atan2(-(look.x - cam.x), -(look.z - cam.z));
  P.pitch = Math.atan2(1.0 - 1.4, Math.hypot(look.x - cam.x, look.z - cam.z));
  if (L.flashlight.on !== torch) L.flashlight.toggle();
  for (let i = 0; i < 30; i++) { P.position.set(cam.x, 0, cam.z); L.sim.step(); }
  const mesh = L.creature.ai.mesh, c = w({ x: 57.5, y: 20.25 });
  mesh.visible = true; mesh.position.set(c.x, 0, c.z);
  mesh.rotation.y = Math.atan2(-(cam.x - c.x), -(cam.z - c.z)) + 0.35;   // forward is -Z: face the player, a little turned
  mesh.traverse((o) => { if (o.name !== 'maw') o.visible = true; });
  L.sim.frame(0);
  return { distance: +Math.hypot(c.x - cam.x, c.z - cam.z).toFixed(1), torch };
}, { torch: process.env.TORCH === '1' });
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/cabbagetown-tunnel-monster-${round}-game${process.env.TORCH === '1' ? '-torch' : ''}.png` });
console.log('in-game', JSON.stringify(info));
// #237 the eyes in the dark distance: the creature far down a dark gallery, facing you, torch off; the same
// frame with the far-eye glints hidden (round 6's eyes) for comparison.
for (const glint of [true, false]) {
  const f = await page.evaluate(({ glint }) => {
    const L = window.__l01, CELL = 4, w = (c) => ({ x: (c.x - 32 + 0.5) * CELL, z: (c.y - 24 + 0.5) * CELL });
    const P = L.player, cam = w({ x: 37, y: 32 }), c = w({ x: 43, y: 32 });
    if (L.flashlight.on) L.flashlight.toggle();
    for (let i = 0; i < 5; i++) { P.position.set(cam.x, 0, cam.z); L.sim.step(); }
    P.yaw = Math.atan2(-(c.x - cam.x), -(c.z - cam.z)); P.pitch = Math.atan2(0.9 - 1.6, Math.hypot(c.x - cam.x, c.z - cam.z));
    const mesh = L.creature.ai.mesh; mesh.visible = true; mesh.position.set(c.x, 0, c.z);
    mesh.rotation.y = Math.atan2(-(cam.x - c.x), -(cam.z - c.z));
    mesh.traverse((o) => { if (o.name === 'eye-glint') o.visible = glint; });
    L.sim.frame(0);
    return { distance: +Math.hypot(c.x - cam.x, c.z - cam.z).toFixed(1), glint };
  }, { glint });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/cabbagetown-tunnel-monster-${round}-game-far${glint ? '' : '-noglint'}.png` });
  console.log('far', JSON.stringify(f));
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close();
process.kill(-server.pid);
