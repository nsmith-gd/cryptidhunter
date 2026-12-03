// #225 check, headless, on the real save: a cold launch, New career, the premise, 5 minutes in the tunnels,
// Quit to title, Continue, Quit again, reload, Continue: the same trip, no new fee, no premise, the cash on the
// title's Continue label. Then a save damaged beyond repair (Continue greyed, back to the title with a line)
// and a repairable one (the kept copy resumes, with the restore notice in the briefing).
// Run: node tools/check-t225.mjs [outDir]   (default .ballast/media/t225)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t225';
mkdirSync(out, { recursive: true });
const results = [];
const ok = (name, pass, detail = '') => { results.push(pass); console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? `  ${detail}` : ''}`); };

const PORT = 4727, base = `http://localhost:${PORT}`;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => { if (!/^Continue: no saved career/.test(e.message)) errors.push(e.message); });
const snap = (name) => page.screenshot({ path: `${out}/${name}.png` });
const tunnelReady = () => page.waitForFunction(() => window.__l01?.career, null, { timeout: 120000 });
const tunnelState = () => page.evaluate(() => {
  const L = window.__l01;
  return { stage: L.overlayStage, id: L.entry.attemptId, resumed: !!L.entry.resumed, charged: L.entry.charged ?? 0, cash: L.career.ledger.cash,
    attempts: L.career.s.attempts, restored: L.restored, trips: L.career.ledger.tx.length, notice: document.getElementById('l01-save-notice')?.textContent ?? null };
});
const continueLabel = async () => ({ text: (await page.textContent('#continue-career')).trim(), disabled: await page.$eval('#continue-career', (e) => e.classList.contains('disabled')) });
const cents = (text) => Math.round(Number(/\$([\d,.]+)/.exec(text)?.[1].replace(/,/g, '')) * 100);
/** Pause (the game hides the link while you play) and take "Quit to title". */
const quitToTitle = async () => {
  await page.evaluate(() => { const L = window.__l01; Object.defineProperty(L.input, 'locked', { get: () => false, set() {}, configurable: true }); document.dispatchEvent(new Event('pointerlockchange')); });
  await page.click('#back-to-menu'); await page.waitForSelector('#main-menu');
};

// 1. Cold launch, no save: Continue greyed; New career goes straight to the tunnels (no modal), through the premise.
await page.goto(`${base}/`); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#main-menu');
ok('cold launch: Continue greyed out', (await continueLabel()).disabled);
await page.click('#new-career');
await page.waitForURL(/tunnel\.html$/, { timeout: 5000 }).catch(() => {});
ok('New career with no save goes straight to tunnel.html (no modal)', page.url().endsWith('/tunnel.html'), page.url());
await tunnelReady();
let s = await tunnelState();
ok('the first trip opens on the premise cards and charges $25 once ($225)', s.stage === 'setup' && s.charged === 2500 && s.cash === 22500, JSON.stringify(s));
await snap('t225-01-new-career-premise');
for (let i = 0; i < 6 && (await tunnelState()).stage === 'setup'; i++) await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
ok('the premise hands over to the briefing', (await tunnelState()).stage === 'brief');

// 2. Into the tunnels for a 5-minute session (sim time), walking a little first.
await page.evaluate(() => { const L = window.__l01; Object.defineProperty(L.input, 'locked', { get: () => true, set() {}, configurable: true }); document.dispatchEvent(new Event('pointerlockchange')); });
await page.keyboard.down('KeyW'); await page.waitForTimeout(2500); await page.keyboard.up('KeyW');
const session = await page.evaluate(() => { const L = window.__l01; L.renderer.setAnimationLoop(null); const t0 = L.simTime; for (let i = 0; i < 60 * 300; i++) L.sim.step(); return { from: +t0.toFixed(1), to: +L.simTime.toFixed(1), ended: L.ended, health: L.health }; });
s = await tunnelState();
ok('5 minutes in the tunnels: still alive, the same trip, nothing charged again', session.to - session.from >= 299 && !session.ended && s.cash === 22500 && s.attempts === 1, JSON.stringify(session));

// 3. Quit to title, Continue, Quit again, reload, Continue.
await quitToTitle();
let label = await continueLabel();
ok('Quit to title: Continue shows $225, mid-trip', !label.disabled && cents(label.text) === 22500 && /mid-trip/.test(label.text), label.text);
await snap('t225-02-title-after-quit');
const firstId = s.id;
for (const round of ['Continue', 'Continue after quit + reload']) {
  await page.click('#continue-career'); await page.waitForURL(/tunnel\.html\?continue/); await tunnelReady();
  s = await tunnelState();
  ok(`${round}: same attempt, no fee, no premise, cash = the title's label`, s.id === firstId && s.resumed && s.charged === 0 && s.stage === 'brief' && s.cash === cents(label.text) && s.attempts === 1, JSON.stringify(s));
  ok(`${round}: pack and camera restored from the quit`, s.restored === true);
  await snap(`t225-0${round === 'Continue' ? 3 : 5}-continue-briefing`);
  // Reload the tunnel page itself: still the same trip.
  await page.reload(); await tunnelReady();
  const r = await tunnelState();
  ok(`${round}: a reload in the tunnels keeps the same trip`, r.id === firstId && r.charged === 0 && r.stage === 'brief' && r.cash === s.cash, JSON.stringify(r));
  await quitToTitle();
  if (round === 'Continue') { await page.reload(); await page.waitForSelector('#main-menu'); }
  label = await continueLabel();
  ok(`${round}: back on the title, Continue still $225`, cents(label.text) === 22500, label.text);
  if (round === 'Continue') await snap('t225-04-title-after-reload');
}

// 4. A repairable save: the current file damaged, the kept copy good. Continue resumes it with the notice.
await page.waitForSelector('#main-menu');   // (we're on the title: a tunnel page writes its checkpoint as it closes)
await page.evaluate(() => localStorage.setItem('cryptidhunter.save.json', '{"version": 2, "camp": {'));
await page.goto(`${base}/tunnel.html?continue`); await tunnelReady();
s = await tunnelState();
ok('damaged save with a good kept copy: Continue resumes the same trip and says so', s.id === firstId && s.charged === 0 && /previous copy was restored/.test(s.notice ?? ''), JSON.stringify(s));
await snap('t225-06-continue-restored-from-kept-copy');
await quitToTitle();

// 5. Damaged beyond repair: both copies broken. Continue goes back to the title, greyed, with a line.
await page.evaluate(() => { localStorage.setItem('cryptidhunter.save.json', '{{{'); localStorage.setItem('cryptidhunter.save.json.bak', 'also broken'); });
await page.goto(`${base}/tunnel.html?continue`);
await page.waitForSelector('#main-menu', { timeout: 30000 }).catch(() => {});
label = await continueLabel().catch(() => ({ disabled: false, text: 'no title' }));
const notice = await page.textContent('#save-notice').catch(() => null);
ok('save damaged beyond repair: back on the title, Continue greyed, a line says why', label.disabled && /no saved career to continue/.test(notice ?? ''), `${page.url()} | ${notice}`);
await snap('t225-07-continue-with-broken-save');
ok('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
server.kill();
const failed = results.filter((p) => !p).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
