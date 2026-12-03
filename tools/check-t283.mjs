// #283 The 60 Hz verdict and the cost of profiling, in the real tunnel build.
//  1. Overhead: the same fixed tunnel walk (start -> junction -> east tunnel and back), alternating recorder off
//     (?perf&rec=0: no corner readout, no recorder) and on (?perf: the readout, the recorder), N rounds each; the median CPU frame work of each run, then the median of the
//     off runs vs the on runs: the difference in ms and %, against the 5% gate. Writes src/profiling/overhead283.js
//     (carried into every exported manifest.json).
//  2. Agreement: after a walk the F6 panel's verdict line and the exported summary.json / manifest.json verdict are
//     the same string; the bundle validates.
//  3. A crash mid-run (?crash=3) fails the verdict ("crashed").
// Saves screenshots of the F6 panel to .ballast/media/t283/ and the figures to .ballast/media/t283/overhead.json.
// Run: npm run build && node tools/check-t283.mjs [rounds=3] [walkSeconds=40]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const ROUNDS = Number(process.argv[2] ?? 3), WALK_S = Number(process.argv[3] ?? 40);
const out = '.ballast/media/t283'; mkdirSync(out, { recursive: true });
const PORT = 4883;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', 'dist'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
let fails = 0; const check = (name, ok, info) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info !== undefined ? ' ' + JSON.stringify(info) : ''}`); };
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

/** Open the tunnel, take control, walk the fixed route for WALK_S seconds of real time. Returns the page. */
async function walk(query, seconds = WALK_S) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    let locked = null;
    Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
    Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
    Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  });
  await page.goto(`http://127.0.0.1:${PORT}/tunnel.html?gym&cleared&seed=101&${query}`);
  await page.waitForFunction(() => window.__l01?.sim && (window.__l01.warmup?.ready ?? true), null, { timeout: 240000 });
  for (let i = 0; i < 20 && !(await page.evaluate(() => __l01.input.locked)); i++) { await page.evaluate(() => document.getElementById('l01-overlay')?.click()); await page.waitForTimeout(400); }
  // The fixed route, in cells (start -> junction -> east tunnel -> back), walked at 2 m/s by real time.
  await page.evaluate(() => {
    const L = __l01, w = (c) => ({ x: (c.x - 31.5) * 4, z: (c.y - 23.5) * 4 });
    const route = [{ x: 32, y: 3.5 }, { x: 32, y: 9.5 }, { x: 36, y: 9.5 }, { x: 44, y: 9.5 }, { x: 36, y: 9.5 }, { x: 32, y: 9.5 }, { x: 32, y: 3.5 }].map(w);
    const legs = route.slice(1).map((b, i) => ({ a: route[i], b, len: Math.hypot(b.x - route[i].x, b.z - route[i].z) })), total = legs.reduce((s, l) => s + l.len, 0);
    const t0 = performance.now(), orig = L.sim.frame.bind(L.sim);
    L.sim.frame = (dt) => {
      let d = ((performance.now() - t0) / 1000 * 2) % total;
      for (const l of legs) { if (d <= l.len) { const k = d / l.len; L.player.position.x = l.a.x + (l.b.x - l.a.x) * k; L.player.position.z = l.a.z + (l.b.z - l.a.z) * k; L.player.yaw = Math.atan2(-(l.b.x - l.a.x), -(l.b.z - l.a.z)); break; } d -= l.len; }
      return orig(dt);
    };
  });
  await page.waitForTimeout(seconds * 1000);
  return { page, errors };
}

try {
  // 1. Overhead: alternate off / on so drift in the machine hits both alike.
  const off = [], on = [], selfUs = [], poolOff = [], poolOn = [];   // per-run medians, and every frame pooled (the figure)
  for (let r = 0; r < ROUNDS; r++) {
    for (const rec of ['0', '1']) {
      const { page } = await walk(`perf&rec=${rec}`);
      const m = await page.evaluate(() => { const r = __l01.perfRun; return { med: r.medianWork(), n: r.workN, all: Array.from(r.work.slice(0, Math.min(r.workN, r.work.length))).slice(3), self: r.rec ? r.rec.selfMs / Math.max(1, r.rec.selfCalls) * 1000 : null }; });
      (rec === '1' ? on : off).push(m.med); (rec === '1' ? poolOn : poolOff).push(...m.all); if (m.self != null) selfUs.push(m.self);
      console.log(`round ${r + 1} recorder ${rec === '1' ? 'on ' : 'off'}: median CPU frame work ${m.med.toFixed(2)} ms over ${m.n} frames`);
      await page.close();
    }
  }
  const offMs = median(poolOff), onMs = median(poolOn), diff = onMs - offMs, pct = diff / offMs * 100;
  const figure = { status: 'measured', method: `fixed tunnel walk (start -> junction -> east tunnel and back, 2 m/s), ${ROUNDS} alternating runs of ${WALK_S} s each with the recorder off (?perf&rec=0) and on (?perf), software GPU (SwiftShader), 1280x720`,
    frames_off: poolOff.length, frames_on: poolOn.length,
    median_cpu_frame_work_off_ms: +offMs.toFixed(2), median_cpu_frame_work_on_ms: +onMs.toFixed(2), diff_ms: +diff.toFixed(3), diff_pct: +pct.toFixed(2), gate_pct: 5,
    within_gate: pct <= 5, recorder_self_per_frame_us: +median(selfUs).toFixed(2), runs_off_ms: off.map((v) => +v.toFixed(2)), runs_on_ms: on.map((v) => +v.toFixed(2)), measured: new Date().toISOString().slice(0, 10) };
  writeFileSync(`${out}/overhead.json`, JSON.stringify(figure, null, 2));
  writeFileSync('src/profiling/overhead283.js', `// #283 The measured cost of profiling, written by tools/check-t283.mjs (a fixed tunnel walk, recorder on vs off).\n// Carried into every exported manifest.json as profiling_overhead.measured.\nexport const OVERHEAD = ${JSON.stringify(figure, null, 2)};\n`);
  check(`profiling overhead within 5% (median CPU frame work off ${offMs.toFixed(2)} ms, on ${onMs.toFixed(2)} ms, ${diff >= 0 ? '+' : ''}${diff.toFixed(2)} ms, ${pct.toFixed(1)}%)`, pct <= 5, figure);

  // 2. Agreement: the panel and the files say the same.
  {
    const { page, errors } = await walk('perf', 20);
    await page.keyboard.press('F6'); await page.waitForTimeout(700);
    const r = await page.evaluate(() => {
      const run = __l01.perfRun; run.panel.render();
      const panel = document.getElementById('prof-verdict').textContent;
      const b = run.rec.exportBundle();
      return { panel, summary: JSON.parse(b.files['summary.json']).verdict, manifest: JSON.parse(b.files['manifest.json']).verdict,
        overhead: JSON.parse(b.files['manifest.json']).profiling_overhead, areas: Object.keys(JSON.parse(b.files['summary.json']).gate_60hz.areas), files: b.files };
    });
    writeFileSync(`${out}/sample.summary.json`, r.files['summary.json']); writeFileSync(`${out}/sample.manifest.json`, r.files['manifest.json']);
    await page.screenshot({ path: `${out}/f6-panel-verdict.png` });
    console.log('panel:', r.panel); console.log('areas:', r.areas.join(', '));
    check('the F6 panel and summary.json show the same verdict', r.panel === `60 Hz: ${r.summary}`, { panel: r.panel, summary: r.summary });
    check('manifest.json carries the same verdict', r.manifest === r.summary);
    check('a 20 s run is INCOMPLETE, never PASS', /^INCOMPLETE: /.test(r.summary), r.summary);
    check('the walk is tagged by area (start, mural)', r.areas.includes('start') && r.areas.includes('mural'), r.areas);
    check('manifest.json carries the profiling overhead', !!r.overhead?.measured && r.overhead.this_run.frame_calls > 0, r.overhead.this_run);
    check('no page errors', errors.length === 0, errors.slice(0, 3));
    await page.close();
  }
  // 3. A crash fails the verdict.
  {
    const { page } = await walk('perf&crash=1', 5);
    await page.waitForFunction(() => __l01.perfRun.rec.counts.crash > 0, null, { timeout: 120000 }).catch(() => {});
    const v = await page.evaluate(() => __l01.perfRun.rec.verdict().verdict);
    await page.evaluate(() => __l01.perfRun.panel.toggle(true));
    await page.screenshot({ path: `${out}/f6-panel-crash.png` });
    check('a crash mid-run names it in the verdict', /crashed/.test(v), v);
    await page.close();
  }
} finally {
  await browser.close(); server.kill();
  process.exit(fails ? 1 : 0);
}
