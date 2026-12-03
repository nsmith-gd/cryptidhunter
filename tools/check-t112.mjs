// Entering and leaving the gyms repeatedly never crashes (#112). Run: npm run check:t112 [outDir]
// Real browser pointer lock (no shim). From the main menu, each gym is entered and left 4 times with
// real clicks: start it, play a moment (it must keep drawing frames, no hitch longer than a few
// seconds), pause (Esc), and click "◀ Main menu". Also: clicking to start straight after Esc (when the
// browser refuses the mouse for a moment) says so and works on the next click instead of looking
// frozen, and any script error or lost graphics context shows a visible message, never a silent freeze.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t112';
mkdirSync(out, { recursive: true });
const PORT = 4412;
const BASE = `http://localhost:${PORT}/`, DEV = `${BASE}developer.html`;
const ROUNDS = Number(process.env.ROUNDS ?? 4);
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = [];
page.on('pageerror', (e) => errors.push(`${new URL(page.url()).pathname}${new URL(page.url()).search}: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(`console: ${m.text().slice(0, 200)}`); });
page.on('crash', () => errors.push(`PAGE CRASHED at ${page.url()}`));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 400)); };
// Count drawn frames and the longest gap between them (a freeze shows as a huge gap).
await page.addInitScript(() => {
  let n = 0, last = 0, gap = 0; const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => { n++; if (last) gap = Math.max(gap, t - last); last = t; cb(t); });
  window.__frames = () => ({ n, gap }); window.__resetGap = () => { gap = 0; last = 0; };
});

// How each area starts and how to tell it's running.
const AREAS = {
  'gym-level1': { ready: () => !!window.__l01, start: async () => {
    while (await page.evaluate(() => __l01.overlayStage === 'setup')) await page.click('#l01-overlay');   // the premise cards (#177)
    await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay'); } },
  'gym-creature': { ready: () => !!document.querySelector('canvas'), start: async () => { await page.mouse.click(640, 300); } },
  'gym-audio': null,   // a plain page with buttons, no 3D scene or mouse lock: covered by check:t183
  'gym-outdoor': { ready: () => !!window.__game, start: async () => {
    await page.evaluate(() => { const b = [...document.querySelectorAll('#overlay button')].find((x) => /COMMIT/.test(x.textContent)); b?.click(); });
    await page.mouse.click(640, 690); } },
};
const locked = () => page.evaluate(() => !!document.pointerLockElement);

await page.goto(BASE);
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await page.goto(DEV);   // #221: the gyms moved off the title to the Developer page
await page.waitForSelector('#developer');
const gyms = await page.evaluate(() => [...document.querySelectorAll('#developer a.entry[id^="gym-"]')].map((a) => ({ id: a.id, name: a.innerText.split('\n')[0].trim() })));

for (const g of gyms) {
  const A = AREAS[g.id];
  if (!A) continue;                       // pages that aren't 3D play areas (the save gym, #192) have their own checks
  const log = [];
  let ok = true;
  for (let round = 0; round < ROUNDS; round++) {
    const e0 = errors.length;
    await Promise.all([page.waitForNavigation(), page.click(`#${g.id}`)]);
    await page.waitForFunction(A.ready, null, { timeout: 240000 });
    await page.waitForTimeout(1200);
    await A.start();
    await page.waitForTimeout(600);
    const lk = await locked();
    await page.evaluate(() => window.__resetGap());
    const f0 = await page.evaluate(() => window.__frames().n);
    await page.keyboard.down('KeyW'); await page.waitForTimeout(2500); await page.keyboard.up('KeyW');
    const f = await page.evaluate(() => window.__frames());
    if (round === 0) await page.screenshot({ path: `${out}/01-${g.id}-playing.png` });
    await page.evaluate(() => document.exitPointerLock());   // Esc
    await page.waitForTimeout(300);
    await page.waitForSelector('#back-to-menu', { state: 'visible', timeout: 20000 });
    await Promise.all([page.waitForNavigation(), page.click('#back-to-menu')]);
    await page.waitForSelector('#main-menu');
    await page.goto(DEV); await page.waitForSelector('#developer');
    const r = { round: round + 1, locked: lk, frames: f.n - f0, worstGapMs: Math.round(f.gap), newErrors: errors.length - e0 };
    log.push(r);
    if (!lk || r.frames < 10 || r.worstGapMs > 4000 || r.newErrors) ok = false;
  }
  check(`${g.name}: entered and left ${ROUNDS} times from the menu, takes the mouse, keeps drawing (no freeze), comes back, no errors`, ok, log);
}

// The click that comes too soon after Esc: the browser refuses the mouse for a moment. Simulate the
// refusal and check the game says so, then takes the mouse on the next click.
await Promise.all([page.waitForNavigation(), page.click('#gym-level1')]);
await page.waitForFunction(() => window.__l01);
if (await page.evaluate(() => __l01.overlayStage === 'setup')) await page.click('#l01-overlay');
await page.evaluate(() => {
  const real = Element.prototype.requestPointerLock; let refuse = 1;
  Element.prototype.requestPointerLock = function (...a) {
    if (refuse-- > 0) { setTimeout(() => document.dispatchEvent(new Event('pointerlockerror'))); return Promise.reject(new DOMException('The user has exited the lock before this request was completed.', 'SecurityError')); }
    return real.apply(this, a);
  };
});
const e1 = errors.length;
await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
await page.waitForTimeout(500);
const refused = await page.evaluate(() => ({ locked: !!document.pointerLockElement, msg: document.getElementById('lock-refused')?.innerText ?? '', overlay: getComputedStyle(document.getElementById('l01-overlay')).display }));
await page.screenshot({ path: `${out}/02-click-too-soon-after-esc.png` });
await page.waitForTimeout(400);
await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
await page.waitForTimeout(500);
const second = await locked();
check('clicking to start too soon after Esc: no silent freeze; the screen says "click again" and the next click starts the game (no uncaught error)',
  !refused.locked && /click again/i.test(refused.msg) && refused.overlay !== 'none' && second && errors.length === e1, { refused, second, errs: errors.slice(e1) });

// Any script error now shows on screen (instead of a frozen picture).
await page.evaluate(() => { setTimeout(() => { throw new Error('t112 test error'); }); });
await page.waitForTimeout(400);
// In the tunnel a script error now shows the full crash panel (#192: "Something went wrong.", the error line,
// Back to menu) in place of the small banner; other pages keep the banner (Reload, Main menu).
const banner = await page.evaluate(() => document.getElementById('crash-panel')?.innerText ?? document.getElementById('crash-banner')?.innerText ?? '');
await page.screenshot({ path: `${out}/03-error-banner.png` });
check('a script error shows a visible message with a way back to the menu (never a silent freeze)', /went wrong/i.test(banner) && /t112 test error/.test(banner) && /(Main|Back to) menu/i.test(banner), { banner });
errors.splice(errors.findIndex((e) => /t112 test error/.test(e)), 1);

// Lost graphics context (the GPU driver reset): a message, not a black frozen screen.
const ctx = await page.evaluate(async () => {
  const ext = __l01.renderer.getContext().getExtension('WEBGL_lose_context');
  if (!ext) return { ext: false };
  ext.loseContext(); await new Promise((r) => setTimeout(r, 300));
  return { ext: true, banner: document.getElementById('crash-banner')?.innerText ?? '' };
});
check('if the graphics context is lost, the screen says so and offers Reload', !ctx.ext || (/graphics/i.test(ctx.banner) && /Reload/.test(ctx.banner)), ctx);

check('no page errors or crashes in any of it', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
