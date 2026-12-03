// #282 check: segments, the retry reload keeping the run ID, and the F7 ZIP. Run: npm run build && node tools/check-t282.mjs [outDir]
// Plays tunnel.html?play&profile headless: the cards and warm-up (loading), click in (control), walk off the stair
// (the collapse), visit each area, pause, black out, reload (retry), click in again, then F7 and read the ZIP.
import { createRequire } from 'node:module';
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t282';
mkdirSync(out, { recursive: true });
const PORT = 4818;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
await ctx.addInitScript(() => {   // headless has no real pointer lock: stub it so the game's own handlers run
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const log = (...a) => console.log(...a);
const ready = async () => {
  await page.waitForFunction(() => window.__l01?.profiler && window.__l01.warmup?.ready, null, { timeout: 300000 });
};
const clickIn = async () => { await page.evaluate(() => window.__l01.renderer.domElement.requestPointerLock()); await page.waitForTimeout(200); };
const goCell = (x, y) => page.evaluate(([x, y]) => { const L = window.__l01, CELL = 4; L.player.position.set((x - 32 + 0.5) * CELL, 0, (y - 24 + 0.5) * CELL); }, [x, y]);
const seg = () => page.evaluate(() => window.__l01.profiler.rec.segment);
const hold = async (ms, cell) => { const t = Date.now(); while (Date.now() - t < ms) { if (cell) await goCell(...cell); await page.waitForTimeout(250); } };
try {
  await page.goto(`http://localhost:${PORT}/tunnel.html?play&profile&seed=101`);
  await ready();
  const s0 = await seg();
  await clickIn();
  const runId = await page.evaluate(() => window.__l01.profiler.rec.runId);
  const seen = { before_click: s0 };
  await hold(1500, [32, 3]); seen.start = await seg();
  await goCell(32, 9); await page.waitForTimeout(300); seen.just_after_walking_off = await seg();
  for (const [name, c] of Object.entries({ mural: [32, 11], gallery: [44, 10], pump_room: [14, 24], culvert: [18, 36], grate: [58, 20], exit: [56, 40] })) { await hold(2500, c); seen[name] = await seg(); }
  await page.evaluate(() => document.exitPointerLock()); await page.waitForTimeout(200);
  await hold(1500); seen.paused = await seg();
  await clickIn(); await hold(1000, [44, 10]);
  await page.evaluate(() => window.__l01.blackout('cold'));
  await page.waitForTimeout(800); seen.after_blackout = await seg();
  await page.screenshot({ path: `${out}/t282-blackout-panel.png` });
  await page.evaluate(() => location.reload());
  await ready();
  const after = await page.evaluate(() => ({ runId: window.__l01.profiler.rec.runId, pages: window.__l01.profiler.rec.pages, segment: window.__l01.profiler.rec.segment, recording: window.__l01.profiler.rec.recording }));
  seen.after_reload = after.segment;
  await clickIn(); await hold(2000, [32, 3]); seen.after_retry_control = await seg();
  await page.screenshot({ path: `${out}/t282-panel-after-retry.png` });
  const dl = page.waitForEvent('download');
  await page.keyboard.press('F7');
  const d = await dl;
  const zipPath = `${out}/${d.suggestedFilename()}`;
  await d.saveAs(zipPath);
  const tmp = `${out}/unzipped`; rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp);
  execSync(`unzip -o -q "${zipPath}" -d "${tmp}"`);
  const summary = JSON.parse(readFileSync(`${tmp}/summary.json`, 'utf8')), manifest = JSON.parse(readFileSync(`${tmp}/manifest.json`, 'utf8'));
  const events = readFileSync(`${tmp}/events.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  writeFileSync(`${out}/sample-summary.json`, JSON.stringify(summary, null, 2));
  writeFileSync(`${out}/sample-manifest.json`, JSON.stringify(manifest, null, 2));
  rmSync(tmp, { recursive: true, force: true });
  const result = { zip: d.suggestedFilename(), runIdKeptAcrossRetry: after.runId === runId, pagesAfterRetry: after.pages, recordingAfterRetry: after.recording, segmentsSeen: seen,
    transitions: summary.transitions.map((t) => `${t.kind} ${t.duration_ms} ms${t.open ? ' (open)' : ''}`), areas: Object.fromEntries(Object.entries(summary.areas).map(([k, v]) => [k, v.frames])),
    complete: summary.complete, incomplete: summary.incomplete_reasons, stalls: summary.stalls_over_100ms.count, inPlayP95: summary.in_play.frame_interval.p95_ms, missed60: summary.in_play.missed_60hz_intervals_pct,
    gpu: summary.machine.gpu_renderer, refresh: summary.machine.refresh_rate_estimate_hz, manifestFiles: manifest.files.map((f) => `${f.name}:${f.records}`), events: events.length,
    eventIdsUnique: new Set(events.map((e) => e.event_id)).size === events.length, eventTypes: [...new Set(events.map((e) => e.type))], errors };
  // A plain reload (not a retry) continues the run but marks it incomplete.
  await page.evaluate(() => location.reload()); await ready();
  result.plainReload = await page.evaluate(() => ({ sameRun: window.__l01.profiler.rec.runId, interruptions: window.__l01.profiler.rec.interruptions }));
  result.plainReload.sameRun = result.plainReload.sameRun === runId;
  writeFileSync(`${out}/t282-check.json`, JSON.stringify(result, null, 2));
  log(JSON.stringify(result, null, 2));
} finally { await browser.close(); server.kill(); }
