// #281 check: the F6 profile recorder in the tunnels. Run: npm run build && node tools/check-t281.mjs [outDir]
// 1) without ?perf/?profile the recorder chunk is never requested; 2) with ?play&perf, F6 shows the panel,
// Shift+F6 starts recording, the game keeps running (sim ticks advance), the panel's numbers move, pointer lock
// isn't taken, and an evidence event gets a run-scoped id; 3) export works.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t281';
mkdirSync(out, { recursive: true });
const PORT = 4817;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const results = {};
try {
  { // 1: no flag, no recorder
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const reqs = []; page.on('request', (r) => reqs.push(r.url()));
    await page.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101`);
    await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
    await page.waitForTimeout(1500);
    results.noFlag = { profiler: await page.evaluate(() => window.__l01.profiler), recorderChunkRequested: reqs.some((u) => /\/tunnel-[\w-]+\.js$/.test(u) && !/tunnel\.html/.test(u)), panel: await page.$('#profiler-panel') !== null };
    await page.close();
  }
  { // 2: ?play&perf
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${PORT}/tunnel.html?play&perf&seed=101`);
    await page.waitForFunction(() => window.__l01?.profiler, null, { timeout: 120000 });
    await page.keyboard.press('F6');
    const shown = await page.$eval('#profiler-panel', (e) => getComputedStyle(e).display);
    await page.keyboard.press('Shift+F6');
    const t0 = await page.evaluate(() => ({ tick: window.__l01.sim.tick, label: document.querySelector('#profiler-panel [data-k="label"]').textContent }));
    await page.waitForTimeout(6000);
    await page.evaluate(() => window.__l01.profiler.onLog('photo', { subject: 'tunnel-monster', distance: 6.2, score: 71 }));
    await page.evaluate(() => window.__l01.profiler.panel.render());
    const t1 = await page.evaluate(() => ({ tick: window.__l01.sim.tick, live: window.__l01.profiler.rec.live(), stats: document.querySelector('#profiler-panel [data-k="stats"]').textContent,
      lock: !!document.pointerLockElement, focus: document.activeElement?.tagName, events: window.__l01.profiler.rec.events.map((e) => [e.event_id, e.type, e.category]) }));
    await page.screenshot({ path: `${out}/t281-panel.png` });
    await page.waitForTimeout(3000);
    await page.evaluate(() => window.__l01.profiler.panel.render());
    const t2 = await page.evaluate(() => ({ stats: document.querySelector('#profiler-panel [data-k="stats"]').textContent }));
    const data = await page.evaluate(() => window.__l01.profiler.rec.exportData());
    writeFileSync(`${out}/t281-sample-export.json`, JSON.stringify({ summary: data.summary, events: data.events, frames: { columns: data.frames.columns, first_rows: data.frames.rows.slice(0, 20), rows_total: data.frames.rows.length } }, null, 2));
    results.perf = { panelDisplay: shown, labelAtStart: t0.label, ticksAdvanced: t1.tick - t0.tick, live: t1.live, statsAt6s: t1.stats, statsAt9s: t2.stats, pointerLockTaken: t1.lock, focusedElement: t1.focus, events: t1.events,
      summary: { frames: data.summary.frames_recorded, interval: data.summary.frame_interval, update: data.summary.cpu_update, render: data.summary.cpu_render, stalls: data.summary.stalls.length, long_tasks: data.summary.long_tasks.supported ? { count: data.summary.long_tasks.count } : data.summary.long_tasks }, errors };
    await page.close();
  }
} finally { await browser.close(); server.kill(); }
console.log(JSON.stringify(results, null, 2));
writeFileSync(`${out}/t281-check.json`, JSON.stringify(results, null, 2));
