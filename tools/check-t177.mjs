// Premise cards (#177), in the build: a New Career's first trip shows the four story cards in order
// (the neighbour's sighting, the Crier's offer, $250 and the hand-me-down kit, the job), each readable
// on screen; Click / Space / E advance; the last hands over to the tunnel briefing. A reload mid-attempt
// (what Continue resumes), a retry after a blackout and a returning saved career skip the cards.
// Run: npm run build && node tools/check-t177.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t177';
mkdirSync(out, { recursive: true });
const PORT = 4477;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`);
const base = `http://localhost:${PORT}/tunnel.html`;
const ready = () => page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
const card = () => page.evaluate(() => {
  const o = document.querySelector('#l01-overlay'), c = o.querySelector('.l01-premise, .l01-news');
  const r = c?.getBoundingClientRect();
  return { stage: __l01.overlayStage, card: __l01.premiseCard, text: o.innerText.replace(/\s+/g, ' ').slice(0, 400),
    onScreen: !!r && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, fontPx: c ? parseFloat(getComputedStyle(c).fontSize) : 0 };
});

// 1. New Career (the play test starts a fresh career every time): the cards, in order.
await page.goto(`${base}?play`); await page.evaluate(() => sessionStorage.clear()); await page.goto(`${base}?play`); await ready();
await page.waitForTimeout(500);
const seen = [];
const advance = ['click', 'Space', 'KeyE', 'click'];
for (let i = 0; i < 4; i++) {
  const c = await card();
  seen.push(c);
  await page.screenshot({ path: `${out}/0${i + 1}-premise-card-${i + 1}.png` });
  if (advance[i] === 'click') await page.click('#l01-overlay'); else await page.keyboard.press(advance[i]);
  await page.waitForTimeout(150);
}
const after = await card();
await page.screenshot({ path: `${out}/05-then-the-tunnel-briefing.png` });
check('New Career: card 1 is the neighbour\'s blurry sighting under the park', seen[0].stage === 'setup' && /neighbour/i.test(seen[0].text) && /Riverdale Park/.test(seen[0].text), seen[0].text.slice(0, 120));
check('card 2 is the enthusiast newsletter offering to pay for a clear photo', /CABBAGETOWN CRIER/.test(seen[1].text) && /clear photograph/.test(seen[1].text), seen[1].text.slice(0, 120));
check('card 3: "$250 and a pack of hand-me-down gear" with the kit listed', /\$250(\.00)? and a pack of hand-me-down gear/.test(seen[2].text) && /Flashlight/.test(seen[2].text) && /Camera/.test(seen[2].text) && /Packed lunch/.test(seen[2].text), seen[2].text.slice(0, 200));
check('card 4: the goal: get the right photo, find a way out', /right photo/i.test(seen[3].text) && /way out|Get back out/i.test(seen[3].text), seen[3].text.slice(0, 120));
check('each card is readable: fully on screen at 1280x720, 13 px text or larger', seen.every((c) => c.onScreen && c.fontPx >= 13), seen.map((c) => ({ on: c.onScreen, px: c.fontPx })));
check('Click, Space and E advance; the last card hands over to the existing tunnel briefing', after.stage === 'brief' && /CABBAGETOWN TUNNELS/.test(after.text) && /Get back out/.test(after.text), after.text.slice(0, 80));
await page.setViewportSize({ width: 960, height: 600 });
const small = [];
await page.goto(`${base}?play`); await page.evaluate(() => sessionStorage.clear()); await page.goto(`${base}?play`); await ready();
for (let i = 0; i < 4; i++) { small.push((await card()).onScreen); await page.click('#l01-overlay'); await page.waitForTimeout(100); }
check('the cards also fit a small 960x600 window', small.every(Boolean), small);
await page.setViewportSize({ width: 1280, height: 720 });

// 2. A reload mid-attempt (what Continue resumes): straight to the briefing.
await page.goto(`${base}?play`); await ready(); await page.waitForTimeout(300);
const reload = await card();
check('resuming the attempt (reload, as Continue does) skips the cards', reload.stage === 'brief', reload.text.slice(0, 60));

// 3. A retry after a blackout: straight to the briefing.
await page.evaluate(() => { const L = __l01; L.renderer.setAnimationLoop(null); L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden'); L.health = 0.01; L.nutrition.energy = 0; for (let i = 0; i < 120 && !L.ended; i++) L.sim.step(); return L.ended; });
await page.goto(`${base}?play`); await ready(); await page.waitForTimeout(300);
const retry = await card();
check('a retry after blacking out skips the cards', retry.stage === 'brief' && /second try/.test(retry.text), retry.text.slice(0, 80));

// 4. The real save: a brand-new career sees the cards once; coming back to it does not.
await page.goto(`${base}`); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.goto(`${base}`); await ready(); await page.waitForTimeout(300);
const fresh = await card();
await page.goto(`${base}`); await ready(); await page.waitForTimeout(300);
const back = await card();
check('saved career: a new career opens on the cards; returning to it goes straight to the briefing', fresh.stage === 'setup' && back.stage === 'brief', { fresh: fresh.stage, back: back.stage });
check('no page errors', errors.length === 0, errors);
console.log(results.join('\n'));
await browser.close(); server.kill(); process.exit(0);
