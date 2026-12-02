// New Career (#176). Run: npm run check:t176 [outDir]
// On a fresh save (real localStorage, real clicks): NEW CAREER -> the premise cards -> the Level 1
// tunnels on the real save (no ?play / ?gym): $25 charged once ($250 -> $225), the stair collapse is
// armed, the field notes list the nine-item kit. Back at the menu, CONTINUE shows the career; NEW
// CAREER asks first (Cancel keeps it), Start puts the cash back to $250 and goes again.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t176';
mkdirSync(out, { recursive: true });
const PORT = 4476;
const BASE = `http://localhost:${PORT}/`;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 420)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const menuState = () => page.evaluate(() => ({ cash: window.__menu?.cash, cont: document.getElementById('continue-career')?.innerText.replace(/\s+/g, ' ') ?? null }));

// Through the premise cards into the tunnels; returns what Level 1 shows.
async function cardsToTunnel(shots) {
  const cards = [];
  // Since #177/#178 New Career goes straight to the tunnels, where the premise cards play (no menu cards).
  await page.waitForURL(/tunnel\.html/, { timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 5; i++) {
    const c = await page.evaluate(() => { const m = document.getElementById('ch-modal'); return m ? { card: m.dataset.card, text: m.innerText.replace(/\s+/g, ' '), button: document.getElementById('premise-next')?.innerText } : null; });
    if (!c || c.card == null) break;
    cards.push(c);
    if (shots) await page.screenshot({ path: `${out}/0${2 + i}-premise-card-${i + 1}.png` });
    if (/Go down/.test(c.button)) { await Promise.all([page.waitForNavigation(), page.click('#premise-next')]); break; }
    await page.click('#premise-next');
  }
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  const setup = await page.evaluate(() => __l01.overlayStage);
  if (shots) await page.screenshot({ path: `${out}/02-premise-card-1-in-the-tunnels.png` });
  while (await page.evaluate(() => __l01.overlayStage === 'setup')) await page.click('#l01-overlay');   // the newsletter (#164, #177)
  const t = await page.evaluate(() => ({ url: location.pathname + location.search, brief: document.getElementById('l01-overlay').innerText.replace(/\s+/g, ' '),
    cash: __l01.career.ledger.cash, entry: __l01.entry, collapses: __l01.career.entranceCollapses, trips: __l01.career.ledger.tx.filter((x) => x.kind === 'trip').length,
    saved: JSON.parse(localStorage.getItem('cryptidhunter.camp.v1') ?? '{}').kit ?? null }));
  return { cards, setup, ...t };
}

// 1) Fresh save: NEW CAREER, no question asked.
await page.goto(BASE);
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await page.goto(BASE);
await page.waitForSelector('#main-menu');
const m0 = await menuState();
await page.screenshot({ path: `${out}/01-menu-fresh-save.png` });
check('fresh save: the menu offers NEW CAREER (Continue greyed out: no career yet)', /no career yet/.test(m0.cont ?? '') && await page.isVisible('#new-career'), m0);
await page.click('#new-career');
const t1 = await cardsToTunnel(true);
check('NEW CAREER on a fresh save asks no question and goes straight into the tunnels on the real save (no ?play/?gym), opening on the premise cards',
  t1.cards.length === 0 && t1.url === '/tunnel.html' && t1.setup === 'setup', { cards: t1.cards.map((c) => c.text.slice(0, 60)), url: t1.url, setup: t1.setup });
check('the $25 entry is charged once: $250 -> $225, shown on the briefing (the pause screen) as "(paid) · cash $225"; the first-attempt stair collapse is armed',
  t1.cash === 22500 && t1.entry.charged === 2500 && t1.trips === 1 && /Trip cost \$25 \(paid\) · cash \$225/.test(t1.brief) && t1.collapses, { cash: t1.cash / 100, entry: t1.entry, brief: t1.brief.match(/Trip cost[^·]*·[^A-Z]*/)?.[0] });
await page.screenshot({ path: `${out}/04-tunnel-briefing-cash-225.png` });
// Start, open the field notes (Tab): the nine-item kit.
await page.click('#l01-overlay');
await page.waitForFunction(() => __l01.input.locked);
await page.keyboard.press('Tab');
await page.waitForTimeout(300);
const notes = await page.evaluate(() => document.getElementById('l01-notes').innerText.replace(/\s+/g, ' '));
await page.screenshot({ path: `${out}/05-field-notes-kit-and-cash.png` });
const kit = (notes.match(/Kit: ([^\n]*?)(The stair|$)/)?.[1] ?? '').split(',').map((x) => x.trim()).filter(Boolean);
check('the field notes (Tab) list the nine kit items you own and the cash ($225)', kit.length === 9 && /Cash: \$225/.test(notes) && t1.saved?.length === 9, { kit, saved: t1.saved });

// 2) Back to the menu: CONTINUE shows the career; NEW CAREER asks first.
await page.keyboard.press('Tab');
await page.evaluate(() => document.exitPointerLock());
await page.waitForSelector('#back-to-menu', { state: 'visible' });
await Promise.all([page.waitForNavigation(), page.click('#back-to-menu')]);
await page.waitForSelector('#main-menu');
const m1 = await menuState();
check('back at the menu: CONTINUE CAREER shows the career ($225, in the tunnels)', /CONTINUE CAREER/.test(m1.cont ?? '') && /\$225/.test(m1.cont) && m1.cash === 22500, m1);
await page.click('#new-career');
const ask = await page.evaluate(() => document.getElementById('ch-modal')?.innerText.replace(/\s+/g, ' ') ?? '');
await page.screenshot({ path: `${out}/06-new-career-confirm.png` });
check('NEW CAREER with a career on the save asks "Start a new career? Your current career will be lost" with Cancel / Start',
  /Start a new career\? Your current career will be lost/.test(ask) && /Cancel/.test(ask) && /Start/.test(ask), { ask });
await page.click('#nc-cancel');
const m2 = await menuState();
check('Cancel keeps the career exactly as it was ($225)', m2.cash === 22500 && !(await page.$('#ch-modal')) && /\$225/.test(m2.cont ?? ''), m2);
await page.click('#new-career');
await page.click('#nc-start');
const t2 = await cardsToTunnel(false);
const reset = await page.evaluate(() => ({ attempts: __l01.career.s.attempts, history: __l01.career.s.history.length, attemptId: __l01.entry.attemptId }));
check('Start: the save is a new career ($250 before the trip, Level 1 restarted from its first attempt)', reset.attempts === 1 && reset.history === 0, reset);
check('...and the new career goes down the tunnels: $25 charged once again ($225), a new first attempt with the stair collapse',
  t2.cash === 22500 && t2.trips === 1 && t2.entry.charged === 2500 && t2.collapses && t2.setup === 'setup', { cash: t2.cash / 100, entry: t2.entry });

check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
