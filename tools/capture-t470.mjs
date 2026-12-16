// #470 The hotbar at 1080p on the director's page (index.html?map=oromedonte&dev): the start view, a bait slot out, and
// every bottom-of-screen notice forced on with sample text, plus a scan for anything overlapping the hotbar.
// node tools/capture-t470.mjs <outDir> [prefix]
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2], pre = process.argv[3] ?? '', PORT = Number(process.env.PORT ?? 4970); mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); page.setDefaultTimeout(900000);
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
await page.goto(`http://localhost:${PORT}/index.html?map=oromedonte&dev`);
await page.waitForFunction(() => window.__game?.loadout, null, { timeout: 900000 }); await page.waitForTimeout(2000);
const free = await page.evaluate(() => { const o = document.getElementById('overlay'); for (let y = 1060; y > 0; y -= 20) for (let x = 10; x < 1920; x += 40) if (document.elementFromPoint(x, y) === o) return { x, y }; return { x: 960, y: 540 }; });
await page.mouse.click(free.x, free.y); await page.waitForTimeout(6000);
const log = [];
const state = (tag) => page.evaluate((tag) => { const bar = document.getElementById('loadout').getBoundingClientRect(), hb = document.querySelector('#loadout .hb')?.getBoundingClientRect();
  const over = [...document.querySelectorAll('body *')].filter((e) => { if (e.closest('#loadout')) return false; const cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0 || !e.textContent.trim() || e.tagName === 'CANVAS' || e.id === 'overlay') return false;
    const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.left < bar.right && r.right > bar.left && r.top < bar.bottom && r.bottom > bar.top && (cs.position === 'fixed' || cs.position === 'absolute'); })
    .map((e) => `${e.tagName.toLowerCase()}#${e.id}: ${e.textContent.trim().slice(0, 40)}`);
  return { tag, bar: [bar.left, bar.top, bar.width, bar.height, 1080 - bar.bottom].map(Math.round), slot: hb && [hb.width, hb.height].map(Math.round), over }; }, tag);
const shot = async (name) => { await page.waitForTimeout(2500); const s = await state(name); log.push(s); console.log(JSON.stringify(s)); await page.screenshot({ path: `${out}/${pre}${name}.jpg`, quality: 88 });
  await page.screenshot({ path: `${out}/${pre}${name}-bottom.png`, clip: { x: 360, y: 760, width: 1200, height: 320 } }); };
await shot('01-start');
await page.keyboard.press('Digit3'); await shot('02-bait-out');
await page.keyboard.press('Digit3');
await page.evaluate(() => { const set = (id, t) => { const e = document.getElementById(id); if (!e) return; e.textContent = t; e.style.opacity = 1; e.style.display = ''; e.style.visibility = 'visible'; };
  set('loadout-msg', 'Bait set down: 2 left'); set('survival-toast', 'You are getting cold: find the campfire');
  set('trail-hint', 'Fresh tracks: something heavy came downhill'); __game.captions?.show?.('[branches snap, uphill]');
  const c = document.getElementById('captions'); if (c && !c.textContent.trim()) { c.innerHTML = '<div>[branches snap, uphill]</div>'; c.style.opacity = 1; } });
await shot('03-notices-forced');
writeFileSync(`${out}/${pre}log.json`, JSON.stringify(log, null, 1));
await browser.close(); await server.close();
