// #459 Run seed: load the director's page (index.html?map=oromedonte&dev) three times, then once more with &seed= of the
// first run (a replay). Each load: the seed, where the Gouger started and beds, its lead signs, the F4 panel, and a look
// at the first lead sign from the trail. Then read signs (as E does) and measure how far each read's heading is off the
// line to the Gouger now; on the last run, one read while it's in view.
// node tools/capture-t459.mjs <outDir>
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2], PORT = Number(process.env.PORT ?? 4959); mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const log = { runs: [] };
const DEG = 180 / Math.PI;

async function load(q) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(900000);
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
  await page.goto(`http://localhost:${PORT}/index.html?map=oromedonte&dev${q}`);
  await page.waitForFunction(() => window.__game?.levelFlow?.leadPlan, null, { timeout: 900000 }); await page.waitForTimeout(2000);
  const free = await page.evaluate(() => { const o = document.getElementById('overlay'); for (let y = 700; y > 0; y -= 20) for (let x = 10; x < 1280; x += 40) if (document.elementFromPoint(x, y) === o) return { x, y }; return { x: 640, y: 360 }; });
  await page.mouse.click(free.x, free.y); await page.waitForTimeout(3000);
  return page;
}

// Read a clue as E does; the read's heading against the line to the Gouger now.
const readAt = (page, id, stand) => page.evaluate(({ id, stand }) => {
  const g = __game, c = g.clues.clues.find((x) => x.id === id), p = g.player, b = g.cryptids.cryptids.find((x) => x.profile.id === 'gouger');
  const sx = c.x + stand.x, sz = c.z + stand.z;
  p.position.set(sx, g.map.heightAt(sx, sz), sz); p.velocity.set(0, 0, 0);
  const e = g.journal.record(c), w = g.trackReader.readings.at(-1)?.wedge;
  const to = Math.atan2(b.agent.x - c.x, b.agent.z - c.z);
  if (w) { p.yaw = Math.atan2(-Math.sin(w.heading), -Math.cos(w.heading)); p.pitch = -0.35; }
  const off = w ? Math.abs(((w.heading - to + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) : null;
  const route = w ? Math.abs(((w.trueHeading - to + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) : null;
  return { type: c.type, lead: !!c.data?.lead, at: [Math.round(c.x), Math.round(c.z)], gouger: [Math.round(b.agent.x), Math.round(b.agent.z)], dist: Math.round(Math.hypot(b.agent.x - c.x, b.agent.z - c.z)),
    offDeg: off == null ? null : +(off * 180 / Math.PI).toFixed(1), routeOffDeg: route == null ? null : +(route * 180 / Math.PI).toFixed(1), hint: e?.hint ?? null };
}, { id, stand });

for (const [i, q] of ['', '', '', 'SEED'].entries()) {
  const page = await load(q === 'SEED' ? `&seed=${log.runs[0].seed}` : '');
  const tag = q === 'SEED' ? 'replay' : `run${i + 1}`;
  const run = await page.evaluate(() => { const g = __game, lp = g.levelFlow.leadPlan, b = g.cryptids.cryptids.find((x) => x.profile.id === 'gouger');
    g.aiDebug.setVisible(true);
    return { seed: g.seed, start: lp.start, bed: [Math.round(b.agent.x), Math.round(b.agent.z)], metres: lp.metres,
      leads: lp.leads.map((l) => ({ kind: l.kind, s: Math.round(l.s), x: Math.round(l.x), z: Math.round(l.z), last: !!l.last, clue: l.clue?.id ?? null })) }; });
  run.tag = tag; console.log(tag, JSON.stringify(run));
  // stand on the trail 6 m short of the first lead sign (the one nearest the car), looking at it
  const first = run.leads[0];
  await page.evaluate((l) => { const g = __game, p = g.player, x = l.x + 4, z = l.z + 4.5; p.position.set(x, g.map.heightAt(x, z), z); p.velocity.set(0, 0, 0); p.yaw = Math.atan2(4, 4.5); p.pitch = -0.55; }, first);
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${out}/0${i + 1}-${tag}-first-sign.jpg`, quality: 85 });
  // read every lead sign (each reads against the Gouger where it is now)
  run.reads = [];
  for (const l of run.leads) if (l.clue != null) { const r = await readAt(page, l.clue, { x: 1.5, z: 1.5 }); run.reads.push(r); console.log(' read', JSON.stringify(r)); }
  if (i === 2) {
    // in view: one of its signs 15-35 m from it with a clear line to it, read from there
    const pick = await page.evaluate(() => { const g = __game, b = g.cryptids.cryptids.find((x) => x.profile.id === 'gouger');
      const c = g.clues.clues.filter((x) => x.cryptidId === 'gouger' && ['footprint', 'hair', 'scat', 'grazed'].includes(x.type))
        .map((x) => ({ x, d: Math.hypot(x.x - b.agent.x, x.z - b.agent.z) })).filter(({ x, d }) => d > 12 && d < 35 && b.perception.clearLine(x.x, x.z, { x: b.agent.x, z: b.agent.z })).sort((p, q) => q.d - p.d);
      return c[0] ? { id: c[0].x.id, d: Math.round(c[0].d) } : null; });
    console.log('in-view pick', JSON.stringify(pick));
    if (pick) {
      const r = await readAt(page, pick.id, { x: 0.8, z: 0.8 }); run.inView = r; console.log(' in view read', JSON.stringify(r));
      await page.waitForTimeout(6000);
      await page.screenshot({ path: `${out}/05-read-with-gouger-in-view.jpg`, quality: 85 });
    }
  }
  log.runs.push(run);
  await page.close();
}
const r0 = log.runs[0], rp = log.runs[3];
log.replayMatches = JSON.stringify(r0.leads.map(({ kind, s, x, z }) => [kind, s, x, z])) === JSON.stringify(rp.leads.map(({ kind, s, x, z }) => [kind, s, x, z])) && JSON.stringify(r0.start) === JSON.stringify(rp.start);
log.firstSigns = log.runs.slice(0, 3).map((r) => `${r.leads[0].kind} at ${r.leads[0].s} m`);
log.maxOffDeg = Math.max(...log.runs.flatMap((r) => [...r.reads, ...(r.inView ? [r.inView] : [])]).map((x) => x.offDeg ?? 0));
console.log('replay matches', log.replayMatches, 'first signs', log.firstSigns, 'max off', log.maxOffDeg);
writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
await browser.close(); await server.close();
