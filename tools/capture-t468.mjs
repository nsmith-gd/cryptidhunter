// #468 Captures and checks in index.html?map=oromedonte&dev: two trips (two seeds) put the Gouger and the first sign in
// different places; three reads in a row each point at where it is now (following each takes you closer); the first
// sign close up with the torch off and on (pale under-fur, dark turned soil, a glint). Run: npx vite build --base=./ &&
// node tools/capture-t468.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t468';
mkdirSync(out, { recursive: true });
const LOG = `${out}/checks.txt`; writeFileSync(LOG, '');
const log = (...a) => { const l = a.join(' '); appendFileSync(LOG, l + '\n'); console.log(l); };
const PORT = Number(process.env.PORT ?? 4855);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [];
const trip = async (seed, n) => {
  const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  page.setDefaultTimeout(900000); page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    let locked = null;
    Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
    Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
    Document.prototype.exitPointerLock = function () {};
  });
  await page.goto(`http://localhost:${PORT}/index.html?map=oromedonte&dev&seed=${seed}`);
  await page.waitForFunction(() => window.__game?.levelFlow?.leadPlan, null, { timeout: 900000, polling: 2000 });
  await page.waitForTimeout(2000);
  for (let i = 0; i < 2; i++) { await page.evaluate(() => document.getElementById('overlay').click()); await page.waitForTimeout(2500); }
  const info = await page.evaluate(() => { const g = window.__game, P = g.levelFlow.leadPlan, gg = g.cryptids.cryptids.find((c) => c.profile.id === 'gouger');
    const first = P.leads.reduce((a, b) => (b.s < a.s ? b : a));
    return { area: P.area, first: { kind: first.kind, x: +first.x.toFixed(1), z: +first.z.toFixed(1), s: Math.round(first.s) }, gouger: { x: +gg.agent.x.toFixed(1), z: +gg.agent.z.toFixed(1) },
      leads: P.leads.map((l) => ({ kind: l.kind, s: Math.round(l.s), fresh: !!l.last })) }; });
  log(`trip ${n} (seed=${seed}): area "${info.area}"; first sign up the trail: ${info.first.kind} at (${info.first.x}, ${info.first.z}), ${info.first.s} m from the car; the Gouger at (${info.gouger.x}, ${info.gouger.z})`);
  return { page, info };
};
const A = await trip(4680, 1), B = await trip(4681, 2);
const dSign = Math.hypot(A.info.first.x - B.info.first.x, A.info.first.z - B.info.first.z), dG = Math.hypot(A.info.gouger.x - B.info.gouger.x, A.info.gouger.z - B.info.gouger.z);
log(`two trips in a row: first sign ${dSign.toFixed(0)} m apart, the Gouger ${dG.toFixed(0)} m apart: ${dSign > 10 && dG > 10 ? 'PASS' : 'FAIL'}`);
await B.page.close();
const page = A.page;
// three reads in a row, in the order a hiker meets them: each read's heading vs the bearing to the Gouger, and 20 m along it
const reads = await page.evaluate(() => {
  const g = window.__game, P = g.levelFlow.leadPlan, gg = g.cryptids.cryptids.find((c) => c.profile.id === 'gouger');
  return [...P.leads].sort((a, b) => a.s - b.s).map((l) => {
    const clue = l.clue; if (!clue) return null;
    g.player.position.set(clue.x + 1, g.map.heightAt(clue.x + 1, clue.z), clue.z);
    const r = g.trackReader.read(clue), w = r.wedge; if (!w) return { kind: l.kind, hint: r.hint };
    const b = Math.atan2(gg.agent.x - clue.x, gg.agent.z - clue.z), off = Math.abs(((w.heading - b + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) * 180 / Math.PI;
    const d0 = Math.hypot(gg.agent.x - clue.x, gg.agent.z - clue.z), x = clue.x + Math.sin(w.heading) * 20, z = clue.z + Math.cos(w.heading) * 20;
    return { kind: l.kind, off: +off.toFixed(1), d0: +d0.toFixed(0), d1: +Math.hypot(gg.agent.x - x, gg.agent.z - z).toFixed(0), hint: r.hint };
  });
});
reads.forEach((r, i) => log(`read ${i + 1}: ${r?.kind}: ${r?.off != null ? `${r.off} deg off the bearing to it; 20 m along it: ${r.d0} -> ${r.d1} m` : 'no wedge'}  "${r?.hint}"`));
log('every read points at it and takes you closer:', reads.every((r) => r && r.off < 90 && r.d1 < r.d0) ? 'PASS' : 'FAIL');
// re-read the first sign after the Gouger has moved: it points at where it is now
const rr = await page.evaluate(() => { const g = window.__game, P = g.levelFlow.leadPlan, gg = g.cryptids.cryptids.find((c) => c.profile.id === 'gouger');
  const l = [...P.leads].sort((a, b) => a.s - b.s)[0], clue = l.clue;
  gg.agent.x += 40; gg.agent.z -= 30;   // it moved on
  const h = g.trackReader.reread(clue), w = g.trackReader.readings.at(-1).wedge, b = Math.atan2(gg.agent.x - clue.x, gg.agent.z - clue.z);
  return { off: +(Math.abs(((w.heading - b + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) * 180 / Math.PI).toFixed(1), h }; });
log(`re-read after it moved 50 m: ${rr.off} deg off the bearing to where it is now: ${rr.off < 30 ? 'PASS' : 'FAIL'}`);
// close up, late in the evening, torch off then on: the fur tuft and the fresh print (dark turned soil), a glint in the beam
await page.evaluate(() => { for (const el of document.querySelectorAll('div')) if (/^OBJECTIVE/.test(el.textContent) && el.children.length === 0) el.style.visibility = 'hidden'; });
await page.evaluate(() => { const h = window.__game.hunt, C = h.clockCfg; h.elapsed = Math.min(C.seconds, h.elapsed + (19 * 60 + 55 - h.clockMinutes) / (C.endMin - C.startMin) * C.seconds); });
await page.waitForTimeout(4000);
const lamp = (on) => page.evaluate((on) => { const f = window.__game.flashlight; f.held = true; f.on = on; f.setLit(on); return f.lit; }, on);
const look = (which) => page.evaluate((which) => { const g = window.__game, P = g.levelFlow.leadPlan;
  const l = which === 'fresh' ? P.leads.find((x) => x.last) : P.leads.find((x) => x.kind === which), c = l?.clue, p = g.player; if (!c) return null;
  const x = c.x + 1.2, z = c.z + 1.2; p.position.set(x, g.map.heightAt(x, z), z); p.yaw = Math.atan2(-(c.x - x), -(c.z - z)); p.pitch = which === 'hair' ? -0.45 : -0.8;
  return `${l.kind}${l.last ? ' (fresh)' : ''}`; }, which);
let k = 1;
for (const which of ['hair', 'fresh']) {
  const what = await look(which); if (!what) { log(`no ${which} lead this trip`); continue; }
  for (const on of [false, true]) {
    const lit = await lamp(on); await look(which); await page.waitForTimeout(3500);
    const name = `${k++}-${which === 'hair' ? 'fur-tuft' : 'fresh-print'}-torch-${on ? 'on' : 'off'}`;
    await page.screenshot({ path: `${out}/${name}.jpg`, quality: 88 });
    log('saved', name, `(${what}; torch lit: ${lit}; clock ${await page.evaluate(() => Math.floor(window.__game.hunt.clockMinutes / 60) + ':' + String(Math.floor(window.__game.hunt.clockMinutes % 60)).padStart(2, '0'))})`);
  }
}
log('page errors:', errors.length ? errors.join(' | ') : 'none');
await browser.close();
process.kill(-server.pid);
