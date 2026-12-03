// Opening story tells the truth (#251): New Career -> the four premise cards and the tunnel briefing.
// Nothing says the creature is "shy"; card 1's neighbour says it followed them up the stair; card 4 and
// the briefing say it knows you're there, follows you in the dark, gets bolder if crowded or unlit, can
// hurt you, and that holding still in the light may bring it out for the photo; and both give the
// survival stakes (cold, wet, hunger, thirst, the floor). Every text element on the cards is 13px+, and
// the cards fit 1920x1080 and 960x600. Run: npm run build && node tools/check-t251.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t251';
mkdirSync(out, { recursive: true });
const PORT = 4551;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
// A fresh browser context per New Career: the game checkpoints the trip on page close, so clearing
// storage and reloading would resume it instead.
const base = `http://localhost:${PORT}/tunnel.html`;
const errors = [];
let page;
const fresh = async (width, height) => { await page?.context().close(); page = await (await browser.newContext({ viewport: { width, height } })).newPage(); page.on('pageerror', (e) => errors.push(e.message)); await page.goto(`${base}?play`); await ready(); };
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 600)); };
const ready = () => page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
const card = () => page.evaluate(() => {
  const o = document.querySelector('#l01-overlay'), c = o.querySelector('.l01-premise, .l01-news, .l01-screen') ?? o;
  const r = c.getBoundingClientRect();
  // smallest font of any element that holds visible text of its own
  let min = 99, minAt = '';
  for (const el of o.querySelectorAll('*')) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own || !el.offsetParent && getComputedStyle(el).position !== 'fixed') continue;
    const px = parseFloat(getComputedStyle(el).fontSize);
    if (px < min) { min = px; minAt = `${el.className || el.tagName}: ${el.textContent.trim().slice(0, 30)}`; }
  }
  return { stage: __l01.overlayStage, text: o.innerText.replace(/\s+/g, ' '), min, minAt,
    onScreen: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth };
});

await fresh(1920, 1080);
await page.waitForTimeout(600);
const seen = [];
for (let i = 0; i < 4; i++) {
  seen.push(await card());
  await page.screenshot({ path: `${out}/0${i + 1}-card-${i + 1}-1080p.png` });
  await page.click('#l01-overlay'); await page.waitForTimeout(200);
}
const brief = await card();
await page.screenshot({ path: `${out}/05-briefing-1080p.png` });
const all = [...seen.map((c) => c.text), brief.text].join(' ');
check('four cards then the briefing', seen.every((c) => c.stage === 'setup') && brief.stage === 'brief', [...seen.map((c) => c.stage), brief.stage]);
check('nothing on the cards or briefing says "shy"', !/\bshy\b/i.test(all), all.match(/.{40}\bshy\b.{40}/i)?.[0]);
check('card 1: the neighbour says it followed them up the stair', /followed us up the stair/.test(seen[0].text), seen[0].text.slice(0, 200));
const c4 = seen[3].text;
check('card 4: it knows you are there and follows you in the dark', /knows you're there/.test(c4) && /follows you/.test(c4) && /dark/.test(c4), c4.slice(0, 200));
check('card 4: bolder if you crowd it or linger unlit, and it can hurt you', /bolder/.test(c4) && /[Cc]rowd/.test(c4) && /unlit/.test(c4) && /hurt you/.test(c4), null);
check('card 4: the rule still holds: still in the light and it may step out for the photo', /still in a pool of light/.test(c4) && /step out/.test(c4) && /right photo/i.test(c4), null);
check('card 4: survival stakes: cold, wet, hunger, thirst, on the floor', /cold/.test(c4) && /wet/.test(c4) && /[Hh]unger/.test(c4) && /thirst/.test(c4) && /floor/.test(c4) && /Get back out/.test(c4), null);
check('briefing: stalked (knows, follows in the dark, bolder, can hurt you) and the photo rule', /knows you're here/.test(brief.text) && /follows you/.test(brief.text) && /bolder/.test(brief.text) && /hurt you/.test(brief.text) && /still in a pool of light/.test(brief.text), brief.text.slice(0, 400));
check('briefing: the survival stakes line', /cold and wet/.test(brief.text) && /hunger and thirst/.test(brief.text) && /on the floor/.test(brief.text), null);
check('no text on any card smaller than 13px', seen.every((c) => c.min >= 13), seen.map((c) => `${c.min} ${c.minAt}`));
check('every card fits the screen at 1080p', seen.every((c) => c.onScreen), seen.map((c) => c.onScreen));
await fresh(960, 600);
await page.waitForTimeout(400);
const small = [];
for (let i = 0; i < 4; i++) { small.push(await card()); if (i === 3) await page.screenshot({ path: `${out}/06-card-4-960x600.png` }); await page.click('#l01-overlay'); await page.waitForTimeout(150); }
check('and at 960x600 too (on screen, 13px+)', small.every((c) => c.onScreen && c.min >= 13), small.map((c) => [c.onScreen, c.min]));
check('no page errors', errors.length === 0, errors);
await browser.close(); server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
