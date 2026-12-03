// One career save file (#191), in the build: New Career, pay for the trip, back to the menu: Continue
// shows the real cash, and storage holds one versioned save file (cash, ledger, the L01 record with the
// open attempt and retries, the kit) plus its kept last-good copy, and no old camp key. An old two-key
// career is migrated into the one file. A damaged file is restored from the copy with a one-time notice
// on the menu; both copies bad leaves Continue greyed and nothing crashes.
// Run: npm run build && node tools/check-t191.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t191';
mkdirSync(out, { recursive: true });
const PORT = 4491;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`);
const root = `http://localhost:${PORT}/`;
const KEY = 'cryptidhunter.save.json';
const menu = async () => {
  await page.waitForSelector('#continue-career', { timeout: 60000 });
  return page.evaluate(() => ({ cont: document.querySelector('#continue-career').innerText.replace(/\s+/g, ' '), disabled: document.querySelector('#continue-career').classList.contains('disabled'),
    notice: document.querySelector('#save-notice')?.innerText ?? null }));
};
const storage = () => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith('cryptidhunter')).map((k) => [k, localStorage.getItem(k)])));

// 1. New Career, pay for the trip, walk a little, back to the menu.
await page.goto(root); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.goto(root);
await Promise.all([page.waitForURL(/tunnel\.html/), page.click('#new-career')]);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
await page.evaluate(() => { const L = __l01; while (L.overlayStage === 'setup') document.querySelector('#l01-overlay').click();
  L.renderer.setAnimationLoop(null); L.input.locked = true; for (let i = 0; i < 300; i++) L.sim.step(); L.input.locked = false; });
const cash = await page.evaluate(() => __l01.career.ledger.cash);
await page.goto(root);
const m1 = await menu();
const st1 = await storage();
const doc = JSON.parse(st1[KEY]);
writeFileSync(`${out}/save-file-after-new-career.json`, JSON.stringify(doc, null, 2));
await page.screenshot({ path: `${out}/01-menu-continue-real-cash.png` });
check('New Career, trip paid, back at the menu: Continue shows the real cash', !m1.disabled && m1.cont.includes(`$${cash / 100}`) && cash === 22500, { cash, m1 });
check('one versioned save file holds cash and ledger, the kit, the L01 record with the open attempt and its retries (no old camp key)',
  doc.version === 2 && Array.isArray(doc.ledger?.tx) && doc.camp?.kit?.length === 9 && typeof doc.camp?.l01?.open?.id === 'string' && Number.isInteger(doc.camp.l01.open.retries ?? 0) && !('cryptidhunter.camp.v1' in st1),
  { keys: Object.keys(st1), version: doc.version, open: doc.camp?.l01?.open, kit: doc.camp?.kit?.length });
check('the previous good copy is kept in the backup slot', !!st1[`${KEY}.bak`] && JSON.parse(st1[`${KEY}.bak`]).version >= 1, { backup: !!st1[`${KEY}.bak`] });

// 2. An old two-key career (the pre-#191 format) migrates into the one file.
await page.evaluate(({ d, KEY }) => {
  localStorage.clear();
  localStorage.setItem(KEY, JSON.stringify({ version: 1, money: Math.floor(d.money), ledger: d.ledger }));
  localStorage.setItem('cryptidhunter.camp.v1', JSON.stringify(d.camp));
}, { d: doc, KEY });
await page.goto(root);
const m2 = await menu();
const st2 = await storage();
const d2 = JSON.parse(st2[KEY]);
check('an old two-key career is migrated: Continue shows the same career, one file (version 2) and the old key gone',
  !m2.disabled && m2.cont.includes('$225') && d2.version === 2 && d2.camp?.l01?.open?.id === doc.camp.l01.open.id && !('cryptidhunter.camp.v1' in st2), { m2: m2.cont, keys: Object.keys(st2) });

// 3. A damaged current file: restored from the kept copy, the notice shows once.
await page.evaluate((KEY) => { localStorage.setItem(`${KEY}.bak`, localStorage.getItem(KEY)); localStorage.setItem(KEY, '{"version": 2, "ledger": {"tx": [');  }, KEY);
await page.goto(root);
const m3 = await menu();
await page.screenshot({ path: `${out}/02-menu-damaged-save-restored-notice.png` });
const st3 = await storage();
check('a damaged save is restored from the previous copy, Continue still works, and the menu says so once',
  !m3.disabled && m3.cont.includes('$225') && /previous copy was restored/.test(m3.notice ?? '') && JSON.parse(st3[KEY]).version === 2, { m3 });
await page.goto(root);
const m4 = await menu();
check('the notice shows only once', m4.notice === null && !m4.disabled, m4);
await page.evaluate((KEY) => localStorage.setItem(KEY, JSON.stringify({ money: 5 })), KEY);    // no version: damaged too
await page.goto(root);
const m5 = await menu();
check('a save with no version counts as damaged and is restored too', !m5.disabled && /restored/.test(m5.notice ?? ''), m5);

// 4. Both copies bad: Continue greyed, nothing crashes.
await page.evaluate((KEY) => { localStorage.setItem(KEY, 'garbage'); localStorage.setItem(`${KEY}.bak`, '{also garbage'); }, KEY);
await page.goto(root);
const m6 = await menu();
await page.screenshot({ path: `${out}/03-both-copies-bad-continue-greyed.png` });
check('both copies bad: Continue greyed out ("no career yet") and the page works', m6.disabled && /no career yet/.test(m6.cont) && await page.isVisible('#new-career'), m6);
check('no page errors', errors.length === 0, errors);
console.log(results.join('\n'));
await browser.close(); server.kill(); process.exit(0);
