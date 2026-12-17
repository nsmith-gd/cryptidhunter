// #489 The ranger cabin in the built Oro-Medonte gym: walk the dock to its end without dropping in, climb the porch steps,
// bump the woodpile, E opens the door, walk in, E takes the four supplies (pack and hotbar counts go up), leave and come
// back: the shelf stays empty. Writes captures to outDir.
// node tools/check-t489.mjs <builtDir> <outDir>
import { createServer as httpServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [dir = 'dist', out = '.ballast/media/t489'] = process.argv.slice(2), PORT = Number(process.env.PORT ?? 4989);
mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const server = httpServer((req, res) => { const f = join(dir, decodeURIComponent(req.url.split('?')[0])); if (!existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f)); });
await new Promise((r) => server.listen(PORT, r));
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=8192'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } }); page.setDefaultTimeout(1800000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; Document.prototype.exitPointerLock = function () {}; });
let fails = 0; const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) fails++; };
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
// Stand at a point of the cabin's own frame (x across, z toward the lake), facing a direction in that frame, on whatever is there.
const standLocal = (x, z, lx, lz, opts = {}) => page.evaluate(([x, z, lx, lz, opts]) => {
  const G = window.__game, C = G.map.cabin, p = G.player, f = C.group.rotation.y, cc = Math.cos(f), cs = Math.sin(f), o = C.group.position;
  const wx = o.x + x * cc + z * cs, wz = o.z - x * cs + z * cc, dx = lx * cc + lz * cs, dz = -lx * cs + lz * cc;
  p.position.set(wx, (opts.y != null ? o.y + opts.y : G.map.heightAt(wx, wz)) + 0.05, wz); p.velocity.set(0, 0, 0);
  p.yaw = Math.atan2(-dx, -dz); p.pitch = opts.pitch ?? -0.1;
}, [x, z, lx, lz, opts]);
const local = () => page.evaluate(() => { const G = window.__game, C = G.map.cabin, p = G.player.position, f = C.group.rotation.y, cc = Math.cos(f), cs = Math.sin(f), o = C.group.position;
  const dx = p.x - o.x, dz = p.z - o.z; return { x: dx * cc - dz * cs, z: dx * cs + dz * cc, y: p.y - o.y, mode: G.lake?.aquatic?.mode ?? 'dry' }; });
// The sim is paused (the software renderer draws a frame every few seconds): walking is stepped here at 60 steps a second.
const walk = (ms, key = 'KeyW') => page.evaluate(([n, key]) => { const G = window.__game; G.input.keys.add(key); for (let i = 0; i < n; i++) G.sim.step(); G.input.keys.delete(key); for (let i = 0; i < 20; i++) G.sim.step(); }, [Math.round(ms / 1000 * 60), key]);
const settle = () => page.evaluate(() => { for (let i = 0; i < 20; i++) window.__game.sim.step(); });
const prompt = () => page.evaluate(() => window.__game.cabinSupplies.prompt());
try {
  await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai&nowarm&t=15:00`);
  const t0 = Date.now(), at = (m) => console.log(`[${Math.round((Date.now() - t0) / 1000)} s] ${m}`);
  await page.waitForFunction(() => window.__game?.gym361 && window.__game.cabinSupplies, null, { polling: 2000 }); at('loaded');
  await page.evaluate(() => document.getElementById('overlay').click()); await page.waitForFunction(() => window.__game.input.locked, null, { polling: 1000 }); at('playing');
  await page.evaluate(() => { const p = document.getElementById('oro-gym'); if (p) p.style.display = 'none'; window.__game.sim.paused = true; });
  const info = await page.evaluate(() => { const C = window.__game.map.cabin; return { dock: C.dock, room: { ...C.room, table: undefined, shelf: undefined }, door: { ...C.door, pivot: undefined, box: undefined } }; });
  console.log('cabin', JSON.stringify(info));
  const { dock } = info; at('dock');
  // 1. the dock: from its foot out to the end, facing the lake
  await standLocal(dock.x, 6.6 / 2 + 2.2 + 0.6, 0, 1, { y: dock.y + 0.07, pitch: -0.15 });   // on the boards just past the porch's front (the dock's foot meets it)
  await settle();
  let swam = false;
  for (let i = 0; i < 40; i++) {
    await walk(500);
    const l = await local(); if (l.mode === 'swimming' || l.mode === 'under' || l.mode === 'wading') swam = true;
    if (l.z > dock.z1 - 0.8) break;
    if (i === 6) await shot('1-walking-the-dock');
  }
  const end = await local();
  check(end.z > dock.z1 - 0.5 && !swam && Math.abs(end.y - (dock.y + 0.06)) < 0.15, `dock: walked to its end (z ${end.z.toFixed(1)} of ${dock.z1.toFixed(1)}), feet ${end.y.toFixed(2)} on the deck ${(dock.y + 0.06).toFixed(2)}, never in the water (${end.mode})`);
  await standLocal(dock.x, dock.z1 + 0.4, 0, -1, { y: dock.y + 0.06, pitch: -0.05 }); await settle(); await page.waitForTimeout(1500); await shot('2-dock-end-looking-back');
  // 2. the porch steps: from the path below, up onto the porch
  await standLocal(0, 6.6 / 2 + 2.2 + 2.2, 0, -1, { pitch: -0.1 }); await settle();
  const before = await local();
  await page.waitForTimeout(1500); await shot('3-porch-steps-from-the-path');
  await walk(2600);
  const up = await local();
  check(up.z < 6.6 / 2 + 2.2 - 0.2 && Math.abs(up.y - 0.55) < 0.12, `porch: climbed the steps (from y ${before.y.toFixed(2)} to ${up.y.toFixed(2)}, porch 0.55)`);
  // 3. the woodpile: walk at it from the north side, you stop against it
  await standLocal(-4 - 2.6, -1, 1, 0, { pitch: -0.2 }); await settle();
  await walk(3000);
  const wp = await local();
  check(wp.x < -4 - 1.05 - 0.15, `woodpile: stopped against it (x ${wp.x.toFixed(2)}, its face at ${(-4 - 1.05).toFixed(2)})`);
  await standLocal(-4 - 4, 1.5, 1, -0.4, { pitch: -0.15 }); await settle(); await page.waitForTimeout(1200); await shot('4-woodpile');
  // 4. the door: E opens it, walk in
  await standLocal(0, 6.6 / 2 + 1.0, 0, -1, { y: 0.55, pitch: -0.05 }); await settle();
  const p0 = await prompt();
  await walk(800);   // shut: the doorway stops you
  const shut = await local();
  check(/Open the door/.test(p0) && shut.z > 6.6 / 2 - 0.05, `door: '${p0}', and shut it stops you (z ${shut.z.toFixed(2)})`);
  await page.keyboard.press('KeyE'); await page.evaluate(() => { for (let i = 0; i < 60; i++) window.__game.cabinSupplies.update(1 / 60); });
  await shot('5-door-open');
  await walk(2200);
  const inside = await local();
  check(inside.z < 6.6 / 2 - 0.8 && Math.abs(inside.x) < 3.8 && Math.abs(inside.y - 0.59) < 0.12, `inside: walked in (z ${inside.z.toFixed(2)}, floor ${inside.y.toFixed(2)})`);
  // 5. the supplies: look at each and press E
  const counts = () => page.evaluate(() => { const G = window.__game; return { water: G.loadout?.water, spares: G.flashlight.spares, coffee: G.exhaustion.coffee, aid: G.survival.health.firstAid }; });
  const c0 = await counts();
  await standLocal(-1.6, 2.4, 1, -0.85, { y: 0.6, pitch: -0.22 }); await settle(); await page.waitForTimeout(1500); await shot('6-inside-the-cabin');
  const takes = [];
  for (const id of ['water', 'coffee', 'batteries', 'firstAid']) {
    const t = await page.evaluate((id) => {
      const G = window.__game, C = G.map.cabin, cs = G.cabinSupplies, it = cs.items.find((i) => i.id === id), p = G.player;
      const R = C.room, f = C.group.rotation.y, o = C.group.position;
      // stand in the room 1.2 m in front of it (toward the room's middle), and look at it
      const lx = Math.max(R.x0 + 0.4, Math.min(R.x1 - 0.4, (id === 'water' || id === 'coffee') ? R.table.x : R.shelf.x - 1.1)), lz = (id === 'water' || id === 'coffee') ? R.table.z + 1.1 : R.shelf.z;
      const wx = o.x + lx * Math.cos(f) + lz * Math.sin(f), wz = o.z - lx * Math.sin(f) + lz * Math.cos(f);
      p.position.set(wx, o.y + R.floor + 0.01, wz); p.velocity.set(0, 0, 0);
      const eye = o.y + R.floor + (p.eyeHeight ?? 1.6), dx = it.at.x - wx, dz = it.at.z - wz;
      p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(it.at.y - eye, Math.hypot(dx, dz));
      return cs.prompt();
    }, id);
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyE'); await page.waitForTimeout(200);
    takes.push(`${id}: '${t}'`);
  }
  const c1 = await counts();
  console.log('prompts', takes.join(' | '));
  check(c1.water === c0.water + 1 && c1.spares === c0.spares + 2 && c1.coffee === c0.coffee + 1 && c1.aid > c0.aid, `took the supplies: water ${c0.water}→${c1.water} L, spares ${c0.spares}→${c1.spares}, coffee ${c0.coffee}→${c1.coffee}, aid ${c0.aid}→${c1.aid}`);
  const hud = await page.evaluate(() => document.body.innerText);
  check(new RegExp(`spares ${c1.spares}`).test(hud) && new RegExp(`aid ${c1.aid}`).test(hud), 'the hotbar and HUD show the new counts');
  await standLocal(-1.6, 2.4, 1, -0.85, { y: 0.6, pitch: -0.22 }); await settle(); await page.waitForTimeout(1500); await shot('7-taken-table-and-shelf-empty');
  // 6. leave and come back
  await page.evaluate(() => document.querySelector('[data-tp="shore"]')?.click());
  await page.waitForTimeout(2000);
  const route = await page.evaluate(() => { const G = window.__game, o = G.map.cabin.group.position, p = G.player.position; return Math.hypot(o.x - p.x, o.z - p.z); });
  console.log('Lake shore teleport: the cabin is', route.toFixed(0), 'm away');
  await standLocal(-1.6, 2.4, 1, -0.85, { y: 0.6, pitch: -0.22 }); await settle();
  const again = await page.evaluate(() => { const cs = window.__game.cabinSupplies; return { taken: cs.taken, visible: cs.items.filter((i) => i.mesh.visible).length }; });
  check(again.taken.length === 4 && again.visible === 0, `came back: the shelf stays empty (taken ${again.taken.join(', ')})`);
  check(errors.length === 0, `no page errors${errors.length ? ': ' + errors[0] : ''}`);
} finally { await browser.close(); server.close(); }
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
