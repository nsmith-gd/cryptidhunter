// #324 Packing table + gear bench stations. Run: npx vite build --base=./ && node tools/check-t324.mjs [outDir] [label]
// In gyms/apartment.html at Pixel rows 540: open each station's screen (computer, board, bench, pack, door), screenshot it,
// and check pack -> door charges the trip once. label names the shots (before/after).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t324', label = process.argv[3] || 'after';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4624);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(180000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
let failed = false;
const check = (name, ok, s = '') => { if (!ok) failed = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s).slice(0, 400)}`); };
await page.goto(`http://localhost:${PORT}/gyms/apartment.html?rows=540`);
await page.waitForFunction(() => window.__apt?.screens);
await page.waitForTimeout(1500);
await page.evaluate(() => document.fonts?.ready);
const shot = async (key, prep) => {
  const ok = await page.evaluate(([k]) => { const s = __apt.screens; s.close(); try { s.show(k); return true; } catch (e) { return String(e); } }, [key]);
  if (prep) await page.evaluate(prep);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/${label}-${key}.png` });
  return ok;
};
check('rows 540', await page.evaluate(() => __apt.state.rows) === 540);
await shot('computer', () => __apt.screens.openApp('shop'));
await shot('board');
await shot('bench');
await shot('pack');
const has324 = await page.evaluate(() => typeof __apt.screens.packScreen === 'function');
if (has324) {
  const r = await page.evaluate(() => {
    const s = __apt.screens, k = __apt.career, before = k.ledger.cash;
    s.close(); s.show('pack');
    const btn = document.querySelector('#st-pack'); btn.click();
    const closedAfterPack = !s.open, cashAfterPack = k.ledger.cash;
    s.show('door'); const cashAfterDoor = k.ledger.cash; const gone = document.querySelector('#st-gone')?.textContent ?? '';
    s.close(); s.show('door'); const cashAfterDoor2 = k.ledger.cash;
    document.querySelector('#prep-panel [data-act="commit"]')?.click(); const cashAfterButton = k.ledger.cash;
    s.close(); s.show('pack'); const disabled = document.querySelector('#st-pack').disabled, why = document.querySelector('#st-why').textContent;
    return { before, closedAfterPack, cashAfterPack, cashAfterDoor, cashAfterDoor2, cashAfterButton, gone, disabled, why, trip: k.state.packedTrip.tripCents };
  });
  check('pack closes the screen and charges nothing', r.closedAfterPack && r.cashAfterPack === r.before, r);
  check('the door commits the pack once', r.cashAfterDoor === r.before - r.trip && r.cashAfterDoor2 === r.cashAfterDoor && r.cashAfterButton === r.cashAfterDoor, r);
  check('pack again is disabled with a reason', r.disabled && /paid/.test(r.why), r.why);
  const broke = await page.evaluate(() => { const s = __apt.screens, k = __apt.career; delete k.state.packedTrip; s.expedition = null; k.ledger.cash = 300; s.close(); s.show('pack'); return { disabled: document.querySelector('#st-pack').disabled, why: document.querySelector('#st-why').textContent }; });
  check('broke: pack disabled, says why', broke.disabled && /Not enough cash/.test(broke.why), broke);
  await page.screenshot({ path: `${out}/${label}-pack-broke.png` });
  await page.evaluate(() => { __apt.career.ledger.cash = 25000; });
}
if (await page.evaluate(() => typeof __apt.screens.bench === 'function')) {
  const b = await page.evaluate(() => { const s = __apt.screens; s.close(); s.show('bench'); const n = document.querySelectorAll('#st-use .gear li').length;
    document.querySelector('#st-to-shop').click(); const toShop = s.open === 'computer' && s.app === 'shop' && !!document.querySelector('#st-use .camp-shop');
    const keep = __apt.career.state.gear; __apt.career.state.gear = {}; s.close(); s.show('bench'); const empty = !!document.querySelector('#st-empty'); __apt.career.state.gear = keep; return { n, toShop, empty }; });
  check('bench lists gear, opens the shop, handles no gear', b.n > 5 && b.toShop && b.empty, b);
  await page.screenshot({ path: `${out}/${label}-bench-empty.png` });
}
await shot('door');
// Station text is sized from the window, not the world's render rows: the same px at 360, 540 and 720 rows.
const sizes = await page.evaluate(async () => { const out = {}; for (const r of [360, 540, 720]) { __apt.state.rows = r; __apt.apply(); await new Promise((f) => requestAnimationFrame(() => f()));
  const s = __apt.screens; s.close(); s.show('board'); out[r] = getComputedStyle(document.querySelector('#st-use .card')).fontSize; } __apt.state.rows = 540; __apt.apply(); return out; });
check('station text ignores world pixel rows', sizes[360] === sizes[540] && sizes[540] === sizes[720], sizes);
check('no page errors', errors.length === 0, errors);
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
