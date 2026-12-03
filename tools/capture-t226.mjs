// #226 captures: Level 1's tunnel grade before (?violet, the old purple grade) and after, at the director's
// check spots: the first brick run (framed camera 2) and the pump room, plus the creature's red eyes at the
// end of the clue trail, and the tunnel look gym (camera 1). Prints how much of each frame's dark half is
// purple (hue 250-330 degrees, saturated) so the change is measured, not just eyeballed.
// Run: node tools/capture-t226.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t226';
mkdirSync(out, { recursive: true });
const PORT = 4736, base = `http://localhost:${PORT}`;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

/** Share of dark pixels (luma < 64) that are purple: hue 250-330, saturation > 0.25. */
const purpleShare = () => page.evaluate(() => {
  const c = document.querySelector('canvas:last-of-type') ?? document.querySelector('canvas');
  const src = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0] ?? c;
  const t = document.createElement('canvas'); t.width = 480; t.height = 270;
  const g = t.getContext('2d'); g.drawImage(src, 0, 0, 480, 270);
  const d = g.getImageData(0, 0, 480, 270).data; let dark = 0, purple = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    if (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2] >= 64) continue;
    dark++;
    if (mx - mn < 0.05 || (mx - mn) / mx < 0.25) continue;
    let h = mx === r ? ((gg - b) / (mx - mn)) % 6 : mx === gg ? (b - r) / (mx - mn) + 2 : (r - gg) / (mx - mn) + 4;
    h = (h * 60 + 360) % 360;
    if (h >= 250 && h <= 330) purple++;
  }
  return +(purple / Math.max(1, dark)).toFixed(3);
});

const rows = [];
for (const mode of ['violet', 'after']) {
  const tag = mode === 'violet' ? 'before' : 'after';
  await page.goto(`${base}/tunnel.html?gym&cleared&seed=101&rows=540${mode === 'violet' ? '&violet' : ''}`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  await page.evaluate(() => {
    const L = window.__l01; L.renderer.setAnimationLoop(null);
    for (const el of document.querySelectorAll('.l01-screen, #l01-gym, #back-to-menu, #l01-toast')) el.style.display = 'none';
    L.input.locked = true; if (!L.flashlight.on) L.flashlight.toggle();
  });
  // 1. The first brick run, framed camera 2 (down the west gallery from the junction).
  await page.evaluate(() => { const L = window.__l01; L.placeLookCamera(2); for (let i = 0; i < 4; i++) L.sim.step(); L.placeLookCamera(2); L.sim.frame(0); });
  await page.screenshot({ path: `${out}/t226-brick-run-${tag}.png` }); rows.push([tag, 'brick run', await purpleShare()]);
  // 2. The pump room, from its doorway looking at the wheel.
  await page.evaluate(() => {
    const L = window.__l01, P = L.player, w = (c) => ({ x: (c.x - 32 + 0.5) * 4, z: (c.y - 24 + 0.5) * 4 });
    const a = w({ x: 14, y: 21 }), b = w({ x: 14, y: 25 });
    for (let i = 0; i < 6; i++) { P.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); P.pitch = -0.05; P.position.set(a.x, 0, a.z); L.sim.step(); }
    L.sim.frame(0);
  });
  await page.screenshot({ path: `${out}/t226-pump-room-${tag}.png` }); rows.push([tag, 'pump room', await purpleShare()]);
  // 3. The creature at the end of the clue trail (pump room): do its red eyes still read? Torch off.
  const seen = await page.evaluate(() => {
    const L = window.__l01, P = L.player, w = (c) => ({ x: (c.x - 32 + 0.5) * 4, z: (c.y - 24 + 0.5) * 4 });
    if (L.flashlight.on) L.flashlight.toggle();
    const a = w({ x: 14, y: 21 }), b = w({ x: 14, y: 24 });
    let seen = null;
    for (let i = 0; i < 60 * 6 && !seen; i++) {
      P.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); P.pitch = -0.05;
      P.position.set(a.x, 0, a.z + (b.z - a.z) * 0.45 * Math.min(1, i / 240)); L.sim.step();
      seen = L.trace.find((e) => e.type === 'creature-reveal') ?? null;
    }
    for (let i = 0; i < 30; i++) L.sim.step();
    L.sim.frame(0);
    return seen ? seen.distance : null;
  });
  await page.screenshot({ path: `${out}/t226-creature-eyes-${tag}.png` }); rows.push([tag, `creature (${seen} m)`, await purpleShare()]);
  // 4. The tunnel look gym, camera 1.
  await page.goto(`${base}/gyms/tunnel-look.html?cam=1${mode === 'violet' ? '&violet' : ''}`);
  await page.waitForFunction(() => window.__look, null, { timeout: 120000 });
  await page.addStyleTag({ content: '#tl-panel,#tl-read,#back-to-menu,.panel{display:none!important}' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/t226-look-gym-${tag}.png` }); rows.push([tag, 'look gym cam 1', await purpleShare()]);
}
for (const r of rows) console.log(r.join(' | '));
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close();
server.kill();
