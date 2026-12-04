// Level 1 tunnel smoke run (#285): one full hunt loop on the PRODUCTION build (dist/, served by
// `vite preview`, never the dev server), in a fresh browser profile, then a second pass that dies and
// retries three times. Run from a clean checkout:
//   npm ci && npm run smoke:l01          (builds, then runs)
//   node tools/smoke-l01.mjs [outDir]    (against an existing dist/)
//   node tools/smoke-l01.mjs [outDir] --gpu   (hardware GPU: frame intervals are real, see STALLS below)
//
// Pass 1 (the hunt): main menu -> NEW CAREER -> the premise cards -> the briefing -> into the tunnels ->
//   the stair collapses behind you -> the reveal in the pump room -> three photos in a row -> the chase
//   (its bluff charge) -> out up the maintenance ladder -> the debrief -> home -> back down (a reload)
//   -> play resumes.
// Pass 2 (death and retry): Quit to title -> NEW CAREER (confirm) -> cards -> into the tunnels -> die in
//   the deep culvert cold -> "Click to go back down" (a reload) -> play resumes; three times in a row.
//
// Menus, cards, the start click, the camera (hold right mouse, left-click), the torch key, the ladder (E)
// and every "back down" click are real clicks and keys. The walking between scenes is fast-forwarded:
// the harness steps the game's own simulation (held keys along the tunnel grid) without drawing, because
// software rendering in a CI container draws about 4 frames a second. Each scene is then played in real
// time with the game's own loop. The chase shortens the creature's waits (the same as ?threat=fast).
//
// It FAILS on: any console error or unhandled rejection; a crash banner or crash panel; webglcontextlost;
// an all-black canvas held for more than 2 s in play; the picture not updating (no frame) for more than
// 2 s outside fast-forward; no response to a key within 2 s; any in-play stall over 100 ms in the
// profiling recorder's export; any step of the loop not happening; a retry that gets slower or leaks
// (JS heap, documents, listeners, GPU programs/textures/geometries growing retry over retry, or more
// than one live AudioContext).
//
// STALLS: on a real GPU (--gpu) the recorder gets the real frame intervals. Under software rendering
// (SwiftShader, the default here) every interval is ~250 ms of software drawing, so the recorder gets the
// main-thread work per frame instead (the game's own JavaScript for the frame: simulation, AI, audio,
// shader compiles, texture uploads, GC). The platform token in the export names which one it is.
//
// Writes outDir/result.json (every check), outDir/*.png, and the recorder export
// (cryptozoology_*.summary.json / .events.jsonl / .manifest.json). Exits non-zero on any failure.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { ProfilingRecorder, validateBundle } from '../src/profiling/recorder.js';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const args = process.argv.slice(2);
const GPU = args.includes('--gpu');
const out = args.find((a) => !a.startsWith('--')) || '.ballast/media/t285';
mkdirSync(out, { recursive: true });
if (!existsSync('dist/tunnel.html')) { console.error('No build: run `npx vite build` first (npm run smoke:l01 does).'); process.exit(2); }
const PORT = 4485;
const server = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', shell: process.platform === 'win32' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: GPU ? ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--autoplay-policy=no-user-gesture-required']
  : ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'] });
const context = await browser.newContext({ viewport: { width: 960, height: 540 } });   // a fresh profile: no save, no settings
const page = await context.newPage();
page.setDefaultTimeout(180000);
const cdp = await context.newCDPSession(page);
await cdp.send('Performance.enable');
const URL0 = `http://localhost:${PORT}/`;

const result = { started: new Date().toISOString(), gpu: GPU, steps: [], failures: [], notes: [], consoleErrors: [], loads: [], retries: [], inputProbes: [] };
const fail = (what) => { result.failures.push(what); console.log(`  FAIL ${what}`); };
page.on('console', (m) => { if (m.type() === 'error') { result.consoleErrors.push(m.text().slice(0, 300)); fail(`console error: ${m.text().slice(0, 200)}`); } });
page.on('pageerror', (e) => { result.consoleErrors.push(e.message); fail(`page error / unhandled rejection: ${e.message.slice(0, 200)}`); });
page.on('crash', () => fail('the page crashed (renderer process died)'));

// ---- in-page instrumentation (every page load) -----------------------------------------------------
await page.addInitScript(() => {
  // Headless Chromium has no pointer lock: grant it when the game asks, as a browser would.
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); return Promise.resolve(); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };

  const S = window.__smoke = { loadAt: performance.now(), frames: [], black: [], freezes: [], ctxLost: 0, rejections: [], audioCtx: [], ff: false, lastFrameAt: null, blackSince: null, maxLuma: [] };
  addEventListener('webglcontextlost', () => { S.ctxLost++; }, true);
  addEventListener('unhandledrejection', (e) => { S.rejections.push(String(e.reason?.message ?? e.reason)); });
  // Every AudioContext the page makes (a retry must not pile them up).
  for (const name of ['AudioContext', 'webkitAudioContext']) {
    const C = window[name]; if (!C) continue;
    window[name] = class extends C { constructor(...a) { super(...a); S.audioCtx.push(this); } };
  }
  const inPlay = () => { const L = window.__l01; return !!(L && L.input?.locked && !L.ended && !L.crashed); };
  S.inPlay = inPlay;
  // Time each animation-frame callback (main-thread work per frame), grouped by frame.
  const raf = window.requestAnimationFrame.bind(window);
  let cur = null;
  window.requestAnimationFrame = (cb) => raf((t) => {
    const s = performance.now();
    try { cb(t); } finally {
      const d = performance.now() - s;
      if (!cur || cur.t !== t) { if (cur) S.frames.push(cur); cur = { t, work: 0, play: inPlay() && !S.ff, at: s, step: S.step ?? null, sim: +(window.__l01?.simTime ?? 0).toFixed(2) }; }
      cur.work += d;
    }
  });
  // Picture watch (own raw rAF, not timed): frame gaps, and the canvas brightness 4 times a second.
  const probe = document.createElement('canvas'); probe.width = 48; probe.height = 27;
  const pctx = probe.getContext('2d', { willReadFrequently: true });
  let lastSample = 0;
  const watch = (t) => {
    const now = performance.now();
    if (S.lastFrameAt != null && !S.ff && now - S.lastFrameAt > 2000) {
      const L = window.__l01;
      let parallel = null; try { parallel = !!L?.renderer.extensions.has('KHR_parallel_shader_compile'); } catch { /* */ }
      S.freezes.push({ at: Math.round(now - S.loadAt), gapMs: Math.round(now - S.lastFrameAt), inPlay: inPlay(), warming: !!L && !L.warmup?.ready, parallelCompile: parallel });
    }
    S.lastFrameAt = now;
    const L = window.__l01;
    if (L && now - lastSample > 250 && !S.ff) {
      lastSample = now;
      let max = 0;
      try {
        pctx.drawImage(L.renderer.domElement, 0, 0, 48, 27);
        const d = pctx.getImageData(0, 0, 48, 27).data;
        for (let i = 0; i < d.length; i += 4) max = Math.max(max, 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      } catch { max = -1; }
      S.lastLuma = max;
      if (inPlay()) {
        S.maxLuma.push(Math.round(max));
        if (max >= 0 && max < 6) {
          S.blackSince ??= now;
          if (now - S.blackSince > 2000 && !S.blackFlagged) { S.blackFlagged = true; S.black.push({ at: Math.round(now - S.loadAt), heldMs: Math.round(now - S.blackSince) }); }
        } else { S.blackSince = null; S.blackFlagged = false; }
      } else { S.blackSince = null; S.blackFlagged = false; }
    }
    raf(watch);
  };
  raf(watch);
  // Fast-forward: run the game's simulation without drawing (the picture and freeze watches pause).
  S.fastForward = (fn) => { S.ff = true; try { return fn(); } finally { S.ff = false; S.lastFrameAt = null; S.blackSince = null; } };
});

// In the tunnels: the grid walker (fast-forward) used between scenes.
const installWalker = () => page.evaluate(() => {
  const L = window.__l01, W = 64, H = 48, CELL = 4, g = L.layout.grid, P = L.player;
  const open = (x, y) => x >= 0 && y >= 0 && x < W && y < H && g[y * W + x] > 0;
  const toWorld = (c) => ({ x: (c.x - W / 2 + 0.5) * CELL, z: (c.y - H / 2 + 0.5) * CELL });
  const toCell = (x, z) => ({ x: Math.floor(x / CELL + W / 2), y: Math.floor(z / CELL + H / 2) });
  const bfs = (a, b, avoidDeep = true) => {
    const prev = new Map(), key = (c) => c.y * W + c.x, q = [a]; prev.set(key(a), null);
    while (q.length) {
      const c = q.shift(); if (c.x === b.x && c.y === b.y) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = { x: c.x + dx, y: c.y + dy };
        if (!open(n.x, n.y) || prev.has(key(n)) || (avoidDeep && g[key(n)] === 3 && !(n.x === b.x && n.y === b.y))) continue;
        prev.set(key(n), c); q.push(n);
      }
    }
    const path = []; for (let c = b; c; c = prev.get(key(c))) path.unshift(c);
    return path[0]?.x === a.x && path[0]?.y === a.y ? path : null;
  };
  const st = () => L.creature.cryptid?.state ?? L.creature.state ?? null;
  window.PT = {
    toWorld, toCell, bfs, st,
    hold(keys) { L.input.keys.clear(); for (const k of keys) L.input.keys.add(k); },
    here() { return toCell(P.position.x, P.position.z); },
    steps(n, until) { return __smoke.fastForward(() => { for (let i = 0; i < n; i++) { L.sim.step(); if (L.ended || until?.()) return i; } return n; }); },
    walkTo(cell, { until, avoidDeep = true, maxSecs = 240 } = {}) {
      return __smoke.fastForward(() => {
        const path = bfs(this.here(), cell, avoidDeep) ?? bfs(this.here(), cell, false); if (!path) return { ok: false, why: 'no path' };
        let steps = 0;
        for (const c of path.slice(1)) {
          const w = toWorld(c);
          for (let i = 0; i < 60 * 8; i++) {
            const dx = w.x - P.position.x, dz = w.z - P.position.z;
            if (Math.hypot(dx, dz) < 0.9) break;
            P.yaw = Math.atan2(-dx, -dz); P.pitch = -0.05; this.hold(['KeyW']); L.sim.step(); steps++;
            if (until?.() || L.ended || steps > maxSecs * 60) { this.hold([]); return { ok: !L.ended, stopped: true, secs: +(steps / 60).toFixed(1) }; }
          }
        }
        this.hold([]); return { ok: true, secs: +(steps / 60).toFixed(1) };
      });
    },
    face(p, pitch = null) { const dx = p.x - P.position.x, dz = p.z - P.position.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = pitch ?? Math.atan2((p.y ?? 0.8) - L.camera.position.y, Math.hypot(dx, dz)); },
    has(type) { return L.trace.some((e) => e.type === type); },
  };
});

const shot = (name) => page.screenshot({ path: `${out}/${name}.png` }).catch(() => {});
const evalL = (fn, arg) => page.evaluate(fn, arg);
const step = async (name, fn) => {
  const t0 = Date.now(), before = result.failures.length;
  let detail;
  await page.evaluate((n) => { if (window.__smoke) window.__smoke.step = n; }, name).catch(() => {});
  try { detail = await fn(); } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
  const ok = result.failures.length === before && detail?.ok !== false;
  if (detail?.ok === false && result.failures.length === before) fail(`${name}: ${detail.why ?? 'did not happen'}`);
  result.steps.push({ name, ok, secs: +((Date.now() - t0) / 1000).toFixed(1), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s) ${JSON.stringify(detail ?? {}).slice(0, 400)}`);
  return detail;
};
// Play in real time (the game's own loop draws) for ms.
const live = (ms) => page.waitForTimeout(ms);
// A real key press must show on screen within 2 s: the torch (F) toggles, then back.
async function probeInput(label) {
  const r = { label };
  // A swipe knocks the torch out for 3 s by design (F only shows a note then): probe once it is back.
  const knock = await evalL(() => window.__l01.torchKnock);
  if (knock > 0) { r.waitedForKnockS = +knock.toFixed(1); await page.waitForFunction(() => window.__l01.torchKnock <= 0, null, { timeout: 8000 }).catch(() => fail(`the knocked-out torch never came back (${label})`)); await live(300); }
  for (const leg of ['a', 'b']) {
    const was = await evalL(() => window.__l01.flashlight.on);
    const t0 = Date.now();
    await page.keyboard.press('KeyF');
    let ms = null;
    try { await page.waitForFunction((w) => window.__l01.flashlight.on !== w, was, { timeout: 2000, polling: 50 }); ms = Date.now() - t0; } catch { /* no response */ }
    r[leg] = ms;
    if (ms == null) fail(`no response to a key within 2 s (${label})`);
  }
  result.inputProbes.push(r);
  return r;
}
// Collect this page load's watch results (black canvas, frozen picture, lost context, audio contexts).
async function collectLoad(label) {
  const s = await evalL(() => {
    const S = window.__smoke;
    if (S.frames.at(-1)?.t !== undefined) { /* flushes on the next frame */ }
    const L = window.__l01, info = L?.renderer.info;
    return { frames: S.frames.map((f) => [Math.round(f.at), +f.work.toFixed(2), f.play ? 1 : 0, f.step, f.sim]), black: S.black, freezes: S.freezes, ctxLost: S.ctxLost, rejections: S.rejections,
      audio: S.audioCtx.map((c) => c.state), lumaMin: S.maxLuma.length ? Math.min(...S.maxLuma) : null, lumaMed: S.maxLuma.length ? S.maxLuma.slice().sort((a, b) => a - b)[S.maxLuma.length >> 1] : null,
      banner: !!document.getElementById('crash-banner'), panel: !!document.getElementById('crash-panel'),
      gpu: info ? { programs: info.programs?.length ?? null, geometries: info.memory.geometries, textures: info.memory.textures } : null,
      soundState: L?.sound?.ctx?.state ?? null, glRenderer: (() => { try { const gl = L.renderer.getContext(); const x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : null; } catch { return null; } })() };
  });
  for (const b of s.black) fail(`all-black picture held ${b.heldMs} ms in play (${label})`);
  // Behind the cards, while the warm-up compiles every shader: a driver without parallel shader compiles
  // (SwiftShader; never Chrome on a Windows GPU) blocks the page for each compile. That is the warm-up doing
  // its job before play, on a software renderer: noted, not failed. Any other frozen picture fails.
  for (const f of s.freezes) {
    if (f.warming && !f.inPlay && f.parallelCompile === false && !GPU) { result.notes.push(`warm-up held the picture ${f.gapMs} ms behind the cards (${label}; software renderer, no parallel shader compile)`); continue; }
    fail(`picture froze ${f.gapMs} ms (${label}${f.inPlay ? ', in play' : f.warming ? ', warming up' : ''})`);
  }
  if (s.ctxLost) fail(`webglcontextlost x${s.ctxLost} (${label})`);
  for (const r of s.rejections) fail(`unhandled rejection: ${r} (${label})`);
  if (s.banner || s.panel) fail(`crash ${s.panel ? 'panel' : 'banner'} on screen (${label})`);
  const liveCtx = s.audio.filter((x) => x !== 'closed').length;
  if (liveCtx > 1) fail(`${liveCtx} live AudioContexts on one page (${label})`);
  result.loads.push({ label, ...s, frames: s.frames.length });
  allFrames.push(...s.frames.map((f) => ({ label, at: f[0], work: f[1], play: f[2], step: f[3], sim: f[4] })));
  return s;
}
const allFrames = [];
async function metrics() {
  try { await cdp.send('HeapProfiler.collectGarbage'); } catch { /* */ }
  await page.waitForTimeout(300);
  try { await cdp.send('HeapProfiler.collectGarbage'); } catch { /* */ }
  const { metrics: m } = await cdp.send('Performance.getMetrics');
  const g = (n) => m.find((x) => x.name === n)?.value ?? null;
  return { heapMB: +(g('JSHeapUsedSize') / 1048576).toFixed(1), documents: g('Documents'), listeners: g('JSEventListeners'), nodes: g('Nodes'), frames: g('Frames') };
}
// From the tunnel page's first paint: click through any premise cards, wait for the warm-up, click to start.
async function intoTheTunnels(label) {
  await page.waitForFunction(() => window.__l01 && window.__smoke, null, { timeout: 180000 });
  const t0 = Date.now();
  let cards = 0;
  for (let i = 0; i < 12 && (await evalL(() => window.__l01.overlayStage)) === 'setup'; i++) { await page.mouse.click(480, 200); cards++; await page.waitForTimeout(250); }
  await page.waitForFunction(() => window.__l01.warmup.ready, null, { timeout: 120000 });
  const warmS = +((Date.now() - t0) / 1000).toFixed(1);
  const why = await evalL(() => window.__l01.warmup.report?.why);
  if (why !== 'ready') fail(`warm-up ${why} (${label})`);
  await shot(`${label}-briefing`);
  await page.mouse.click(480, 200);
  await page.waitForFunction(() => window.__l01.input.locked, null, { timeout: 10000 });
  await installWalker();
  await live(1500);
  const sound = await evalL(() => ({ state: window.__l01.sound.ctx?.state ?? null, running: !!window.__l01.sound.running }));
  if (sound.state !== 'running') fail(`sound not running after the start click (${label}: ${sound.state})`);
  return { cards, warmS, warmWhy: why, sound };
}

// ===================================================================================================
// PASS 1: the hunt
// ===================================================================================================
await step('menu: the title loads and NEW CAREER starts a career', async () => {
  await page.goto(URL0);
  await page.waitForSelector('#new-career', { timeout: 60000 });
  await live(1500);
  await shot('p1-00-title');
  await page.click('#new-career');
  if (await page.$('#nc-start')) await page.click('#nc-start');
  await page.waitForURL(/tunnel\.html/, { timeout: 30000 });
  return { url: page.url().replace(URL0, '') };
});
await step('cards and briefing: the premise cards click through, the kit warms up, the start click hands over the mouse', async () => {
  const r = await intoTheTunnels('p1-01');
  await shot('p1-02-in-the-tunnels');
  r.ok = r.cards >= 1;
  if (!r.ok) r.why = 'no premise cards on a New Career';
  return r;
});
await step('move: holding W walks you forward (real keys, real time)', async () => {
  const p0 = await evalL(() => ({ x: window.__l01.player.position.x, z: window.__l01.player.position.z }));
  await page.keyboard.down('KeyW'); await live(2500); await page.keyboard.up('KeyW');
  const d = await evalL((p0) => Math.hypot(window.__l01.player.position.x - p0.x, window.__l01.player.position.z - p0.z), p0);
  const probe = await probeInput('first steps');
  return { ok: d > 0.5, walkedM: +d.toFixed(2), probe, why: 'did not move' };
});
await step('collapse: walking away from the stair brings it down behind you', async () => {
  const walk = await evalL(() => PT.walkTo({ x: 32, y: 9 }, { until: () => window.__l01.collapsed }));
  await live(3000);   // the cave-in plays in real time: shake, dust, the hush
  await shot('p1-03-collapse');
  const probe = await probeInput('after the collapse');
  return { ok: await evalL(() => PT.has('entrance-collapsed')), walk, probe, why: 'the stair never collapsed' };
});
await step('reveal: the creature is against the wheel when you walk into the pump room', async () => {
  const walk = await evalL(() => PT.walkTo({ x: 14, y: 24 }, { until: () => PT.has('creature-reveal') }));
  const ok = await evalL(() => PT.has('creature-reveal'));
  return { ok, walk, state: await evalL(() => PT.st()), why: 'no reveal in the pump room' };
});
await step('photo: three photos in a row (hold right mouse, left-click x3), play carries on after each shutter', async () => {
  await evalL(() => { const s = window.__l01.creature.subjects?.()[0]; const p = s?.center ?? s?.base; if (p) PT.face(p); });
  const before = await evalL(() => ({ log: window.__l01.photo.log.length, film: window.__l01.photo.film }));
  await page.mouse.move(480, 270);
  await page.mouse.down({ button: 'right' });
  await live(1200);
  const shots = [];
  for (let i = 0; i < 3; i++) {
    await page.mouse.down({ button: 'left' }); await page.mouse.up({ button: 'left' });
    const t0 = Date.now();
    await live(400);
    await shot(`p1-04-shutter-${i + 1}`);
    await live(1600);   // the shutter, the wind-on and the frame landing on the roll
    shots.push({ n: i + 1, msAfter: Date.now() - t0, log: await evalL(() => window.__l01.photo.log.length) });
  }
  await page.mouse.up({ button: 'right' });
  await live(1000);
  const after = await evalL(() => ({ log: window.__l01.photo.log.length, film: window.__l01.photo.film, kinds: window.__l01.photo.records.map((r) => r.kind), last: window.__l01.photo.log.slice(-3).map((e) => e.result) }));
  const probe = await probeInput('after the shutter');
  return { ok: after.log - before.log === 3, before, after, shots, probe, why: `${after.log - before.log} of 3 photos landed` };
});
await step('chase: the creature warns you off and charges (its waits shortened, as ?threat=fast)', async () => {
  // As the director's ?threat=fast test option: walking at it counts as cornering it, short waits.
  await evalL(() => { const ai = window.__l01.creature.ai; ai.bluff = { ...ai.bluff, darkTime: 3, afterReveal: 0, swipeEvery: 20, rest: 6, swipeBase: 1, swipeMax: 1, fastCorner: true, noChargeBefore: 0 }; /* the swipe always lands: the worst case (torch knocked out, food spilled) */ window.__l01.creature.threatFast = true; ai.threatFast = true; });
  // Torch off, wait in the dark (fast-forward) until it comes at you or shows itself, then walk at it.
  await evalL(() => { if (window.__l01.flashlight.on) { window.__l01.flashlight.on = false; window.__l01.flashlight.setLit?.(false); } });
  let warned = false;
  for (let round = 0; round < 8 && !warned; round++) {
    await evalL(() => PT.steps(60 * 20, () => PT.has('creature-bluff-warning') || ['linger', 'creep'].includes(PT.st())));
    warned = await evalL(() => PT.has('creature-bluff-warning'));
    if (!warned && (await evalL(() => ['linger', 'creep'].includes(PT.st())))) {
      await evalL(() => { const m = window.__l01.creature.ai.mesh.position; const c = PT.toCell(m.x, m.z); PT.walkTo(c, { maxSecs: 20, until: () => PT.has('creature-bluff-warning') }); });
      warned = await evalL(() => PT.has('creature-bluff-warning'));
    }
  }
  if (!warned) return { ok: false, why: 'it never warned you off', state: await evalL(() => PT.st()) };
  // The warning and the charge play in real time: stand your ground, face it.
  await evalL(() => { const m = window.__l01.creature.ai.mesh.position; PT.face({ x: m.x, y: 0.8, z: m.z }); });
  await shot('p1-05-warning');
  const t0 = Date.now();
  while (Date.now() - t0 < 30000 && !(await evalL(() => PT.has('creature-bluff-charge')))) await live(500);
  const charged = await evalL(() => PT.has('creature-bluff-charge'));
  await live(2500);
  await shot('p1-06-after-the-charge');
  const probe = await probeInput('after the charge');
  const ev = await evalL(() => window.__l01.trace.filter((e) => /bluff|swipe|creature-hit/.test(e.type)).map((e) => e.type));
  await evalL(() => { const f = window.__l01.flashlight; if (!f.on) { f.on = true; f.setLit?.(true); } });
  return { ok: charged, events: ev, probe, why: 'it warned but never charged' };
});
await step('escape: out up the maintenance ladder (E), the debrief comes up', async () => {
  const walk = await evalL(() => PT.walkTo({ x: 58, y: 43 }));
  await evalL(() => {
    const L = window.__l01, w = L.map.props.exit.position;
    PT.steps(60 * 6, () => { PT.face({ x: w.x, y: L.camera.position.y + 0.3, z: w.z }); const d = Math.hypot(w.x - L.player.position.x, w.z - L.player.position.z); PT.hold(d > 1 ? ['KeyW'] : []); L.sim.frame(0); return /ladder/i.test(document.querySelector('#l01-prompt')?.textContent ?? ''); });
    PT.hold([]);
  });
  await live(800);
  const prompt = await evalL(() => document.querySelector('#l01-prompt')?.textContent ?? '');
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.__l01.ended, null, { timeout: 5000 }).catch(() => {});
  await live(2500);   // the moment after: the ladder, the debrief in real time
  await shot('p1-07-debrief');
  const d = await evalL(() => ({ ended: window.__l01.ended, debrief: !document.querySelector('#l01-end')?.classList.contains('hidden'), text: document.querySelector('#l01-end')?.innerText.slice(0, 300) }));
  return { ok: d.ended && d.debrief, walk, prompt, ...d, why: 'no debrief after the ladder' };
});
await step('debrief responds: Go home, then Go back down reloads into the briefing', async () => {
  const freezeBefore = (await collectLoad('pass 1 run')).freezes.length;
  await page.click('#l01-to-camp');
  await live(1500);
  await shot('p1-08-home');
  const m0 = await metrics();
  await Promise.all([page.waitForEvent('load', { timeout: 60000 }), page.click('#camp-go')]);
  const r = await intoTheTunnels('p1-09-back-down');
  await live(2500);
  await shot('p1-10-play-resumed');
  const probe = await probeInput('back down after the escape');
  const s = await collectLoad('pass 1 back down');
  const m1 = await metrics();
  return { ok: (s.lumaMed ?? 0) >= 6 && r.sound.state === 'running', freezeBefore, ...r, probe, picture: { lumaMed: s.lumaMed }, before: m0, after: m1, why: 'no picture or no sound after going back down' };
});

// ===================================================================================================
// PASS 2: die and retry, three times
// ===================================================================================================
await step('menu again: Quit to title, NEW CAREER (confirm), cards, into the tunnels', async () => {
  await page.keyboard.press('Escape').catch(() => {});
  await evalL(() => document.exitPointerLock());
  await live(800);
  await Promise.all([page.waitForURL((u) => !/tunnel\.html/.test(u.toString()), { timeout: 30000 }), page.click('#back-to-menu')]);
  await page.waitForSelector('#new-career', { timeout: 60000 });
  await live(1000);
  await page.click('#new-career');
  const confirm = !!(await page.$('#nc-start'));
  if (confirm) await page.click('#nc-start');
  await page.waitForURL(/tunnel\.html/, { timeout: 30000 });
  const r = await intoTheTunnels('p2-00');
  return { ok: confirm && r.cards >= 1, confirm, ...r, why: 'New Career did not ask to confirm or showed no cards' };
});
const dieOnce = async (n) => {
  // To the deep culvert water (fast-forward) and stand in it until the cold takes you: the last few
  // seconds play in real time, so the blackout and the end screen are drawn.
  const walk = await evalL(() => PT.walkTo(window.__l01.layout.trace, { avoidDeep: false }));
  const deep = await evalL(() => {
    const L = window.__l01, g = L.layout.grid;
    let best = null; const h = PT.here();
    for (let y = 0; y < 48; y++) for (let x = 0; x < 64; x++) if (g[y * 64 + x] === 3) { const d = Math.abs(x - h.x) + Math.abs(y - h.y); if (!best || d < best.d) best = { x, y, d }; }
    if (best) PT.walkTo({ x: best.x, y: best.y }, { avoidDeep: false });
    PT.steps(60 * 60 * 15, () => L.health < 4);
    return { cell: PT.here(), water: L.thermo.inWater, health: +L.health.toFixed(1), core: +L.thermo.core.toFixed(2), simMin: +(L.simTime / 60).toFixed(1) };
  });
  const t0 = Date.now();
  await page.waitForFunction(() => window.__l01.ended, null, { timeout: 90000 }).catch(() => {});
  const realS = +((Date.now() - t0) / 1000).toFixed(1);
  await live(2000);
  await shot(`p2-death-${n}`);
  const d = await evalL(() => ({ ended: window.__l01.ended, died: window.__l01.trace.some((e) => e.type === 'death'), screen: document.querySelector('#l01-end')?.innerText.slice(0, 200) }));
  return { walk, deep, realS, ...d };
};
for (let n = 1; n <= 3; n++) {
  await step(`death ${n}: the cold in the deep culvert blacks you out`, async () => {
    const r = await dieOnce(n);
    return { ok: r.died, ...r, why: 'never blacked out' };
  });
  await step(`retry ${n}: "Click to go back down" reloads, play resumes with picture and sound`, async () => {
    const run = await collectLoad(`pass 2 attempt ${n}`);
    const m0 = await metrics();
    await Promise.all([page.waitForEvent('load', { timeout: 60000 }), page.click('#l01-end')]);
    const t0 = Date.now();
    const r = await intoTheTunnels(`p2-retry-${n}`);
    const resumeS = +((Date.now() - t0) / 1000).toFixed(1);
    await page.keyboard.down('KeyW'); await live(2000); await page.keyboard.up('KeyW');
    await live(1500);
    await shot(`p2-retry-${n}-playing`);
    const probe = await probeInput(`retry ${n}`);
    const m1 = await metrics();
    const live1 = await evalL(() => { const S = window.__smoke; return { lumaMed: S.maxLuma.length ? S.maxLuma.slice().sort((a, b) => a - b)[S.maxLuma.length >> 1] : null, audio: S.audioCtx.map((c) => c.state),
      gpu: { programs: window.__l01.renderer.info.programs?.length, geometries: window.__l01.renderer.info.memory.geometries, textures: window.__l01.renderer.info.memory.textures },
      work: (() => { const w = S.frames.filter((f) => f.play).map((f) => f.work).sort((a, b) => a - b); return w.length ? { n: w.length, p50: +w[w.length >> 1].toFixed(1), p95: +w[Math.floor(w.length * 0.95)].toFixed(1), max: +w.at(-1).toFixed(1) } : null; })() }; });
    result.retries.push({ n, resumeS, warmS: r.warmS, beforeReload: m0, afterReload: m1, ...live1, sound: r.sound });
    return { ok: (live1.lumaMed ?? 0) >= 6 && r.sound.state === 'running', resumeS, warmS: r.warmS, sound: r.sound, picture: live1.lumaMed, memory: m1, gpu: live1.gpu, audio: live1.audio, prevRun: { frames: run.frames, lumaMed: run.lumaMed }, probe, why: 'no picture or no sound after the retry' };
  });
}
await collectLoad('pass 2 last retry');

// ---- retry over retry: no slower, no leaks ---------------------------------------------------------
await step('retries: the third retry is no slower and holds no more memory than the first', async () => {
  const R = result.retries;
  if (R.length < 3) return { ok: false, why: 'fewer than three retries ran' };
  const [a, , c] = R;
  const problems = [];
  if (c.afterReload.heapMB > a.afterReload.heapMB * 1.25 + 5) problems.push(`JS heap grew ${a.afterReload.heapMB} -> ${c.afterReload.heapMB} MB`);
  if (c.afterReload.documents > a.afterReload.documents) problems.push(`documents grew ${a.afterReload.documents} -> ${c.afterReload.documents} (an old page is still alive)`);
  if (c.afterReload.listeners > a.afterReload.listeners * 1.1 + 20) problems.push(`event listeners grew ${a.afterReload.listeners} -> ${c.afterReload.listeners}`);
  for (const k of ['programs', 'geometries', 'textures']) if ((c.gpu[k] ?? 0) > (a.gpu[k] ?? 0) * 1.05 + 2) problems.push(`GPU ${k} grew ${a.gpu[k]} -> ${c.gpu[k]}`);
  if (c.resumeS > a.resumeS * 1.5 + 3) problems.push(`back-down time grew ${a.resumeS} -> ${c.resumeS} s`);
  if (c.work && a.work && c.work.p95 > a.work.p95 * 1.5 + 5) problems.push(`frame work p95 grew ${a.work.p95} -> ${c.work.p95} ms`);
  for (const r of R) if (r.audio.filter((s) => s !== 'closed').length > 1) problems.push(`retry ${r.n}: ${r.audio.length} AudioContexts`);
  for (const p of problems) fail(p);
  return { ok: !problems.length, heapMB: R.map((r) => r.afterReload.heapMB), documents: R.map((r) => r.afterReload.documents), listeners: R.map((r) => r.afterReload.listeners), gpu: R.map((r) => r.gpu), resumeS: R.map((r) => r.resumeS), workP95: R.map((r) => r.work?.p95), audio: R.map((r) => r.audio) };
});

// ---- the recorder export: every in-play frame, stalls over 100 ms --------------------------------------
await step('recorder export: no in-play stall over 100 ms', async () => {
  const sw = /swiftshader/i.test(result.loads.find((l) => l.glRenderer)?.glRenderer ?? '') || !GPU;
  const play = allFrames.filter((f) => f.play);
  let t = 0;
  const rec = new ProfilingRecorder({ build: 'smoke', gym: 'l01', scenario: 'hunt-photo-escape-death-retry', platform: sw ? 'headless-swiftshader-cpu-frame' : 'headless-gpu', seed: 0, now: () => t, preset: 'full' });
  rec.start();
  let prevLabel = null, prevAt = null;
  for (const f of play) {
    if (f.label !== prevLabel) { rec.marker(f.label); prevLabel = f.label; prevAt = null; }
    const interval = prevAt == null ? f.work : f.at - prevAt;
    t += sw ? f.work : interval;
    rec.frame(sw ? f.work : interval, f.work);
    prevAt = f.at;
  }
  rec.stop();
  const b = rec.exportBundle();
  for (const [role, text] of Object.entries(b.files)) writeFileSync(`${out}/${b.baseName}.${role}`, text);
  const errs = validateBundle(b.files);
  for (const e of errs) fail(`export: ${e}`);
  const s = JSON.parse(b.files['summary.json']);
  for (const st of s.stalls) fail(`in-play stall ${st.interval_ms} ms (frame ${st.tick})`);
  // Where each stall was (which leg of the run) for the report.
  const where = play.filter((f) => f.work >= 100).map((f) => ({ leg: f.label, step: f.step, simTime: f.sim, workMs: f.work }));
  return { ok: !s.stalls.length && !errs.length, export: b.baseName, frames: s.capture.frames_recorded, frameMs: s.metrics.frame_interval_ms, stalls: s.stalls.length, where: where.slice(0, 20), platform: rec.meta.platform };
});

result.finished = new Date().toISOString();
result.pass = result.failures.length === 0;
writeFileSync(`${out}/result.json`, JSON.stringify(result, null, 2));
console.log(`\n${result.pass ? 'SMOKE PASS' : `SMOKE FAIL (${result.failures.length})`}: ${result.steps.filter((s) => s.ok).length}/${result.steps.length} steps. ${out}/result.json`);
for (const f of result.failures) console.log(`  - ${f}`);
await browser.close();
server.kill();
process.exit(result.pass ? 0 : 1);
