// #289 check: the signs on the main route. From the start to the heron junction, torch on, you pass an
// ordinary rat sign (droppings, a chewed paper nest, the RAT BAIT plate), the target's nest a few metres on,
// and its fur on a floor grate by the junction (glinting in the beam). Each can be looked at (E); the fur
// can be taken; each can be photographed as a clue, and the first clue photo says what kind it was. Tab
// keeps the notes; the target's signs pay at the exit inside the $250 ceiling.
// Run: node tools/check-t289.mjs [outDir]   (captures to outDir, default .ballast/media/t289)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildGrid, path, PLACES } from '../src/l01/tunnelLayout.js';
import { CLUES } from '../src/l01/clueTrail.js';
import { L01 } from '../src/l01/tutorialCareer.js';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t289';
mkdirSync(out, { recursive: true });
const results = [];
const ok = (name, pass, detail = '') => { results.push({ name, pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? `  ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`.slice(0, 700)); };
const SIGNS = ['rats', 'nest', 'fur'];

// 1. Layout: all three are on the walk from the start to the heron junction, in that order.
const g = buildGrid();
const route = path(g, PLACES.start, { x: 30, y: 10 }, { blocked: (x, y) => x === PLACES.entrance.x && y === PLACES.entrance.y });
const idx = (c) => route?.findIndex((r) => r.x === c.x && r.y === c.y) ?? -1;
const signs = SIGNS.map((id) => CLUES.find((c) => c.id === id));
ok('the three signs are on the main route from the start to the heron junction (the fur one step past it, before the tracks), in walking order', signs.every((c) => c && idx(c.at) >= 0) && signs.map((c) => idx(c.at)).every((v, i, a) => !i || v >= a[i - 1]), signs.map((c) => `${c?.id}@${c?.at.x},${c?.at.y}`).join(' '));
ok('field notes: the target\'s two signs and the ordinary one', signs[1].note.startsWith('The target\'s sign:') && signs[2].note.startsWith('The target\'s sign:') && signs[0].note === 'Ordinary: rats. Small droppings, shredded paper. Not what you\'re after.');
const allTraces = Object.values(L01.evidence).reduce((s, e) => s + e.cents, 0), bestPhoto = Math.round(250 * 0.01 * 35 * 1) * 100;
ok('every trace and the best creature photo together fit inside the $250 ceiling', allTraces + bestPhoto <= L01.ceilingCents, `$${(allTraces + bestPhoto) / 100} of $${L01.ceilingCents / 100}`);

// 2. In game.
const PORT = 4790;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&rows=540`);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
await page.evaluate(() => {
  const L = window.__l01;
  L.renderer.setAnimationLoop(null);
  for (const el of document.querySelectorAll('.l01-screen, #l01-gym, #back-to-menu')) el.style.display = 'none';
  L.input.locked = true;
  if (!L.flashlight.on) L.flashlight.toggle();
});
const snap = (name) => page.screenshot({ path: `${out}/${name}.png` });

// The walk: from the start down the stair passage to the junction, torch on, looking ahead. What comes up?
const walk = await page.evaluate(() => {
  const L = window.__l01, P = L.player, w = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
  const a = w(32, 3), b = w(32, 10), seen = new Set(), glint = [];
  for (let i = 0; i <= 400; i++) {
    const t = i / 400, x = a.x + 0.2, z = a.z + (b.z - a.z) * t;
    P.position.set(x, 0, z); P.velocity.set(0, 0, 0); P.yaw = 0 + Math.PI; P.pitch = -0.25;
    // glance at each side as you go, the way a player looks around with the torch
    if (i % 40 >= 20) P.yaw = Math.PI + (i % 80 < 40 ? 0.7 : -0.7);
    L.sim.step(); if (i % 10 === 0) L.sim.frame(1 / 6);
    if (L.target?.id) seen.add(L.target.id);
    if (L.clueTrail.glints.some((s) => s.visible)) glint.push(+t.toFixed(2));
  }
  return { prompts: [...seen], glintFrom: glint[0] ?? null, glintFrames: glint.length };
});
ok('walking down with the torch, the prompts come up for the rat sign and the nest', walk.prompts.includes('clue:rats') && walk.prompts.includes('clue:nest'), walk.prompts.join(', '));

/** Stand at (x, z), look at a point, run a moment. */
const lookFrom = (id, dx, dz, h = 1.6) => page.evaluate(({ id, dx, dz, h }) => {
  const L = window.__l01, c = L.clueTrail.clues.find((x) => x.id === id), P = L.player, p = c.pos;
  const x = p.x + dx, z = p.z + dz;
  P.yaw = Math.atan2(-(p.x - x), -(p.z - z)); P.pitch = Math.atan2(0.05 - h, Math.hypot(p.x - x, p.z - z));
  for (let i = 0; i < 8; i++) { P.position.set(x, 0, z); P.velocity.set(0, 0, 0); L.sim.step(); }
  L.sim.frame(0.1); L.renderer.render(L.scene, L.camera);
  return { target: L.target?.id ?? null, prompt: document.getElementById('l01-prompt').textContent, glint: L.clueTrail.glints.some((s) => s.visible) };
}, { id, dx, dz, h });
const press = () => page.evaluate(() => { const L = window.__l01; L.interact(); L.sim.step(); L.sim.frame(0); return { toast: document.getElementById('l01-toast').textContent }; });
const shoot = () => page.evaluate(() => {
  const L = window.__l01; L.sim.frame(0.016);
  Object.assign(L.photo, { enabled: true, raise: 1, cooldown: 0, lookSpeed: 0 }); L.photo.film = Math.max(L.photo.film, 1);
  const e = L.photo.snap(); L.sim.frame(0);
  const rec = e?.clueEvidence ?? null;
  return { result: e?.result, clue: rec?.source ?? null, Q: rec?.quality.Q ?? null, problems: rec?.quality.problems ?? null, toast: document.getElementById('l01-toast').textContent, label: document.getElementById('photo-label')?.textContent };
});

// The fur on its grate, from about 7 m east (the junction), torch on: the glint.
let v = await lookFrom('fur', 7, -0.6);
ok('the fur on its grate glints in the beam from about 7 m', v.glint, v);
await snap('fur-grate-glint-7m');
v = await lookFrom('fur', 7, -0.6); await page.evaluate(() => { const L = window.__l01; if (L.flashlight.on) L.flashlight.toggle(); L.sim.step(); });
const off = await page.evaluate(() => window.__l01.clueTrail.glints.some((s) => s.visible));
ok('no glint with the torch off', !off);
await page.evaluate(() => { const L = window.__l01; if (!L.flashlight.on) L.flashlight.toggle(); });

// Each sign: look closer (E). Stand on the passage side of it.
const STAND = { rats: [1.3, 0.2], nest: [-1.5, 0.1], fur: [0.3, -1.3] };
const said = {};
for (const id of SIGNS) {
  const c = CLUES.find((x) => x.id === id);
  v = await lookFrom(id, ...STAND[id]);
  ok(`${id}: E prompt to look closer`, v.target === `clue:${id}` && v.prompt.startsWith(c.look), v.target ?? 'none');
  await snap(`${id}-prompt`);
  const t = await press(); said[id] = t.toast;
  ok(`${id}: looking closer says what it is`, t.toast.startsWith(c.inspect.slice(0, 30)), t.toast.slice(0, 90));
  await snap(`${id}-inspected`);
}
ok('the nest says it is the target\'s; the rats say they are ordinary', /target's/.test(said.nest) && /Ordinary/.test(said.rats));

// Photograph the nest (the first clue photo says what kind it was), then the rat sign.
v = await lookFrom('nest', -2.4, 0.6);
const p1 = await shoot();
ok('the first clue photo (the nest) is graded as the target\'s sign, and says so', p1.clue?.id === 'nest' && p1.clue.origin === 'target' && /Clue photo: the target's sign \(its nest\)/.test(p1.toast) && /Grade:/.test(p1.toast), p1);
await snap('nest-clue-photo');
v = await lookFrom('rats', 2.2, 0.6);
const p2 = await shoot();
ok('a photo of the rat sign says it is ordinary and pays nothing', p2.clue?.id === 'rats' && p2.clue.origin === 'ordinary' && /ordinary rat sign/.test(p2.toast) && /pays nothing/.test(p2.toast), p2);
await snap('rats-clue-photo');

// Take the fur.
v = await lookFrom('fur', ...STAND.fur);
ok('fur: then an E prompt to bag it', v.target === 'take:fur', v.target ?? 'none');
const t = await press();
ok('fur: bagged', t.toast === CLUES.find((x) => x.id === 'fur').taken);
v = await lookFrom('fur', ...STAND.fur);
ok('fur: gone from the grate, nothing more to do there', v.target !== 'take:fur' && v.target !== 'clue:fur' && !v.glint, v.target ?? 'none');

// Tab: field notes.
const notes = await page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab' })); return document.getElementById('l01-notes').innerText; });
ok('Tab: the field notes keep all three', SIGNS.every((id) => notes.includes(CLUES.find((c) => c.id === id).note)), notes.slice(0, 400));
await snap('field-notes');
await page.evaluate(() => { document.getElementById('l01-notes').style.display = 'none'; });

// Out: the target's traces pay, inside the ceiling; the rat photo doesn't.
const paid = await page.evaluate(() => {
  const L = window.__l01; const before = L.career.ledger.cash;
  L.escape('the maintenance ladder');
  for (const el of document.querySelectorAll('.l01-screen')) el.style.display = el.id === 'l01-end' ? '' : 'none';
  const h = L.career.s.history.at(-1);
  return { kinds: h.evidence, paid: L.career.ledger.cash - before, end: document.getElementById('l01-end').innerText.slice(0, 900) };
});
ok('the fur sample and the nest photo pay at the exit, the rat photo doesn\'t', paid.kinds.includes('fur') && paid.kinds.includes('nestPhoto') && !paid.kinds.some((k) => /rat/.test(k)), paid.kinds.join(', '));
ok('inside the $250 ceiling', paid.paid <= L01.ceilingCents, `paid ${paid.paid}`);
await snap('debrief');
ok('no page errors', errors.length === 0, errors.join(' | '));
writeFileSync(`${out}/check-t289.json`, JSON.stringify({ results, walk, said, photos: { nest: p1, rats: p2 }, notes, paid }, null, 2));
await browser.close();
server.kill();
const failed = results.filter((r) => !r.pass).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
