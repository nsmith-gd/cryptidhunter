// L01 set-up and debrief (#164), in the real tunnel build (tunnel.html?gym, a fresh fixture career per run):
// the newsletter card opens a fresh attempt; climbing out shows the editor's debrief. Three runs: a grade-3
// photo plus the fur (larger payout, the Oro-Medonte lead, L02 unlocked), a grade-1 photo plus the fur (a
// small payout, not accepted, no lead), and fur only (the retry prompt, no lead). The photo is a staged
// frame (the creature placed in view, its record given a fixed quality) so each grade is reproducible.
// Run: npm run check:t164 [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t164';
mkdirSync(out, { recursive: true });
const PORT = 4447;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const results = [];
const check = (name, ok, s) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`);
const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

async function attempt({ Q = null, fur = false, name, setupShot = false }) {
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&seed=101`);
  await page.evaluate(() => { sessionStorage.clear(); });
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&seed=101`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');                                   // #177: the neighbour's sighting, then the newsletter
  const setup = await page.evaluate(() => ({ stage: __l01.overlayStage, text: document.querySelector('#l01-overlay').innerText, img: !!document.querySelector('.l01-news-img') }));
  if (setupShot) await page.screenshot({ path: `${out}/01-setup-the-newsletter-and-the-offer.png` });
  while (await page.evaluate(() => __l01.overlayStage === 'setup')) await page.click('#l01-overlay');
  const brief = await page.evaluate(() => ({ stage: __l01.overlayStage, text: document.querySelector('#l01-overlay').innerText.slice(0, 60) }));
  const res = await page.evaluate(({ Q, fur }) => {
    const L = __l01;
    L.renderer.setAnimationLoop(null);
    L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden');
    for (let i = 0; i < 30; i++) L.sim.step();
    if (Q != null) {
      // Stage the frame: the creature a few metres ahead in the torchlight, the view rendered, its thumbnail kept.
      const m = L.creature.ai.mesh, p = L.player.position, dir = { x: -Math.sin(L.player.yaw), z: -Math.cos(L.player.yaw) };
      m.visible = true; m.position.set(p.x + dir.x * (Q >= 60 ? 5 : 14), 0, p.z + dir.z * (Q >= 60 ? 5 : 14)); m.rotation.y = L.player.yaw;
      L.sim.frame(0);
      L.photo.records.push({ kind: 'creature', eventId: `sighting:t164:${Q}`, time: L.simTime, quality: { Q, diagnostic: Q >= 60, reasons: Q >= 60 ? ['clear and complete'] : ['too dark', 'too small or far to make out'] }, thumb: L.photo.thumbnail() });
    }
    if (fur) L.pack.furSample = { kind: 'fur', eventId: 'fur-t164' };
    L.escape('the maintenance ladder');
    const d = L.debrief;
    return { debrief: { accepted: d.accepted, grade: d.photo?.grade ?? null, photoCents: d.photo?.cents ?? 0, traces: d.traces, total: d.total, lead: !!d.lead, retry: !!d.retry, thumb: !!d.photo?.thumb },
      text: document.querySelector('#l01-end').innerText, cleared: L.career.s.cleared, unlocked: L.career.s.unlocked, cash: L.career.ledger.cash };
  }, { Q, fur });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${name}.png` });
  return { setup, brief, ...res };
}

const g3 = await attempt({ Q: 68, fur: true, name: '02-debrief-grade-3-photo-and-fur-the-lead', setupShot: true });
const g1 = await attempt({ Q: 25, fur: true, name: '03-debrief-grade-1-photo-not-accepted' });
const furOnly = await attempt({ fur: true, name: '04-debrief-fur-only-the-retry-prompt' });

check('set-up: a fresh attempt opens on the newsletter (the blurry sighting and the editor\'s offer), then the briefing', g3.setup.stage === 'setup' && /SOMETHING IN THE TUNNELS/.test(g3.setup.text) && /clear photograph/.test(g3.setup.text) && g3.setup.img && g3.brief.stage === 'brief' && /CABBAGETOWN/.test(g3.brief.text), { setup: g3.setup.text.slice(0, 120), brief: g3.brief });
check('grade-3 photo: the editor verifies it (grade shown), pays it and the fur as separate lines, and passes on the Oro-Medonte lead; L02 unlocks',
  g3.debrief.accepted && g3.debrief.grade === 3 && g3.debrief.photoCents === 7000 && g3.debrief.traces.length === 1 && g3.debrief.total === 10000 && g3.debrief.lead && /grade 3 of 4/.test(g3.text) && /Oro-Medonte/.test(g3.text) && g3.cleared && g3.unlocked.includes('L02') && g3.debrief.thumb,
  { debrief: g3.debrief, cleared: g3.cleared, unlocked: g3.unlocked });
check('a higher grade pays more: grade 3 photo pays more than grade 1', g3.debrief.photoCents > g1.debrief.photoCents && g1.debrief.photoCents > 0, { grade3: g3.debrief.photoCents / 100, grade1: g1.debrief.photoCents / 100 });
check('grade-1 photo: paid a little, but not accepted: no lead, the retry prompt, L02 stays locked', !g1.debrief.accepted && g1.debrief.grade === 1 && !g1.debrief.lead && g1.debrief.retry && /NOT ACCEPTED/.test(g1.text) && !g1.cleared && !g1.unlocked.includes('L02'), { debrief: g1.debrief, cleared: g1.cleared });
check('fur only: the fur is paid, the editor asks for a better photo (retry prompt), no lead, L02 locked', !furOnly.debrief.accepted && furOnly.debrief.grade === null && furOnly.debrief.total === 3000 && !furOnly.debrief.lead && furOnly.debrief.retry && /NOT ACCEPTED/.test(furOnly.text) && !/THE LEAD/.test(furOnly.text) && !furOnly.cleared && !furOnly.unlocked.includes('L02'), { debrief: furOnly.debrief, cleared: furOnly.cleared });
check('no page errors', errors.length === 0, errors.slice(0, 3));

writeFileSync(`${out}/results.txt`, results.join('\n') + '\n');
console.log(results.join('\n'));
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
