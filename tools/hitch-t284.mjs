// #284 Hitch sweep: the Tunnel Monster chase and the torch-only stretches, in the real build (?play&perf&profile).
// One scripted run, one sim step per rendered frame (so every frame is a 60 Hz frame's worth of work):
//   lit      walk from the start to the junction, torch on
//   dark-on  the unlit run past the lower junction towards the warm alcove, torch on (the torch is the only light)
//   dark-off the same kind of stretch, torch off
//   reveal   into the pump room: the reveal, camera up, two photos
//   warn / charge / swipe   it shows again (?threat=fast: no 30 s wait): walk at it, stand: the warning, the charge, the swipe
//   chase-on / chase-off    torch off until it stalks you, then two corners with the torch on and then off
//   escape   walk on, away from it
// Per frame: the CPU work (sim + render, as the recorder times it), each subsystem's share, the recorder's segment,
// and what the GPU driver was asked to do (shader compiles and links, buffer and texture uploads) and audio nodes made.
// Writes <out>/<label>.json and prints per-phase p95 / worst and every frame that stands out from its neighbours.
// Run: npm run build && node tools/hitch-t284.mjs <label> [out=.ballast/media/t284] [width=480]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const label = process.argv[2] || 'run', out = process.argv[3] || '.ballast/media/t284', W = Number(process.argv[4] || 480);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT || 4884);
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', process.env.DIST || 'dist'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-precise-memory-info'] });
const page = await browser.newPage({ viewport: { width: W, height: Math.round(W * 9 / 16) } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  // What the driver is asked to do, counted per frame.
  const C = (window.__glc = {});
  const count = (proto, names) => { for (const n of names) { const f = proto?.[n]; if (!f) continue; proto[n] = function (...a) { C[n] = (C[n] || 0) + 1; return f.apply(this, a); }; } };
  count(window.WebGL2RenderingContext?.prototype, ['compileShader', 'linkProgram', 'bufferData', 'texImage2D', 'texImage3D', 'texStorage2D', 'texStorage3D', 'texSubImage2D', 'generateMipmap', 'getProgramParameter', 'readPixels']);
  // Time spent writing storage (the checkpoint saves), per frame.
  const T = (window.__tm = { setItem: 0 }); const si = Storage.prototype.setItem;
  Storage.prototype.setItem = function (...a) { const t = performance.now(); try { return si.apply(this, a); } finally { T.setItem += performance.now() - t; T.bytes = (T.bytes || 0) + String(a[1]).length; } };
  count(window.BaseAudioContext?.prototype, ['createConvolver', 'createBufferSource', 'createPanner', 'createBiquadFilter', 'createGain', 'createOscillator', 'createBuffer', 'decodeAudioData']);
});
await page.goto(`http://127.0.0.1:${PORT}/tunnel.html?play&perf&profile&seed=101&threat=fast`);
await page.waitForFunction(() => window.__l01?.sim, null, { timeout: 240000 });
for (let i = 0; i < 40 && !(await page.evaluate(() => __l01.input.locked)); i++) {
  await page.evaluate(() => document.getElementById('l01-overlay')?.click()); await page.waitForTimeout(700);
}
if (!(await page.evaluate(() => __l01.input.locked))) throw new Error('never took control');
await page.waitForTimeout(1500);

await page.evaluate(() => {
  const L = __l01, g = L, c = L.creature, R = (window.__r = { frames: [], phases: [], done: false, log: [] });
  const cell = (x, y) => ({ x: (x - 31.5) * 4, z: (y - 23.5) * 4 });
  // Subsystem timers.
  let cur = null;
  const wrap = (name, obj, key) => {
    const f = obj?.[key]; if (typeof f !== 'function') return;
    obj[key] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { if (cur) cur.sys[name] = (cur.sys[name] || 0) + performance.now() - t; } };
  };
  for (const [n, o, k] of [['creature', c, 'update'], ['presence', L.presence, 'update'], ['builds', L.builds, 'update'], ['scares', L.scares, 'update'],
    ['fauna', L.fauna, 'update'], ['kick', L.kick, 'update'], ['gust', L.gust, 'update'], ['clueTrail', L.clueTrail, 'update'], ['footsteps', L.footsteps, 'update'],
    ['photo', L.photo, 'update'], ['flashlight', L.flashlight, 'update'], ['torchDust', L.torchDust, 'update'], ['water', L.water, 'update'], ['stare', L.audio, 'stare'],
    ['voice', L.voice, 'update'], ['highlight', L.highlight, 'update'], ['atmosphere', L.atmosphere, 'update'], ['ambience', L.ambience, 'update'], ['tension', L.tension, 'update'],
    ['livedIn', L.livedIn, 'update'], ['drips', L.dripSources, 'update'], ['lampRow', L.lampRow, 'update'], ['puddles', L.puddles, 'step'], ['player', L.player, 'update'],
    ['fear', L.fear, 'update'], ['listener', L.sound, 'setListener'], ['shadowMap', L.renderer.shadowMap, 'render'], ['draw', L.renderer, 'render'], ['post', L.look, 'render'],
    ['snap', L.photo, 'snap'], ['beatLights', L.beatLights, 'update']]) wrap(n, o, k);
  // Movement: face the next point of a path and hold W.
  const keys = L.input.keys, P = L.player;
  const face = (x, z) => { P.yaw = Math.atan2(-(x - P.position.x), -(z - P.position.z)); };
  const lookAt = (x, z, y = 0.9) => { const e = L.camera.position; face(x, z); P.pitch = Math.atan2(y - e.y, Math.hypot(x - e.x, z - e.z)); };
  let path = null;
  const route = (to) => { const p = c.ai.agent.grid.findPath(P.position.x, P.position.z, to.x, to.z); path = p ? p.map((q) => ({ x: q.x, z: q.z })) : [to]; };
  const follow = () => {
    while (path?.length && Math.hypot(path[0].x - P.position.x, path[0].z - P.position.z) < 0.8) path.shift();
    if (!path?.length) { keys.delete('KeyW'); return true; }
    face(path[0].x, path[0].z); P.pitch = 0; keys.add('KeyW'); return false;
  };
  const tp = (to, faceTo) => { const s = c.ai.agent.grid.sample(to.x, to.z, 2) ?? to; P.position.set(s.x, L.map.heightAt?.(s.x, s.z) ?? P.position.y, s.z); P.velocity?.set(0, 0, 0); if (faceTo) face(faceTo.x, faceTo.z); };
  const torch = (on) => { if (L.flashlight.on !== on) L.flashlight.toggle(); };
  const m = () => c.mesh.position;
  const state = () => c.state;
  // The script: [phase, enter(), each() -> true when done, maxFrames]
  const steps = [
    ['settle', () => { torch(true); }, () => false, 30],
    ['lit', () => { torch(true); route(cell(32, 10)); }, follow, 600],
    ['dark-on', () => { torch(true); tp(cell(40, 14)); route(cell(40, 23)); }, (f) => { if (follow()) { if (f.back) return true; f.back = 1; route(cell(31, 24)); } return false; }, 900],
    ['dark-off', () => { torch(false); route(cell(40, 14)); }, follow, 900],
    ['reveal', () => { torch(true); tp(cell(23, 24)); route(cell(15, 24)); }, (f) => {
      if (!c.ai.revealed) return follow();
      keys.delete('KeyW'); lookAt(m().x, m().z, 1);
      if (f.since === undefined) f.since = R.frames.length;
      const k = R.frames.length - f.since;
      if (k === 30) L.photo.wantRaised = true;
      if ((k === 90 || k === 150) && L.photo.raised) L.photo.snap();
      if (k === 170) L.photo.wantRaised = false;
      return k > 420;
    }, 1500],
    ['warn', () => { torch(false); L.photo.wantRaised = false; c.respawnAtVantage?.(); }, () => {
      keys.add('KeyW'); lookAt(m().x, m().z); if (state() === 'warn') { keys.delete('KeyW'); return true; } return false;
    }, 900],
    ['charge', () => {}, () => { lookAt(m().x, m().z); return ['swipe', 'startled', 'den', 'duck'].includes(state()) && R.frames.at(-1)?.state === 'swipe'; }, 600],
    ['swipe', () => {}, () => { lookAt(m().x, m().z); return !['swipe', 'charge', 'lunge', 'warn'].includes(state()); }, 600],
    ['chase-wait', () => { torch(false); tp(cell(40, 14)); route(cell(40, 23)); }, (f) => { if (follow()) route(f.flip ^= 1 ? cell(40, 14) : cell(40, 23)); return state() === 'stalk'; }, 2400],
    ['chase-on', () => { torch(true); route(cell(31, 24)); }, (f) => { follow(); return (f.n = (f.n || 0) + 1) > 420; }, 420],
    ['chase-off', () => { torch(false); }, (f) => { if (follow()) route(cell(40, 14)); return (f.n = (f.n || 0) + 1) > 420; }, 420],
    ['escape', () => { torch(true); route(cell(40, 14)); }, follow, 600],
  ];
  let si = -1, sf = 0, flag = {};
  const next = () => { si++; sf = 0; flag = {}; if (si >= steps.length) { keys.delete('KeyW'); R.done = true; return; } R.phases.push({ name: steps[si][0], from: R.frames.length }); steps[si][1](); };
  next();
  const orig = L.sim.frame.bind(L.sim), info = L.renderer.info;
  let gl0 = { ...window.__glc }, tr0 = L.trace.length, heap0 = performance.memory?.usedJSHeapSize ?? 0;
  const lightSig = () => { let n = 0, sh = 0; L.scene.traverse((o) => { if (o.isLight && o.visible) { n++; if (o.castShadow) sh++; } }); return `${n}/${sh}`; };
  let sig0 = lightSig();
  L.sim.frame = () => {
    if (R.done) return orig(0);
    cur = { sys: {} };
    const phase = steps[si][0];
    let fin = false;
    try { fin = steps[si][2](flag); } catch (e) { R.log.push(`script ${phase}: ${e.message}`); fin = true; }
    const p0 = info.programs.length, g0 = info.memory.geometries, t0 = info.memory.textures;
    window.__tm.setItem = 0;
    const t = performance.now();
    const r = orig(1 / 60);
    const work = performance.now() - t;
    const gl = {}; for (const [k, v] of Object.entries(window.__glc)) if (v !== (gl0[k] || 0)) gl[k] = v - (gl0[k] || 0);
    gl0 = { ...window.__glc };
    const seg = L.profiler?.rec?.segment ?? null;
    const heap = performance.memory?.usedJSHeapSize ?? 0, gc = heap0 - heap > 1e6 ? +((heap0 - heap) / 1e6).toFixed(1) : 0; heap0 = heap;
    const ev = L.trace.slice(tr0).map((e) => e.type); tr0 = L.trace.length;
    const newProgs = info.programs.length > p0 ? info.programs.slice(p0).map((q) => `${q.name}:${(q.cacheKey || '').slice(0, 80)}`) : undefined;
    const sig = (R.frames.length & 15) === 0 || ev.length ? lightSig() : sig0; const lights = sig !== sig0 ? `${sig0}->${sig}` : undefined; sig0 = sig;
    R.frames.push({ gc, ev: ev.length ? ev : undefined, store: window.__tm.setItem ? +window.__tm.setItem.toFixed(2) : undefined, newProgs, lights, phase, work: +work.toFixed(2), sys: Object.fromEntries(Object.entries(cur.sys).map(([k, v]) => [k, +v.toFixed(2)])), state: state(), torch: L.flashlight.lit,
      progs: info.programs.length - p0, geoms: info.memory.geometries - g0, texs: info.memory.textures - t0, gl, calls: info.render.calls, seg, x: +P.position.x.toFixed(1), z: +P.position.z.toFixed(1) });
    cur = null;
    if (fin || ++sf >= steps[si][3]) { if (!fin) R.log.push(`${phase}: timed out after ${sf} frames (state ${state()})`); next(); }
    return r;
  };
  R.programs0 = info.programs.length;
});
const t0 = Date.now();
while (!(await page.evaluate(() => __r.done))) {
  await page.waitForTimeout(5000);
  const s = await page.evaluate(() => ({ n: __r.frames.length, ph: __r.phases.at(-1)?.name, st: __l01.creature.state }));
  process.stdout.write(`\r${Math.round((Date.now() - t0) / 1000)} s: frame ${s.n} ${s.ph} (${s.st})      `);
  if (Date.now() - t0 > 40 * 60000) break;
}
console.log();
const R = await page.evaluate(() => ({ ...__r, programs1: __l01.renderer.info.programs.length, perfShaders: __l01.perf?.el?.textContent ?? null, segs: null }));
R.errors = errors; R.label = label; R.width = W;
writeFileSync(`${out}/${label}.json`, JSON.stringify(R));
await page.screenshot({ path: `${out}/${label}-end.png` });
await browser.close(); server.kill();

// ---- summary ------------------------------------------------------------------------------------------------
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(p / 100 * s.length) - 1)]; };
const med = (a) => pct(a, 50);
const F = R.frames;
console.log(label, 'frames', F.length, 'programs', R.programs0, '->', R.programs1, 'log', R.log, 'errors', errors.slice(0, 3));
for (const ph of [...new Set(F.map((f) => f.phase))]) {
  const w = F.filter((f) => f.phase === ph).map((f) => f.work);
  console.log(`${ph.padEnd(11)} n ${String(w.length).padStart(4)}  median ${med(w).toFixed(1)}  p95 ${pct(w, 95).toFixed(1)}  worst ${Math.max(...w).toFixed(1)} ms`);
}
// Outliers: more than 1.6x and 4 ms over the median of the 30 frames either side.
const outl = [];
for (let i = 0; i < F.length; i++) {
  const nb = F.slice(Math.max(0, i - 30), i).concat(F.slice(i + 1, i + 31)).map((f) => f.work), m = med(nb);
  if (F[i].work > m * 1.6 && F[i].work > m + 4) {
    const top = Object.entries(F[i].sys).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${v}`).join(', ');
    outl.push(`#${i} ${F[i].phase}/${F[i].state}${F[i].torch ? '' : ' dark'} ${F[i].work} ms (nbr ${m.toFixed(1)}) [${top}] ${Object.keys(F[i].gl).length ? JSON.stringify(F[i].gl) : ''}${F[i].progs ? ` +${F[i].progs} programs` : ''}${F[i].geoms ? ` +${F[i].geoms} geoms` : ''}${F[i].texs ? ` +${F[i].texs} tex` : ''}${F[i].gc ? ` GC ${F[i].gc} MB` : ''}${F[i].store ? ` store ${F[i].store} ms` : ''}${F[i].ev ? ` ev ${F[i].ev.join(',')}` : ''}${F[i].lights ? ` lights ${F[i].lights}` : ''}`);
  }
}
console.log(`${outl.length} outlier frames:`); outl.forEach((l) => console.log(' ', l));
const newProg = F.map((f, i) => [i, f]).filter(([, f]) => f.progs || f.gl.linkProgram || f.gl.compileShader);
console.log('frames that built shaders:', newProg.map(([i, f]) => `#${i} ${f.phase} +${f.progs} ${JSON.stringify(f.newProgs)} (${JSON.stringify(f.gl)})`).join('; ') || 'none');
const gcs = F.filter((f) => f.gc), outGc = outl.filter((l) => / GC /.test(l)).length;
console.log(`GC: ${gcs.length} frames freed >1 MB (median ${med(gcs.map((f) => f.work))?.toFixed(1)} ms work); ${outGc} of ${outl.length} outliers had a GC`);
console.log('storage writes:', F.map((f, i) => [i, f]).filter(([, f]) => f.store).map(([i, f]) => `#${i} ${f.store} ms (work ${f.work})`).join('; ') || 'none');
console.log('light changes:', F.map((f, i) => [i, f]).filter(([, f]) => f.lights).map(([i, f]) => `#${i} ${f.lights} (work ${f.work})`).join('; ') || 'none');
