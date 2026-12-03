// #269 checks: the listening page matches the re-ranked priorities doc row by row (number, tier, badge), every
// candidate clip loads (including clips kept in another cue's folder), the top five play in order, and the
// tone rule shows. Saves .ballast/media/t269/t269-listening-page.png (+ -top-five.png).
// Run: npm run build && node tools/check-t269.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = '.ballast/media/t269', PORT = 4869; mkdirSync(out, { recursive: true });
const doc = readFileSync('docs/audio/l01-tunnel-priorities.md', 'utf8');
const docRows = [...doc.matchAll(/^\|\s*(\d+)\s*\|\s*(must|should|could)\s*\|\s*([^|]+?)\s*\|.*\|\s*\*\*(in build|not yet)/gm)].map((m) => ({ n: +m[1], tier: m[2], status: m[4] }));
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 1500 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
let fails = 0; const check = (name, ok, info) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info !== undefined ? ' ' + JSON.stringify(info) : ''}`); };
await page.goto(`http://localhost:${PORT}/`);
await page.waitForFunction(() => window.__menu, null, { timeout: 60000 }).catch(() => {});
const menuHas = await page.evaluate(() => [...document.querySelectorAll('a,button')].some((a) => /Level 1 listening page/.test(a.textContent)));
await page.goto(`http://localhost:${PORT}/gyms/audio-l01.html`);
await page.waitForFunction(() => window.__audio, null, { timeout: 60000 });
const rows = await page.evaluate(() => [...document.querySelectorAll('.row')].map((r) => ({ n: +r.querySelector('.n').textContent, tier: r.querySelector('.tier').textContent, badge: r.querySelector('.badge')?.textContent, cue: r.dataset.cue })));
check('23 rows, numbered in order', rows.length === 23 && rows.every((r, i) => r.n === i + 1), rows.length);
check('each row matches the doc: number, tier and in-build badge', docRows.length === 23 && docRows.every((d, i) => rows[i].tier === d.tier && rows[i].badge === d.status), { doc: docRows.length });
check('top five: presence, footsteps, dread, room tone, the reveal', rows.slice(0, 5).map((r) => r.cue).join() === 'presence,footsteps-walk,dread-layer,room-tone,wheel-reveal', rows.slice(0, 5).map((r) => r.cue));
check('the tone rule is on the page', await page.evaluate(() => /dread and presence over shocks/i.test(document.getElementById('tone-rule').textContent)));
const clips = await page.evaluate(() => window.__audio.loadAll());
check(`all ${clips.length} candidate clips load and decode`, clips.length >= 45 && clips.every((c) => c.secs > 0.3), clips.length);
await page.screenshot({ path: `${out}/t269-listening-page.png` });
// Press the top five in order (the first button in each row), as the director will.
const played = [];
for (let i = 0; i < 5; i++) {
  const row = page.locator('.row').nth(i), btn = row.locator('.btns button[data-file]').first();
  await row.scrollIntoViewIfNeeded(); await btn.click(); await page.waitForTimeout(700);
  played.push(await page.evaluate(() => window.__audio.playing)); await page.locator('#stop-all').click();
}
check('each of the top five plays when pressed', played.every((n) => n >= 1), played);
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: `${out}/t269-listening-page-top-five.png`, clip: { x: 0, y: 0, width: 1200, height: 1100 } });
check('no page errors', errors.length === 0, errors);
await browser.close(); server.kill();
process.exit(fails ? 1 : 0);
