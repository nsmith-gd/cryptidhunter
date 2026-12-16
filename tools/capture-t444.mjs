// #444 Map pins and sign headings, on the director's page (index.html?map=oromedonte&dev): read four of the Gouger's
// signs in trail order (as E does), come into view of it, photograph it, then hold up the map (M).
// node tools/capture-t444.mjs <outDir>
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2], PORT = Number(process.env.PORT ?? 4944); mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(600000);
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
await page.goto(`http://localhost:${PORT}/index.html?map=oromedonte&dev`);
await page.waitForFunction(() => window.__game?.fieldMap, null, { timeout: 900000 }); await page.waitForTimeout(2000);
const free = await page.evaluate(() => { const o = document.getElementById('overlay'); for (let y = 700; y > 0; y -= 20) for (let x = 10; x < 1280; x += 40) if (document.elementFromPoint(x, y) === o) return { x, y }; return { x: 640, y: 360 }; });
await page.mouse.click(free.x, free.y); await page.waitForTimeout(3000);
const log = { reads: [] };
const signs = await page.evaluate(() => { const g = __game, c = g.clues.clues.filter((x) => x.cryptidId === 'gouger' && ['footprint', 'hair', 'scat', 'grazed'].includes(x.type));
  return c.map((x) => ({ id: x.id, type: x.type, x: x.x, z: x.z, born: x.born ?? x.time ?? 0 })); });
console.log('gouger signs', signs.length);
// a chain along its trail: from the sign nearest the car, each next one 15-60 m on, keeping roughly the same way
const car = await page.evaluate(() => __game.HUNT.exit);
const pick = [signs.sort((a, b) => Math.hypot(a.x - car.x, a.z - car.z) - Math.hypot(b.x - car.x, b.z - car.z))[0]];
while (pick.length < 5) {
  const a = pick.at(-1), b = pick.at(-2), dir = b ? [a.x - b.x, a.z - b.z] : null;
  const next = signs.filter((s) => !pick.includes(s)).map((s) => ({ s, d: Math.hypot(s.x - a.x, s.z - a.z) })).filter(({ s, d }) => d > 15 && d < 60 && (!dir || (s.x - a.x) * dir[0] + (s.z - a.z) * dir[1] > 0)).sort((p, q) => p.d - q.d)[0];
  if (!next) break; pick.push(next.s);
}
console.log('chain', pick.map((s) => `${s.type}@${s.x.toFixed(0)},${s.z.toFixed(0)}`).join(' -> '));
for (const [i, s] of pick.entries()) {
  const r = await page.evaluate((s) => { const g = __game, c = g.clues.clues.find((x) => x.id === s.id), p = g.player;
    p.position.set(s.x + 1.5, g.map.heightAt(s.x + 1.5, s.z + 1.5), s.z + 1.5); p.yaw = Math.atan2(1.5, 1.5); p.pitch = -0.7;
    const e = g.journal.record(c); return { type: s.type, hint: e?.hint ?? null }; }, s);
  log.reads.push(r); console.log('read', JSON.stringify(r));
  if (i === pick.length - 1) { await page.waitForTimeout(6000); await page.screenshot({ path: `${out}/01-read-sign-heading.jpg`, quality: 85 }); }
}
// come into view of it: 20 m off, looking at it
const seen = await page.evaluate(() => { const g = __game, c = g.cryptids.cryptids.find((x) => x.profile.id === 'gouger'), p = g.player;
  for (let k = 0; k < 36; k++) { const a = k / 36 * Math.PI * 2, x = c.agent.x + Math.cos(a) * 20, z = c.agent.z + Math.sin(a) * 20;
    if (c.perception.clearLine(x, z, { x: c.agent.x, z: c.agent.z })) { p.position.set(x, g.map.heightAt(x, z), z); p.yaw = Math.atan2(-(c.agent.x - x), -(c.agent.z - z)); p.pitch = -0.05; return { x, z, at: [c.agent.x, c.agent.z] }; } }
  return null; });
console.log('placed', JSON.stringify(seen));
await page.waitForFunction(() => __game.seenPin.at, null, { timeout: 120000 }).catch(() => console.log('no seen pin yet'));
log.seen = await page.evaluate(() => ({ seenPin: __game.seenPin.at, pins: __game.fieldMap.pins }));
console.log('seen', JSON.stringify(log.seen));
// photograph it: walk round it until the camera's own check says it's clear in frame, then snap
let shot = null;
for (let k = 0; k < 16 && !shot?.subject; k++) {
  await page.evaluate((k) => { const g = __game, c = g.cryptids.cryptids.find((x) => x.profile.id === 'gouger'), p = g.player;
    const a = k / 16 * Math.PI * 2, r = 9 + (k % 3) * 3, x = c.agent.x + Math.cos(a) * r, z = c.agent.z + Math.sin(a) * r;
    p.position.set(x, g.map.heightAt(x, z), z); p.velocity.set(0, 0, 0);
    p.yaw = Math.atan2(-(c.agent.x - x), -(c.agent.z - z));
    const m = c.mesh ?? c.group, my = m ? m.getWorldPosition(new g.THREE.Vector3()).y + 0.6 : g.map.heightAt(c.agent.x, c.agent.z) + 0.8;
    p.pitch = Math.atan2(my - (p.position.y + 1.6), r); g.photo.raise = 1; g.photo.cooldown = 0; }, k);
  await page.waitForTimeout(3000);
  const probe = await page.evaluate(() => { const g = __game; g.photo.raise = 1; return g.photo.evaluate(); });
  console.log('try', k, probe.subject ?? probe.reason);
  if (probe.subject) shot = await page.evaluate(() => { const g = __game; g.photo.raise = 1; g.photo.cooldown = 0; const s = g.photo.snap(); return s ? { subject: s.subject, Q: s.evidence?.quality?.Q ?? null, d: +s.distance.toFixed(1), notes: s.evidence?.quality?.notes ?? null } : null; });
}
console.log('shot', JSON.stringify(shot)); log.shot = shot;
log.pins = await page.evaluate(() => __game.fieldMap.pins);
await page.screenshot({ path: `${out}/02-in-view-photo.jpg`, quality: 85 });
// the map
await page.evaluate(() => __game.fieldMap.toggle(true)); await page.waitForTimeout(4000);
await page.screenshot({ path: `${out}/03-map-pins-arrows.jpg`, quality: 90 });
const png = await page.evaluate(() => __game.fieldMap.paper.toDataURL('image/png'));
writeFileSync(`${out}/04-map-close.png`, Buffer.from(png.split(',')[1], 'base64'));
log.marks = await page.evaluate(() => __game.fieldMap.marks.map((m) => ({ n: m.n, x: +m.x.toFixed(1), z: +m.z.toFixed(1), label: m.label, from: m.from ?? null })));
writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
await browser.close(); await server.close();
