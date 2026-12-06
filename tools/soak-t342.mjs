// #342 Oro-Medonte soak, in the BUILT game: 40 photos and 10 simulated minutes of walking the loop (car -> trail ->
// lower campsite -> meadow -> back), the journal opened between photos, from the Developer page and from the direct
// link (index.html?map=oromedonte). Fails on any page error, unbounded growth (JS heap after GC, WebGL buffers /
// textures / framebuffers, scene objects, clues, footprints over MAX_FOOTPRINTS, the clue-trail path arrays), a page
// that navigates away, or a pause screen that can't take you back in. Also counts the sun's shadow re-renders.
// Run: npx vite build --base=./ && node tools/soak-t342.mjs [outDir] [dev|direct|both] [simMinutes] [photos]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t342';
const WHICH = process.argv[3] || 'both', SIMMIN = +(process.argv[4] || 10), PHOTOS = +(process.argv[5] || 40);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4642);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const lines = [];
let failed = false;
const check = (name, ok, s) => { if (!ok) failed = true; lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(lines.at(-1).slice(0, 1200)); };

async function run(entry) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(1500000);
  const errors = [], navs = [];
  let crashed = false;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('crash', () => { crashed = true; });
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) navs.push(f.url()); });
  await page.addInitScript(() => {
    let locked = null;
    Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
    Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
    Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
    // Live WebGL objects (creates minus deletes): what renderer.info can't see.
    const C = window.__gl = { buffer: 0, texture: 0, framebuffer: 0, renderbuffer: 0 };
    for (const P of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype]) for (const k of ['Buffer', 'Texture', 'Framebuffer', 'Renderbuffer']) {
      const c = P['create' + k], d = P['delete' + k], key = k.toLowerCase();
      P['create' + k] = function (...a) { C[key]++; return c.apply(this, a); };
      P['delete' + k] = function (o) { if (o) C[key]--; return d.call(this, o); };
    }
  });
  if (entry === 'dev') { await page.goto(`http://localhost:${PORT}/developer.html`); await page.click('#gym-level2'); }
  else await page.goto(`http://localhost:${PORT}/index.html?map=oromedonte`);
  await page.waitForFunction(() => window.__game?.hunt && document.querySelector('#prep-panel [data-act="commit"]'));
  await page.waitForTimeout(1200);
  await page.click('#prep-panel [data-act="commit"]');
  await page.mouse.click(640, 360);
  await page.waitForFunction(() => __game.hunt.stage === 'search' && __game.input.locked);
  const navsBefore = navs.length;

  const res = await page.evaluate(async ({ SIMMIN, PHOTOS }) => {
    const g = __game, P = g.player, samples = [];
    g.photo.film = Math.max(g.photo.film, PHOTOS + 2); g.photo.filmTotal = g.photo.film;   // a roll long enough for the soak
    let shadowRenders = 0;
    { const sh = g.night?.moon?.shadow; if (sh) { let v = sh.needsUpdate; Object.defineProperty(sh, 'needsUpdate', { get: () => v, set: (x) => { if (x) shadowRenders++; v = x; }, configurable: true }); } }
    g.sim.paused = true;
    const L = g.map.landmarks;
    const route = [L.car, ...g.map.trails[0].slice(1), { x: -40, z: 0 }, L.meadow, { x: -40, z: 0 }, ...g.map.trails[0].slice().reverse()];
    const seg = []; let total = 0;
    for (let i = 1; i < route.length; i++) { const l = Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z); seg.push(l); total += l; }
    const steps = Math.round(SIMMIN * 3600), shotEvery = Math.floor(steps / PHOTOS);
    const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    const sample = (s) => { window.gc?.(); const i = g.renderer.info; let objs = 0; g.scene.traverse(() => objs++);
      return { min: +(s / 3600).toFixed(1), heapMB: +(performance.memory.usedJSHeapSize / 1e6).toFixed(1), geo: i.memory.geometries, tex: i.memory.textures, gl: { ...window.__gl }, objs,
        clues: g.clues.clues.length, prints: g.clues.clues.filter((c) => c.type === 'footprint').length, path: Math.max(0, ...[...g.clueTrails.trails.values()].map((t) => t.path.length)),
        photos: g.photo.log.length, thumbKB: Math.round(g.photo.log.reduce((a, e) => a + (e.thumb?.length ?? 0), 0) / 1024) }; };
    // Driven frame by frame like the real loop (sim.frame: 4 sim steps, then present(): HUD, journal, dread, sky and
    // shadow, the draw). Only every 20th frame is actually drawn (a software GPU is slow); the rest present without it.
    const r = g.renderer, realRender = r.render.bind(r);
    let frames = 0, drawFrames = true;
    r.render = (...a) => (drawFrames ? realRender(...a) : undefined);
    const PER = 4, frameDt = PER / 60;
    let shots = 0, reachedMeadow = false, stepErr = null, presented = 0;
    for (let s = 0; s < steps; s += PER) {
      let d = (s / steps) * total, i = 0; while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
      const a = route[i], b = route[i + 1], k = Math.min(1, d / seg[i]), x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
      P.position.set(x, g.map.heightAt(x, z), z); P.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); P.pitch = -0.1;
      if (Math.hypot(x - L.meadow.x, z - L.meadow.z) < 6) reachedMeadow = true;
      const into = s % shotEvery;
      if (into >= shotEvery - 48 && into < shotEvery - 48 + PER) g.photo.wantRaised = true;
      if (into >= shotEvery - PER && shots < PHOTOS) {
        drawFrames = true;                       // the photo's thumbnail is read from a drawn frame
        if (g.photo.snap()) shots++;
        g.photo.wantRaised = false;
        if (shots % 4 === 0) { g.journalUI.setOpen(true); await frame(); g.journalUI.setOpen(false); }   // look in the notes between photos
      }
      drawFrames = frames % 20 === 0;
      try { g.sim.frame(frameDt); presented++; } catch (e) { stepErr = e.stack; break; }
      frames++;
      if (frames % 30 === 0) await frame();
      if (s % 3600 === 0) samples.push(sample(s));
    }
    r.render = realRender;
    await frame(); await frame();
    samples.push(sample(steps));
    g.sim.paused = false;
    // The rig's own rule: re-aim every 2 s, or after 4 m of walking (here the walk is fast-forwarded).
    const budget = Math.ceil(presented * frameDt / 2 + total / 4) + 10;
    return { samples, shots, reachedMeadow, stepErr, shadowRenders, presented, budget, stage: g.hunt.stage };
  }, { SIMMIN, PHOTOS });
  for (const s of res.samples) lines.push(`  ${entry} ${JSON.stringify(s)}`);
  const s0 = res.samples[1] ?? res.samples[0], s1 = res.samples.at(-1);
  const growth = { heapMB: +(s1.heapMB - s0.heapMB).toFixed(1), buffers: s1.gl.buffer - s0.gl.buffer, textures: s1.gl.texture - s0.gl.texture, framebuffers: s1.gl.framebuffer - s0.gl.framebuffer, objs: s1.objs - s0.objs, clues: s1.clues - s0.clues };
  check(`${entry}: ${res.shots} photos, ${SIMMIN} simulated minutes to the meadow and back, no errors`, !res.stepErr && !crashed && errors.length === 0 && res.shots >= PHOTOS && res.reachedMeadow && res.stage === 'search', { shots: res.shots, meadow: res.reachedMeadow, stepErr: res.stepErr, errors, crashed });
  check(`${entry}: nothing grows without bound`, growth.heapMB < 40 && growth.buffers < 200 && growth.textures <= 4 && growth.framebuffers <= 2 && growth.objs < 1500
    && res.samples.every((s) => s.prints <= 400 && s.path <= 4000), { growth, last: s1 });
  check(`${entry}: the sun's shadow isn't re-rendered every frame`, res.shadowRenders <= res.budget, { shadowRenders: res.shadowRenders, budget: res.budget, framesPresented: res.presented });
  await page.screenshot({ path: `${out}/${entry}-after-soak.png` });

  // The pause screen mid-hunt: only the expedition panel; a click anywhere on it takes you back in, never away.
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${entry}-pause.png` });
  const pause = await page.evaluate(() => ({ shown: ['#map-picker', '#shop-panel', '#supplier-panel', '#equipment-panel', '#prep-panel'].map((q) => [q, !!document.querySelector(q) && getComputedStyle(document.querySelector(q)).display !== 'none']),
    navigatedByCard: (() => { const b = document.querySelector('#map-picker button[data-id="forest"]'); b?.click(); return !!b; })() }));
  await page.waitForTimeout(800);
  let resumed = 0; const missed = [];
  for (const [x, y] of (process.env.PTS ? JSON.parse(process.env.PTS) : [[640, 300], [640, 500], [200, 650], [1100, 200]])) {
    await page.evaluate(() => document.exitPointerLock());
    await page.waitForFunction(() => !__game.input.locked && !document.getElementById('overlay').classList.contains('hidden'), null, { timeout: 8000 }).catch(() => {});
    if (process.env.DBG) console.log('before', x, y, await page.evaluate(() => ({ locked: __game.input.locked, el: !!document.pointerLockElement, hidden: document.getElementById('overlay').className })));
    await page.mouse.click(x, y);
    await page.waitForFunction(() => __game.input.locked, null, { timeout: 8000 }).catch(() => {});   // a software GPU's frames are slow
    if (process.env.DBG) console.log('after', x, y, await page.evaluate(() => ({ locked: __game.input.locked, el: document.pointerLockElement?.tagName, hidden: document.getElementById('overlay').className })));
    const ok = await page.evaluate(() => __game.input.locked); if (ok) resumed++; else missed.push([x, y, await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return `${e?.tagName}#${e?.id}.${e?.className}`; }, [x, y])]);
  }
  const visible = Object.fromEntries(pause.shown);
  check(`${entry}: the mid-hunt pause screen holds no hunt cards or shop, and every click goes back into the field`,
    !visible['#map-picker'] && !visible['#shop-panel'] && !visible['#supplier-panel'] && !visible['#equipment-panel'] && visible['#prep-panel'] && resumed === 4 && navs.length === navsBefore,
    { visible, resumed, missed, navigations: navs.slice(navsBefore) });
  check(`${entry}: no page errors`, errors.length === 0 && !crashed, errors);
  await page.close({ runBeforeUnload: false });
}

for (const entry of WHICH === 'both' ? ['dev', 'direct'] : [WHICH]) await run(entry);
writeFileSync(`${out}/soak.txt`, lines.join('\n') + '\n');
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
