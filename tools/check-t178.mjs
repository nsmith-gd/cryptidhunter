// Continue (#178), in the build: on a fresh save the menu's Continue is greyed out ('no career yet');
// once a career exists it resumes the saved career in the L01 tunnels with the same cash and L01 state,
// no premise cards and no second $25 for a resumed attempt (also after a reload, after a blackout, and
// with the collapse gone once Level 1 is cleared). A missing or corrupt save leaves Continue disabled
// and nothing throws. The career is started with the menu's NEW CAREER (#176). Run: npm run build && node tools/check-t178.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t178';
mkdirSync(out, { recursive: true });
const PORT = 4478;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`);
const root = `http://localhost:${PORT}/`;
const menu = async () => {
  await page.waitForSelector('#continue-career', { timeout: 60000 });
  return page.evaluate(() => { const a = document.querySelector('#continue-career'); return { disabled: a.classList.contains('disabled'), href: a.getAttribute('href'), text: a.innerText.replace(/\s+/g, ' ') }; });
};
const tunnelState = () => page.evaluate(() => {
  const L = __l01;
  return { stage: L.overlayStage, cash: L.career.ledger.cash, resumed: L.entry.resumed, charged: L.entry.charged, attempt: L.entry.attemptId,
    attempts: L.career.s.attempts, cleared: L.career.cleared, collapses: L.career.entranceCollapses, brief: document.querySelector('#l01-overlay').innerText.slice(0, 60).replace(/\s+/g, ' ') };
});
const inTunnel = async () => { await page.waitForFunction(() => window.__l01, null, { timeout: 120000 }); await page.waitForTimeout(300); return tunnelState(); };

// 1. Fresh save: Continue greyed out.
await page.goto(root); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.goto(root);
const fresh = await menu();
await page.screenshot({ path: `${out}/01-fresh-save-continue-greyed-out.png` });
check('fresh save: Continue is greyed out and says "no career yet"', fresh.disabled && !fresh.href && /no career yet/.test(fresh.text), fresh);

// 2. NEW CAREER (#176): the real save, straight into the tunnels; walk a little.
await Promise.all([page.waitForURL(/tunnel\.html/), page.click('#new-career')]);
const started = await inTunnel();
await page.evaluate(() => { while (__l01.overlayStage === 'setup') document.querySelector('#l01-overlay').click();
  const L = __l01; L.renderer.setAnimationLoop(null); L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden');
  for (let i = 0; i < 60 * 5; i++) L.sim.step(); L.input.locked = false; });
const cash0 = (await tunnelState()).cash;
// Back to the main menu (the pause screen's ◀ Main menu link).
await page.evaluate(() => document.querySelector('#l01-overlay').classList.remove('hidden'));
await page.click('#back-to-menu');
const m1 = await menu();
await page.screenshot({ path: `${out}/02-menu-continue-with-the-saved-career.png` });
check('a career exists: Continue is active and shows its cash and where it is', !m1.disabled && m1.href === 'tunnel.html?continue' && m1.text.includes('$225') && /mid-trip/.test(m1.text), { started: started.stage, cash0, m1 });

// 3. Continue: same cash, no premise, no second charge.
await page.click('#continue-career');
const c1 = await inTunnel();
await page.screenshot({ path: `${out}/03-continue-straight-to-the-briefing.png` });
check('Continue: the saved career in the tunnels, same cash, no premise cards, no second $25', c1.stage === 'brief' && c1.cash === cash0 && c1.resumed && c1.charged === 0 && c1.attempts === 1, c1);
await page.reload();
const c2 = await inTunnel();
check('reloading the page and continuing gives the same result', c2.stage === 'brief' && c2.cash === cash0 && c2.attempt === c1.attempt && c2.charged === 0, c2);
await page.goto(root); const m2 = await menu();
await page.click('#continue-career'); const c3 = await inTunnel();
check('back to the menu and Continue again: still the same', !m2.disabled && c3.cash === cash0 && c3.charged === 0 && c3.stage === 'brief', { m2: m2.text, c3 });

// 4. Black out, then Continue: the attempt resumes free.
await page.evaluate(() => { const L = __l01; L.renderer.setAnimationLoop(null); L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden'); L.health = 0.01; L.nutrition.energy = 0; for (let i = 0; i < 120 && !L.ended; i++) L.sim.step(); });
await page.goto(root); const m3 = await menu();
await page.click('#continue-career'); const c4 = await inTunnel();
check('after a blackout Continue resumes the attempt for free (same cash, same attempt, second try)', /blacking out/.test(m3.text) && c4.cash === cash0 && c4.attempt === c1.attempt && c4.charged === 0 && /second try/.test(c4.brief), { m3: m3.text, c4 });

// 5. Clear Level 1 (an accepted photo), then Continue: the stair no longer collapses.
await page.evaluate(() => {
  const L = __l01; L.renderer.setAnimationLoop(null); L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden');
  for (let i = 0; i < 30; i++) L.sim.step();
  L.photo.records.push({ kind: 'creature', eventId: 'sighting:t178', time: L.simTime, quality: { Q: 68, diagnostic: true, reasons: ['clear and complete'] } });
  L.escape('the maintenance ladder');
});
// #195: leave the debrief by its Main menu link (an undismissed debrief would come back on Continue).
await Promise.all([page.waitForURL((u) => !/tunnel\.html/.test(u.href)), page.click('#l01-end a.l01-dismiss')]); const m4 = await menu();
await page.screenshot({ path: `${out}/04-menu-after-clearing-level-1.png` });
await page.click('#continue-career'); const c5 = await inTunnel();
check('after clearing Level 1, Continue shows it and the collapse is gone in the tunnels', /cleared/.test(m4.text) && c5.cleared && !c5.collapses && c5.stage === 'brief', { m4: m4.text, c5 });

// 6. Corrupt saves: Continue disabled, nothing throws.
for (const [name, set] of [['corrupt save file and backup (#191)', () => { localStorage.setItem('cryptidhunter.save.json', '{oops'); localStorage.setItem('cryptidhunter.save.json.bak', 'not json at all'); }], ['corrupt save file, no backup', () => { localStorage.setItem('cryptidhunter.save.json', 'not json at all'); localStorage.removeItem('cryptidhunter.save.json.bak'); }], ['missing save', () => localStorage.clear()]]) {
  await page.goto(root); await page.evaluate(set); await page.goto(root);
  const m = await menu();
  check(`${name}: Continue stays disabled`, m.disabled && !m.href, m);
}
await page.screenshot({ path: `${out}/05-corrupt-save-continue-disabled.png` });
check('no page errors', errors.length === 0, errors);
console.log(results.join('\n'));
await browser.close(); server.kill(); process.exit(0);
