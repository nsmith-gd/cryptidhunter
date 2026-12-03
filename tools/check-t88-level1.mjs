// Base camp, shop and upgrades for the Level 1 loop (#88). Run: npm run check:t88:level1 [outDir]
// Level 1 play test (?play, a throwaway session career), real clicks on the real screens:
//  1. Out by the ladder with the fur ($30): the debrief has "Go home"; the apartment lists the shop
//     with your cash; Level 2 items are greyed until Level 1 is cleared.
//  2. Buy a packed lunch and the spare dry clothes: cash drops by exactly their prices.
//  3. Go back down (the free retry): the lunch is in your pack from the start, X works twice, the
//     briefing says what you brought from home; no trip fee.
//  4. Out again with the accepted photo (Level 1 cleared): uneaten food from home comes back; the
//     Level 2 items are now on sale; buy boots and a trail snack; the next trip ($25) has them and
//     wading soaks you half as fast.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t88/level1';
mkdirSync(out, { recursive: true });
const PORT = 4488;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
page.setDefaultTimeout(120000);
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
const ready = () => page.waitForFunction(() => window.__l01, null, { timeout: 90000 });
const start = async () => {
  while (await page.evaluate(() => __l01.overlayStage === 'setup')) await page.click('#l01-overlay');
  const brief = await page.evaluate(() => document.getElementById('l01-overlay').innerText);
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
  await page.waitForFunction(() => __l01.input.locked, null, { timeout: 20000 });
  return brief;
};
const cash = () => page.evaluate(() => __l01.career.ledger.cash);
const shop = () => page.evaluate(() => [...document.querySelectorAll('#l01-camp tr')].map((tr) => ({ text: tr.innerText.replace(/\s+/g, ' '), buy: tr.querySelector('[data-buy]')?.dataset.buy ?? null, locked: tr.classList.contains('locked') })));

// ---- 1) a fresh play-test career, out with only the fur --------------------------------------------
await page.goto(`http://localhost:${PORT}/tunnel.html?play`);
await page.evaluate(() => sessionStorage.clear());
await page.goto(`http://localhost:${PORT}/tunnel.html?play`);
await ready();
await start();
await page.evaluate(() => { const g = __l01; g.pack.furSample = { kind: 'fur', eventId: `fur-${g.seed}-${g.layout.trace.x}-${g.layout.trace.y}` }; g.escape('the maintenance ladder'); });
await page.waitForTimeout(300);
const c1 = await cash();
const end1 = await page.evaluate(() => ({ text: document.getElementById('l01-end').innerText, home: !!document.getElementById('l01-to-camp') }));
check('out with the fur: the debrief offers "Go home" to spend your earnings (and still the free retry)', end1.home && /Go home/.test(end1.text) && /go back down/i.test(end1.text), { cash: c1 / 100, text: end1.text.slice(-200) });

await page.click('#l01-to-camp');
await page.waitForTimeout(300);
const s1 = await shop();
const camp1 = await page.evaluate(() => ({ shown: !document.getElementById('l01-camp').classList.contains('hidden'), endHidden: document.getElementById('l01-end').classList.contains('hidden'), cash: document.getElementById('camp-cash').innerText }));
await page.screenshot({ path: `${out}/01-the-apartment-shop.png` });
check('the apartment opens with your cash and the shop: Level 1 items on sale, Level 2 items greyed until Level 1 is cleared',
  camp1.shown && camp1.endHidden && camp1.cash.replace(/[^0-9.]/g, "").startsWith(String(c1 / 100)) && s1.find((r) => /Packed lunch/.test(r.text))?.buy === 'A01' && s1.find((r) => /Hiking boots/.test(r.text))?.locked && /cleared/.test(s1.find((r) => /Hiking boots/.test(r.text))?.text),
  { camp1, shop: s1.map((r) => r.text.slice(0, 70)) });

// ---- 2) buy a lunch and the spare dry clothes -------------------------------------------------------
await page.click('[data-buy="A01"]');
await page.click('[data-buy="B04"]');
await page.waitForTimeout(200);
const c2 = await cash();
const camp2 = await page.evaluate(() => ({ note: document.getElementById('camp-note').innerText, text: document.getElementById('l01-camp').innerText, stock: { ...__l01.career.s.camp.stock }, owned: [...__l01.career.s.camp.owned], buys: __l01.career.ledger.tx.filter((t) => t.kind === 'purchase').map((t) => t.cents) }));
await page.screenshot({ path: `${out}/02-bought-lunch-and-dry-clothes.png` });
check('buying spends the earnings: cash down by exactly $8 + $20, the lunch is in stock, the dry clothes owned, and the screen says what comes with you',
  c1 - c2 === 2800 && camp2.stock.lunch === 1 && camp2.owned.includes('dryClothes') && /Next trip.*packed lunch.*spare dry clothes/s.test(camp2.text), { cash: c2 / 100, ...camp2, text: undefined });

// ---- 3) back down (free retry): the purchases are in the pack ---------------------------------------
await Promise.all([page.waitForNavigation(), page.click('#camp-go')]);
await ready();
const brief3 = await start();
const t3 = await page.evaluate(() => ({ entry: __l01.entry, cash: __l01.career.ledger.cash, lunch: __l01.nutrition.food.packedLunch, dry: __l01.pack.dryChanges, kit: document.getElementById('l01-pack')?.innerText ?? '' }));
check('back down (the free retry, no fee): the bought lunch is in the pack from the start and the briefing says what came from home',
  t3.entry.resumed && t3.entry.charged === 0 && t3.cash === c2 && t3.lunch === 1 && /From home: 1 extra packed lunch, a spare change of dry clothes/.test(brief3), { ...t3, brief: brief3.match(/From home[^\n]*/)?.[0] });
// X twice: two dry changes now.
const dry = await page.evaluate(() => { const g = __l01; g.thermo.wetness = 80; return 0; });
await page.keyboard.press('KeyX'); await page.waitForTimeout(150);
const x1 = await page.evaluate(() => ({ wet: __l01.thermo.wetness, left: __l01.pack.dryChanges }));
await page.evaluate(() => { __l01.thermo.wetness = 80; });
await page.keyboard.press('KeyX'); await page.waitForTimeout(150);
const x2 = await page.evaluate(() => ({ wet: __l01.thermo.wetness, left: __l01.pack.dryChanges, changes: __l01.trace.filter((e) => e.type === 'dry-clothes').length }));
void dry;
check('the spare dry clothes work: X changes you dry twice this trip (one change without them)', x1.wet < 1 && x1.left === 1 && x2.wet < 1 && x2.left === 0 && x2.changes === 2, { x1, x2 });
// Eat the bought lunch? No: keep it, so it comes back home uneaten.
await page.screenshot({ path: `${out}/03-back-down-with-the-lunch.png` });

// ---- 4) out with the accepted photo (cleared), Level 2 items unlock ---------------------------------
await page.evaluate(() => {
  const g = __l01;
  g.photo.records.push({ id: 'T88-F1', kind: 'creature', eventId: 'sighting:tunnel-monster:300', time: 300, quality: { Q: 48, diagnostic: true, problems: [] }, source: { kind: 'creature' } });
  g.escape('the maintenance ladder');
});
await page.waitForTimeout(300);
const c4 = await cash();
const back = await page.evaluate(() => ({ stock: { ...__l01.career.s.camp.stock }, cleared: __l01.career.s.cleared, text: document.getElementById('l01-end').innerText }));
check('out with the accepted photo: Level 1 cleared, and the uneaten lunch from home goes back on the shelf', back.cleared && back.stock.lunch === 1 && /back on the shelf/.test(back.text), { ...back, text: undefined, cash: c4 / 100 });
await page.click('#l01-to-camp');
await page.waitForTimeout(300);
const s4 = await shop();
check('with Level 1 cleared the Level 2 list is on sale (trail snacks, hiking boots); the spare clothes show as owned',
  s4.find((r) => /Hiking boots/.test(r.text))?.buy === 'B05' && s4.find((r) => /Trail snack/.test(r.text))?.buy === 'A02' && /owned/.test(s4.find((r) => /dry clothing/.test(r.text))?.text), s4.map((r) => r.text.slice(0, 80)));
await page.click('[data-buy="B05"]');
await page.click('[data-buy="A02"]');
await page.waitForTimeout(200);
const c5 = await cash();
await page.screenshot({ path: `${out}/04-level-2-gear-on-sale-boots-bought.png` });
check('boots ($90) and a trail snack ($4) bought: cash down by exactly $94', c4 - c5 === 9400, { before: c4 / 100, after: c5 / 100 });

await Promise.all([page.waitForNavigation(), page.click('#camp-go')]);
await ready();
const brief5 = await start();
const t5 = await page.evaluate(() => {
  const g = __l01;
  // Wading: how wet 10 s in shallow water gets you, with these boots and (for comparison) without.
  const wade = (resist) => { const th = g.thermo, keep = { w: th.wetness, r: th.waterResist, sa: th.surfaceAt }; th.wetness = 0; th.waterResist = resist; th.surfaceAt = () => 'shallow'; for (let i = 0; i < 100; i++) th.update(0.1); const w = th.wetness; Object.assign(th, { wetness: keep.w, waterResist: keep.r, surfaceAt: keep.sa }); return +w.toFixed(1); };
  return { entry: g.entry, cash: g.career.ledger.cash, lunch: g.nutrition.food.packedLunch, snack: g.nutrition.food.trailSnack, dry: g.pack.dryChanges, resist: g.thermo.waterResist, wetBoots: wade(0.5), wetShoes: wade(0) };
});
await page.screenshot({ path: `${out}/05-next-trip-with-boots-and-snack.png` });
check('the next trip ($25, Level 1 cleared) carries everything: the lunch that came home, the trail snack, two dry changes, and the boots',
  !t5.entry.resumed && t5.entry.charged === 2500 && t5.cash === c5 - 2500 && t5.lunch === 1 && t5.snack === 1 && t5.dry === 2 && t5.resist === 0.5 && /hiking boots/.test(brief5), { ...t5, brief: brief5.match(/From home[^\n]*/)?.[0] });
check('the boots take effect: 10 s wading soaks you half as much as the walking shoes', t5.wetBoots > 0 && Math.abs(t5.wetBoots - t5.wetShoes / 2) < 1, { wetBoots: t5.wetBoots, wetShoes: t5.wetShoes });

check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
