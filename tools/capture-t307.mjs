// #307 Captures: the L1 results screen (after a run, with and without an accepted photo) and the
// outdoor start screen's "choose your hunt" list. Run: node tools/capture-t307.mjs <prefix> [outDir]
// (prefix: before | after). Layout and look only; the numbers come from a real escape.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const prefix = process.argv[2] || 'after';
const out = process.argv[3] || '.ballast/media/t307';
mkdirSync(out, { recursive: true });
const PORT = 4807;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [], notes = {};

// The results screen after a run (?play&survival=fast), escaping by the ladder.
for (const [name, withPhoto] of [['debrief-no-photo', false], ['debrief-accepted', true]]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/tunnel.html?play&survival=fast`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  notes[name] = await page.evaluate(({ withPhoto }) => {
    const L = window.__l01;
    L.renderer.setAnimationLoop(null);
    if (withPhoto) {
      // A good creature photo on the roll (a real frame of the tunnel as its thumbnail).
      L.renderer.render(L.scene, L.camera);
      const thumb = L.renderer.domElement.toDataURL('image/jpeg', 0.7);
      L.pack.furSample = { kind: 'fur', eventId: 'fur-capture' };
      L.photo.records.push({ id: 'L01-F3', kind: 'creature', type: 'EV03', typeName: 'Creature photograph', family: 'Imagery', source: { kind: 'creature', id: 'tunnel-monster', actual: 'the tunnel creature' },
        eventId: 'sighting:tunnel-monster:120', attemptId: 'L01', time: 120, location: { x: 0, z: 0 }, frame: 3, thumb,
        quality: { C: 0.9, I: 0.8, K: 0.9, P: 0.85, integrity: 1, Q: 68, light: 0.7, steadiness: 1, problems: [], diagnostic: true } });
    }
    L.escape('the maintenance ladder');
    for (const el of document.querySelectorAll('.l01-screen')) if (el.id !== 'l01-end') el.classList.add('hidden');
    const e = document.getElementById('l01-end');
    return { text: e.innerText.slice(0, 1200) };
  }, { withPhoto });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${prefix}-${name}.png` });
  await page.close();
}

// The outdoor start screen: CHOOSE YOUR HUNT.
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/index.html?outdoor`);
  await page.waitForSelector('#map-picker', { timeout: 120000 });
  await page.waitForTimeout(1500);
  notes.huntList = await page.evaluate(() => {
    const el = document.getElementById('map-picker'); el.scrollIntoView({ block: 'center' });
    return { text: el.innerText, locked: [...el.querySelectorAll('button[disabled]')].map((b) => b.dataset.id) };
  });
  await page.screenshot({ path: `${out}/${prefix}-hunt-list.png` });
  const box = await page.evaluate(() => { const r = document.getElementById('map-picker').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  await page.screenshot({ path: `${out}/${prefix}-hunt-list-close.png`, clip: { x: Math.max(0, box.x - 20), y: Math.max(0, box.y - 20), width: Math.min(1280, box.width + 40), height: Math.min(900 - Math.max(0, box.y - 20), box.height + 40) } });
  await page.close();
}
writeFileSync(`${out}/${prefix}-capture.json`, JSON.stringify({ notes, errors }, null, 2));
console.log(JSON.stringify({ notes, errors }, null, 2).slice(0, 3000));
await browser.close(); server.kill();
