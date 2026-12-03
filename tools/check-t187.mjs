// L01 painted exit trail (#187), the director's check: New Career (main menu, real click) -> after the stair
// collapses, follow ONLY the floor arrows with the torch on (real movement: at each cell, look at the painted
// mark in that cell and walk the way it points). They must lead to the ladder without a wrong turn, never
// into a side branch. Captures the arrows in torchlight at the start, at each junction, and at the ladder.
// Run: npm run check:t187 [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t187';
mkdirSync(out, { recursive: true });
const PORT = 4455;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const results = [];
const check = (name, ok, s) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`);
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
// New Career from the main menu (a fresh save, so it starts straight away).
await page.goto(`http://localhost:${PORT}/`);
await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch { /* */ } });
await page.goto(`http://localhost:${PORT}/`);
await page.waitForSelector('#new-career', { timeout: 120000 });
await Promise.all([page.waitForNavigation({ timeout: 120000 }), page.click('#new-career')]);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
const landed = await page.evaluate(() => location.pathname);
await page.evaluate(() => {
  const L = window.__l01;
  L.renderer.setAnimationLoop(null);
  while (L.overlayStage === 'setup') document.querySelector('#l01-overlay').click();      // past the newsletter
  L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden');
  const W = 64, CELL = 4, g = L.layout.grid, P = L.player;
  const open = (x, y) => g[y * W + x] > 0;
  const toWorld = (c) => ({ x: (c.x - 32 + 0.5) * CELL, z: (c.y - 24 + 0.5) * CELL });
  const here = () => ({ x: Math.floor(P.position.x / CELL + 32), y: Math.floor(P.position.z / CELL + 24) });
  const bfs = (a, b) => {
    const prev = new Map(), key = (c) => c.y * W + c.x, q = [a]; prev.set(key(a), null);
    while (q.length) { const c = q.shift(); if (c.x === b.x && c.y === b.y) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = { x: c.x + dx, y: c.y + dy }; if (!open(n.x, n.y) || g[key(n)] >= 2 || prev.has(key(n))) continue; prev.set(key(n), c); q.push(n); } }
    const path = []; for (let c = b; c; c = prev.get(key(c))) path.unshift(c); return path;
  };
  window.T = {
    hold(keys) { L.input.keys.clear(); for (const k of keys) L.input.keys.add(k); },
    steps(n) { for (let i = 0; i < n; i++) L.sim.step(); },
    walkTo(cell) {
      for (const c of bfs(here(), cell).slice(1)) { const w = toWorld(c);
        for (let i = 0; i < 600; i++) { const dx = w.x - P.position.x, dz = w.z - P.position.z; if (Math.hypot(dx, dz) < 0.9) break; P.yaw = Math.atan2(-dx, -dz); P.pitch = -0.05; T.hold(['KeyW']); L.sim.step(); } }
      T.hold([]); T.steps(20);
    },
    /** Step toward a world point until the E prompt names `word` (or 4 s pass). */
    approach(p, word) {
      let prompt = '';
      for (let i = 0; i < 240 && !new RegExp(word).test(prompt); i++) {
        const dx = p.x - P.position.x, dz = p.z - P.position.z, d = Math.hypot(dx, dz);
        P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(p.y - 1.6, Math.max(0.3, d));
        T.hold(d > 1.3 ? ['KeyW'] : []); L.sim.step(); L.sim.frame(0); prompt = document.querySelector('#l01-prompt').textContent;
      }
      T.hold([]); return prompt;
    },
    pack: () => document.querySelector('#l01-pack').textContent,
    toast: () => document.querySelector('#l01-toast').textContent,
  };
});


const shot = async (name) => { await page.evaluate(() => window.__l01.sim.frame(0)); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${name}.png` }); };
// Wait for the collapse (walk a few metres down the tunnel, as you would), torch on.
const col = await page.evaluate(() => { const L = __l01; if (!L.flashlight.on) dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' })); T.walkTo({ x: 32, y: 5 }); for (let i = 0; i < 120 && !L.collapsed; i++) L.sim.step(); return L.collapsed; });
// Read the painted marks as a player sees them: one per cell (the chevron), with the way it points.
const caps = { '32,5': '01-after-the-collapse-first-arrows', '32,9': '02-heron-junction-exit-stencil-west', '14,9': '03-turn-south-to-the-pump-room', '14,22': '04-into-the-pump-room', '39,20': '05-lower-junction-exit-south', '40,31': '06-turn-east-at-the-bottom', '58,41': '07-the-ladder' };
const walk = [];
for (let guard = 0; guard < 200; guard++) {
  const st = await page.evaluate(() => {
    const L = __l01, P = L.player, here = { x: Math.floor(P.position.x / 4 + 32), y: Math.floor(P.position.z / 4 + 24) };
    const marks = L.exitTrail.group.children.filter((m) => m.name === 'exit-trail:chevron');
    const mark = marks.find((m) => m.userData.cell.x === here.x && m.userData.cell.y === here.y);
    return { here, dir: mark?.userData.dir ?? null, onRoute: L.exitTrail.route.some((c) => c.x === here.x && c.y === here.y) };
  });
  walk.push(st);
  const k = `${st.here.x},${st.here.y}`;
  if (caps[k]) { await page.evaluate((d) => { const L = __l01, P = L.player, v = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[d] ?? [0, 1]; P.yaw = Math.atan2(-v[0], -v[1]); P.pitch = -0.36; L.sim.step(); }, st.dir); await shot(caps[k]); delete caps[k]; }
  if (st.here.x === 58 && st.here.y >= 42) break;
  if (!st.dir) break;
  await page.evaluate((d) => { const v = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[d]; const P = __l01.player, c = { x: Math.floor(P.position.x / 4 + 32) + v[0], y: Math.floor(P.position.z / 4 + 24) + v[1] }; T.walkTo(c); }, st.dir);
}
const last = walk.at(-1), offRoute = walk.filter((w) => !w.onRoute);
check('New Career opens the tunnels, and the stair collapses as you set off', /tunnel\.html/.test(landed) && col, { landed, collapsed: col });
check('following only the floor arrows (torch on) leads to the exit ladder without a wrong turn or a side branch', last.here.x === 58 && last.here.y >= 42 && offRoute.length === 0 && walk.length > 50,
  { steps: walk.length, end: last.here, offRoute: offRoute.slice(0, 3) });
const stencils = await page.evaluate(() => __l01.exitTrail.marks.filter((m) => m.kind === 'stencil').map((m) => `${m.cell.x},${m.cell.y}${m.dir}`));
check('an EXIT stencil at each junction on the way, pointing the way out', ['32,10W', '14,10S', '40,20S', '40,32E', '52,32S'].every((s) => stencils.includes(s)), { stencils });
check('no page errors', errors.length === 0, errors.slice(0, 3));
writeFileSync(`${out}/results.txt`, results.join('\n') + '\n');
console.log(results.join('\n'));
await browser.close();
server.kill();
process.exit(results.some((x) => x.startsWith('FAIL')) ? 1 : 0);
