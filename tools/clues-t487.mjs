// #487 Sign rims and the heading arc (Oro-Medonte gym, built dist): teleport to the meadow, show the true route, stand
// ~6 m from the nearest unread Gouger sign (rims on, then off), a deer print up close, then read the sign (the heading
// arc, no cone on the ground) and turn to face the way it points.
// node tools/clues-t487.mjs <builtDir> <outDir> [time]
import { createServer as httpServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [dir, out, t = '15:30'] = process.argv.slice(2), PORT = Number(process.env.PORT ?? 4975);
mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const server = httpServer((req, res) => { const f = join(dir, decodeURIComponent(req.url.split('?')[0])); if (!existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f)); });
await new Promise((r) => server.listen(PORT, r));
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(1800000);
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); browser.on('disconnected', () => console.log('BROWSER GONE'));
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
console.log('loading'); await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai&t=${t}`); console.log('loaded');
await page.waitForFunction(() => window.__game?.gym361); await page.waitForTimeout(1500); await page.click('#overlay'); await page.waitForTimeout(3000);
await page.evaluate(() => { document.querySelector('[data-tp="meadow"]')?.click(); document.querySelector('#og-route')?.click(); });
await page.waitForTimeout(4000);
const log = {};
// hide the gym's own panel (keep the game HUD: compass, hint, arc)
const hidePanel = () => page.evaluate(() => { for (const el of document.querySelectorAll('body > *')) if (el.querySelector?.('#og-route') || el.id === 'forest-lod') el.style.visibility = 'hidden'; });
await hidePanel();
await page.addStyleTag({ content: '* { transition: none !important; }' });   // headless: CSS fades don't advance
// the nearest unread quarry sign to the meadow spot; stand `d` m off it facing it
const standAt = (kind, d) => page.evaluate(([kind, d]) => {
  const G = window.__game, p = G.player, here = p.position.clone();
  const ok = (c) => c.outline && c.outline.userData.kind === kind && !c.read;
  const c = G.clues.clues.filter(ok).sort((a, b) => Math.hypot(a.x - here.x, a.z - here.z) - Math.hypot(b.x - here.x, b.z - here.z))[0];
  if (!c) return null;
  const a = Math.atan2(here.x - c.x, here.z - c.z), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
  p.position.set(x, G.map.heightAt(x, z) + 1.7, z); p.velocity?.set(0, 0, 0);
  p.yaw = Math.atan2(c.x - x, c.z - z) - Math.PI; p.pitch = -Math.atan2(1.6, d);
  window.__t487 = c.id;
  return { id: c.id, type: c.type, at: [c.x, c.z].map(Math.round), d };
}, [kind, d]);
log.sign = await standAt('quarry', 6); console.log('sign', JSON.stringify(log.sign));
await page.waitForTimeout(6000); await page.screenshot({ path: `${out}/meadow-rims-on.png` });
await page.evaluate(() => { window.__game.clueOutlines.enabled = false; }); await page.waitForTimeout(4000);
await page.screenshot({ path: `${out}/meadow-rims-off.png` });
await page.evaluate(() => { window.__game.clueOutlines.enabled = true; });
// read it: the heading arc at the top, nothing on the ground
log.read = await page.evaluate(() => {
  const G = window.__game, c = G.clues.clues.find((k) => k.id === window.__t487);
  G.journal.record(c);
  G.headingArc.t = 9999; G.trailReader.hintTimer = 9999;   // capture only: hold them up (a software-rendered screenshot takes seconds)
  let ground = 0; G.scene.traverse((o) => { if (o.name === 'sign-wedge' || o.name === 'reading-cone') ground++; });
  const r = G.trackReader.readings.at(-1);
  return { heading: r?.heading ?? null, hint: G.trailReader.lastHint, groundMarks: ground };
});
console.log('read', JSON.stringify(log.read));
await page.waitForTimeout(1500); await page.screenshot({ path: `${out}/read-heading-arc.png` });
// turn to face the way it points, step 10 m along it: where is the next sign?
log.follow = await page.evaluate(() => {
  const G = window.__game, c = G.clues.clues.find((k) => k.id === window.__t487), h = G.trackReader.readings.at(-1)?.heading?.heading, p = G.player;
  if (h == null) return null;
  const x = c.x + Math.sin(h) * 4, z = c.z + Math.cos(h) * 4;
  p.position.set(x, G.map.heightAt(x, z) + 1.7, z); p.yaw = h - Math.PI; p.pitch = -0.3;
  // unread quarry signs ahead of the sign within 30 m: their angle off the heading
  const ahead = G.clues.clues.filter((k) => k.outline?.userData.kind === 'quarry' && !k.read && k.id !== c.id).map((k) => {
    const dx = k.x - c.x, dz = k.z - c.z, d = Math.hypot(dx, dz), off = Math.abs(((Math.atan2(dx, dz) - h + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) * 180 / Math.PI;
    return { type: k.type, d: +d.toFixed(1), off: Math.round(off) };
  }).filter((k) => k.d < 30).sort((a, b) => a.d - b.d).slice(0, 5);
  return { ahead };
});
console.log('follow', JSON.stringify(log.follow));
await page.waitForTimeout(3000); await page.screenshot({ path: `${out}/read-facing-heading.png` });
// a deer print up close
log.deer = await standAt('deer', 3.5); console.log('deer', JSON.stringify(log.deer));
if (log.deer) { await page.waitForTimeout(6000); await page.screenshot({ path: `${out}/deer-rim.png` }); }
writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
await browser.close(); server.close();
