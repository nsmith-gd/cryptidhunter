// #455 The trail floor at dusk: the trail between the car and the fork looking north (the director's spot), plus two
// other trail stretches. Same views before and after. Run: npx vite build --base=./ && node tools/capture-t455.mjs [outDir] [prefix]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t455';
const pre = process.argv[3] || 'after';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4855);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai&nofly`);
await page.waitForFunction(() => window.__game?.overlay && window.__game.gym361, null, { timeout: 900000, polling: 5000 });
await page.waitForTimeout(3000);
await page.click('#overlay'); await page.waitForTimeout(2000); await page.keyboard.press('F1');
const DUSK = Number(process.env.T ?? 19 * 60 + 5);
await page.evaluate((m) => window.__game.gym361.holdClock(m), DUSK);
const shot = async (name) => { await page.waitForTimeout(2500); await page.screenshot({ path: `${out}/${pre}-${name}.png` }); console.log('saved', pre, name); };
// a spot `s` metres along trail k, looking `ahead` metres further along it (eye pitch a little down onto the tread)
const along = (k, s, ahead = 14, pitch = -0.2) => page.evaluate(([k, s, ahead, pitch]) => {
  const g = window.__game, T = g.map.trails[k], at = (d) => { let acc = 0; for (let i = 1; i < T.length; i++) { const l = Math.hypot(T[i].x - T[i - 1].x, T[i].z - T[i - 1].z); if (acc + l >= d) { const u = (d - acc) / l; return { x: T[i - 1].x + (T[i].x - T[i - 1].x) * u, z: T[i - 1].z + (T[i].z - T[i - 1].z) * u }; } acc += l; } return T.at(-1); };
  const a = at(s), b = at(s + ahead), p = g.player;
  p.position.set(a.x, g.map.heightAt(a.x, a.z), a.z); p.velocity?.set(0, 0, 0);
  p.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); p.pitch = pitch;
  g.gym361.holdClock(Math.round(g.hunt.clockMinutes));
  return { x: +a.x.toFixed(1), z: +a.z.toFixed(1), toward: { x: +b.x.toFixed(1), z: +b.z.toFixed(1) } };
}, [k, s, ahead, pitch]);
const where = {};
where.carToFork = await along(0, 18); await shot('1-trail-car-to-fork');
where.trail0Mid = await along(0, 70); await shot('2-trail-climb');
where.trail1 = await along(1, 40); await shot('3-second-trail');
writeFileSync(`${out}/${pre}-spots.json`, JSON.stringify({ clock: DUSK, where, errors }, null, 1));
console.log(JSON.stringify(where), 'errors', errors.length);
await browser.close(); try { process.kill(-server.pid); } catch { server.kill(); }
process.exit(0);
