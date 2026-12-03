// Level 1 listening page (#183). Run: npm run check:t183 [outDir]
// From the main menu: the "Level 1 listening page" gym opens gyms/audio-l01.html. One row per cue of
// docs/audio/l01-tunnel-priorities.md, in the same order; every candidate clip loads and decodes (mono);
// the in-tunnel clips play (#215; the placeholders are gone); the volume / distance / echo controls reach the mix; the
// dread layer grows with the "time in the dark" slider; "◀ Main menu" goes back. No page errors.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { ROWS } from '../src/gyms/audioL01Data.js';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t183';
mkdirSync(out, { recursive: true });
const PORT = 4483;
const BASE = `http://localhost:${PORT}/`;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(120000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 480)); };

// The doc's cue titles, in order (the ranked table's rows, "never" excluded).
const doc = readFileSync('docs/audio/l01-tunnel-priorities.md', 'utf8');
const docRows = [...doc.matchAll(/^\|\s*(\d+)\s*\|\s*(must|should|could)\s*\|\s*([^|]+?)\s*\|/gm)].map((m) => ({ n: +m[1], tier: m[2], title: m[3] })).slice(0, ROWS.length);   // the ranked list (#215 adds a second table after it)

await page.goto(`${BASE}developer.html`);   // #221: the gyms are on the Developer page
await page.waitForSelector('#developer');
await Promise.all([page.waitForNavigation(), page.click('#gym-audio')]);
await page.waitForFunction(() => window.__audio);
const rows = await page.evaluate(() => [...document.querySelectorAll('.row')].map((r) => ({
  cue: r.dataset.cue, n: +r.querySelector('.n').textContent, tier: r.querySelector('.tier').textContent, title: r.querySelector('h2').textContent.replace(/^(must|should|could)/, ''),
  badge: r.querySelector('.badge')?.textContent ?? null, cands: r.querySelectorAll('.btns button[data-file]').length, inGame: [...r.querySelectorAll('.ingame button.pick')].map((b) => b.dataset.file).join('+') || null,
  hear: /Trigger:.*Hear it:/s.test(r.querySelector('.ingame')?.textContent ?? ''), where: /Planned for:/.test(r.querySelector('.meta').textContent), src: r.querySelector('.src').textContent })));
await page.screenshot({ path: `${out}/01-listening-page.png` });
check(`${ROWS.length} rows, numbered 1–${ROWS.length} in order, tiers matching the priorities doc`, rows.length === ROWS.length && rows.every((r, i) => r.n === i + 1)
  && (docRows.length === 0 || docRows.every((d, i) => rows[i]?.tier === d.tier)), { rows: rows.length, docRows: docRows.length });
check('each row says where it was planned, and (#215) whether it is in build, with its trigger and where to hear it', rows.every((r) => r.where && /in build|not yet/.test(r.badge) && r.hear), rows.map((r) => r.badge));
check('#213/#215: the creature cues show the clip the game plays',
  ['retreat-chitter:chitter-scuttle-a', 'wheel-reveal:breath-creak', 'edge-of-light:scrapes-a', 'notices:intake', 'flinch:hiss-spit', 'gone:far-scrape'].every((k) => rows.some((r) => `${r.cue}:${r.inGame}` === k)), rows.filter((r) => r.inGame).map((r) => `${r.cue}:${r.inGame}`));
check('1–3 candidates on every row but "silence on purpose" (a mix rule, with its own demo) and #267 presence (its set of 7), each with source and CC0 licence',
  rows.every((r) => (r.cue === 'silence' ? r.cands === 0 : r.cands >= 1 && r.cands <= (r.cue === 'presence' ? 7 : 3) && /CC0/.test(r.src))), rows.map((r) => r.cands).join(''));

const clips = await page.evaluate(() => __audio.loadAll());
check(`all ${clips.length} candidate clips load and decode, mono, 0.3–25 s`, clips.length >= 40 && clips.every((c) => c.ch === 1 && c.secs > 0.3 && c.secs < 25),
  clips.filter((c) => !(c.ch === 1 && c.secs > 0.3 && c.secs < 25)));
const credits = await page.evaluate(async () => { const out = []; for (const a of document.querySelectorAll('.src a[href$="CREDITS.md"]')) out.push((await fetch(a.href)).ok); return out; });
check('every row with clips links a CREDITS.md that is served', credits.length === ROWS.filter((r) => r.cands.length).length && credits.every(Boolean), credits.length);

// Play: placeholders, a one-shot, a loop.
await page.click('#cue-flinch .ingame button.pick');
await page.click('#cue-retreat-chitter button[data-file="chitter-scuttle-a"]');
await page.click('#cue-room-tone button[data-file="dungeon"]');
await page.waitForTimeout(400);
const p1 = await page.evaluate(() => ({ playing: __audio.playing, lit: [...document.querySelectorAll('button.playing')].map((b) => b.closest('.row').dataset.cue + ':' + (b.dataset.file || 'today')) }));
// (the placeholder chitter is 0.4 s long, so it may already be over)
check('the in-tunnel clip, a one-shot and a loop all play (buttons light up)', ['flinch:hiss-spit', 'retreat-chitter:chitter-scuttle-a', 'room-tone:dungeon'].every((k) => p1.lit.includes(k)), p1);
await page.screenshot({ path: `${out}/02-playing.png` });
await page.waitForTimeout(3000);
const p2 = await page.evaluate(() => __audio.playing);
check('one-shots finish on their own; the loop keeps going', p2 === 1, p2);
await page.click('#cue-room-tone button[data-file="dungeon"]');
check('pressing a loop again stops it', await page.evaluate(() => __audio.playing) === 0, null);

// Controls.
const c0 = await page.evaluate(() => __audio.controls);
await page.fill('#vol', '0.4'); await page.dispatchEvent('#vol', 'input');
await page.check('input[name=dist][value=far]'); await page.uncheck('#echo');
await page.waitForTimeout(400);
const c1 = await page.evaluate(() => __audio.controls);
check('volume, distance (far = duller, quieter) and echo off all reach the mix', c1.vol < 0.45 && c1.cutoff < 1000 && c1.cutoff < c0.cutoff && c1.dist < c0.dist && c1.wet < 0.01 && c0.wet > 0.4, { c0, c1 });
await page.check('input[name=dist][value=near]'); await page.check('#echo'); await page.fill('#vol', '0.9'); await page.dispatchEvent('#vol', 'input');

// Dread layer.
const mix = await page.evaluate(() => [0, 20, 60, 120].map((t) => __audio.dreadMix(t)));
check('dread layer: silent at 0 s, drone first, grain joins later, everything rises', mix[0].drone === 0 && mix[0].grain === 0 && mix[1].drone > 0.3 && mix[1].grain === 0
  && mix[2].grain > 0 && mix[3].drone >= mix[2].drone && mix[3].grain > mix[2].grain && mix[3].cutoff > mix[1].cutoff, mix);
await page.click('#dread-play');
await page.fill('#dark', '90'); await page.dispatchEvent('#dark', 'input');
await page.waitForTimeout(500);
const d1 = await page.evaluate(() => ({ ...__audio.dread, readout: document.getElementById('dark-readout').textContent }));
await page.locator('#cue-dread-layer').screenshot({ path: `${out}/03-dread-layer.png` });
check('"Play the layer" runs it and the slider moves it to 90 s in the dark', d1.on && d1.t === 90 && /90 s in the dark/.test(d1.readout), d1);
await page.click('#dread-play');
await page.click('#dread-grow');
await page.waitForTimeout(2000);
const d2 = await page.evaluate(() => __audio.dread);
check('"Grow it" starts from 0 and sweeps the time forward by itself', d2.on && d2.t > 3 && d2.t < 20, d2);
await page.click('#stop-all');
check('Stop all stops everything, the dread layer too', await page.evaluate(() => __audio.playing === 0 && !__audio.dread.on), null);

await page.click('#silence-demo');
await page.waitForTimeout(300);
check('silence on purpose: the duck demo plays', await page.evaluate(() => __audio.playing) === 1, null);
await page.click('#stop-all');

await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(300);
const narrow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
await page.screenshot({ path: `${out}/04-phone-width.png` });
check('fits a phone-width window without sideways scrolling', narrow, null);
await page.setViewportSize({ width: 1280, height: 900 });

await Promise.all([page.waitForNavigation(), page.click('#back-to-menu')]);
check('"◀ Main menu" goes back to the menu', !!(await page.waitForSelector('#main-menu')), null);

check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
