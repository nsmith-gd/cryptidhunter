// Title screen with four entries; the quick test and gyms on a Developer page (#221). Run after `npm run build`: npm run check:t221
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const PORT = 4527;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [], results = [];
page.on('pageerror', (e) => errors.push(e.message));
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 400)); };
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
const out = process.argv[2] ?? '.';
const BASE = `http://localhost:${PORT}/`;
const title = () => page.evaluate(() => ({
  entries: [...document.querySelectorAll('#main-menu .box > .big')].map((b) => ({ id: b.id, text: b.innerText.split('\n')[0].trim(), sub: b.querySelector('small')?.innerText ?? '', disabled: b.classList.contains('disabled') })),
  focus: document.activeElement?.id, links: [...document.querySelectorAll('#main-menu a, #main-menu button')].map((a) => a.id),
  dev: (() => { const d = document.getElementById('developer-link'); if (!d) return null; const r = d.getBoundingClientRect(); return { right: Math.round(innerWidth - r.right), bottom: Math.round(innerHeight - r.bottom), font: getComputedStyle(d).fontSize }; })(),
  text: document.getElementById('main-menu').innerText }));
try {
  // No save: Continue greyed, New career focused.
  await page.goto(BASE); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.goto(BASE);
  await page.waitForSelector('#main-menu');
  const t0 = await title();
  await page.screenshot({ path: `${out}/title-no-career.png` });
  check('the title shows the name, the tagline and four stacked entries: Continue, New career, Settings, Quit',
    t0.entries.map((e) => e.text).join('|') === 'CONTINUE|NEW CAREER|SETTINGS|QUIT' && /CRYPTID HUNTER/.test(t0.text) && /under the park/.test(t0.text), t0.entries);
  check('no save: Continue is greyed ("no career yet") and New career has focus', t0.entries[0].disabled && /no career yet/.test(t0.entries[0].sub) && t0.focus === 'new-career', { e: t0.entries[0], focus: t0.focus });
  check('no quick test, gym heading or gym list on the title; a small Developer link in the corner',
    !/quick test|TEST AREAS|gym/i.test(t0.text) && t0.links.join() === 'continue-career,new-career,open-settings,quit-game,developer-link' && t0.dev && t0.dev.right < 40 && t0.dev.bottom < 40 && parseFloat(t0.dev.font) <= 12, { links: t0.links, dev: t0.dev });
  // Arrow keys: down from New career -> Settings -> Quit -> wraps to New career (Continue greyed is skipped); up goes back.
  const seq = [];
  for (const k of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp']) { await page.keyboard.press(k); seq.push(await page.evaluate(() => document.activeElement.id)); }
  check('arrow keys move between entries (skipping a greyed Continue)', seq.join() === 'open-settings,quit-game,new-career,quit-game', seq);
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter');
  const settingsOpen = await page.waitForSelector('#settings-view', { timeout: 5000 }).then(() => true, () => false);
  check('Enter picks the focused entry (Settings opens)', settingsOpen, null);
  await page.keyboard.press('Escape');

  // With a save: Continue shows cash · place and has focus.
  await page.evaluate(() => { document.getElementById('new-career').click(); });
  await page.waitForURL(/tunnel\.html/, { timeout: 30000 }).catch(() => {});
  await page.goto(BASE); await page.waitForSelector('#main-menu');
  const t1 = await title();
  await page.screenshot({ path: `${out}/title-with-career.png` });
  check('with a career: Continue shows cash · place and has focus', !t1.entries[0].disabled && /\$.*·/.test(t1.entries[0].sub) && t1.focus === 'continue-career', { e: t1.entries[0], focus: t1.focus });
  await page.keyboard.press('ArrowDown');
  check('arrow down from Continue goes to New career', await page.evaluate(() => document.activeElement.id) === 'new-career', null);

  // The Developer page.
  await Promise.all([page.waitForNavigation(), page.click('#developer-link')]);
  await page.waitForSelector('#developer');
  const d = await page.evaluate(() => ({ items: [...document.querySelectorAll('#developer a.entry')].map((a) => ({ id: a.id, href: a.getAttribute('href'), sub: a.querySelector('small')?.innerText ?? '' })), back: document.getElementById('dev-back')?.getAttribute('href') }));
  await page.screenshot({ path: `${out}/developer-page.png`, fullPage: true });
  check('the Developer page lists the quick test (tunnel.html?play) and every gym with its description, and ◀ Title goes to ./',
    d.items[0]?.href === 'tunnel.html?play' && d.items.filter((i) => i.id.startsWith('gym-')).length === 7 && d.items.every((i) => i.sub.length > 10) && d.back === './', d);
  await Promise.all([page.waitForNavigation(), page.click('#dev-back')]);
  check('◀ Title brings you back to the title', !!(await page.waitForSelector('#main-menu', { timeout: 10000 }).catch(() => null)), null);
} catch (e) { check('no exception', false, String(e)); }
check('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close(); server.kill();
const fails = results.filter((x) => x.startsWith('FAIL')).length;
console.log(`\n${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
