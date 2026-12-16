// #461 Self-care calms fear: in index.html?map=oromedonte&dev, frightened (fear 90, as just after an attack), out of
// the Gouger's sight: crouched and still, Z (eat) brings the FEAR bar down by ~18 over 3 s and the heartbeat eases;
// standing, Q (drink) only takes the edge off; with the Gouger in plain view it doesn't work.
// Run: npx vite build --base=./ && node tools/capture-t461.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t461';
mkdirSync(out, { recursive: true });
const LOG = `${out}/checks.txt`; writeFileSync(LOG, '');
const log = (...a) => { const l = a.join(' '); appendFileSync(LOG, l + '\n'); console.log(l); };
const PORT = Number(process.env.PORT ?? 4851);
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
});
await page.goto(`http://localhost:${PORT}/index.html?map=oromedonte&dev&seed=461`);
await page.waitForFunction(() => window.__game?.overlay && window.__game.steady, null, { timeout: 900000, polling: 2000 });
await page.waitForTimeout(3000);
for (let i = 0; i < 2; i++) { await page.evaluate(() => document.getElementById('overlay').click()); await page.waitForTimeout(1500); }
const st = () => page.evaluate(() => { const g = window.__game; return { fear: +g.fear.value.toFixed(1), dread: +g.dread.value.toFixed(1), crouching: !!g.player.crouching, steady: g.steady.active, food: g.survival.nutrition.food?.length ?? null }; });
// the Gouger far off, out of sight; you frightened, as just after an attack
const scare = () => page.evaluate(() => { const g = window.__game, c = g.cryptids.cryptids.find((x) => x.profile.id === 'gouger'); if (c) { c.agent.x = g.player.position.x + 150; c.agent.z = g.player.position.z + 150; c.agent.stop(); }
  g.fear.value = 90; g.dread.value = 70; });
const measure = async (label, key, crouch) => {
  await scare();
  if (crouch) await page.keyboard.down('ControlLeft');
  await page.waitForTimeout(1500);
  const before = await st();
  await page.keyboard.press(key);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}/${label}-during.jpg`, quality: 85 });
  await page.waitForFunction(() => !window.__game.steady.active, null, { timeout: 120000, polling: 100 });
  const after = await st();
  await page.screenshot({ path: `${out}/${label}-after.jpg`, quality: 85 });
  if (crouch) await page.keyboard.up('ControlLeft');
  const L = await page.evaluate(() => window.__game.steady.log.at(-1));
  log(`${label}: ${key}, ${crouch ? 'crouched and still' : 'standing'}: fear ${before.fear} -> ${after.fear}, dread (heartbeat) ${before.dread} -> ${after.dread}; ${JSON.stringify(L)}`);
  return before.fear - after.fear;
};
await scare(); await page.waitForTimeout(1500); await page.screenshot({ path: `${out}/0-frightened.jpg`, quality: 85 });
const crouched = await measure('1-crouched-eat', 'KeyZ', true);
const standing = await measure('2-standing-drink', 'KeyQ', false);
// with the Gouger in plain view 10 m ahead
await scare();
await page.evaluate(() => { const g = window.__game, c = g.cryptids.cryptids.find((x) => x.profile.id === 'gouger'), p = g.player; const x = p.position.x - Math.sin(p.yaw) * 10, z = p.position.z - Math.cos(p.yaw) * 10, s = c.agent.grid.sample(x, z, 4) ?? { x, z }; c.agent.x = s.x; c.agent.z = s.z; c.agent.stop(); });
await page.keyboard.down('ControlLeft'); await page.waitForTimeout(1000);
const seen = await st(); await page.keyboard.press('KeyZ'); await page.waitForTimeout(2500); const seenAfter = await st(); await page.keyboard.up('ControlLeft');
const blocked = await page.evaluate(() => window.__game.steady.log.at(-1));
await page.screenshot({ path: `${out}/3-gouger-in-view.jpg`, quality: 85 });
log(`3-gouger-in-view: Z crouched with it 10 m off: ${JSON.stringify(blocked)}; fear ${seen.fear} -> ${seenAfter.fear}`);
log(`crouched calm ${crouched.toFixed(1)} vs standing ${standing.toFixed(1)}:`, crouched > standing * 2 ? 'PASS' : 'FAIL');
log('page errors:', errors.length ? errors.join(' | ') : 'none');
await browser.close();
process.kill(-server.pid);
