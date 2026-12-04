// #296 check: the signs at the heron junction teach the rule before the reveal. In Play Level 1
// (tunnel.html?play, the built game), look closer (E) at the rat sign, the target's nest and its prints,
// then open the field notes (Tab): each says target or ordinary, and the target's two mention the light.
// Run: npm run build && node tools/check-t296.mjs [outDir]   (captures, default .ballast/media/t296)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { CLUES } from '../src/l01/clueTrail.js';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t296';
mkdirSync(out, { recursive: true });
let failed = false;
const ok = (name, pass, detail = '') => { if (!pass) failed = true; console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? `  ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`.slice(0, 600)); };
const IDS = ['rats', 'nest', 'tracks'];
const note = (id) => CLUES.find((c) => c.id === id).note;
ok('rat sign note: ordinary, not the target', /^Ordinary:/.test(note('rats')) && /ordinary rat, not the target/.test(note('rats')), note('rats'));
ok('nest note: the target\'s, built in the dark facing the light', /^The target's sign:/.test(note('nest')) && /dark/.test(note('nest')) && /where light ends/.test(note('nest')), note('nest'));
ok('prints note: the target\'s, stop where the lamp light starts and go round it', /^The target's sign:/.test(note('tracks')) && /lamp light starts/.test(note('tracks')) && /round it/.test(note('tracks')), note('tracks'));

const PORT = 4796;
const server = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', shell: process.platform === 'win32' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/tunnel.html?play`);
await page.waitForFunction(() => window.__l01?.warmup?.ready, null, { timeout: 180000 });
await page.evaluate(() => {
  const L = window.__l01;
  L.renderer.setAnimationLoop(null);
  for (const el of document.querySelectorAll('.l01-screen, #back-to-menu')) el.style.display = 'none';
  L.input.locked = true;
  if (!L.flashlight.on) L.flashlight.toggle();
});
const snap = (name) => page.screenshot({ path: `${out}/${name}.png` });
// Stand near the sign, look at it, until the E prompt for it comes up (a ring of spots round it).
const lookAt = (id) => page.evaluate((id) => {
  const L = window.__l01, c = L.clueTrail.clues.find((x) => x.id === id), P = L.player, p = c.pos;
  for (const r of [1.4, 1.1, 1.8]) for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
    P.yaw = Math.atan2(-(p.x - x), -(p.z - z)); P.pitch = Math.atan2(0.05 - 1.6, r);
    for (let i = 0; i < 4; i++) { P.position.set(x, 0, z); P.velocity.set(0, 0, 0); L.sim.step(); }
    L.sim.frame(0.05);
    if (L.target?.id === `clue:${id}`) return { target: L.target.id, prompt: document.getElementById('l01-prompt').textContent };
  }
  return { target: L.target?.id ?? null };
}, id);
for (const id of IDS) {
  const v = await lookAt(id);
  ok(`${id}: E prompt to look closer`, v.target === `clue:${id}`, v);
  const t = await page.evaluate(() => { const L = window.__l01; L.interact(); L.sim.step(); L.sim.frame(0); return document.getElementById('l01-toast').textContent; });
  ok(`${id}: looking closer says what it is`, t.length > 20, t.slice(0, 200));
  await snap(`${id}-inspected`);
}
const notes = await page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab' })); window.__l01.sim.frame(0); return document.getElementById('l01-notes').innerText; });
ok('Tab: the field notes hold all three, each marked target or ordinary', IDS.every((id) => notes.includes(note(id))), notes.slice(0, 500));
await snap('field-notes');
ok('no page errors', !errors.length, errors.join(' | '));
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
