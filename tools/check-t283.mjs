// #283 The 60 Hz verdict and the cost of profiling, in the real tunnel build.
//  1. Overhead: the same fixed tunnel walk (start -> junction -> east tunnel and back), alternating profiling off
//     (?perf&rec=0: no corner readout, no recorder) and on (?perf&profile: the readout, the F6 recorder recording), N rounds each; the median CPU frame work of each run, then the median of the
//     off runs vs the on runs: the difference in ms and %, against the 5% gate. Writes src/profiler/overhead283.js
//     (carried into every exported manifest.json).
//  2. Agreement: after a walk the F6 panel's verdict line and the saved (F7) summary.json / manifest.json verdict are
//     the same string.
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
  const off = [], on = [], poolOff = [], poolOn = [];   // per-run medians, and every frame pooled (the figure)
  for (let r = 0; r < ROUNDS; r++) {
    for (const rec of ['0', '1']) {
      const { page } = await walk(rec === '1' ? 'perf&profile' : 'perf&rec=0');
      const m = await page.evaluate(() => { const w = __l01.workMeter, a = Array.from(w.samples()).slice(3); const s = [...a].sort((x, y) => x - y); return { med: s[Math.floor(s.length / 2)], n: w.workN, all: a, recording: !!__l01.profiler?.rec.recording }; });
      if (rec === '1' && !m.recording) check('the "on" run is recording', false);
      (rec === '1' ? on : off).push(m.med); (rec === '1' ? poolOn : poolOff).push(...m.all);
      console.log(`round ${r + 1} profiling ${rec === '1' ? 'on ' : 'off'}: median CPU frame work ${m.med.toFixed(2)} ms over ${m.n} frames`);
      await page.close();
    }
  }
  const offMs = median(poolOff), onMs = median(poolOn), diff = onMs - offMs, pct = diff / offMs * 100;
  const figure = { status: 'measured', method: `fixed tunnel walk (start -> junction -> east tunnel and back, 2 m/s), ${ROUNDS} alternating runs of ${WALK_S} s each, profiling off (?perf&rec=0: no corner readout, no recorder) and on (?perf&profile: the corner readout and the F6 recorder recording); CPU frame work = the frame callback's length; software GPU (SwiftShader), 1280x720`,
    frames_off: poolOff.length, frames_on: poolOn.length,
    median_cpu_frame_work_off_ms: +offMs.toFixed(2), median_cpu_frame_work_on_ms: +onMs.toFixed(2), diff_ms: +diff.toFixed(3), diff_pct: +pct.toFixed(2), gate_pct: 5,
    within_gate: pct <= 5, runs_off_ms: off.map((v) => +v.toFixed(2)), runs_on_ms: on.map((v) => +v.toFixed(2)), measured: new Date().toISOString().slice(0, 10) };
  writeFileSync(`${out}/overhead.json`, JSON.stringify(figure, null, 2));
  writeFileSync('src/profiler/overhead283.js', `// #283 The measured cost of profiling, written by tools/check-t283.mjs (a fixed tunnel walk, profiling on vs off).\n// Carried into every exported manifest.json as profiling_overhead.\nexport const OVERHEAD = ${JSON.stringify(figure, null, 2)};\n`);
  check(`profiling overhead within 5% (median CPU frame work off ${offMs.toFixed(2)} ms, on ${onMs.toFixed(2)} ms, ${diff >= 0 ? '+' : ''}${diff.toFixed(2)} ms, ${pct.toFixed(1)}%)`, pct <= 5, figure);

  /** Press F7 and read the saved ZIP's files (stored, uncompressed). */
  const saveZip = async (page) => {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.keyboard.press('F7')]);
    const zipPath = `${out}/${dl.suggestedFilename()}`; await dl.saveAs(zipPath);
    const { execFileSync } = await import('node:child_process');
    const json = execFileSync('python3', ['-c', 'import sys,zipfile,json; z=zipfile.ZipFile(sys.argv[1]); print(json.dumps({n: z.read(n).decode() for n in z.namelist()}))', zipPath]).toString();
    return { zipPath, files: JSON.parse(json) };
  };
  // 2. Agreement: the panel and the files say the same (F7, as the director saves it).
  {
    const { page, errors } = await walk('perf&profile', 20);
    await page.evaluate(() => { __l01.profiler.panel.toggle(true); });
    const { zipPath, files } = await saveZip(page);
    const panel = await page.evaluate(() => { __l01.profiler.panel.render(); return document.querySelector('#profiler-panel [data-k="verdict"]').textContent; });
    await page.screenshot({ path: `${out}/f6-panel-verdict.png` });
    const summary = JSON.parse(files['summary.json']), manifest = JSON.parse(files['manifest.json']);
    writeFileSync(`${out}/sample.summary.json`, files['summary.json']); writeFileSync(`${out}/sample.manifest.json`, files['manifest.json']);
    const { unlinkSync } = await import('node:fs'); unlinkSync(zipPath);
    console.log('panel:', panel); console.log('areas:', Object.keys(summary.gate_60hz.areas).join(', '));
    // Still recording, the panel moves on a frame or two after the save; the exact check is below, once stopped.
    check('while recording, the F6 panel and summary.json give the same kind of verdict', panel.split(':')[1] === ` ${summary.verdict.split(':')[0]}`, { panel, summary: summary.verdict });
    check('manifest.json carries the same verdict', manifest.verdict === summary.verdict);
    check('a 20 s run is INCOMPLETE, never PASS', /^INCOMPLETE: /.test(summary.verdict), summary.verdict);
    check('the walk is judged by area (descent_stair, mural)', !!summary.gate_60hz.areas.descent_stair && !!summary.gate_60hz.areas.mural, Object.keys(summary.gate_60hz.areas));
    check('manifest.json carries the profiling overhead', manifest.profiling_overhead?.status === 'measured', manifest.profiling_overhead?.diff_pct);
    check('no page errors', errors.length === 0, errors.slice(0, 3));
    // Exactly equal when nothing moves between the two: stop recording, then compare again.
    const same = await page.evaluate(() => { const p = __l01.profiler; p.rec.stop(); p.panel.render(); return document.querySelector('#profiler-panel [data-k="verdict"]').textContent; });
    const again = await saveZip(page);
    check('stopped: the panel line and the saved summary.json are identical', same === `60 Hz: ${JSON.parse(again.files['summary.json']).verdict}`, { panel: same, summary: JSON.parse(again.files['summary.json']).verdict });
    unlinkSync(again.zipPath);
    await page.close();
  }
  // 3. A crash fails the verdict.
  {
    const { page } = await walk('perf&profile&crash=1', 5);
    await page.waitForFunction(() => __l01.profiler?.rec.events.some((e) => e.type === 'crash'), null, { timeout: 120000 }).catch(() => {});
    const v = await page.evaluate(() => __l01.profiler.rec.verdict60.result().verdict);
    await page.evaluate(() => __l01.profiler.panel.toggle(true));
    await page.screenshot({ path: `${out}/f6-panel-crash.png` });
    check('a crash mid-run names it in the verdict', /crashed/.test(v), v);
    await page.close();
  }
} finally {
  await browser.close(); server.kill();
  process.exit(fails ? 1 : 0);
}
