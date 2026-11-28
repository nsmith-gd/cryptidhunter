// Level 1 (Cabbagetown tunnels) playtest pass (#161): plays the level end to end in the real build the way
// a player would: from the main menu to the tunnel, the dark start, the torch, the landmarks and
// painted signs, the lunch, the cold culvert and the fur trace, warming up, trying for the creature
// photo, and out up the ladder. Real movement (held keys, aim) cell by cell along the tunnel grid; no
// teleports except where noted. Writes a screenshot per checklist step and run.json (checklist results,
// timings, the event trace) for the feedback log. This is the automated "play" step of the cycle in
// docs/playtest/l01-cycle.md; a human pass follows the same checklist.
// Run: npm run build && node tools/playtest-l01.mjs [outDir] [seed]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t161';
const seed = Number(process.argv[3]) || 101;
mkdirSync(out, { recursive: true });
const PORT = 4445;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const run = { seed, steps: {}, notes: [] };
const shot = async (name) => { await page.evaluate(() => window.__l01?.sim.frame(0)); await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${name}.png` }); };

// ---- C1 reach the tunnel from the main menu ----------------------------------------------------------
await page.goto(`http://localhost:${PORT}/`);
await page.waitForTimeout(4000);
await page.screenshot({ path: `${out}/c1-main-menu.png` });
const menu = await page.evaluate(() => {
  const play = [...document.querySelectorAll('a,button')].find((x) => /play level 1/i.test(x.textContent));   // #160's button
  const a = play ?? [...document.querySelectorAll('a')].find((x) => /tunnel\.html/.test(x.getAttribute('href') ?? ''));
  if (!a) return { link: false };
  const r = a.getBoundingClientRect();
  return { link: true, text: a.textContent.trim(), visible: r.width > 0 && r.top >= 0 && r.bottom <= innerHeight, top: Math.round(r.top), viewport: innerHeight,
    otherButtons: [...document.querySelectorAll('#overlay button')].length };
});
run.steps.c1 = menu;
// Follow the link (a fresh career: clear any save first so this is a first attempt).
await page.evaluate(() => { try { localStorage.clear(); } catch { /* */ } });
await page.goto(`http://localhost:${PORT}/tunnel.html?seed=${seed}`);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/c1-tunnel-briefing.png` });
run.steps.c1.briefing = await page.evaluate(() => document.querySelector('#l01-overlay')?.innerText.slice(0, 900));

// ---- start: take the sim over (headless can't pointer-lock), then play by held keys ---------------
await page.evaluate(() => {
  const L = window.__l01;
  L.renderer.setAnimationLoop(null);                      // drive the clock ourselves
  L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden');
  L.trace.push({ t: 0, type: 'attempt-start', note: 'playtest harness' });
  const W = 64, H = 48, CELL = 4, g = L.layout.grid;
  const open = (x, y) => x >= 0 && y >= 0 && x < W && y < H && g[y * W + x] > 0;
  const toWorld = (c) => ({ x: (c.x - W / 2 + 0.5) * CELL, z: (c.y - H / 2 + 0.5) * CELL });
  const toCell = (x, z) => ({ x: Math.floor(x / CELL + W / 2), y: Math.floor(z / CELL + H / 2) });
  const bfs = (a, b, avoidDeep = true) => {
    const prev = new Map(), key = (c) => c.y * W + c.x, q = [a]; prev.set(key(a), null);
    while (q.length) {
      const c = q.shift(); if (c.x === b.x && c.y === b.y) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = { x: c.x + dx, y: c.y + dy };
        if (!open(n.x, n.y) || prev.has(key(n)) || (avoidDeep && g[key(n)] === 3 && !(n.x === b.x && n.y === b.y))) continue;
        prev.set(key(n), c); q.push(n);
      }
    }
    const path = []; for (let c = b; c; c = prev.get(key(c))) path.unshift(c);
    return path[0]?.x === a.x && path[0]?.y === a.y ? path : null;
  };
  const P = L.player;
  window.PT = {
    toWorld, toCell, bfs,
    hold(keys) { L.input.keys.clear(); for (const k of keys) L.input.keys.add(k); },
    step(n = 1, watch) { for (let i = 0; i < n; i++) { L.sim.step(); watch?.(); if (L.ended) return; } },
    here() { return toCell(P.position.x, P.position.z); },
    /** Walk the grid route to a cell with real movement. watch() runs each step; return true to stop early. */
    walkTo(cell, { watch, avoidDeep = true, maxSecs = 240, crouch = false } = {}) {
      const path = bfs(this.here(), cell, avoidDeep) ?? bfs(this.here(), cell, false); if (!path) return { ok: false, why: 'no path' };
      let steps = 0;
      for (const c of path.slice(1)) {
        const w = toWorld(c);
        for (let i = 0; i < 60 * 8; i++) {
          const dx = w.x - P.position.x, dz = w.z - P.position.z;
          if (Math.hypot(dx, dz) < 0.9) break;
          P.yaw = Math.atan2(-dx, -dz); P.pitch = crouch ? -0.6 : -0.05; this.hold(crouch ? ['KeyW', 'ControlLeft'] : ['KeyW']); L.sim.step(); steps++;
          if (watch?.() || L.ended || steps > maxSecs * 60) { this.hold([]); return { ok: !L.ended, stopped: true, secs: +(steps / 60).toFixed(1) }; }
        }
      }
      this.hold([]); return { ok: true, secs: +(steps / 60).toFixed(1) };
    },
    face(x, z, pitch = -0.05) { P.yaw = Math.atan2(-(x - P.position.x), -(z - P.position.z)); P.pitch = pitch; },
    key(code) { dispatchEvent(new KeyboardEvent('keydown', { code })); },
    state() {
      return { t: +L.simTime.toFixed(1), cell: this.here(), core: +L.thermo.core.toFixed(2), band: L.thermo.band, wet: Math.round(L.thermo.wetness), hunger: Math.round(L.nutrition.energy),
        hungerBand: L.nutrition.band, health: Math.round(L.health), torch: L.flashlight.on, collapsed: L.collapsed, creature: L.creature.cryptid?.state ?? L.creature.state ?? null, photos: L.photo.records.length };
    },
  };
});
await page.evaluate(() => PT.step(30));
const start = await page.evaluate(() => ({ ...PT.state(), prompt: document.querySelector('#l01-prompt').textContent, hud: document.querySelector('#l01-hud').innerText, pack: document.querySelector('#l01-pack').innerText }));
run.steps.start = start;
await shot('c2-the-start-in-the-dark');

// ---- C4 torch: on and off at the start ---------------------------------------------------------------
await page.evaluate(() => { if (!window.__l01.flashlight.on) PT.key('KeyF'); PT.step(10); });
const torchOn = await page.evaluate(() => window.__l01.flashlight.on);
await shot('c4-torch-on');
await page.evaluate(() => { PT.key('KeyF'); PT.step(10); });
const torchOff = await page.evaluate(() => window.__l01.flashlight.on);
await shot('c4-torch-off');
await page.evaluate(() => { if (!window.__l01.flashlight.on) PT.key('KeyF'); PT.step(5); });
run.steps.torch = { startedOn: start.torch, afterF: torchOn, afterSecondF: torchOff };

// ---- the lunch (dropped in a side nook near the start) ------------------------------------------------
const lunch = await page.evaluate(() => {
  const L = window.__l01, c = L.layout.lunch;
  const walk = PT.walkTo(c);
  const w = PT.toWorld(c); PT.face(w.x, w.z, -0.5); PT.step(5); L.sim.frame(0);
  const prompt = document.querySelector('#l01-prompt').textContent;
  PT.key('KeyE'); PT.step(2);
  return { walk, prompt, picked: L.pack.lunch, collapsed: L.collapsed, state: PT.state() };
});
run.steps.lunch = lunch;

// ---- C3 the trail: painted signs and landmarks to the junction, west to the pump room ------------------
const toJunction = await page.evaluate(() => PT.walkTo({ x: 32, y: 9 }));
await page.evaluate(() => { PT.face(PT.toWorld({ x: 32, y: 11 }).x, PT.toWorld({ x: 32, y: 11 }).z); PT.step(3); });
await shot('c3-the-painted-junction');
const junction = await page.evaluate(() => ({ walk: null, state: PT.state(), toast: document.querySelector('#l01-toast').textContent, found: window.__l01.trace.filter((e) => e.type === 'place-found').map((e) => e.place) }));
junction.walk = toJunction;
run.steps.junction = junction;

// Creature watch: whenever it lingers within 22 m in view, try a photo (torch on first, then off).
await page.evaluate(() => {
  const L = window.__l01;
  window.PHOTO = { tries: [], seen: [] };
  // A careful approach: crouch-walk toward it (torch pointed at the floor ahead) until ~approach m, then shoot.
  window.creepAndShoot = (approach = 14, torchWhileCreeping = true) => {
    const cr = L.creature, subj = () => cr.subjects?.()[0], pos = () => subj()?.base ?? subj()?.center;
    let d = 99;
    const p0 = pos();
    if (L.flashlight.on !== torchWhileCreeping) PT.key('KeyF');
    let target = p0 && PT.toCell(p0.x, p0.z);
    if (target && !PT.bfs(PT.here(), target, false)) {                    // its cell is off the walkable grid: the nearest open cell
      const g = L.layout.grid; let best = null;
      for (let y = 0; y < 48; y++) for (let x = 0; x < 64; x++) if (g[y * 64 + x] > 0) { const dd = Math.hypot(x - target.x, y - target.y); if (!best || dd < best.dd) best = { x, y, dd }; }
      target = best && { x: best.x, y: best.y };
    }
    if (target) PT.walkTo(target, { crouch: true, maxSecs: 60, watch: () => {
      const p = pos(); if (!p) return true;
      d = Math.hypot(p.x - L.player.position.x, p.z - L.player.position.z);
      return d <= approach || (cr.cryptid?.state ?? cr.state) !== 'linger';
    } });
    PT.hold([]);
    const st = cr.cryptid?.state ?? cr.state;
    const r = st === 'linger' ? tryPhoto(true) : { torch: true, distance: +d.toFixed(1), kind: null, Q: null, problems: [`it left while you crept in (${st})`] };
    r.approach = true; r.torchWhileCreeping = torchWhileCreeping; if (st !== 'linger') PHOTO.tries.push(r);
    return r;
  };
  window.tryPhoto = (torch) => {
    const cr = L.creature, m = cr.mesh ?? cr.cryptid?.mesh ?? cr.group;
    const subj = L.creature.subjects?.()[0];
    const pos = subj?.center ?? subj?.base ?? m?.position;
    if (!pos) return null;
    if (L.flashlight.on !== torch) PT.key('KeyF');
    PT.hold([]); PT.face(pos.x, pos.z, Math.atan2((pos.y ?? 0.8) - window.__l01.camera.position.y, Math.hypot(pos.x - L.player.position.x, pos.z - L.player.position.z)));
    L.photo.wantRaised = true; PT.step(40);
    const before = L.photo.records.length; L.photo.snap(); PT.step(3);
    const rec = L.photo.records.length > before ? L.photo.records.at(-1) : null;
    L.photo.wantRaised = false; PT.step(20);
    if (!L.flashlight.on) PT.key('KeyF');
    const r = { torch, distance: +Math.hypot(pos.x - L.player.position.x, pos.z - L.player.position.z).toFixed(1), kind: rec?.kind ?? null, Q: rec?.quality?.Q ?? null, problems: rec?.quality?.problems ?? null, creatureAfter: cr.cryptid?.state ?? cr.state };
    PHOTO.tries.push(r); return r;
  };
  window.creatureWatch = () => {
    const cr = L.creature, st = cr.cryptid?.state ?? cr.state;
    if (st && st !== 'hidden' && st !== 'rest' && st !== 'resting' && (!PHOTO.seen.length || PHOTO.seen.at(-1).state !== st)) PHOTO.seen.push({ t: +L.simTime.toFixed(1), state: st, cell: PT.here() });
    const m = cr.subjects?.()[0], pos = m?.center;
    const d = pos ? Math.hypot(pos.x - L.player.position.x, pos.z - L.player.position.z) : 99;
    const inView = pos && L.photo.clearLine(L.camera.position.clone(), pos, m.object3d);   // only a creature you can actually see
    if (st === 'linger' && inView && !PHOTO.inViewAt) PHOTO.inViewAt = { t: +L.simTime.toFixed(1), d: +d.toFixed(1) };
    return st === 'linger' && inView && PHOTO.tries.length < 2 && d < 30;
  };
});
const toPump = await page.evaluate(() => PT.walkTo({ x: 14, y: 24 }, { watch: () => creatureWatch() }));
let photoAttempt = await page.evaluate(() => (window.__l01.creature.cryptid?.state ?? window.__l01.creature.state) === 'linger' ? tryPhoto(true) : null);
if (photoAttempt) { await shot('c6-creature-photo-attempt'); await page.evaluate(() => PT.walkTo({ x: 14, y: 24 })); }
await page.evaluate(() => PT.step(10));
await shot('c3-the-pump-room');
run.steps.pumpRoom = { walk: toPump, state: await page.evaluate(() => PT.state()) };

// ---- survival detour: the flooded culvert and the fur trace, then the warm alcove ---------------------
const culvert = await page.evaluate(() => {
  const L = window.__l01, t = L.layout.trace;
  const core0 = L.thermo.core;
  const walk = PT.walkTo(t, { avoidDeep: false, watch: () => creatureWatch() });
  const w = L.map.props.fur.getWorldPosition(new L.THREE.Vector3());
  let prompt = '';
  for (let i = 0; i < 60 * 6 && !/fur/.test(prompt); i++) { PT.face(w.x, w.z, -0.5); const d = Math.hypot(w.x - L.player.position.x, w.z - L.player.position.z); PT.hold(d > 1.2 ? ['KeyW'] : []); L.sim.step(); L.sim.frame(0); prompt = document.querySelector('#l01-prompt').textContent; }
  PT.hold([]); const furDistance = +Math.hypot(w.x - L.player.position.x, w.z - L.player.position.z).toFixed(2);
  PT.key('KeyE'); PT.step(2);
  return { walk, prompt, furDistance, fur: !!L.pack.furSample, coreDrop: +(core0 - L.thermo.core).toFixed(2), state: PT.state(), warnings: document.querySelector('#l01-warn').innerText };
});
await shot('c5-the-flooded-culvert-fur-trace');
run.steps.culvert = culvert;
const alcove = await page.evaluate(() => {
  const L = window.__l01;
  const walk = PT.walkTo({ x: 27, y: 24 }, { watch: () => creatureWatch() });
  const core0 = L.thermo.core, wet0 = L.thermo.wetness;
  PT.key('KeyX'); PT.step(2);
  const changed = !L.pack.dryClothes;
  PT.key('KeyZ'); PT.step(2);
  PT.step(60 * 30);                                 // stand in the warmth for 30 s
  return { walk, changed, wetBefore: Math.round(wet0), coreBefore: +core0.toFixed(2), coreAfter: +L.thermo.core.toFixed(2), state: PT.state(), toast: document.querySelector('#l01-toast').textContent };
});
await shot('c5-warming-up-in-the-alcove');
run.steps.alcove = alcove;

// ---- on to the grate, then the exit; keep watching for the creature ------------------------------------
const toGrate = await page.evaluate(() => PT.walkTo({ x: 58, y: 20 }, { watch: () => creatureWatch() }));
if (!photoAttempt) photoAttempt = await page.evaluate(() => (window.__l01.creature.cryptid?.state ?? window.__l01.creature.state) === 'linger' ? tryPhoto(true) : null);
await shot('c3-the-grate');
run.steps.grate = { walk: toGrate, state: await page.evaluate(() => PT.state()) };
// If it never lingered on the way, wait for it (crouched, torch on, standing still) at the glimpse place.
const waited = await page.evaluate(() => {
  const L = window.__l01, gl = L.layout.creature.glimpse;
  if (PHOTO.tries.some((t) => t.kind === 'creature')) return { skipped: true };
  const walk = PT.walkTo(gl, { watch: () => creatureWatch() });
  let lingered = false;
  for (let i = 0; i < 60 * 90 && !lingered; i++) { PT.hold(['ControlLeft']); L.sim.step(); creatureWatch(); lingered = (L.creature.cryptid?.state ?? L.creature.state) === 'linger'; }
  PT.hold([]);
  const a = lingered ? tryPhoto(true) : null;
  let b = null;
  if (lingered) { for (let i = 0; i < 60 * 60 && (L.creature.cryptid?.state ?? L.creature.state) !== 'linger'; i++) { PT.hold(['ControlLeft']); L.sim.step(); } PT.hold([]); if ((L.creature.cryptid?.state ?? L.creature.state) === 'linger') b = tryPhoto(false); }
  // Then the careful approach: wait for it to show again and creep in before shooting.
  let c = null;
  for (let i = 0; i < 60 * 120 && (L.creature.cryptid?.state ?? L.creature.state) !== 'linger' && (L.creature.cryptid?.state ?? L.creature.state) !== 'hidden'; i++) { PT.hold(['ControlLeft']); L.sim.step(); }
  PT.hold([]);
  if ((L.creature.cryptid?.state ?? L.creature.state) === 'linger') c = creepAndShoot(14, true);
  // And the briefing's advice taken literally: creep in with the torch off, switch it on to shoot.
  let d = null;
  for (let i = 0; i < 60 * 120 && (L.creature.cryptid?.state ?? L.creature.state) !== 'linger' && (L.creature.cryptid?.state ?? L.creature.state) !== 'hidden'; i++) { PT.hold(['ControlLeft']); L.sim.step(); }
  PT.hold([]);
  if ((L.creature.cryptid?.state ?? L.creature.state) === 'linger') d = creepAndShoot(14, false);
  return { walk, lingered, a, b, c, d, finalState: L.creature.cryptid?.state ?? L.creature.state };
});
run.steps.creatureWait = waited;
await shot('c6-looking-for-the-creature');
run.steps.photo = await page.evaluate(() => ({ firstInView: PHOTO.inViewAt ?? null, tries: PHOTO.tries, seen: PHOTO.seen, closest: +window.__l01.creature.closest.toFixed(1), records: window.__l01.photo.records.map((r) => ({ kind: r.kind, Q: r.quality?.Q })) }));

// ---- C7 out: the ladder to the street hatch, the end screen ---------------------------------------------
const exit = await page.evaluate(() => {
  const L = window.__l01;
  const walk = PT.walkTo({ x: 58, y: 43 }, { watch: () => creatureWatch() });
  const w = L.map.props.exit.position;
  let prompt = '', d = 99;
  for (let i = 0; i < 60 * 6 && !/ladder/.test(prompt); i++) { PT.face(w.x, w.z, 0.1); d = Math.hypot(w.x - L.player.position.x, w.z - L.player.position.z); PT.hold(d > 1 ? ['KeyW'] : []); L.sim.step(); L.sim.frame(0); prompt = document.querySelector('#l01-prompt').textContent; }
  PT.hold([]);
  const ladderDistance = +d.toFixed(2);
  PT.key('KeyE'); PT.step(2);
  return { walk, prompt, ladderDistance, ended: L.ended, state: PT.state() };
});
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/c7-end-screen.png` });
exit.endScreen = await page.evaluate(() => document.querySelector('#l01-end')?.innerText ?? '');
run.steps.exit = exit;
run.trace = await page.evaluate(() => window.__l01.trace);
run.minutes = +(await page.evaluate(() => window.__l01.simTime / 60)).toFixed(1);
run.errors = errors;
writeFileSync(`${out}/run.json`, JSON.stringify(run, null, 2));
console.log(JSON.stringify({ ...run, trace: `${run.trace.length} events` }, null, 1).slice(0, 9000));
await browser.close();
server.kill();
