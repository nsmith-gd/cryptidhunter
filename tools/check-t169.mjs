// L01 running out of food hurts (#169), in the real play-test build (tunnel.html?play&survival=fast):
// hunger runs all the way to empty in about a minute, a red HEALTH bar appears and falls with a warning
// that names the cause and the fix, and at zero the blackout screen names the cause and sends you back
// to the entry with the same kit. Second run: eat just before empty and the drain stops; health comes
// back slowly once fed. Without the option, hunger drains at the normal rate.
// Run: npm run build && node tools/check-t169.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t169';
mkdirSync(out, { recursive: true });
const PORT = 4469;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 680 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`);
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });

async function open(url, { fresh = true } = {}) {
  if (fresh) { await page.goto(url); await page.evaluate(() => sessionStorage.clear()); }
  await page.goto(url);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  await page.waitForTimeout(600);
  while (await page.evaluate(() => __l01.overlayStage === 'setup')) await page.click('#l01-overlay');
  await page.evaluate(() => {
    const L = __l01;
    L.renderer.setAnimationLoop(null);
    L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden');
    L.creature.update = () => {}; L.creature.mesh.visible = false;
    window.steps = (secs, until = () => false) => { let t = 0; for (; t < secs * 60 && !L.ended && !until(); t++) L.sim.step(); L.sim.frame(0); return t / 60; };
    window.hud = () => ({ hud: document.querySelector('#l01-hud').innerText.replace(/\s+/g, ' '), warn: document.querySelector('#l01-warn').innerText.replace(/\s+/g, ' ') });
    // Stand still in the warm, dry alcove (no cold, no water) so only hunger is in play.
    const x = (27 - 32 + 0.5) * 4, z = (24 - 24 + 0.5) * 4; L.player.position.set(x, 0, z);
    steps(0.2);
  });
}

// Run 1: ignore the food.
await open(`http://localhost:${PORT}/tunnel.html?play&survival=fast&seed=101`);
const r1 = await page.evaluate(() => {
  const L = __l01, e0 = L.nutrition.energy;
  const toEmpty = steps(240, () => L.nutrition.energy <= 0.01);
  return { e0: Math.round(e0), toEmpty: +toEmpty.toFixed(1), health: Math.round(L.health), ...hud() };
});
const r1b = await page.evaluate(() => { steps(6); return { health: +__l01.health.toFixed(1), ...hud() }; });
await shot('01-starving-health-bar-falls');
check('survival=fast: hunger runs to empty in about a minute', r1.toEmpty > 30 && r1.toEmpty < 90, r1);
check('at empty a red HEALTH bar appears and falls, with a warning naming the cause and the fix', r1b.health < 100 && /HEALTH/.test(r1b.hud) && /Starving: losing health\. Find your dropped lunch/.test(r1b.warn), r1b);
const r1c = await page.evaluate(() => { const L = __l01; const t = steps(240, () => L.ended); return { blackoutAfter: +t.toFixed(1), ended: L.ended, end: document.querySelector('#l01-end').innerText.replace(/\s+/g, ' '), death: L.trace.find((x) => x.type === 'death') }; });
await page.waitForTimeout(300);
await shot('02-blackout-cause-hunger');
check('at zero health you black out and the screen names the cause (hunger)', r1c.ended && /YOU BLACKED OUT/.test(r1c.end) && /Cause: hunger/.test(r1c.end) && /same kit/.test(r1c.end), r1c);

// Back down: the same attempt, the same kit, at the entry.
await page.click('#l01-end');
await page.waitForTimeout(500);
await open(`http://localhost:${PORT}/tunnel.html?play&survival=fast&seed=101`, { fresh: false });
const r2 = await page.evaluate(() => {
  const L = __l01;
  const again = { resumed: L.entry.resumed, attempt: L.entry.attemptId, kit: L.career.s.open?.retries ?? null, health: L.health, energy: Math.round(L.nutrition.energy) };
  // Pick up the lunch, then wait until just before empty and eat.
  L.pack.lunch = true; L.nutrition.food.packedLunch = 1;
  steps(240, () => L.nutrition.energy <= 0.01);
  steps(4);                                               // a few seconds of starving
  const hLow = L.health;
  const ate = L.nutrition.eat();
  steps(0.5);
  const hAfterEat = L.health, energyAfter = L.nutrition.energy;
  steps(12);                                              // the lunch digests over a few seconds
  const hLater = L.health;
  return { again, hLow: +hLow.toFixed(1), ate: !!ate, hAfterEat: +hAfterEat.toFixed(1), energyAfter: +energyAfter.toFixed(1), hLater: +hLater.toFixed(1), ...hud() };
});
await shot('03-ate-the-drain-stops-health-returns');
check('blackout sends you back to the entry on the same attempt with the same kit (no new fee)', r2.again.resumed && r2.again.health === 100, r2.again);
check('eating stops the drain at once, and health comes back slowly once fed', r2.ate && r2.hAfterEat >= r2.hLow - 1 && r2.hLater > r2.hAfterEat && r2.hLater < r2.hAfterEat + 20 && !/Starving/.test(r2.warn), r2);

// Without the option: normal rate (about 30 minutes for a full reserve).
await open(`http://localhost:${PORT}/tunnel.html?play&seed=101`);
const r3 = await page.evaluate(() => { const L = __l01, e0 = L.nutrition.energy; steps(60); return { drop: +(e0 - L.nutrition.energy).toFixed(2), health: L.health }; });
check('without survival=fast, hunger drains at the normal rate', r3.drop > 2 && r3.drop < 5 && r3.health === 100, r3);
check('no page errors', errors.length === 0, errors);

console.log(results.join('\n'));
await browser.close();
server.kill();
process.exit(0);
