// #458 The hotbar on the director's page (index.html?map=oromedonte&dev): the bottom of the screen at the start, after 1
// (camera away), 2 (flashlight away), 3 (bait out), and a scan for anything visible overlapping the hotbar.
// node tools/capture-t458.mjs <outDir>
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2], PORT = Number(process.env.PORT ?? 4958); mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(600000);
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
await page.goto(`http://localhost:${PORT}/index.html?map=oromedonte&dev`);
await page.waitForFunction(() => window.__game?.loadout, null, { timeout: 900000 }); await page.waitForTimeout(2000);
const free = await page.evaluate(() => { const o = document.getElementById('overlay'); for (let y = 700; y > 0; y -= 20) for (let x = 10; x < 1280; x += 40) if (document.elementFromPoint(x, y) === o) return { x, y }; return { x: 640, y: 360 }; });
await page.mouse.click(free.x, free.y); await page.waitForTimeout(6000);
const log = [];
const state = (tag) => page.evaluate((tag) => { const g = __game, h = g.loadout.hands, bar = document.getElementById('loadout').getBoundingClientRect();
  const over = [...document.querySelectorAll('body *')].filter((e) => { if (e.closest('#loadout') || e === document.getElementById('loadout')) return false; const cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0 || !e.textContent.trim() && e.tagName !== 'CANVAS') return false; if (e.tagName === 'CANVAS' || e.id === 'overlay') return false;
    const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.left < bar.right && r.right > bar.left && r.top < bar.bottom && r.bottom > bar.top && (cs.position === 'fixed' || cs.position === 'absolute'); })
    .map((e) => `${e.tagName.toLowerCase()}#${e.id}.${e.className}: ${e.textContent.trim().slice(0, 40)}`);
  return { tag, left: h.left, right: h.right, raised: !!g.photo.held, torchHeld: g.flashlight.held, on: [...document.querySelectorAll('#loadout .hb.on')].map((e) => e.dataset.n), bar: [bar.left, bar.top, bar.width, bar.height].map(Math.round), over, hud: document.getElementById('hud').textContent }; }, tag);
const shot = async (name) => { await page.waitForTimeout(2500); const s = await state(name); log.push(s); console.log(JSON.stringify(s)); await page.screenshot({ path: `${out}/${name}.jpg`, quality: 88 });
  await page.screenshot({ path: `${out}/${name}-hotbar.png`, clip: { x: 420, y: 590, width: 440, height: 130 } }); };
await shot('01-start');
await page.keyboard.press('Digit1'); await shot('02-key1-camera-away');
await page.keyboard.press('Digit1'); await page.keyboard.press('Digit2'); await shot('03-key2-flashlight-away');
await page.keyboard.press('Digit3'); await shot('04-key3-bait-out');
await page.keyboard.press('Digit3'); await page.keyboard.press('Digit2'); await shot('05-back-to-start');
writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
await browser.close(); await server.close();
