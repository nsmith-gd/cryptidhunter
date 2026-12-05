// #315 In-game captures of using the stations in gyms/apartment.html (1920x1080, ?clean&nolabels): walk up to the
// computer (the prompt), E (the desktop), each app, buy one item (cash before/after), Esc; the same at the case board
// and the front door (prep panel, then COMMIT). Run: node tools/capture-t315.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = resolve(process.argv[2] || '.ballast/media/t315');
mkdirSync(out, { recursive: true });
const PORT = 4815;
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 4000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [], log = {};
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/gyms/apartment.html?clean&nolabels&cam=1`);
  await page.waitForFunction(() => window.__apt?.ready, null, { timeout: 180000 });
  await page.evaluate(() => document.fonts?.ready);
  const shot = async (name) => { await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${name}.png` }); };
  // Stand `back` metres out from a station's usable box (along the room's z) and look at its middle.
  const standAt = (key, back) => page.evaluate(({ key, back }) => {
    const A = window.__apt, t = A.useAt.find((u) => u.key === key), c = t.box.getCenter(new A.THREE.Vector3());
    const into = key === 'door' ? 1 : -1, at = [c.x, 1.6, c.z + into * back];
    A.state.cam = 0; A.pos.set(...at);
    const dx = c.x - at[0], dy = c.y - at[1], dz = c.z - at[2];
    A.yaw = Math.atan2(-dx, -dz); A.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }, { key, back });
  const cash = () => page.evaluate(() => window.__apt.career.ledger.cash);
  const aimed = () => page.evaluate(() => window.__apt.aimed);
  const prompt = () => page.evaluate(() => { const p = document.getElementById('st-prompt'); return p.classList.contains('hidden') ? null : p.textContent; });

  // Too far: no prompt.
  await standAt('computer', 2.4); await page.waitForTimeout(500);
  log.computerFar = { aimed: await aimed(), prompt: await prompt() };
  // The computer.
  await standAt('computer', 1.05); await page.waitForTimeout(500);
  log.computerNear = { aimed: await aimed(), prompt: await prompt() };
  await shot('01-computer-prompt');
  await page.keyboard.press('e');
  await shot('02-desktop');
  for (const [i, app] of [[3, 'hunts'], [4, 'shop'], [6, 'ledger']]) {
    await page.click(`#st-use [data-app="${app}"]`);
    await shot(`0${i}-app-${app}`);
    if (app === 'shop') {
      const before = await cash();
      await page.click('#st-use [data-buy]');
      const after = await cash();
      log.buy = { before, after, note: await page.evaluate(() => document.getElementById('st-note')?.textContent) };
      await shot('05-shop-bought');
    }
  }
  await page.keyboard.press('Escape');
  log.computerClosed = await page.evaluate(() => window.__apt.screens.open === null);
  // The case board.
  await page.evaluate(() => window.__apt.closeup('board'));
  await page.waitForTimeout(500);
  log.board = { aimed: await aimed(), prompt: await prompt() };
  await shot('07-board-prompt');
  await page.keyboard.press('e');
  await shot('08-board-read');
  await page.keyboard.press('Escape');
  log.boardClosed = await page.evaluate(() => window.__apt.screens.open === null);
  // The door.
  await standAt('door', 1.2); await page.waitForTimeout(500);
  log.door = { aimed: await aimed(), prompt: await prompt() };
  await shot('09-door-prompt');
  await page.keyboard.press('e');
  await shot('10-door-prep');
  const beforeTrip = await cash();
  await page.click('#prep-panel [data-act="commit"]');
  log.commit = { before: beforeTrip, after: await cash(), line: await page.evaluate(() => document.getElementById('st-gone')?.textContent) };
  await shot('11-door-committed');
  await page.keyboard.press('Escape');
  log.doorClosed = await page.evaluate(() => window.__apt.screens.open === null);
  await page.waitForTimeout(500);
  log.backInRoom = { prompt: await prompt() };
} catch (e) { errors.push(String(e.stack || e)); }
writeFileSync(`${out}/capture.json`, JSON.stringify({ log, errors }, null, 1));
console.log(JSON.stringify({ log, errors }, null, 1));
await browser.close(); server.kill();
