// #450 Lake Simcoe wayfinding in the real game at night: arriving at each of the 7 name posts, a camp's tent pad, both
// marked loops under the torch, the field map (M), and the wade limit at the shallows. Board names must match the map.
// Run: npx vite build --base=./ && node tools/capture-t450.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t450';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4750);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(300000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
let fails = 0; const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) fails++; };
const hideHud = () => page.evaluate(() => { for (const el of document.querySelectorAll('body > div')) if (!el.querySelector('canvas') && el.id !== 'drink-prompt') el.dataset.keep = el.style.visibility, el.style.visibility = 'hidden'; });
const showHud = () => page.evaluate(() => { for (const el of document.querySelectorAll('body > div')) if ('keep' in el.dataset) { el.style.visibility = el.dataset.keep; delete el.dataset.keep; } });
const stand = (x, z, tx, tz, pitch = -0.08) => page.evaluate(([x, z, tx, tz, pitch]) => {
  const G = __game, P = G.player; P.position.set(x, G.map.heightAt(x, z), z); P.velocity.set(0, 0, 0);
  P.yaw = Math.atan2(-(tx - x), -(tz - z)); P.pitch = pitch;
}, [x, z, tx, tz, pitch]);
try {
  await page.goto(`http://localhost:${PORT}/index.html?map=simcoe&seed=4`);
  await page.waitForFunction(() => window.__game?.map?.placePosts);
  await page.waitForTimeout(1500);
  await page.click('#prep-panel button[data-act="commit"]');
  await page.waitForFunction(() => __game.input.locked, null, { timeout: 60000 });
  const info = await page.evaluate(() => {
    const G = __game, boards = []; G.scene.traverse((o) => { if (o.name?.startsWith('simcoe-name-')) boards.push(o.userData.text); });
    return { boards, places: G.map.places.map((p) => p.name), markers: G.map.trailMarkers.length, pads: G.map.campPads.length, colliders: G.map.colliders.length };
  });
  check(info.boards.length === 7 && info.boards.every((b) => info.places.includes(b)) && info.places.every((p) => info.boards.includes(p)),
    `7 name boards match the field map: ${info.boards.join(', ')}`);
  check(info.markers > 30 && info.pads === 3, `${info.markers} trail marker posts, ${info.pads} camp pads`);
  await hideHud();
  // arriving at each post: 4 m out along the way the board faces, looking at it
  const posts = await page.evaluate(() => __game.map.placePosts);
  for (const [i, p] of posts.entries()) {
    const nx = Math.sin(p.rotY), nz = Math.cos(p.rotY);
    const pitch = await page.evaluate(([x, z, cx, cz]) => { const h = __game.map.heightAt; return Math.atan2(h(x, z) + 1.48 - (h(cx, cz) + 1.6), Math.hypot(x - cx, z - cz)); }, [p.x, p.z, p.x + nx * 3.6, p.z + nz * 3.6]);
    await stand(p.x + nx * 3.6, p.z + nz * 3.6, p.x, p.z, pitch);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${out}/${i + 1}-post-${p.id}.png` });
  }
  // a camp's tent pad, from beside the fire ring
  const pad = await page.evaluate(() => __game.map.campPads.find((c) => c.id === 'cedarCove'));
  const cc = await page.evaluate(() => __game.map.camps.find((c) => c.id === 'cedarCove'));
  await stand(cc.x + 1.2, cc.z + 3.6, pad.x, pad.z, -0.5); await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/8-camp-pad-cedar-cove.png` });
  // following each loop at night with the torch
  const along = await page.evaluate(() => { const T = __game.map.trails; return { shore: [T[0][2], T[0][3]], woods: [T[1][1], T[1][2]] }; });
  await stand(along.shore[0].x, along.shore[0].z, along.shore[1].x, along.shore[1].z, -0.18); await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/9-shore-loop-markers.png` });
  await stand(along.woods[0].x, along.woods[0].z, along.woods[1].x, along.woods[1].z, -0.18); await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/10-woods-loop-markers.png` });
  await showHud();
  // the field map
  await page.keyboard.press('KeyM'); await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/11-field-map.png` });
  await page.keyboard.press('KeyM'); await page.waitForTimeout(300);
  // the wade limit: walk north off Open Beach into the lake; you stop in the shallows
  const wade = await page.evaluate(async () => {
    const G = __game, P = G.player, ob = G.map.camps.find((c) => c.id === 'openBeach');
    P.position.set(ob.x, G.map.heightAt(ob.x, ob.z), ob.z); P.yaw = 0; P.pitch = 0;
    G.input.keys.add('KeyW');
    await new Promise((r) => setTimeout(r, 25000));
    G.input.keys.delete('KeyW');
    const p = P.position; return { z: p.z, depth: -G.map.heightAt(p.x, p.z), surface: G.map.surfaceAt(p.x, p.z) };
  });
  check(wade.depth < 1.15, `walking into the lake the wade limit (1.1 m) stops you before deep water (${wade.depth.toFixed(2)} m deep, ${wade.surface})`);
  await page.screenshot({ path: `${out}/12-wade-limit.png` });
  check(errors.length === 0, `no page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
} catch (e) { console.log('FAIL', e.message); fails++; }
await browser.close(); server.kill();
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
