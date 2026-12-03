// Mid-trip checkpoint (#194), in the build with the real save: NEW CAREER, into the Cabbagetown tunnels
// (the $25 trip is paid), pick up the dropped lunch and take a photo, then CLOSE THE TAB. Reopen the
// game: Continue is lit with the cash after the fee; click it: the briefing (no premise cards), no
// second charge, the same attempt ID and retries, and the lunch and the photo are still in your pack
// and camera. A blackout then starts the retry from the starting kit. Run: npm run check:t194 [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t194';
mkdirSync(out, { recursive: true });
const PORT = 4494;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const context = await browser.newContext({ viewport: { width: 1000, height: 620 } });
let page = await context.newPage();
const errors = [];
const watch = (p) => p.on('pageerror', (e) => errors.push(e.message));
watch(page);
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 400)); };
const root = `http://localhost:${PORT}/`;
const inTunnel = async () => { await page.waitForFunction(() => window.__l01, null, { timeout: 120000 }); await page.waitForTimeout(300); };
const state = () => page.evaluate(() => {
  const L = __l01;
  return { stage: L.overlayStage, cash: L.career.ledger.cash, resumed: L.entry.resumed, charged: L.entry.charged, attempt: L.entry.attemptId, retries: L.career.s.open?.retries,
    attempts: L.career.s.attempts, lunchInPack: L.pack.lunch, packedLunch: L.nutrition.food.packedLunch, lunchOnFloor: L.map.props.lunch.visible,
    photos: L.photo.log.length, film: L.photo.film, records: L.photo.records.length, restored: L.restored,
    brief: document.querySelector('#l01-overlay').innerText.replace(/\s+/g, ' ').slice(0, 700) };
});
const play = () => page.evaluate(() => { const L = __l01; while (L.overlayStage === 'setup') document.querySelector('#l01-overlay').click();
  L.renderer.setAnimationLoop(null); L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden'); });

try {
  await page.goto(root); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.goto(root);
  await page.waitForSelector('#new-career');
  await Promise.all([page.waitForURL(/tunnel\.html/), page.click('#new-career')]);
  await inTunnel();
  const s0 = await state();
  check('New Career: into the tunnels, the $25 trip paid, the premise cards first', s0.stage === 'setup' && s0.charged === 2500 && !s0.resumed, s0);
  await play();
  // Pick up the dropped lunch (walk up to it, look at it, E).
  await page.evaluate(() => { const L = __l01, p = L.map.props.lunch.getWorldPosition(new L.THREE.Vector3());
    L.player.position.set(p.x + 1.2, 0, p.z); L.player.yaw = Math.atan2(-(p.x - L.player.position.x), -(p.z - L.player.position.z)); L.player.pitch = -0.6;
    for (let i = 0; i < 10; i++) L.sim.step(); L.sim.frame(1 / 60); });
  const prompt = await page.evaluate(() => __l01.target?.id);
  await page.keyboard.press('e');
  // Take a photo of anything: raise the camera (hold right mouse), click.
  await page.mouse.move(500, 310);
  await page.mouse.down({ button: 'right' }); await page.evaluate(() => { for (let i = 0; i < 30; i++) __l01.sim.step(); });
  await page.mouse.down({ button: 'left' }); await page.mouse.up({ button: 'left' });
  await page.mouse.up({ button: 'right' });
  await page.evaluate(() => { for (let i = 0; i < 10; i++) __l01.sim.step(); __l01.sim.frame(0); });
  const s1 = await state();
  check('picked up the lunch and took a photo', prompt === 'lunch' && s1.lunchInPack && s1.photos === 1 && s1.film === 11, { prompt, ...s1 });
  const saved = await page.evaluate(() => { const raw = Object.keys(localStorage).map((k) => localStorage.getItem(k)).join(''); return { hasCheckpoint: raw.includes('"checkpoint"'), bytes: raw.length }; });
  check('the open attempt in the save now carries a checkpoint', saved.hasCheckpoint, saved);

  // Close the tab and reopen the game.
  await page.close({ runBeforeUnload: true });
  page = await context.newPage(); watch(page);
  await page.goto(root);
  await page.waitForSelector('#continue-career');
  const m = await page.evaluate(() => { const a = document.querySelector('#continue-career'); return { disabled: a.classList.contains('disabled'), text: a.innerText.replace(/\s+/g, ' ') }; });
  await page.screenshot({ path: `${out}/01-reopened-continue-lit.png` });
  check('reopened: Continue is lit and shows the cash after the fee ($225)', !m.disabled && m.text.includes('$225'), m);
  await Promise.all([page.waitForURL(/tunnel\.html/), page.click('#continue-career')]);
  await inTunnel();
  const s2 = await state();
  await page.screenshot({ path: `${out}/02-continue-briefing-pack-and-camera-kept.png` });
  check('Continue: the briefing (no premise), no second charge, same attempt and retries', s2.stage === 'brief' && s2.resumed && s2.charged === 0 && s2.cash === s1.cash && s2.attempt === s1.attempt && s2.retries === s1.retries && s2.attempts === 1, s2);
  check("the lunch is still in your pack (and not back on the floor), the photo still on the roll", s2.restored && s2.lunchInPack && s2.packedLunch === s1.packedLunch && !s2.lunchOnFloor && s2.photos === 1 && s2.film === 11 && /as you left them/.test(s2.brief), { restored: s2.restored, lunch: s2.lunchInPack, photos: s2.photos, film: s2.film, brief: s2.brief.slice(s2.brief.indexOf("Back at")) });
  await play();
  await page.evaluate(() => { for (let i = 0; i < 10; i++) __l01.sim.step(); __l01.sim.frame(0); });
  await page.screenshot({ path: `${out}/03-in-the-tunnel-pack-line.png` });
  const packLine = await page.evaluate(() => document.getElementById('l01-pack').textContent);
  check('the pack line shows the lunch picked up', !/one dropped by the stair/.test(packLine), packLine.slice(0, 120));

  // A plain reload (F5) gives the same.
  await page.reload(); await inTunnel();
  const s3 = await state();
  check('a plain reload gives the same attempt, pack and camera', s3.attempt === s1.attempt && s3.charged === 0 && s3.lunchInPack && s3.photos === 1, s3);

  // Black out: the tutorial retry starts from the starting kit (no checkpoint carried over).
  await play();
  await page.evaluate(() => { const L = __l01; L.health = 0.01; L.nutrition.energy = 0; for (let i = 0; i < 120 && !L.ended; i++) L.sim.step(); });
  await page.reload(); await inTunnel();
  const s4 = await state();
  check('after a blackout the retry (same attempt, no fee) starts from the starting kit', s4.attempt === s1.attempt && s4.charged === 0 && s4.retries === s1.retries + 1 && !s4.restored && !s4.lunchInPack && s4.photos === 0, s4);
} catch (e) { check('no exception', false, String(e)); }
check('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close(); server.kill();
const fails = results.filter((r) => r.startsWith('FAIL')).length;
console.log(`\n${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
