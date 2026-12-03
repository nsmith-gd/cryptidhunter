// #253 The first minute, measured: New Career's premise cards (read at a reading pace), the briefing,
// "Click to start", the first steps, the stair collapse, and the creature's first appearance (the pump-room
// reveal). Per frame: the time since the last frame, and what the GPU had to build that frame: new shader
// programs, textures and geometries uploaded. Those builds are the hitches the director felt; in software
// GL (no GPU here) every frame is slow anyway, so the build counts are the clean signal and the frame
// times show the spikes. Run: npm run build && node tools/perf-t253.mjs [label] [port] [distDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const label = process.argv[2] || 'after';
const PORT = Number(process.argv[3] || 4753);
const cwd = process.argv[4] || '.';
const out = '.ballast/media/t253';
mkdirSync(out, { recursive: true });
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', cwd });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(300000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  // Every frame: [t, dt, programs, textures, geometries]. Marks: [t, name].
  window.__f = []; window.__marks = []; let last = 0;
  const tick = (t) => {
    const r = window.__l01?.renderer;
    if (last) window.__f.push([+t.toFixed(1), +(t - last).toFixed(1), r?.info.programs.length ?? 0, r?.info.memory.textures ?? 0, r?.info.memory.geometries ?? 0]);
    last = t; requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  window.__mark = (n) => window.__marks.push([+performance.now().toFixed(1), n]);
});
const t0 = Date.now();
await page.goto(`http://localhost:${PORT}/tunnel.html?play&perf`);
await page.waitForFunction(() => /Click, Space or E|Click to start/.test(document.body.innerText), null, { timeout: 240000 });
const cardsAt = (Date.now() - t0) / 1000;
await page.evaluate(() => __mark('first card'));
// Read the cards at a steady pace (3 s each), like a player.
for (let i = 0; i < 8; i++) {
  if (!/Click, Space or E/.test(await page.evaluate(() => document.body.innerText))) break;
  await page.waitForTimeout(3000); await page.keyboard.press('Space');
}
await page.evaluate(() => __mark('briefing'));
// "Click to start": wait until the page says it is ready (after #253 it only shows then), up to 60 s.
const readyWait = Date.now();
await page.waitForFunction(() => /Click to start/.test(document.body.innerText) && !document.querySelector('#l01-warmup:not(.done)'), null, { timeout: 60000 }).catch(() => {});
const readyAfter = (Date.now() - readyWait) / 1000;
await page.waitForTimeout(1500);   // a moment reading the briefing
await page.evaluate(() => __mark('click to start'));
await page.mouse.click(480, 300);
await page.evaluate(() => { window.__l01.input.locked = true; });   // headless can't pointer-lock; the click's flag
// The first steps: walk forward until the stair collapses behind you (W held).
await page.evaluate(() => __mark('first step'));
await page.keyboard.down('KeyW');
await page.waitForFunction(() => window.__l01.collapsed, null, { timeout: 60000, polling: 50 }).catch(() => {});
await page.evaluate(() => __mark('collapse'));
await page.waitForTimeout(3000);
await page.keyboard.up('KeyW');
await page.waitForTimeout(1000);
// The creature's first appearance: walk into the pump room (placed at its door) until it is there.
await page.evaluate(() => {
  const L = window.__l01, w = (p) => ({ x: (p.x - 32 + 0.5) * 4, z: (p.y - 24 + 0.5) * 4 });
  const a = w({ x: 14, y: 20 }); L.player.position.set(a.x, 0, a.z); L.player.yaw = Math.PI; L.player.pitch = 0;   // facing south, into the room
  __mark('walk to pump room');
});
await page.waitForTimeout(2500);
await page.keyboard.down('KeyW');
const revealed = await page.waitForFunction(() => window.__l01.creature.revealed || window.__l01.creature.ai?.mesh?.visible, null, { timeout: 30000, polling: 50 }).then(() => true).catch(() => false);
await page.evaluate(() => __mark('creature appears'));
await page.waitForTimeout(600); await page.keyboard.up('KeyW');
await page.waitForTimeout(3000);
const res = await page.evaluate(() => ({ f: window.__f, marks: window.__marks, warm: window.__l01.warmup?.report ?? null }));
// Windows: each event's frames from its mark to the next mark (the first step: 3 s from the click).
const at = (n) => res.marks.find((m) => m[1] === n)?.[0];
const win = (a, b) => res.f.filter(([t]) => t >= a && t < b);
const summary = {};
const sum = (name, a, b) => {
  const fr = win(a, b); if (!fr.length) return;
  const ms = fr.map((x) => x[1]).sort((p, q) => p - q), base = fr[0], end = fr.at(-1);
  summary[name] = { frames: fr.length, median: ms[Math.floor(ms.length / 2)], worst: ms.at(-1), newShaders: end[2] - base[2], newTextures: end[3] - base[3], newGeometries: end[4] - base[4] };
};
const f0 = res.f.find(([t]) => t >= at('click to start'));
sum('cards + briefing', at('first card'), at('click to start'));
sum('first step (3 s from the click)', at('click to start'), at('click to start') + 3000);
sum('stair collapse (3 s)', at('collapse') - 300, at('collapse') + 3000);
sum('creature first appears (3 s)', at('creature appears') - 300, at('creature appears') + 3000);
sum('whole first minute after the click', at('click to start'), res.f.at(-1)[0] + 1);
console.log(JSON.stringify({ label, cardsAt, readyAfter, revealed, warm: res.warm }, null, 0));
for (const [k, v] of Object.entries(summary)) console.log(k.padEnd(36), JSON.stringify(v));
console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 3))}` : 'no page errors');
writeFileSync(`${out}/perf-${label}.json`, JSON.stringify({ label, cardsAt, readyAfter, revealed, summary, marks: res.marks, frames: res.f, warm: res.warm, errors }));
await browser.close(); server.kill();
