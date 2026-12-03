// Crash panel (#192), in the build: New Career, back to the menu, then gyms/save.html "Crash in the tunnel"
// (tunnel.html?continue&crash=10): about 10 s after clicking into the tunnel the full-screen panel shows
// ("Something went wrong.", one grey line of the error, Back to menu) instead of a frozen screen; the loop
// stops, the mouse is released and the save file is byte-for-byte what it was. Back to menu: Continue is
// still lit with the same cash and takes you back in. Also: an uncaught error and an unhandled promise
// rejection in the tunnel show the same panel. Run: npm run build && node tools/check-t192.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t192';
mkdirSync(out, { recursive: true });
const PORT = 4492;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 680 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`);
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const root = `http://localhost:${PORT}/`;
const KEY = 'cryptidhunter.save.json';
const saveText = () => page.evaluate((K) => [localStorage.getItem(K), localStorage.getItem(`${K}.bak`)], KEY);
const startHunt = async () => {
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  while (await page.evaluate(() => __l01.overlayStage === 'setup')) await page.click('#l01-overlay');
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
  await page.waitForFunction(() => __l01.input.locked, null, { timeout: 10000 });
};

// A career: New Career, into the tunnels, a little play, back to the menu.
await page.goto(root); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.goto(root);
await Promise.all([page.waitForURL(/tunnel\.html/), page.click('#new-career')]);
await startHunt();
await page.waitForTimeout(2000);
await page.evaluate(() => document.exitPointerLock());
await Promise.all([page.waitForURL((u) => !/tunnel/.test(u.pathname)), page.click('#back-to-menu')]);
const m0 = await page.evaluate(() => document.querySelector('#continue-career').innerText.replace(/\s+/g, ' '));

// The save gym: one file, a version, the kept copy, and the crash button.
await page.goto(`${root}gyms/save.html`);
const gym = await page.evaluate(() => ({ version: document.getElementById('save-version')?.innerText, backup: document.getElementById('backup-version')?.innerText ?? null, cash: document.getElementById('save-cash')?.innerText, button: !!document.querySelector('#crash-in-tunnel:not(.off)') }));
await page.screenshot({ path: `${out}/01-save-gym.png` });
check('gyms/save.html shows the one save file with its version, the kept copy, the cash and the Crash in the tunnel button', gym.version === '2' && gym.backup && gym.cash === '$225' && gym.button, gym);

// Crash in the tunnel.
await Promise.all([page.waitForURL(/tunnel\.html\?continue&crash=10/), page.click('#crash-in-tunnel')]);
await startHunt();
const before = await saveText();
const t0 = Date.now();
await page.waitForSelector('#crash-panel', { timeout: 60000 });
const secs = (Date.now() - t0) / 1000;
await page.waitForTimeout(400);
const panel = await page.evaluate(() => ({ text: document.getElementById('crash-panel').innerText.replace(/\s+/g, ' '), line: document.getElementById('crash-line').innerText,
  lineColor: getComputedStyle(document.getElementById('crash-line')).color, back: document.getElementById('crash-back')?.getAttribute('href'), locked: !!document.pointerLockElement, crashed: __l01.crashed,
  covers: (() => { const r = document.getElementById('crash-panel').getBoundingClientRect(); return r.width >= innerWidth && r.height >= innerHeight; })() }));
const frame0 = await page.evaluate(() => __l01.sim.tick);
await page.waitForTimeout(1500);
const frame1 = await page.evaluate(() => __l01.sim.tick);
const after = await saveText();
await page.screenshot({ path: `${out}/02-crash-panel.png` });
check('about 10 s after clicking into the tunnel the crash panel shows (not a frozen or black screen)', panel.crashed && panel.covers && /Something went wrong\./.test(panel.text) && secs > 6 && secs < 40, { secs, text: panel.text.slice(0, 120) });
check('one line of the error in small grey text, and a big Back to menu button to the main menu', /Test crash/.test(panel.line) && /rgb\(1[0-9]{2}, 1[0-9]{2}, 1[0-9]{2}\)/.test(panel.lineColor) && panel.back === './', { line: panel.line, color: panel.lineColor, back: panel.back });
check('the loop stops and the mouse is released', frame0 === frame1 && !panel.locked, { frame0, frame1, locked: panel.locked });
check('the broken session never writes the save: the file and its kept copy are byte-for-byte unchanged', before[0] === after[0] && before[1] === after[1], { same: before[0] === after[0], sameBak: before[1] === after[1] });

// Back to menu: Continue still lit with the same cash, and it takes you back in.
await Promise.all([page.waitForURL((u) => !/tunnel/.test(u.pathname)), page.click('#crash-back')]);
await page.waitForSelector('#continue-career');
const m1 = await page.evaluate(() => ({ text: document.querySelector('#continue-career').innerText.replace(/\s+/g, ' '), disabled: document.querySelector('#continue-career').classList.contains('disabled') }));
await page.screenshot({ path: `${out}/03-back-at-the-menu-continue-lit.png` });
check('Back to menu: Continue is still lit with the same cash', !m1.disabled && m1.text === m0 && /\$225/.test(m1.text), { before: m0, after: m1.text });
await Promise.all([page.waitForURL(/tunnel\.html\?continue/), page.click('#continue-career')]);
await startHunt();
await page.waitForTimeout(3000);
const back = await page.evaluate(() => ({ crashed: __l01.crashed, cash: __l01.career.ledger.cash, resumed: __l01.entry.resumed, charged: __l01.entry.charged, panel: !!document.getElementById('crash-panel') }));
check('Continue takes you back in: the same trip, same cash, no new charge, no crash', !back.crashed && !back.panel && back.cash === 22500 && back.resumed && back.charged === 0, back);

// An uncaught error and an unhandled promise rejection in the tunnel show the same panel.
for (const [name, fn] of [['an uncaught error', () => setTimeout(() => { throw new Error('boom from a timer'); })], ['an unhandled promise rejection', () => { Promise.reject(new Error('a promise that nobody caught')); }]]) {
  await page.goto(`${root}tunnel.html?continue`); await startHunt();
  const s0 = await saveText();
  await page.evaluate(fn);
  await page.waitForSelector('#crash-panel', { timeout: 10000 }).catch(() => {});
  const r = await page.evaluate(() => ({ panel: !!document.getElementById('crash-panel'), line: document.getElementById('crash-line')?.innerText, banner: !!document.getElementById('crash-banner') && getComputedStyle(document.getElementById('crash-banner')).display !== 'none' }));
  const s1 = await saveText();
  check(`${name} in the tunnel shows the crash panel (not the small banner), and leaves the save alone`, r.panel && !r.banner && s0[0] === s1[0], { ...r, same: s0[0] === s1[0] });
}
const unexpected = errors.filter((e) => !/Test crash|boom from a timer|a promise that nobody caught/.test(e));
check('no other page errors', unexpected.length === 0, unexpected);
console.log(results.join('\n'));
await browser.close(); server.kill(); process.exit(0);
