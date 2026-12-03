// #222: headless. New career → the tunnels → walk in → "Quit to title" from the pause screen → the
// title's Continue shows the same cash and place. Then Quit → the quit screen → Back to title.
// node tools/check-quit.mjs <outDir>   (after vite build)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] ?? '.';
const srv = spawn('npx', ['vite', 'preview', '--port', '4222', '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
let fail = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) fail++; };
try {
  await pg.goto('http://localhost:4222/'); await pg.click('#new-career');
  await pg.waitForURL(/tunnel\.html/); await pg.waitForFunction(() => window.__l01?.career, null, { timeout: 60000 });
  await pg.evaluate(async () => { const L = window.__l01; Object.defineProperty(L.input, 'locked', { get: () => true, set() {}, configurable: true }); });
  await pg.keyboard.down('KeyW'); await pg.waitForTimeout(3000); await pg.keyboard.up('KeyW');
  const inGame = await pg.evaluate(() => { const L = window.__l01; return { cash: L.career.ledger?.cash ?? null, t: L.simTime, pos: [L.player.position.x, L.player.position.z].map((v) => +v.toFixed(1)) }; });
  // "Esc": the pause screen shows the link (the game hides it while you play)
  await pg.evaluate(() => { const L = window.__l01; Object.defineProperty(L.input, 'locked', { get: () => false, set() {}, configurable: true }); document.dispatchEvent(new Event('pointerlockchange')); });
  const label = await pg.textContent('#back-to-menu'); ok(/Quit to title/.test(label), `pause link reads "${label.trim()}"`);
  await pg.screenshot({ path: `${out}/01-pause-quit-to-title.png` });
  await pg.click('#back-to-menu'); await pg.waitForSelector('#main-menu');
  const cont = (await pg.textContent('#continue-career')).trim();
  console.log('in game', inGame, '| continue:', cont);
  const trace = await pg.evaluate(() => { try { return localStorage.length; } catch { return -1; } });
  ok(/\$\d/.test(cont) && /mid-trip/.test(cont), 'Continue shows cash and the place (mid-trip in the tunnels)');
  await pg.screenshot({ path: `${out}/02-title-continue-after-quit.png` });
  await pg.click('#quit-game'); await pg.waitForSelector('#quit-screen', { timeout: 3000 });
  const q = (await pg.textContent('#quit-screen')).trim(); ok(/Your career is saved/.test(q) && /close this tab/.test(q), `quit screen: ${q.replace(/\s+/g, ' ')}`);
  await pg.screenshot({ path: `${out}/03-quit-screen.png` });
  await pg.click('#quit-back'); ok(!(await pg.$('#quit-screen')) && !!(await pg.$('#main-menu')), 'Back to title closes it'); void trace;
} finally { console.log('page errors', errs.slice(0, 5)); await b.close(); srv.kill(); }
process.exit(fail ? 1 : 0);
