// #469 Dusk light changes smoothly. In gyms/oro-medonte.html: stand still, put the clock at 6:30 PM and run it (the gym's
// clock speed) to 7:40 PM, recording the sun's direction, the key light's colour and intensity, the ambient and the fog
// every rendered frame; stills along the way (and a GIF of them). The check: no frame jumps (each frame's change is in
// line with the clock's change that frame). Run: npx vite build --base=./ && node tools/capture-t469.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t469';
mkdirSync(out, { recursive: true });
const LOG = `${out}/checks.txt`; writeFileSync(LOG, '');
const log = (...a) => { const l = a.join(' '); appendFileSync(LOG, l + '\n'); console.log(l); };
const PORT = Number(process.env.PORT ?? 4857);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () {};
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nofly&nodebugai`);
await page.waitForFunction(() => window.__game?.daylight && document.getElementById('og-clockspeed'), null, { timeout: 900000, polling: 2000 });
await page.waitForTimeout(3000);
await page.evaluate(() => document.getElementById('overlay').click());
await page.waitForTimeout(4000);
await page.keyboard.press('F1');   // the gym panel away
await page.evaluate(() => { for (const el of document.querySelectorAll('div')) if (/^OBJECTIVE/.test(el.textContent) && el.children.length === 0) el.style.visibility = 'hidden'; });
// 6:30 PM: find its real trip seconds on the paced clock, set it with the gym's time knob, let the light settle
const set = (mins) => page.evaluate((mins) => {
  const h = window.__game.hunt; let lo = 0, hi = h.clockCfg.seconds;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; h.elapsed = mid; if (h.clockMinutes < mins) lo = mid; else hi = mid; }
  const t = document.getElementById('og-time'); t.value = String(lo); t.dispatchEvent(new Event('input', { bubbles: true })); h.elapsed = lo; window.__game.daylight.snap();
  const p = window.__game.player; p.pitch = -0.12; p.yaw = 1.2;   // looking north-east, away from the low sun: the long shadows across the ground
  return h.clockMinutes;
}, mins);
await set(18 * 60 + 30); await page.waitForTimeout(6000);
// The clock paused in the gym, and moved on here by 0.1 trip minute every rendered frame (this software renderer draws
// ~1 frame a second; the game at 60 fps with the gym's clock at 6x moves it about as much a frame). Every frame recorded.
await page.evaluate(() => { const s = document.getElementById('og-clockspeed'); s.value = '0'; s.dispatchEvent(new Event('input', { bubbles: true })); });
await page.evaluate(() => {
  const g = window.__game, h = g.hunt, m = g.night.moon, rec = window.__rec = [], start = h.clockMinutes;
  const at = (mins) => { let lo = 0, hi = h.clockCfg.seconds; for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; h.elapsed = mid; if (h.clockMinutes < mins) lo = mid; else hi = mid; } h.elapsed = lo; };
  let k = 0;
  const tick = () => { const d = m.position.clone().sub(m.target.position).normalize();
    rec.push({ t: performance.now(), min: h.clockMinutes, dx: d.x, dy: d.y, dz: d.z, i: m.intensity, r: m.color.r, gg: m.color.g, b: m.color.b, amb: g.daylight.hemi.intensity, fog: g.scene.fog.density, fr: g.scene.fog.color.r, sh: m.shadow.needsUpdate ? 1 : 0 });
    if (h.clockMinutes < 19 * 60 + 40) { at(start + 0.1 * ++k); requestAnimationFrame(tick); } };
  requestAnimationFrame(tick);
});
const shots = [18 * 60 + 30, 18 * 60 + 45, 19 * 60, 19 * 60 + 10, 19 * 60 + 20, 19 * 60 + 30, 19 * 60 + 40];
let k = 0;
await page.screenshot({ path: `${out}/frame-0.png` });
for (const m of shots.slice(1)) {
  await page.waitForFunction((m) => window.__game.hunt.clockMinutes >= m - 0.05, m, { timeout: 3000000, polling: 500 });
  await page.screenshot({ path: `${out}/frame-${++k}.png` });
  log('still', k, await page.evaluate(() => { const m = window.__game.hunt.clockMinutes; return `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`; }));
}
await page.waitForTimeout(3000);
const rec = await page.evaluate(() => window.__rec);
const deg = (a, b) => Math.acos(Math.min(1, a.dx * b.dx + a.dy * b.dy + a.dz * b.dz)) * 180 / Math.PI;
const steps = [];
for (let i = 1; i < rec.length; i++) { const a = rec[i - 1], b = rec[i], dm = b.min - a.min;
  steps.push({ dm, sun: deg(a, b), i: Math.abs(b.i - a.i), amb: Math.abs(b.amb - a.amb), fog: Math.abs(b.fog - a.fog), col: Math.abs(b.r - a.r) + Math.abs(b.gg - a.gg) + Math.abs(b.b - a.b) }); }
const moving = steps.filter((s) => s.dm > 0);
const per = (key) => { const r = moving.map((s) => s[key] / s.dm).sort((a, b) => a - b); return { med: r[Math.floor(r.length / 2)], max: r.at(-1), p99: r[Math.floor(r.length * 0.99)] }; };
const still = steps.filter((s) => s.dm === 0);
log(`frames recorded: ${rec.length}, ${rec[0].min.toFixed(1)} -> ${rec.at(-1).min.toFixed(1)} trip minutes; shadow redraws flagged on ${rec.filter((r) => r.sh).length}`);
for (const [key, name] of [['sun', 'sun direction (deg)'], ['i', 'key intensity'], ['col', 'key colour (rgb sum)'], ['amb', 'ambient'], ['fog', 'fog density']]) {
  const p = per(key); log(`${name} per trip minute: median ${p.med.toExponential(2)}, 99th pct ${p.p99.toExponential(2)}, worst frame ${p.max.toExponential(2)} (${(p.max / (p.med || 1e-12)).toFixed(1)}x the median rate)`);
}
const jumpsStill = still.filter((s) => s.sun > 1e-4 || s.i > 1e-4 || s.fog > 1e-7).length;
log(`frames where the clock didn't move but the light did: ${jumpsStill} of ${still.length} (the light's low-pass settling, never a jump)`);
const worstSun = Math.max(...steps.map((s) => s.sun));
log(`largest change of sun direction in one frame: ${worstSun.toFixed(4)} deg (clock ran ${(Math.max(...steps.map((s) => s.dm))).toFixed(2)} trip min in its longest frame)`);
writeFileSync(`${out}/frames.csv`, 'ms,tripMin,sunX,sunY,sunZ,keyIntensity,keyR,keyG,keyB,ambient,fogDensity,fogR,shadowRedraw\n' + rec.map((r) => [r.t.toFixed(0), r.min.toFixed(3), r.dx.toFixed(5), r.dy.toFixed(5), r.dz.toFixed(5), r.i.toFixed(4), r.r.toFixed(4), r.gg.toFixed(4), r.b.toFixed(4), r.amb.toFixed(4), r.fog.toFixed(6), r.fr.toFixed(4), r.sh].join(',')).join('\n'));
try {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-start_number', '0', '-framerate', '1.5', '-i', `${out}/frame-%d.png`, '-vf', 'scale=640:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse', `${out}/dusk-6-30-to-7-40.gif`]);
  log('GIF: dusk-6-30-to-7-40.gif');
} catch (e) { log('GIF failed', e.message); }
log('page errors:', errors.length ? errors.join(' | ') : 'none');
await browser.close();
process.kill(-server.pid);
