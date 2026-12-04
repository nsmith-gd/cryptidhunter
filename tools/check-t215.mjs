// What is in the build (#215). Run: npm run check:t215 [outDir]
// The listening page (gyms/audio-l01.html) and the priorities doc (docs/audio/l01-tunnel-priorities.md)
// now say, per cue, which clip the tunnel plays, what triggers it and where to hear it. This checks that
// what they say is what the game really plays: each row's clip(s) against the game's own sound tables
// (footsteps, tension, ambience, area sounds, creature voice, the ladder), that the files exist, that
// every must row reads 'in build' with a place you can walk to, and that the page shows it.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { ROWS } from '../src/gyms/audioL01Data.js';
import { FOOTSTEP_CUES } from '../src/l01/footsteps.js';
import { TENSION } from '../src/l01/tension.js';
import { AMBIENCE } from '../src/l01/tunnelAmbience.js';
import { AREA } from '../src/l01/areaSounds.js';
import { CREATURE_CUES } from '../src/l01/creatureVoice.js';
import { PRESENCE } from '../src/l01/creaturePresence.js';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t215';
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 700)); };

// What the game plays, as cue/file, from its own tables (and main.js for the ladder).
const main = readFileSync('src/l01/main.js', 'utf8');
const played = new Set([
  ...Object.values(FOOTSTEP_CUES).flatMap((c) => (c.files ?? [c.file]).map((f) => `${c.cue}/${f}`)),   // #265 one-shot lists
  `${TENSION.drone.cue}/${TENSION.drone.file}`, `${TENSION.grain.cue}/${TENSION.grain.file}`, `${TENSION.caveIn.cue}/${TENSION.caveIn.file}`,
  `${AMBIENCE.roomTone.cue}/${AMBIENCE.roomTone.file}`, `${AMBIENCE.drips.cue}/${AMBIENCE.drips.file}`,
  ...AREA.loops.map((l) => `${l.cue}/${l.file}`), `${AREA.steamHiss.cue}/${AREA.steamHiss.file}`,
  ...Object.values(CREATURE_CUES).map((c) => c.clip),
  ...Object.values(PRESENCE.modes).flatMap((m) => Object.keys(m.mix)).map((f) => `${PRESENCE.cue}/${f}`),   // #267
  ...[...main.matchAll(/cue: '([a-z0-9-]+)', file: '([a-z0-9-]+)'/g)].map((m) => `${m[1]}/${m[2]}`),
]);
const claims = ROWS.flatMap((r) => r.build.files.map((f) => `${r.cue}/${f}`));
const notPlayed = claims.filter((k) => !played.has(k));
check('every clip the page and doc say is in the tunnel is one the game plays (its own sound tables)', claims.length >= 20 && notPlayed.length === 0, { claims: claims.length, notPlayed });
const missing = claims.filter((k) => !existsSync(`public/audio/l01/${k}.ogg`));
check('and every one of those files exists', missing.length === 0, missing);
const musts = ROWS.filter((r) => r.tier === 'must');
check('every must row reads "in build" with a trigger and a place you can walk to', musts.every((r) => r.build.status === 'in build' && r.build.trigger && r.build.hear), musts.map((r) => `${r.n}:${r.build.status}`));
check('should/could rows are marked too ("in build" or "not yet")', ROWS.every((r) => ['in build', 'not yet'].includes(r.build.status)), ROWS.map((r) => r.build.status[0]).join(''));
check('the silence row is the mixing rule the game has (#212 silences)', ROWS.find((r) => r.cue === 'silence').build.files.length === 0 && TENSION.silences.collapse > 0 && TENSION.silences.culvert > 0 && TENSION.silences.reveal > 0, TENSION.silences);

const doc = readFileSync('docs/audio/l01-tunnel-priorities.md', 'utf8');
const docBuild = [...doc.matchAll(/^\| (\d+) \| (must|should|could) \| [^|]+ \| (in build|not yet) \| ([^|]+) \|/gm)].map((m) => ({ n: +m[1], status: m[3], clips: [...m[4].matchAll(/`([^`]+)`/g)].map((x) => x[1]) }));
check('the priorities doc has the "What\'s in the build" table, matching the page row by row', docBuild.length === ROWS.length
  && docBuild.every((d) => { const r = ROWS.find((x) => x.n === d.n); return r.build.status === d.status && r.build.files.map((f) => `${r.cue}/${f}`).join() === d.clips.join(); }), docBuild.length);
check('the doc no longer says the tunnel is silent or placeholders-only', !/three sounds are in the tunnel|silent today/.test(doc) && /\| Kind \| In build \(#215\) \|/.test(doc), null);

// The page.
const PORT = 4503;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(`http://localhost:${PORT}/gyms/audio-l01.html`);
  await page.waitForFunction(() => window.__audio);
  const rows = await page.evaluate(() => [...document.querySelectorAll('.row')].map((r) => ({
    cue: r.dataset.cue, tier: r.querySelector('.tier').textContent, badge: r.querySelector('.badge')?.textContent,
    picks: [...r.querySelectorAll('.ingame button.pick')].map((b) => b.dataset.file), ticked: [...r.querySelectorAll('.btns button.chosen')].map((b) => b.dataset.file),
    text: r.querySelector('.ingame')?.textContent ?? '' })));
  check(`page: ${ROWS.length} rows, each with an "in build" badge, trigger and "Hear it"`, rows.length === ROWS.length && rows.every((r) => r.badge === 'in build' && /Trigger:/.test(r.text) && /Hear it:/.test(r.text)), rows.map((r) => r.badge));
  check('page: the clip buttons in each row are the tunnel\'s, and that candidate is ticked', rows.every((r) => { const d = ROWS.find((x) => x.cue === r.cue); return r.picks.join() === d.build.files.join() && [...r.ticked].sort().join() === r.picks.filter((f) => d.cands.some((c) => c.file === f)).sort().join(); }), null);
  const tally = await page.textContent('#tally');
  check('page: the tally at the top', /must: 9 of 9 in build/.test(tally), tally);
  await page.screenshot({ path: `${out}/01-listening-page-in-build.png` });
  await page.evaluate(() => document.getElementById('cue-grate').scrollIntoView());
  await page.click('#cue-grate .ingame button.pick[data-file="traffic"]');
  await page.waitForTimeout(500);
  const lit = await page.evaluate(() => [...document.querySelectorAll('button.playing')].map((b) => b.dataset.file));
  check('page: pressing the in-tunnel clip plays it', lit.includes('traffic'), lit);
  await page.screenshot({ path: `${out}/02-grate-row-playing-the-tunnel-clip.png` });
} catch (e) {
  check('ran without throwing', false, String(e.stack ?? e).slice(0, 400));
}
check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
