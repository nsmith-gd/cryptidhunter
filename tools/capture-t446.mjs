// #446 Captures and checks: walk the trail into the lower campsite counting shader compiles and slow frames, then sit
// on the log (fatigue, fear and the clock before and after) and build and light the fire at dusk (the clock, the
// firelight, dread calming by it). Run: npx vite build --base=./ && node tools/capture-t446.mjs [outDir]
// Headless note: this browser renders in software (a few frames a second), so the frame times it reports are its own;
// what carries over to a real graphics card is the count of shaders compiled after load (each one is a stall).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t446';
mkdirSync(out, { recursive: true });
const LOG = `${out}/checks.txt`; writeFileSync(LOG, '');
const log = (...a) => { const l = a.join(' '); appendFileSync(LOG, l + '\n'); console.log(l); };
const PORT = Number(process.env.PORT ?? 4847);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () {};
  window.__links = 0;
  for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) { const lp = C.prototype.linkProgram; C.prototype.linkProgram = function (p) { window.__links++; return lp.call(this, p); }; }
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai`);
await page.waitForFunction(() => window.__game?.overlay && window.__game.campSite, null, { timeout: 900000, polling: 3000 });
await page.waitForTimeout(3000);
await page.click('#overlay', { force: true, timeout: 20000 }).catch(() => {});
await page.waitForTimeout(2500);
await page.keyboard.press('F1');
const shot = async (name) => { await page.waitForTimeout(1500); await page.screenshot({ path: `${out}/${name}.jpg`, quality: 85 }); log('saved', name); };
const state = () => page.evaluate(() => {
  const g = window.__game, m = g.hunt.clockMinutes, hh = Math.floor(m / 60), mm = Math.floor(m % 60);
  return { clock: `${hh > 12 ? hh - 12 : hh}:${String(mm).padStart(2, '0')} PM`, mins: +m.toFixed(1), fear: +g.fear.value.toFixed(1), fatigue: +g.survival.fatigue.value.toFixed(1), dread: +g.dread.value.toFixed(1),
    safe: g.dread.safeKind ?? null, sitting: g.exhaustion.sitting, lit: g.campSite.rings.map((r) => r.lit), light: +g.campSite.light.intensity.toFixed(2), matches: g.campSite.matches, prompt: g.campSite.prompt() };
});
const ring = await page.evaluate(() => { const r = window.__game.campSite.rings.find((q) => q.name === 'lower-camp'); return { x: r.x, z: r.z, seats: r.seats }; });

// 1. Walk the trail into the lower campsite (holding W, steered along the trail), counting shader compiles and slow frames
const linksAtStart = await page.evaluate(() => window.__links);
const walk = await page.evaluate(() => {
  const g = window.__game, C = g.map, camp = C.campRings.find((r) => r.name === 'lower-camp'), tr = C.trails[0];
  let best = 0; tr.forEach((q, i) => { if (Math.hypot(q.x - camp.x, q.z - camp.z) < Math.hypot(tr[best].x - camp.x, tr[best].z - camp.z)) best = i; });
  const path = []; let acc = 0;
  for (let i = best; i > 0 && acc < 70; i--) { path.unshift(tr[i]); acc += Math.hypot(tr[i].x - tr[i - 1].x, tr[i].z - tr[i - 1].z); }
  path.push({ x: camp.x + (camp.seats[0].x - camp.x) * 1.9, z: camp.z + (camp.seats[0].z - camp.z) * 1.9 });
  const p = g.player; p.position.set(path[0].x, C.heightAt(path[0].x, path[0].z), path[0].z);
  window.__slow = []; window.__frames = 0;
  const f0 = g.profiler.frame.bind(g.profiler);
  g.profiler.frame = (a, b) => { window.__frames++; if (b > 40) window.__slow.push(Math.round(b)); return f0(a, b); };
  let k = 1;
  window.__steer = setInterval(() => {
    while (k < path.length - 1 && Math.hypot(path[k].x - p.position.x, path[k].z - p.position.z) < 1.5) k++;
    p.yaw = Math.atan2(-(path[k].x - p.position.x), -(path[k].z - p.position.z));
    window.__arrived = k >= path.length - 1 && Math.hypot(path[k].x - p.position.x, path[k].z - p.position.z) < 1.5;
  }, 50);
  return { metres: Math.round(acc), from: path[0] };
});
await page.keyboard.down('KeyW');
for (let t = 0; t < 120 && !(await page.evaluate(() => window.__arrived)); t++) await page.waitForTimeout(1000);
await page.keyboard.up('KeyW');
await page.evaluate(() => clearInterval(window.__steer));
const walked = await page.evaluate(() => ({ frames: window.__frames, slow: window.__slow, links: window.__links }));
log(`walk in: ${walk.metres} m of trail into the lower campsite, ${walked.frames} frames, shaders compiled on the way: ${walked.links - linksAtStart}, CPU frames over 40 ms: ${walked.slow.length ? walked.slow.join(', ') : 'none'}`);
await shot('1-arrived-at-the-camp');

// 2. Sit on the log: tired and on edge first, so the change shows
const S = ring.seats[0], away = Math.atan2(S.x - ring.x, S.z - ring.z);
await page.evaluate(([x, z, yaw]) => { const g = window.__game, p = g.player; p.position.set(x, g.map.heightAt(x, z), z); p.velocity.set(0, 0, 0); p.yaw = yaw; p.pitch = -0.35;
  g.survival.fatigue.value = 72; g.fear.value = 55; }, [S.x + Math.sin(away) * 0.9, S.z + Math.cos(away) * 0.9, away + Math.PI]);
await page.waitForTimeout(800);
const before = await state();
log('by the log:', JSON.stringify(before));
await shot('2-log-prompt');
const l0 = await page.evaluate(() => window.__links);
await page.keyboard.press('KeyE');
await page.waitForTimeout(6000);
const sat = await state();
log('after ~6 s sitting:', JSON.stringify(sat));
await shot('3-sitting-on-the-log');
await page.keyboard.press('KeyE');
await page.waitForTimeout(1200);
const stood = await state();
log('got up:', JSON.stringify(stood));
log(`sitting: fatigue ${before.fatigue} -> ${sat.fatigue}, fear ${before.fear} -> ${sat.fear}, clock ${before.clock} -> ${sat.clock} (${(sat.mins - before.mins).toFixed(1)} trip minutes in ~6 s)`);

// 3. Dusk: light the fire (stand by the ring, facing it)
await page.evaluate(() => { const g = window.__game, C = g.hunt.clockCfg, mins = 19 * 60 + 5; g.hunt.elapsed = (mins - C.startMin) / (C.endMin - C.startMin) * C.seconds; g.fear.value = 50; g.dread.value = Math.max(g.dread.value, 45); });
const side = Math.atan2(ring.seats[0].x - ring.x, ring.seats[0].z - ring.z) + Math.PI * 0.75;
await page.evaluate(([x, z, yaw]) => { const g = window.__game, p = g.player; p.position.set(x, g.map.heightAt(x, z), z); p.velocity.set(0, 0, 0); p.yaw = yaw; p.pitch = -0.3; },
  [ring.x + Math.sin(side) * 1.6, ring.z + Math.cos(side) * 1.6, side]);
await page.waitForTimeout(6000);   // the dusk light rig settles (its own shaders) before counting
const l1 = await page.evaluate(() => window.__links);
const unlit = await state();
log('by the ring at dusk:', JSON.stringify(unlit));
await shot('4-fire-ring-prompt-dusk');
await page.keyboard.press('KeyE');
for (let t = 0; t < 20 && !(await page.evaluate(() => window.__game.campSite.rings.some((r) => r.lit))); t++) await page.waitForTimeout(1000);
await page.waitForTimeout(4000);
const lit = await state();
log('fire lit:', JSON.stringify(lit));
log(`lighting the fire: clock ${unlit.clock} -> ${lit.clock} (${(lit.mins - unlit.mins).toFixed(1)} trip minutes), dread ${unlit.dread} -> ${lit.dread} (safe: ${lit.safe}), matches ${unlit.matches} -> ${lit.matches}`);
await shot('5-fire-lit');
// stand back to see the camp in its light
await page.evaluate(([x, z, yaw]) => { const p = window.__game.player; p.position.set(x, window.__game.map.heightAt(x, z), z); p.yaw = yaw; p.pitch = -0.12; },
  [ring.x + Math.sin(side) * 6, ring.z + Math.cos(side) * 6, side]);
await page.waitForTimeout(3000);
await shot('6-camp-in-firelight');
log(`shaders compiled: sitting down and getting up ${l1 - l0} (includes the capture's jump of the clock to dusk), building and lighting the fire ${(await page.evaluate(() => window.__links)) - l1}`);
log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close();
try { process.kill(-server.pid); } catch {}
