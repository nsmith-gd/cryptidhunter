// Debrief survives a reload (#195), in the build with the real save. NEW CAREER, into the tunnels, climb
// out with an accepted creature photo: the debrief shows the payment and "cash now". Reload (F5) while it
// shows: the same debrief, same numbers, no new attempt, no trip fee, no second payment. The menu's
// Continue reads "Level 1 · debrief waiting" with exactly that cash; Continue shows it again. Main menu
// dismisses it. Also: a climb-out without the photo (free retry) comes back too, and "go back down"
// clears it. Run: npm run check:t195 [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t195';
mkdirSync(out, { recursive: true });
const PORT = 4495;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 680 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 400)); };
const root = `http://localhost:${PORT}/`;
const inTunnel = async () => { await page.waitForFunction(() => window.__l01, null, { timeout: 120000 }); await page.waitForTimeout(300); };
const ledger = () => page.evaluate(() => { const L = __l01; const tx = L.career.ledger.tx; return { cash: L.career.ledger.cash, txCount: tx.length, payments: tx.filter((t) => t.cents > 0 && t.kind !== 'opening').map((t) => t.id), fees: tx.filter((t) => t.cents < 0).length, attempts: L.career.s.attempts }; });
const screenState = () => page.evaluate(() => { const e = document.getElementById('l01-end'); return { shown: !e.classList.contains('hidden'), text: e.innerText.replace(/\s+/g, ' '), cashNow: document.getElementById('l01-cash-now')?.textContent ?? null, pending: !!__l01.career.s.pendingDebrief, overlay: !document.getElementById('l01-overlay').classList.contains('hidden') }; });
const play = () => page.evaluate(() => { const L = __l01; while (L.overlayStage === 'setup') document.querySelector('#l01-overlay').click();
  L.renderer.setAnimationLoop(null); L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden'); for (let i = 0; i < 30; i++) L.sim.step(); });
const menu = async () => { await page.waitForSelector('#continue-career'); return page.evaluate(() => { const a = document.querySelector('#continue-career'); return { disabled: a.classList.contains('disabled'), text: a.innerText.replace(/\s+/g, ' ') }; }); };

try {
  await page.goto(root); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.goto(root);
  await page.waitForSelector('#new-career');
  await Promise.all([page.waitForURL(/tunnel\.html/), page.click('#new-career')]);
  await inTunnel(); await play();
  // Climb out with an accepted creature photo (grade 3, head showing).
  await page.evaluate(() => { const L = __l01;
    L.photo.records.push({ kind: 'creature', eventId: 'sighting:t195', time: L.simTime, quality: { Q: 68, diagnostic: true, reasons: ['clear and complete'] } });
    L.escape('the maintenance ladder'); });
  const d1 = await screenState(), l1 = await ledger();
  await page.screenshot({ path: `${out}/01-debrief.png` });
  check('climbed out with the photo: the debrief shows, pending in the save', d1.shown && d1.pending && !!d1.cashNow && l1.payments.length >= 1, { cashNow: d1.cashNow, ...l1 });

  await page.reload(); await inTunnel();
  const d2 = await screenState(), l2 = await ledger();
  await page.screenshot({ path: `${out}/02-after-F5-the-same-debrief.png` });
  check('reload (F5): the same debrief comes back with the same lines and cash, no briefing', d2.shown && !d2.overlay && d2.text === d1.text && d2.cashNow === d1.cashNow, { cashNow: d2.cashNow, same: d2.text === d1.text });
  check('...and nothing new: no attempt, no trip fee, no second payment', l2.cash === l1.cash && l2.txCount === l1.txCount && l2.attempts === l1.attempts, { l1, l2 });

  await page.goto(root);
  const m1 = await menu();
  await page.screenshot({ path: `${out}/03-menu-debrief-waiting.png` });
  check('main menu: Continue reads "Level 1 · debrief waiting" with exactly that cash', !m1.disabled && /debrief waiting/.test(m1.text) && m1.text.includes(d1.cashNow.replace(/\.00$/, '')), { m1, cashNow: d1.cashNow });
  await Promise.all([page.waitForURL(/tunnel\.html/), page.click('#continue-career')]);
  await inTunnel();
  const d3 = await screenState(), l3 = await ledger();
  check('Continue: the same debrief again, still one payment', d3.shown && d3.text === d1.text && l3.txCount === l1.txCount, { cashNow: d3.cashNow, txCount: l3.txCount });
  // Dismiss with the debrief's Main menu link.
  await Promise.all([page.waitForURL((u) => !/tunnel\.html/.test(u.href)), page.click('#l01-end a.l01-dismiss')]);
  const m2 = await menu();
  check('Main menu dismisses it: Continue no longer says debrief waiting, same cash', !/debrief waiting/.test(m2.text) && m2.text.includes(d1.cashNow.replace(/\.00$/, '')), m2);
  await Promise.all([page.waitForURL(/tunnel\.html/), page.click('#continue-career')]);
  await inTunnel();
  const after = await screenState(), lA = await ledger();
  check('Continue after dismissing: a new trip briefing (Level 1 cleared, new $25 trip), not the debrief', !after.shown && after.overlay && lA.attempts === l1.attempts + 1, { lA, shown: after.shown });

  // The free-retry path: a new career, climb out WITHOUT the photo, reload, then "go back down".
  await page.goto(root); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.goto(root);
  await Promise.all([page.waitForURL(/tunnel\.html/), page.click('#new-career')]);
  await inTunnel(); await play();
  await page.evaluate(() => __l01.escape('the maintenance ladder'));
  const f1 = await screenState(), lf1 = await ledger();
  await page.reload(); await inTunnel();
  const f2 = await screenState();
  check('no photo (free retry): the debrief also survives a reload', f2.shown && f2.text === f1.text, { cashNow: f2.cashNow });
  await page.click('#l01-try-again');
  await page.waitForFunction(() => window.__l01 && document.readyState === 'complete');
  await inTunnel();
  const f3 = await screenState(), lf3 = await ledger();
  check('"go back down" clears it: the free retry of the same attempt, no fee', !f3.shown && !f3.pending && lf3.cash === lf1.cash && lf3.attempts === lf1.attempts, { lf1, lf3 });
} catch (e) { check('no exception', false, String(e)); }
check('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close(); server.kill();
const fails = results.filter((r) => r.startsWith('FAIL')).length;
console.log(`\n${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
