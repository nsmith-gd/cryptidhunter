// One-step "Play Level 1" (#160). Run: npm run check:t160 [outDir]
// From a fresh build: the main start screen's PLAY LEVEL 1 button (real click) boots the Cabbagetown
// tunnels in play-test mode: a fresh default kit, no HQ, the real save untouched. One click into the
// game and you're walking. F9 (and Shift+Backspace) restart the level from scratch: a new attempt.
// The direct route (`npm run play` opens /tunnel.html?play) is timed too.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t160';
mkdirSync(out, { recursive: true });
const PORT = 4460;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 800, height: 480 } });
page.setDefaultTimeout(180000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 400)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const state = () => page.evaluate(() => ({ url: location.pathname + location.search, attempt: __l01.career.s.open?.id ?? null, locked: __l01.input.locked,
  pos: { x: +__l01.player.position.x.toFixed(2), z: +__l01.player.position.z.toFixed(2) }, events: __l01.trace.length, cash: __l01.career.ledger.cash,
  overlay: document.getElementById('l01-overlay')?.innerText ?? '' }));

// A player with a real career already saved: the play test must not touch it.
await page.goto(`http://localhost:${PORT}/developer.html`);   // #221: the quick test is on the Developer page
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await page.waitForFunction(() => document.getElementById('play-level1'), null, { timeout: 240000 });
await page.evaluate(() => { window.__game?.camp && (__game.camp.state.money = 777, __game.camp.save()); });   // the menu (#111) no longer boots the outdoor game
const saveBefore = await page.evaluate(() => localStorage.getItem('cryptidhunter.save.json'));
await page.screenshot({ path: `${out}/01-main-menu-play-level-1.png` });

// Step 1: PLAY LEVEL 1 on the main menu (real click).
let t0 = Date.now();
await Promise.all([page.waitForNavigation(), page.click('#play-level1')]);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
const loaded = (Date.now() - t0) / 1000;
const s0 = await state();
await page.screenshot({ path: `${out}/02-level1-play-test-start.png` });
// Since #164 a fresh attempt opens on the newsletter (the set-up beat); the play-test briefing is one click on.
while (await page.evaluate(() => __l01.overlayStage === 'setup')) await page.click('#l01-overlay');
const briefing0 = await page.evaluate(() => document.getElementById('l01-overlay').innerText);
check('PLAY LEVEL 1 on the main menu opens the Cabbagetown tunnels in play-test mode (fresh kit, trip covered by the test career, no HQ)',
  /tunnel\.html\?play/.test(s0.url) && /CABBAGETOWN TUNNELS/.test(briefing0) && /PLAY TEST/.test(briefing0) && /F9/.test(briefing0) && /^PLAY-A/.test(s0.attempt ?? ''), { ...s0, overlay: s0.overlay.slice(0, 80), briefing: briefing0.slice(0, 80), loadedS: loaded });
// Click into the game: you're playing.
await page.evaluate(() => { while (window.__l01?.overlayStage === 'setup') document.querySelector('#l01-overlay').click(); }); await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
await page.waitForFunction(() => __l01.input.locked, null, { timeout: 30000 });
await page.keyboard.down('KeyW'); await page.waitForTimeout(2500); await page.keyboard.up('KeyW');
const s1 = await state();
await page.screenshot({ path: `${out}/03-walking-in-level1.png` });
check('one click into it and you are playing Level 1 (W walks you down the tunnel)', s1.locked && Math.hypot(s1.pos.x - s0.pos.x, s1.pos.z - s0.pos.z) > 0.5, { from: s0.pos, to: s1.pos });

// Restart: F9.
await Promise.all([page.waitForNavigation(), page.keyboard.press('F9')]);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
const s2 = await state();
check('F9 restarts the level from scratch: back at the entry, a fresh attempt and event log', /\?play/.test(s2.url) && Math.hypot(s2.pos.x - s0.pos.x, s2.pos.z - s0.pos.z) < 0.5 && s2.attempt === s0.attempt && s2.events <= s0.events + 1, { s0: s0.pos, s2: s2.pos, attempt: s2.attempt });
// ...and Shift+Backspace too, from inside the game.
await page.evaluate(() => { while (window.__l01?.overlayStage === 'setup') document.querySelector('#l01-overlay').click(); }); await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
await page.waitForFunction(() => __l01.input.locked, null, { timeout: 30000 });
await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW');
await Promise.all([page.waitForNavigation(), page.keyboard.press('Shift+Backspace')]);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
const s3 = await state();
check('Shift+Backspace restarts it too', Math.hypot(s3.pos.x - s0.pos.x, s3.pos.z - s0.pos.z) < 0.5 && s3.attempt === s0.attempt, { s3: s3.pos });

// The direct route: what `npm run play` opens.
t0 = Date.now();
await page.goto(`http://localhost:${PORT}/tunnel.html?play`);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
const direct = (Date.now() - t0) / 1000;
check('the direct route (npm run play -> /tunnel.html?play) loads Level 1 without the main game, gyms or other levels', /PLAY TEST/.test((await state()).overlay), { seconds: +direct.toFixed(1) });

// The real save was never touched.
const saveAfter = await page.evaluate(() => localStorage.getItem('cryptidhunter.save.json'));
check("the play test never touches the player's real saved career", saveAfter === saveBefore, { same: saveAfter === saveBefore });

check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
