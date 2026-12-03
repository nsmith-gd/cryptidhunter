// #268 tension-build captures. Run: node tools/capture-t268.mjs [outDir]
// (1) In the tunnel (tunnel.html?gym&cleared&audio=debug, torch off): walk each build's route at a slow
//     walk and record its trace (start, breaths, knock, peak, release); the debug overlay mid-rise and in
//     the hush for the junction-to-pump-room build.
// (2) A recording of each build as the tunnel mixes it, with the game's own numbers (tensionBuilds.js,
//     tension.js, tunnelAmbience.js, creaturePresence.js): room tone, the dread bed rising, drips thinning,
//     the breaths closing in from behind, the far knock, the hush and the tunnel coming back. build-*.ogg.
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { BUILDS } from '../src/l01/tensionBuilds.js';
import { TENSION, dreadMix } from '../src/l01/tension.js';
import { AMBIENCE } from '../src/l01/tunnelAmbience.js';
import { shape } from '../src/l01/creaturePresence.js';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t268';
mkdirSync(out, { recursive: true });
const A = 'public/audio/l01';

// ---- (1) in the tunnel ----
const PORT = 4768;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const errors = [], walks = {};
for (const b of BUILDS.list) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&rows=540&audio=debug`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  const shots = b.id === 'pump-passage' ? [['rising', 0.55], ['peak', 1.06]] : [];
  const r = await page.evaluate(async ({ b, speed }) => {
    const L = window.__l01, S = L.sound, P = L.player, { PLACES, distances, cellToWorld, W } = await import('/src/l01/tunnelLayout.js');
    S.unlock();
    L.renderer.setAnimationLoop(null); L.input.locked = true;
    for (const el of document.querySelectorAll('.l01-screen, #l01-hud, #l01-warn, #l01-pack, #l01-gym, #l01-toast, #l01-prompt, #l01-photo-hint, #back-to-menu')) el.style.display = 'none';
    if (L.flashlight.on) L.flashlight.toggle();
    // The route cells from `from` to `to`, by walking distance.
    const fb = distances(L.layout.grid, PLACES[b.to]);
    const route = [PLACES[b.from]];
    while (fb[route.at(-1).y * W + route.at(-1).x] > 0) {
      const c = route.at(-1), v = fb[c.y * W + c.x];
      route.push([[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: c.x + dx, y: c.y + dy })).find((n) => fb[n.y * W + n.x] === v - 1));
    }
    const pts = route.map(cellToWorld), seg = 4;
    const at = (m) => { const i = Math.min(pts.length - 2, Math.floor(m / seg)), f = Math.min(1, m / seg - i); return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * f, z: pts[i].z + (pts[i + 1].z - pts[i].z) * f, yaw: Math.atan2(-(pts[i + 1].x - pts[i].x), -(pts[i + 1].z - pts[i].z)) }; };
    window.__walk = { at, m: 0, len: (pts.length - 1) * seg, n0: L.trace.length };
    return { cells: route.length };
  }, { b, speed: 1.3 });
  // Walk at 1.3 m/s until the build is over (or the route ends), screenshotting on the way.
  let shotIdx = 0;
  for (let sec = 0; sec < 80; sec++) {
    const s = await page.evaluate(() => {
      const L = window.__l01, P = L.player, w = window.__walk;
      for (let i = 0; i < 60; i++) {
        w.m = Math.min(w.len - 2, w.m + 1.3 / 60); const p = w.at(w.m);
        P.position.set(p.x, L.map.heightAt(p.x, p.z), p.z); P.velocity.set(0, 0, 0); P.yaw = p.yaw; P.pitch = 0;
        L.sim.step();
      }
      L.sim.frame(1);   // the frame side (the tension bed, the overlay) once a second
      const A = L.builds.active;
      return { stage: A?.stage ?? null, t: A?.t ?? 0, secs: A?.b.secs ?? 0, state: { ...L.builds.state }, m: w.m };
    });
    const want = shots[shotIdx];
    if (want && s.stage && ((want[0] === 'rising' && s.stage === 'rising' && s.t >= want[1] * s.secs) || (want[0] === 'peak' && s.stage === 'hush'))) {
      await page.evaluate(() => { for (let k = 0; k < 3; k++) window.__l01.sim.frame(0.3); });
      await page.screenshot({ path: `${out}/ingame-${b.id}-${want[0]}.png` }); shotIdx++;
    }
    if (s.state[b.id] === 'done' || s.state[b.id] === 'fell back') break;
  }
  walks[b.id] = await page.evaluate(() => { const L = window.__l01; return { state: L.builds.state, line: L.builds.line(), trace: L.trace.slice(window.__walk.n0).filter((e) => e.type === 'tension-build' || (e.type === 'creature-presence' && e.build)) }; });
  console.log(b.id, JSON.stringify(walks[b.id].state), walks[b.id].trace.map((e) => `${e.t}s ${e.type === 'tension-build' ? e.stage : 'breath ' + e.m + 'm ' + e.caption}`).join(' | '));
  await page.close();
}
writeFileSync(`${out}/trace-builds.json`, JSON.stringify(walks, null, 1));
await browser.close();
server.kill();

// ---- (2) each build, mixed offline ----
let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
for (const b of BUILDS.list) {
  const T = b.secs, H = BUILDS.hush, R = BUILDS.release, len = Math.ceil(4 + T + H + R + 3), pre = 4;   // 4 s of the tunnel before it starts
  const tr = walks[b.id]?.trace ?? [], t0 = tr.find((e) => e.stage === 'start')?.t ?? 0;
  // The dread level the tension code would follow: up at its rise rate toward the build's boost; down at its fall rate after.
  const lvl = []; let L = 0;
  for (let i = 0; i <= len * 10; i++) {
    const t = i / 10 - pre, target = t < 0 ? 0 : t < T + H ? BUILDS.boost[0] + (BUILDS.boost[1] - BUILDS.boost[0]) * Math.min(1, t / T) : 0;
    L += Math.max(-TENSION.fall * 0.1, Math.min(TENSION.rise * 0.1, target - L)); lvl.push(L);
  }
  const pw = (fn) => { const pts = []; for (let i = 0; i < lvl.length; i += 5) pts.push([i / 10, fn(lvl[i], i / 10 - pre)]); return pts; };
  const expr = (pts) => pts.slice(1).reduceRight((acc, [t, v], k) => `if(lt(t,${t}),${pts[k][1].toFixed(3)}+(${v.toFixed(3)}-${pts[k][1].toFixed(3)})*(t-${pts[k][0]})/${(t - pts[k][0]).toFixed(2)},${acc})`, pts.at(-1)[1].toFixed(3));
  const duck = (t) => (t < T ? 1 : t < T + 0.25 ? 1 - (t - T) / 0.25 * (1 - TENSION.duck.floor) : t < T + H ? TENSION.duck.floor : Math.min(1, TENSION.duck.floor + (t - T - H) / TENSION.duck.up));
  const ins = [], flt = [], beds = [], over = [];
  const add = (file, opts = []) => { ins.push(...opts, '-i', file); return ins.filter((x) => x === '-i').length - 1; };
  let k = add(`${A}/room-tone/dungeon.ogg`, ['-stream_loop', '-1']); flt.push(`[${k}:a]atrim=0:${len},volume=${AMBIENCE.roomTone.volume * 0.6},pan=stereo|c0=c0|c1=c0[rt]`); beds.push('[rt]');
  k = add(`${A}/dread-layer/drone-deep.ogg`, ['-stream_loop', '-1']); flt.push(`[${k}:a]atrim=0:${len},volume='${expr(pw((l) => dreadMix(l).drone))}':eval=frame,pan=stereo|c0=c0|c1=c0[dr]`); beds.push('[dr]');
  k = add(`${A}/dread-layer/grain-dark.ogg`, ['-stream_loop', '-1']); flt.push(`[${k}:a]atrim=0:${len},volume='${expr(pw((l) => dreadMix(l).grain))}':eval=frame,pan=stereo|c0=c0|c1=c0[gr]`); beds.push('[gr]');
  // Drips at the ambience's own gaps, stretched by the build.
  const D = AMBIENCE.drips; let t = 0.6, n = 0;
  while (t < len - 1) {
    const bt = t - pre, scale = bt < 0 ? 1 : bt < T ? BUILDS.drips[0] + (BUILDS.drips[1] - BUILDS.drips[0]) * bt / T : bt < T + H ? 8 : bt < T + H + R ? 4 - 3 * (bt - T - H) / R : 1;
    const off = (rnd() * 13).toFixed(2), pan = rnd() * 2 - 1;
    k = add(`${A}/drips/basement-drips.ogg`, ['-ss', off, '-t', String(D.slice)]);
    flt.push(`[${k}:a]volume=${(D.volume * 0.5 * (0.6 + 0.4 * rnd())).toFixed(2)},pan=stereo|c0=${(1 - pan) / 2}*c0|c1=${(1 + pan) / 2}*c0,adelay=${Math.round(t * 1000)}|${Math.round(t * 1000)}[dp${n}]`); beds.push(`[dp${n++}]`);
    t += (D.gap[0] + rnd() * (D.gap[1] - D.gap[0])) * scale;
  }
  flt.push(`${beds.join('')}amix=inputs=${beds.length}:normalize=0:duration=first,volume='${expr(pw((l, tt) => duck(tt)))}':eval=frame[bus]`);
  // The breaths from behind (centred, a touch duller: behind you) and the far knock ahead.
  BUILDS.steps.forEach((s, i) => {
    const sh = shape(s.mode, s.m), at = pre + s.at * T;
    k = add(`${A}/presence/${s.file}.ogg`);
    flt.push(`[${k}:a]lowpass=f=${Math.round(sh.cut * 0.7)},volume=${sh.gain},pan=stereo|c0=0.72*c0|c1=0.69*c0,adelay=${Math.round(at * 1000)}|${Math.round(at * 1000)}[br${i}]`); over.push(`[br${i}]`);
  });
  k = add(`${A}/ladder/rungs.ogg`, ['-t', String(BUILDS.knock.secs)]);
  { const at = pre + BUILDS.knock.at * T; flt.push(`[${k}:a]lowpass=f=1400,aecho=0.6:0.5:90|170:0.35|0.2,volume=${BUILDS.knock.volume * 0.6},pan=stereo|c0=0.6*c0|c1=0.8*c0,adelay=${Math.round(at * 1000)}|${Math.round(at * 1000)}[kn]`); over.push('[kn]'); }
  flt.push(`[bus]${over.join('')}amix=inputs=${over.length + 1}:normalize=0:duration=first,afade=t=in:d=1,afade=t=out:st=${len - 1.5}:d=1.5[m]`);
  const f = `${out}/build-${b.id}.ogg`;
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...ins, '-filter_complex', flt.join(';'), '-map', '[m]', '-t', String(len), '-c:a', 'libvorbis', '-q:a', '5', f]);
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', f, '-filter_complex', 'showwavespic=s=1400x180:split_channels=1:colors=#ffd88a|#9fb4c8', '-frames:v', '1', `${out}/build-${b.id}-wave.png`]);
  console.log('rendered', f, `${len} s: start at ${pre} s, peak (silence) at ${pre + T} s, back by ${pre + T + H + R} s`);
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
