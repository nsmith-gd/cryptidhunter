// #125 check: the Level 1 clue trail can be followed from the start to the creature, each clue teaches
// its interaction with a light E prompt the first time, and two evidence types are collected and paid.
// Run: node tools/check-t125.mjs [outDir]   (saves captures of each stop to outDir, default .ballast/media/t125)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { buildGrid, path, PLACES } from '../src/l01/tunnelLayout.js';
import { CLUES, PRINT_PATH, TEACH } from '../src/l01/clueTrail.js';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t125';
mkdirSync(out, { recursive: true });
const results = [];
const ok = (name, pass, detail = '') => { results.push({ name, pass }); console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? `  ${detail}` : ''}`); };

// 1. Layout: every clue and the whole print line sit on the walk from the start to the pump room
// (the creature's first, guaranteed showing), with the entrance stair collapsed behind you.
const g = buildGrid();
const route = path(g, PLACES.start, PLACES.pumpRoom, { blocked: (x, y) => x === PLACES.entrance.x && y === PLACES.entrance.y });
const onRoute = (c) => route?.some((r) => r.x === c.x && r.y === c.y);
ok('route from the start to the pump room exists', !!route, route ? `${route.length} cells` : '');
ok('every clue is on that route, in walking order', CLUES.every((c) => onRoute(c.at)) &&
  CLUES.map((c) => route.findIndex((r) => r.x === c.at.x && r.y === c.at.y)).every((v, i, a) => i === 0 || v > a[i - 1]));
ok('the print line follows the route', PRINT_PATH.every(onRoute));

// 2. In game: walk the stops, look closer, take what can be taken.
const PORT = 4725;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/tunnel.html?gym&seed=101&rows=540`);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
await page.evaluate(() => {
  const L = window.__l01;
  L.renderer.setAnimationLoop(null);
  for (const el of document.querySelectorAll('.l01-screen, #l01-gym, #back-to-menu')) el.style.display = 'none';
  L.input.locked = true;
  if (!L.flashlight.on) L.flashlight.toggle();
});
/** Stand `back` m from a clue (on the tunnel side), face it, and run the game a moment. */
const visit = (id, back = 1.6) => page.evaluate(({ id, back }) => {
  const L = window.__l01, c = L.clueTrail.clues.find((x) => x.id === id), P = L.player;
  const p = c.pos, n = c.wall ? { N: [0, 1], S: [0, -1], W: [1, 0], E: [-1, 0] }[c.wall] : [1, 0];
  const x = p.x + n[0] * back, z = p.z + n[1] * back;
  P.yaw = Math.atan2(-(p.x - x), -(p.z - z));
  P.pitch = Math.atan2(p.y - 1.6, Math.hypot(p.x - x, p.z - z));
  for (let i = 0; i < 6; i++) { P.position.set(x, 0, z); L.sim.step(); }
  L.sim.frame(0);
  return { target: L.target?.id ?? null, prompt: document.getElementById('l01-prompt').innerHTML };
}, { id, back });
const press = () => page.evaluate(() => { const L = window.__l01; L.interact(); L.sim.step(); L.sim.frame(0); return { toast: document.getElementById('l01-toast').textContent }; });
const snap = (name) => page.screenshot({ path: `${out}/${name}.png` });

// The print line, looking west from the junction.
await page.evaluate(() => {
  const L = window.__l01, P = L.player, w = (c) => ({ x: (c.x - 32 + 0.5) * 4, z: (c.y - 24 + 0.5) * 4 });
  const a = w({ x: 32, y: 10 }), b = w({ x: 26, y: 10 });
  P.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); P.pitch = -0.35;
  for (let i = 0; i < 6; i++) { P.position.set(a.x, 0, a.z); L.sim.step(); }
  L.sim.frame(0);
});
await snap('l01-clue-trail-01-prints-from-junction');

const taught = new Set();
let shot = 2;
for (const c of CLUES) {
  let v = await visit(c.id, c.wall ? 1.4 : 1.2);
  const teach = c.take ? 'inspect' : taught.has('inspect') ? 'note' : 'inspect';
  ok(`${c.id}: E prompt to look closer`, v.target === `clue:${c.id}` && v.prompt.includes(c.look.replace('·', '·')), v.target ?? 'no target');
  ok(`${c.id}: light line ${taught.has(teach) ? 'not repeated' : `"${teach}" shown the first time`}`, taught.has(teach) ? !v.prompt.includes('<small>') : v.prompt.includes(TEACH[teach]));
  await snap(`l01-clue-trail-0${shot++}-${c.id}-prompt`);
  const t = await press();
  taught.add('inspect'); if (!c.take) taught.add('note');
  ok(`${c.id}: looking closer says what it is`, t.toast.startsWith(c.inspect.slice(0, 30)));
  await snap(`l01-clue-trail-0${shot++}-${c.id}-inspected`);
  if (c.take) {
    v = await visit(c.id, c.wall ? 1.4 : 1.2);
    ok(`${c.id}: then an E prompt to take it`, v.target === `take:${c.id}`, v.target ?? 'no target');
    ok(`${c.id}: light line ${taught.has('take') ? 'not repeated' : '"take" shown the first time'}`, taught.has('take') ? !v.prompt.includes('<small>') : v.prompt.includes(TEACH.take));
    const t2 = await press(); taught.add('take');
    ok(`${c.id}: taken`, t2.toast === c.taken);
    v = await visit(c.id, c.wall ? 1.4 : 1.2);
    ok(`${c.id}: nothing more to do there`, v.target !== `take:${c.id}` && v.target !== `clue:${c.id}`);
  }
}
const pk = await page.evaluate(() => { const p = window.__l01.pack; return { track: p.trackSketch, hair: p.hairSample, clues: p.clues, packLine: document.getElementById('l01-pack').textContent }; });
ok('two evidence types collected (track sketch, hair sample)', pk.track?.kind === 'track' && pk.hair?.kind === 'hair', JSON.stringify([pk.track?.eventId, pk.hair?.eventId]));
ok('the pack line shows them', pk.packLine.includes('sketchbook: track') && pk.packLine.includes('black hair'));
const notes = await page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab' })); return document.getElementById('l01-notes').innerHTML; });
ok('field notes keep all four clues', CLUES.every((c) => notes.includes(c.note.slice(0, 20))));
await page.evaluate(() => { document.getElementById('l01-notes').style.display = 'none'; });

// 3. The end of the trail: walk on south into the pump room; the creature shows itself.
const reveal = await page.evaluate(() => {
  const L = window.__l01, P = L.player, w = (c) => ({ x: (c.x - 32 + 0.5) * 4, z: (c.y - 24 + 0.5) * 4 });
  const a = w({ x: 14, y: 21 }), b = w({ x: 14, y: 24 });
  P.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); P.pitch = -0.05;
  let seen = null;
  for (let i = 0; i < 60 * 6 && !seen; i++) {
    const t = Math.min(1, i / 240);
    P.position.set(a.x, 0, a.z + (b.z - a.z) * 0.45 * t); L.sim.step();
    seen = L.trace.find((e) => e.type === 'creature-reveal') ?? null;
  }
  for (let i = 0; i < 30; i++) L.sim.step();
  L.sim.frame(0);
  return seen;
});
ok('walking on from the chalk note, the creature shows itself in the pump room', !!reveal, reveal ? `at ${reveal.distance} m` : '');
await snap(`l01-clue-trail-${String(shot++).padStart(2, '0')}-creature-at-trail-end`);

// 4. Out with them: both pay at the debrief (inside the $250 ceiling).
const paid = await page.evaluate(() => { const L = window.__l01; L.escape('the maintenance ladder'); for (const el of document.querySelectorAll('.l01-screen')) el.style.display = el.id === 'l01-end' ? '' : 'none'; const h = L.career.s.history.at(-1); return { kinds: h?.evidence ?? [], debrief: document.body.innerText.includes('Track sketch') && document.body.innerText.includes('Hair sample') }; });
ok('the escape settles the track sketch and the hair sample', paid.kinds.includes('track') && paid.kinds.includes('hair'), JSON.stringify(paid.kinds));
ok('the debrief lists them', paid.debrief);
await snap(`l01-clue-trail-${String(shot++).padStart(2, '0')}-debrief`);
ok('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
server.kill();
const failed = results.filter((r) => !r.pass).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
