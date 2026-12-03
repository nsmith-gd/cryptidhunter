// Main menu and gym entry flow (#111). Run: npm run check:t111 [outDir]
// A first-time player at the site root: the menu shows one obvious PLAY button and a separate,
// labelled list of test areas (gyms), with nothing from the outdoor game behind it. Real clicks:
// PLAY reaches Level 1; Esc shows "◀ Main menu" and it comes back; each gym opens and its
// "◀ Main menu" link comes back.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t111';
mkdirSync(out, { recursive: true });
const PORT = 4411;
const BASE = `http://localhost:${PORT}/`, DEV = `${BASE}developer.html`;   // #221: quick test and gyms on the Developer page
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = [];
page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 400)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const atMenu = () => page.evaluate(() => {
  const m = document.getElementById('main-menu');
  const vis = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight; };
  return { menu: !!m || !!document.getElementById('developer'), title: !!m, path: location.pathname + location.search, play: vis(document.getElementById('play-level1')), playText: document.getElementById('play-level1')?.innerText.replace(/\s+/g, ' ') ?? '',
    gyms: [...document.querySelectorAll('#developer a.entry[id^="gym-"]')].map((a) => ({ id: a.id, text: a.innerText.split('\n')[0].trim(), visible: vis(a) })),
    clickable: document.querySelectorAll('a,button').length, outdoorGame: !!window.__game, hud: !!document.getElementById('hud') };
});
const backToMenu = async () => {
  await page.waitForSelector('#back-to-menu', { state: 'visible', timeout: 30000 });
  await Promise.all([page.waitForNavigation(), page.click('#back-to-menu')]);
  await page.waitForSelector('#main-menu');
  await page.goto(DEV); await page.waitForSelector('#developer');
  return atMenu();
};

// 1) The menu.
await page.goto(BASE);
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await page.goto(DEV);
await page.waitForSelector('#developer');
const m0 = await atMenu();
await page.screenshot({ path: `${out}/01-main-menu.png` });
check('the Developer page (#221): the PLAY LEVEL 1 quick test, then 7 test areas (gyms) and a way back to the title; no outdoor game behind it',
  m0.play && /PLAY LEVEL 1/.test(m0.playText) && m0.gyms.length === 7 && m0.gyms[0].visible && m0.clickable === 9   /* ◀ Title + PLAY + 7 gyms */ && !m0.outdoorGame && !m0.hud, m0);

// 2) PLAY reaches Level 1, Esc shows the way back, and it works.
await Promise.all([page.waitForNavigation(), page.click('#play-level1')]);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
while (await page.evaluate(() => __l01.overlayStage === 'setup')) await page.click('#l01-overlay');
await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
await page.waitForFunction(() => __l01.input.locked, null, { timeout: 30000 });
const inGame = await page.evaluate(() => ({ locked: __l01.input.locked, link: getComputedStyle(document.getElementById('back-to-menu')).display }));
await page.evaluate(() => document.exitPointerLock());   // Esc
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/02-level1-paused-main-menu-link.png` });
check('PLAY LEVEL 1 starts the hunt (two clicks); the menu link stays out of the way while playing', inGame.locked && inGame.link === 'none', inGame);
const m1 = await backToMenu();
check('paused in Level 1 (Esc): "◀ Main menu" takes you back to the menu', m1.menu && m1.play, { path: m1.path });

// 3) Every gym opens and comes back.
const ready = { 'gym-level1': () => !!window.__l01, 'gym-creature': () => !!document.querySelector('canvas'), 'gym-outdoor': () => !!window.__game, 'gym-audio': () => !!window.__audio, 'gym-tunnel-creature': () => !!document.querySelector('canvas'), 'gym-save': () => !!document.getElementById('save-json'), 'gym-tunnel-look': () => !!window.__look };
for (const g of m0.gyms) {
  for (let round = 0; round < 2; round++) {
    await Promise.all([page.waitForNavigation(), page.click(`#${g.id}`)]);
    await page.waitForFunction(ready[g.id], null, { timeout: 240000 });
    await page.waitForTimeout(1500);
    if (round === 0) await page.screenshot({ path: `${out}/03-${g.id}.png` });
    const back = await backToMenu();
    check(`${g.text}: opens from the menu and "◀ Main menu" brings you back (round ${round + 1})`, back.menu && back.play, { path: back.path });
  }
}

check('no page errors along the way', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
