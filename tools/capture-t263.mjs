// Tunnel Monster round 8 captures (#245): as round 7, but the look-dev stills use the set's night grade (?night,
// look critic), and the warning clip runs one full rear-lunge-hiss cycle (2.4 s).
// Round 7's header: Tunnel Monster round 7 captures (#237). Same cameras as rounds 4-6 for the stills (look-dev scene: front,
// three-quarter, side, play), then the new motion in the creature gym's sheet rig (the bible's light rig and
// post): the four faces at 1.2 m, and frame strips + GIFs of the skulk, the charge and the warning hiss.
// The in-game shots (play distance, and the eyes far off in the dark) are tools/capture-t237-game.mjs.
// Run: node tools/capture-t237.mjs [outDir] [round] [port]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t263';
const round = process.argv[3] || 'r11';
const PORT = Number(process.argv[4] || 4763);
mkdirSync(`${out}/frames`, { recursive: true });
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.setDefaultTimeout(240000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const only = process.env.ONLY ?? 'stills,faces,motion';
const name = (v) => `${out}/cabbagetown-tunnel-monster-${round}-${v}.png`;
if (only.includes('stills')) {
  await page.goto(`http://localhost:${PORT}/lookdev.html?subject=tunnel-monster&cam=close&angle=0&clean&night&rows=540`);
  await page.waitForFunction(() => window.__lookdev, null, { timeout: 120000 });
  await page.evaluate(() => window.__lookdev.ready);
  await page.addStyleTag({ content: '#back-to-menu{display:none!important}' });
  for (const [v, deg] of Object.entries({ front: 0, threequarter: 45, side: 90 })) {
    await page.evaluate((deg) => { __lookdev.setCam('close'); __lookdev.setAngle(deg); }, deg);
    await page.waitForTimeout(400);
    await page.screenshot({ path: name(v) });
  }
  await page.evaluate(() => { __lookdev.setCam('play'); __lookdev.setAngle(20); });
  await page.waitForTimeout(400);
  await page.screenshot({ path: name('play') });
  console.log('stills saved');
}
await page.goto(`http://localhost:${PORT}/gyms/creature.html?c=a&light=sheet&d=4&rows=540&fog=0.04&torch=0`);
await page.waitForFunction(() => window.__gym, null, { timeout: 120000 });
await page.evaluate(() => window.__gym.renderer.setAnimationLoop(null));
await page.addStyleTag({ content: '#cg-panel,#cg-read,#cg-help,#cg-cross,#back-to-menu{display:none!important}' });
if (only.includes('faces')) {
  for (const f of ['calm', 'wary', 'snarl', 'hiss']) {
    const r = await page.evaluate((f) => { __gym.set({ c: 'a', pose: 'idle', face: f, turn: 0.35, d: 1.3, pitch: -0.08, yaw: 0 }); return __gym.animate(1.2, false); }, f);
    await page.screenshot({ path: `${out}/frames/face-${f}.png` });
    console.log('face', f, r.face);
  }
}
if (only.includes('motion')) {
  const clips = { skulk: { turn: Math.PI / 2, d: 2.6, secs: 1.25, n: 10, face: 'auto' }, charge: { turn: Math.PI / 2, d: 2.8, secs: 0.45, n: 10, face: 'auto' }, warn: { turn: 0.5, d: 2.6, secs: 2.4, n: 10, face: 'auto' } };
  for (const [pose, c] of Object.entries(clips)) {
    await page.evaluate(({ pose, c }) => { __gym.set({ c: 'a', pose, face: c.face, turn: c.turn, d: c.d, pitch: -0.12, yaw: 0 }); __gym.animate(0.3, true); __gym.models.a.userData.motion?.seek(0); }, { pose, c });
    for (let i = 0; i < c.n; i++) {
      await page.evaluate((s) => __gym.animate(s, false), c.secs / c.n);
      await page.screenshot({ path: `${out}/frames/${pose}-${String(i).padStart(2, '0')}.png` });
    }
    console.log('motion', pose);
  }
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close();
process.kill(-server.pid);
