// #290 audio check: plays tunnel.html?play headless (torch off), walks into the pump room from the east doorway and
// listens on the buses through the reveal: the beds ducked, the music bus carrying one low held note that swells
// (no sting: no jump in the first 100 ms), the creature bus carrying its breath, both gone by the end of the hold,
// then the scuttle when it leaves. Run: npm run build && node tools/check-t290.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t290';
mkdirSync(out, { recursive: true });
const PORT = 4820;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101`);
  await page.waitForFunction(() => window.__l01?.warmup?.ready, null, { timeout: 300000 });
  await page.mouse.click(640, 360);
  await page.evaluate(() => { window.__l01.sound.unlock(); window.__l01.renderer.domElement.requestPointerLock(); });
  await page.waitForTimeout(500);
  const result = await page.evaluate(async () => {
    const L = window.__l01, S = L.sound, c = S.ctx, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const meter = (bus) => { const a = c.createAnalyser(); a.fftSize = 2048; S.out(bus).connect(a); const d = new Float32Array(a.fftSize); return () => { a.getFloatTimeDomainData(d); let s = 0; for (const v of d) s += v * v; return Math.sqrt(s / d.length); }; };
    const music = meter('music'), creatureBus = meter('creature');
    const events = []; const t0 = performance.now();
    const keep = L.revealStaging.log; L.revealStaging.log = (type, d) => { events.push({ t: +((performance.now() - t0) / 1000).toFixed(2), type, ...d }); keep(type, d); };
    const vk = L.voice.play.bind(L.voice); L.voice.play = (n, ...a) => { events.push({ t: +((performance.now() - t0) / 1000).toFixed(2), type: `voice-${n}` }); return vk(n, ...a); };
    if (L.flashlight.on) L.flashlight.toggle();
    const R = L.creature.ai.tunnel.reveal, at = R.at, room = R.room;
    const dx = room.x - at.x, dz = room.z - at.z, d = Math.hypot(dx, dz) || 1;
    const stand = (m) => { L.player.position.set(at.x + (dx / d) * m, 0, at.z + (dz / d) * m); L.player.yaw = Math.atan2(-(at.x - L.player.position.x), -(at.z - L.player.position.z)); };
    // Walk in from 16 m to 9 m over ~3 s, then stand still, torch off.
    const samples = []; let revealAt = null;
    for (let i = 0; i <= 300; i++) {
      const m = Math.max(9, 16 - i * 0.2); stand(m);
      const st = L.creature.state;
      if (revealAt == null && st === 'reveal') revealAt = performance.now();
      samples.push({ t: +((performance.now() - t0) / 1000).toFixed(2), m: +m.toFixed(1), state: st, music: +music().toFixed(4), creature: +creatureBus().toFixed(4), duck: +(L.tension.duckLeft ?? 0).toFixed(2), torch: L.flashlight.on });
      await sleep(100);
      if (revealAt && events.some((e) => e.type === 'reveal-staging-gone') && performance.now() - revealAt > 1500 + (performance.now() - revealAt) * 0) { await sleep(1500); break; }
    }
    L.revealStaging.log = keep;
    return { events, samples, revealAt: revealAt ? +((revealAt - t0) / 1000).toFixed(2) : null };
  });
  const r = result, rev = r.revealAt;
  const during = r.samples.filter((s) => rev != null && s.t >= rev && s.t <= rev + 6);
  const firstMusic = during.slice(0, 2).map((s) => s.music), peak = Math.max(0, ...during.map((s) => s.music));
  const summary = {
    revealAtS: rev, events: r.events,
    musicPeakRms: peak, musicFirst200ms: firstMusic, musicAfterHold: r.samples.filter((s) => rev != null && s.t > rev + 7.5).map((s) => s.music).slice(0, 3),
    creaturePeakRms: Math.max(0, ...during.map((s) => s.creature)),
    duckLeftAtReveal: during[0]?.duck, duckLeftAt5s: during.find((s) => s.t >= rev + 5)?.duck,
    torchOnAnyTime: r.samples.some((s) => s.torch), errors,
  };
  writeFileSync(`${out}/t290-audio-check.json`, JSON.stringify({ summary, samples: r.samples }, null, 2));
  console.log(JSON.stringify(summary, null, 2));
} finally { await browser.close(); server.kill(); }
