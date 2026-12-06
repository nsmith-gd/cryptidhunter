// #324 Every station screen in gyms/apartment.html with the world at 540 pixel rows (1920x1080, ?clean&nolabels):
// walk up to each of the five stations ('Walk up to' close-up), the prompt, E, the screen, Esc. Then the pack flow:
// 'Pack & go to door', COMMIT once, back to the packing table and the door (no second charge). Last, one screen at 360
// rows to show the screens don't follow the world's pixel rows. Run: node tools/capture-t324.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = resolve(process.argv[2] || '.ballast/media/t324');
mkdirSync(out, { recursive: true });
const PORT = 4824;
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 4000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [], log = {};
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/gyms/apartment.html?clean&nolabels&cam=1&rows=540`);
  await page.waitForFunction(() => window.__apt?.ready, null, { timeout: 180000 });
  await page.evaluate(() => document.fonts?.ready);
  const shot = async (name) => { await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${name}.png` }); };
  const info = () => page.evaluate(() => { const A = window.__apt, p = document.getElementById('st-prompt');
    return { rows: A.state.rows, aimed: A.aimed, prompt: p.classList.contains('hidden') ? null : p.textContent, cash: A.career.ledger.cash,
      bodyPx: parseFloat(getComputedStyle(document.getElementById('st-use')).getPropertyValue('--pt-body')) }; });
  // Aim straight at the middle of the station's usable box from its close-up spot.
  const walkUp = (key) => page.evaluate((key) => {
    const A = window.__apt; A.closeup(key);
    const t = A.useAt.find((u) => u.key === key), c = t.box.getCenter(new A.THREE.Vector3()), dx = c.x - A.pos.x, dy = c.y - A.pos.y, dz = c.z - A.pos.z;
    A.yaw = Math.atan2(-dx, -dz); A.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }, key);
  let i = 1;
  const n = () => String(i++).padStart(2, '0');
  for (const key of ['computer', 'board', 'shelf', 'bench', 'door']) {
    await walkUp(key); await page.waitForTimeout(600);
    log[key] = { before: await info() };
    await shot(`${n()}-${key}-prompt`);
    await page.keyboard.press('e');
    await shot(`${n()}-${key}-screen`);
    if (key === 'computer') for (const app of ['hunts', 'shop', 'ledger']) { await page.click(`#st-use [data-app="${app}"]`); await shot(`${n()}-computer-${app}`); }
    log[key].open = await page.evaluate(() => window.__apt.screens.open);
    await page.keyboard.press('Escape');
    log[key].closed = await page.evaluate(() => window.__apt.screens.open === null);
  }
  // The pack flow: the packing table, 'Pack & go to door', COMMIT once.
  await walkUp('shelf'); await page.waitForTimeout(400); await page.keyboard.press('e');
  const c0 = (await info()).cash;
  await page.click('#st-use [data-act="pack"]');
  log.pack = { screen: await page.evaluate(() => window.__apt.screens.open) };
  await shot(`${n()}-pack-at-the-door`);
  await page.click('#prep-panel [data-act="commit"]');
  log.pack.afterCommit = (await info()).cash; log.pack.before = c0;
  await page.keyboard.press('Escape');
  await walkUp('shelf'); await page.waitForTimeout(400); await page.keyboard.press('e');
  await shot(`${n()}-pack-after-commit`);
  await page.keyboard.press('Escape');
  await walkUp('door'); await page.waitForTimeout(400); await page.keyboard.press('e');
  log.pack.doorAgain = { cash: (await info()).cash, buttons: await page.evaluate(() => [...document.querySelectorAll('#prep-panel button')].map((b) => b.textContent)) };
  await page.keyboard.press('Escape');
  // The bench's shop link.
  await walkUp('bench'); await page.waitForTimeout(400); await page.keyboard.press('e');
  await page.click('#st-use [data-act="to-shop"]');
  log.benchShop = await page.evaluate(() => ({ open: window.__apt.screens.open, app: window.__apt.screens.app }));
  await page.keyboard.press('Escape');
  // The same screen with the world at 360 rows: the text doesn't change.
  await page.evaluate(() => { const A = window.__apt; A.state.rows = 360; A.apply(); });
  await walkUp('bench'); await page.waitForTimeout(600); await page.keyboard.press('e');
  log.rows360 = await info();
  await shot(`${n()}-bench-screen-world-at-360-rows`);
  await page.keyboard.press('Escape');
} catch (e) { errors.push(String(e.stack || e)); }
writeFileSync(`${out}/capture.json`, JSON.stringify({ log, errors }, null, 1));
console.log(JSON.stringify({ log, errors }, null, 1));
await browser.close(); server.kill();
