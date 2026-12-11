// #398 Tracker reads in the real gym: the car-side lead is the last crossing, the Gouger beds 120-150 m on, and the reads
// along the way go from older to fresh. Run: npx vite build --base=./ && node tools/check-t398.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t398';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4698);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(300000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
let fails = 0; const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) fails++; };
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html${process.env.SEED ? `?seed=${process.env.SEED}` : ''}`);
await page.waitForFunction(() => window.__game?.gym340 && document.querySelector('#og-ro b'));
await page.waitForTimeout(1500);
await page.click('#overlay');
await page.waitForFunction(() => __game.input.locked);
const r = await page.evaluate(() => {
  const G = __game, lf = G.levelFlow, g = G.gym340.gouger, leads = lf.leadPlan.leads, near = leads.find((l) => l.last);
  const trail = G.clueTrails.trailFor(g), path = trail.path;
  let i0 = 0, best = 1e9; path.forEach((p, i) => { const d = Math.hypot(p.x - near.x, p.z - near.z); if (d < best) { best = d; i0 = i; } });
  let along = 0; for (let i = i0 + 1; i < path.length; i++) along += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
  const pi = (c) => { let k = 0, b = 1e9; path.forEach((p, i) => { const d = Math.hypot(p.x - c.x, p.z - c.z); if (d < b) { b = d; k = i; } }); return k; };
  // read the signs from the car-side lead on to the beast, in the order a tracker meets them
  const own = G.clues.clues.filter((c) => c.cryptidId === 'gouger').map((c) => ({ c, i: pi(c) })).filter((x) => x.i >= i0 - 2).sort((a, b) => a.i - b.i);
  const pick = own.filter((_, k) => k % Math.max(1, Math.floor(own.length / 6)) === 0 || _ === own.at(-1));
  const reads = pick.map(({ c }) => { G.player.position.set(c.x, G.map.heightAt(c.x, c.z), c.z); const r = G.trackReader.read(c); return { type: c.type, story: Math.round(c.age + (c.head ?? 0)), toIt: Math.round(Math.hypot(c.x - g.agent.x, c.z - g.agent.z)), hint: r.hint }; });
  const leadReads = leads.map((l) => ({ kind: l.kind, s: Math.round(l.s), last: !!l.last, story: Math.round(l.clue.age + l.clue.head), toIt: Math.round(Math.hypot(l.x - g.agent.x, l.z - g.agent.z)) }));
  const look = (c) => { let o = 0; c.object.traverse((m) => { if (m.material) o = Math.max(o, m.material.opacity); }); return +o.toFixed(2); };
  const oldLead = leads.filter((l) => !l.last).map((l) => l.clue)[0], newest = own.at(-1).c;
  return { along: Math.round(along), straight: Math.round(Math.hypot(near.x - g.agent.x, near.z - g.agent.z)), tail: lf.leadPlan.zone.tail, preroll: lf.preroll, reads, leadReads, lookOld: oldLead && look(oldLead), lookNew: look(newest), sameKindOld: oldLead?.type, newestType: newest.type };
});
console.log(JSON.stringify(r, null, 1));
check(r.along >= 100 && r.along <= 170, `car-side lead to the Gouger along its walk: ${r.along} m (straight ${r.straight} m)`);
const order = ['Old, hours', 'This afternoon', 'Fresh, minutes', 'Still damp, very close'];
const ranks = r.reads.map((x) => order.findIndex((o) => x.hint.startsWith(o)));
check(ranks.every((k) => k >= 0), 'every read leads with an age');
check(ranks.every((k, i) => !i || k >= ranks[i - 1]), `reads never get older as you close in: ${ranks.join(' -> ')}`);
check(r.leadReads.filter((l) => !l.last).every((l) => l.story > r.leadReads.find((x) => x.last).story), 'the other leads are older than the car-side one');
check(r.reads.some((x) => /walking the contour heading/.test(x.hint)), 'a paired-print read gives the contour heading');
check(r.reads.some((x) => /walking|grazing|running/.test(x.hint)), 'reads give the gait');
// stills: the car-side lead with the debug readout on (F4), then the panel off
await page.evaluate(() => { const G = __game, L = G.levelFlow.leadPlan.leads; G.gym343.signs.next = L.findIndex((l) => l.last); G.gym343.goToLead(); G.aiDebug.visible || dispatchEvent(new KeyboardEvent('keydown', { code: 'F4' })); });
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/lead-debug.png` });
await page.evaluate(() => { const G = __game, g = G.gym340.gouger, c = G.clues.clues.filter((k) => k.cryptidId === 'gouger').sort((a, b) => Math.hypot(a.x - g.agent.x, a.z - g.agent.z) - Math.hypot(b.x - g.agent.x, b.z - g.agent.z))[3]; G.player.position.set(c.x - 3, G.map.heightAt(c.x - 3, c.z), c.z); G.player.yaw = Math.atan2(-(c.x - (c.x - 3)), -(c.z - c.z)); });
await page.waitForTimeout(2000);
await page.screenshot({ path: `${out}/near-gouger-debug.png` });
if (errors.length) { console.log('ERRORS', errors); fails++; }
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
await browser.close(); server.kill();
process.exit(fails ? 1 : 0);
