// L01 clears only with the right photo (#162). Run: npm run check:t162 [outDir]
// Fresh G01 fixture career: walk to the exit ladder with only the fur and climb out (E). The level
// stays uncleared, the exit screen says why and offers "try again", the fur pays once, and the
// retry is free (same attempt, no $25, the stair still collapses). Then an escape carrying an
// accepted grade-2 creature photo with its head in the shot clears L01, unlocks L02 and banks
// the Documented milestone.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t162';
mkdirSync(out, { recursive: true });
const PORT = 4462;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 900, height: 540 } });
page.setDefaultTimeout(120000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 380)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const HELPERS = () => {
  const g = __l01, CELL = 4;
  window.__w = (c) => ({ x: (c.x - 32 + 0.5) * CELL, z: (c.y - 24 + 0.5) * CELL });
  window.__face = (x, z, y = 0.2) => { const p = g.player; p.yaw = Math.atan2(-(x - p.position.x), -(z - p.position.z)); p.pitch = y; };
};
const load = async (fresh) => {
  if (fresh) await page.evaluate(() => sessionStorage.clear()).catch(() => {});
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 60000 });
  await page.evaluate(HELPERS);
};
const start = async () => { await page.evaluate(() => { while (window.__l01?.overlayStage === 'setup') document.querySelector('#l01-overlay').click(); }); await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay'); await page.waitForFunction(() => __l01.input.locked, null, { timeout: 10000 }); };
// Stand at the exit ladder and climb it with the real E key.
const climbOut = async () => {
  await page.evaluate(() => { const e = __w({ x: 58, y: 43 }); __l01.player.position.set(e.x, 0, e.z - 0.5); __face(e.x, e.z + 2); __l01.sim.step(); });
  await page.waitForFunction(() => /ladder/.test(document.getElementById('l01-prompt').textContent), null, { timeout: 5000 }).catch(() => {});
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => __l01.ended, null, { timeout: 5000 });
  await page.waitForTimeout(400);
};
const status = () => page.evaluate(() => ({ cleared: __l01.career.s.cleared, unlocked: [...__l01.career.s.unlocked], milestones: [...(__l01.career.s.milestones ?? [])], cash: __l01.career.ledger.cash,
  trips: __l01.career.ledger.tx.filter((t) => t.kind === 'trip').length, text: document.getElementById('l01-end')?.innerText ?? '' }));

// 1) Fur only, out by the ladder.
await page.goto(`http://localhost:${PORT}/`);
await load(true);
await start();
const before = await page.evaluate(() => __l01.career.ledger.cash);
await page.evaluate(() => { const g = __l01; g.pack.furSample = { kind: 'fur', eventId: `fur-${g.seed}-${g.layout.trace.x}-${g.layout.trace.y}` }; });   // bagged the tuft in the cold detour (as E does)
await climbOut();
const s1 = await status();
await page.screenshot({ path: `${out}/01-out-with-only-the-fur.png` });
check('leaving by the ladder with only the fur: Level 1 stays uncleared (no L02), the exit screen says it needs the right photo and offers to try again',
  !s1.cleared && !s1.unlocked.includes('L02') && /NOT ACCEPTED/.test(s1.text) && /go back down/i.test(s1.text)   /* the editor's debrief (#164) */ && /no new trip fee/.test(s1.text), { cleared: s1.cleared, unlocked: s1.unlocked, text: s1.text.slice(0, 160) });
check('the fur still pays once ($30); nothing else changes', s1.cash === before + 3000, { before: before / 100, after: s1.cash / 100 });

// 2) Try again: same attempt, no new fee, the stair collapses again.
await Promise.all([page.waitForNavigation(), page.click('#l01-end')]);
await page.waitForFunction(() => window.__l01, null, { timeout: 60000 });
await page.evaluate(HELPERS);
const s2 = await page.evaluate(() => ({ entry: __l01.entry, cash: __l01.career.ledger.cash, collapses: __l01.career.entranceCollapses, trips: __l01.career.ledger.tx.filter((t) => t.kind === 'trip').length }));
check('"try again" goes back down free: the same attempt resumed, no second $25, cash unchanged, and the stair still collapses',
  s2.entry.resumed && s2.entry.charged === 0 && s2.cash === s1.cash && s2.collapses && s2.trips === 1, s2);

// 3) This time with an accepted grade-2 photo showing its head: cleared.
await start();
await page.evaluate(() => {
  const g = __l01;
  g.photo.records.push({ id: 'G-F1', kind: 'creature', eventId: 'sighting:tunnel-monster:200', time: 200, quality: { Q: 48, diagnostic: true, problems: [] }, source: { kind: 'creature' } });
  g.pack.furSample = { kind: 'fur', eventId: `fur-${g.seed}-${g.layout.trace.x}-${g.layout.trace.y}` };   // the same tuft again: already sold, pays nothing
});
await climbOut();
const s3 = await status();
await page.screenshot({ path: `${out}/02-out-with-the-right-photo.png` });
check('out with an accepted grade-2 creature photo showing its head: Level 1 cleared, L02 unlocked, the Documented milestone banked; the old fur pays nothing again',
  s3.cleared && s3.unlocked.includes('L02') && s3.milestones.includes('documented') && /Documented/.test(s3.text) && s3.cash === s1.cash + 4800 && s3.trips === 1, { ...s3, text: s3.text.slice(0, 120) });

check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
