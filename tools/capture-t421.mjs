// #421 Trip toward dusk: the gym's time knob scrubbed 5:30 PM -> 9:40 PM at the meadow, a still at each time with the
// panel's readouts (time, night %, fear, Gouger state), and a log of the Gouger's state and distance from its bed.
// Run: npx vite build --base=./ && node tools/capture-t421.mjs <outDir>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = '.ballast/media/t421'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4721);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const log = [];
try {
  await page.addInitScript(() => {
    let locked = null;
    Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
    Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
    Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  });
  await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?debugai`);
  await page.waitForFunction(() => window.__game?.gym361 && document.querySelector('#og-ro b'));
  await page.waitForTimeout(1500);
  await page.click('#overlay');
  await page.waitForFunction(() => __game.input.locked);
  for (const [h, m] of [[17, 30], [19, 0], [20, 30], [21, 0], [21, 40]]) {
    const min = h * 60 + m, tag = `${h}${String(m).padStart(2, '0')}`;
    await page.evaluate((min) => { const g = __game; g.gymTeleport('meadow'); g.gym361.holdClock(min); const t = document.getElementById('og-time'); if (t) t.value = min; }, min);
    await page.waitForTimeout(6000);   // let the light, the AI and the meters settle at this time
    const info = await page.evaluate(() => {
      const g = __game, G = g.cryptids.cryptids.find((c) => c.profile.id === 'gouger'), p = g.player.position;
      return { time: document.getElementById('og-tod')?.textContent, clock: g.hunt.clock?.textContent, night: G?.night, lyingUp: G?.lyingUp, state: G ? g.gym340.gougerState(G) : '-',
        fromBed: G ? Math.hypot(G.agent.x - G.home0.x, G.agent.z - G.home0.z).toFixed(0) : '-', toYou: G ? Math.hypot(G.agent.x - p.x, G.agent.z - p.z).toFixed(0) : '-',
        fear: g.fear.value.toFixed(1), reasons: g.fear.reasons, woodsOut: g.woods?.out, objective: g.hunt.hud?.textContent?.split('\n')[0] };
    });
    log.push({ at: tag, ...info }); console.log(tag, JSON.stringify(info));
    await page.screenshot({ path: `${out}/scrub-${tag}.png` });
  }
  // Fast-forward through the evening: the AI and the meters run with the clock at 60x from 8:20 PM for ~70 s.
  await page.evaluate(() => { const g = __game; g.gym361.holdClock(20 * 60 + 20); g.gym340.clock.scale = 60; });
  for (let i = 0; i < 7; i++) {
    await page.waitForTimeout(10000);
    const s = await page.evaluate(() => { const g = __game, G = g.cryptids.cryptids.find((c) => c.profile.id === 'gouger');
      return { time: document.getElementById('og-tod')?.textContent, state: G ? g.gym340.gougerState(G) : '-', night: G?.night?.toFixed(2), fromBed: G ? Math.hypot(G.agent.x - G.home0.x, G.agent.z - G.home0.z).toFixed(0) : '-', fear: g.fear.value.toFixed(1) }; });
    log.push({ run: i, ...s }); console.log('run', JSON.stringify(s));
  }
} finally {
  writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
  await browser.close();
  try { process.kill(-server.pid); } catch {}
}
