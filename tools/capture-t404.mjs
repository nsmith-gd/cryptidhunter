// #404 Wildlife: a clip and a still of each creature on the look-dev woods set (it at ease, then a hiker walks up and
// it flees), and in-game stills of each where it lives (the trailhead woods, the meadow, the lake shore).
// Run: npx vite build --base=./ && node tools/capture-t404.mjs <outDir> [clips|game|all]
//   clips: <out>/frames-<kind>/NNN.png (12 fps)   game: <out>/game-<kind>.png + game-close-<kind>.png
// Then: python3 tools/gif-t404.py <outDir>  (clip GIFs, a still each, 2x zoom crops of the close shots)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = '.ballast/media/t404', mode = 'all'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4704);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const base = `http://localhost:${PORT}`;
const CLIPS = { squirrel: ['wild-tree', 9], chipmunk: ['wild-small', 6], chickadee: ['wild-small', 7], robin: ['wild-small', 7], heron: ['wild-heron', 9], butterfly: ['wild-meadow', 6] };
try {
  if (mode !== 'game') for (const kind of (process.env.KINDS ?? Object.keys(CLIPS).join(',')).split(',')) {
    const [cam, secs0] = CLIPS[kind], secs = Number(process.env.SECS ?? secs0), dir = `${out}/frames-${kind}`; mkdirSync(dir, { recursive: true });
    await page.goto(`${base}/lookdev.html?clean&manual&subject=oro-wildlife&critter=${kind}&cam=${cam}`);
    await page.waitForFunction(() => window.__lookdev);
    await page.evaluate(() => window.__lookdev.ready);
    await page.waitForTimeout(800);
    const FPS = 12;
    for (let f = 0; f < secs * FPS; f++) {
      await page.evaluate(([dt, kind]) => {   // tick, then the camera follows the first one at a close, steady offset
        const L = window.__lookdev; L.tick(dt);
        const c = L.subject.userData.critters[0], o = { squirrel: [0.5, 0.18, 0.6], chipmunk: [0.36, 0.14, 0.36], chickadee: [0.36, 0.12, 0.36], robin: [0.42, 0.14, 0.42], heron: [1.5, 0.25, 1.4], butterfly: [0.45, 0.12, 0.45] }[kind];
        const w = c.o.getWorldPosition(new L.THREE.Vector3()), t = L.camera.userData.t ?? w.clone(); t.lerp(w, !L.camera.userData.t ? 1 : kind === "butterfly" ? 0.7 : 0.25); L.camera.userData.t = t;
        const lift = kind === 'heron' ? 0.75 : kind === 'butterfly' ? 0 : 0.06;
        L.camera.position.set(t.x + o[0], t.y + o[1] + lift, t.z + o[2]); L.camera.lookAt(t.x, t.y + lift, t.z); L.camera.fov = 50; L.camera.updateProjectionMatrix();
      }, [1 / FPS, kind]);
      await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
      await page.screenshot({ path: `${dir}/${String(f).padStart(3, '0')}.png` });
    }
    console.log('clip', kind);
  }
  if (mode !== 'clips') {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.addInitScript(() => {
      let locked = null;
      Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
      Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
      Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
    });
    await page.goto(`${base}/gyms/oro-medonte.html?look=car`);
    await page.waitForFunction(() => window.__game?.gym361 && document.querySelector('#og-ro b'));
    await page.waitForTimeout(1500);
    await page.click('#overlay');
    await page.waitForFunction(() => __game.input.locked);
    await page.evaluate(() => { const el = document.getElementById('oro-gym'); if (el) el.style.display = 'none'; __game.gym361.holdClock(15 * 60 + 30); });
    // [kind, from which teleport, how far to stand off it (a little beyond its scare distance), eye pitch]
    for (const [kind, spot, back, pitch] of [['squirrel', 'car', 8.5, -0.12], ['chipmunk', 'car', 6.5, -0.25], ['chickadee', 'car', 7.5, -0.2], ['butterfly', 'meadow', 4, -0.1], ['robin', 'meadow', 7.5, -0.15], ['heron', 'shore', 20, -0.08]].filter(([k]) => !process.env.KINDS || process.env.KINDS.includes(k))) {
      const info = await page.evaluate(([kind, spot, back, pitch]) => {
        const g = __game, p = g.player, W = g.map.wildlife; g.gymTeleport(spot);
        const c = W.critters.filter((k) => k.kind === kind).sort((a, b) => Math.hypot(a.pos.x - p.position.x, a.pos.z - p.position.z) - Math.hypot(b.pos.x - p.position.x, b.pos.z - p.position.z))[0];
        if (!c) return null;
        const a = Math.atan2(p.position.x - c.pos.x, p.position.z - c.pos.z), x = c.pos.x + Math.sin(a) * back, z = c.pos.z + Math.cos(a) * back;
        p.position.set(x, g.map.heightAt ? g.map.heightAt(x, z) : p.position.y, z); p.velocity.set(0, 0, 0);
        p.yaw = Math.atan2(-(c.pos.x - x), -(c.pos.z - z)); p.pitch = pitch; p.__pin = p.position.clone();
        return { x: c.pos.x.toFixed(1), z: c.pos.z.toFixed(1), state: c.state };
      }, [kind, spot, back, pitch]);
      await page.waitForTimeout(1500);
      await page.evaluate(() => { const p = __game.player; if (p.__pin) p.position.copy(p.__pin); p.velocity.set(0, 0, 0); });
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${out}/game-${kind}.png` });
      // close look: hold the wildlife still, step in to a couple of metres and aim at it (eye height ~1.6)
      console.log('close', kind, JSON.stringify(await page.evaluate(([kind, near]) => {
        const g = __game, p = g.player, W = g.map.wildlife; W.__upd = W.__upd ?? W.update; W.update = () => {};
        const c = W.critters.filter((k) => k.kind === kind).sort((a, b) => Math.hypot(a.pos.x - p.position.x, a.pos.z - p.position.z) - Math.hypot(b.pos.x - p.position.x, b.pos.z - p.position.z))[0];
        const w = c.o.getWorldPosition(c.o.position.clone()), a = Math.atan2(p.position.x - w.x, p.position.z - w.z);
        const x = w.x + Math.sin(a) * near, z = w.z + Math.cos(a) * near, y = g.map.heightAt ? g.map.heightAt(x, z) : p.position.y;
        p.position.set(x, y, z); p.velocity.set(0, 0, 0); p.__pin = p.position.clone();
        p.yaw = Math.atan2(-(w.x - x), -(w.z - z)); p.pitch = Math.atan2(w.y + 0.1 - (y + 1.6), near);
        let v = true; c.o.traverseAncestors((a) => { if (!a.visible) v = false; });
        return { vis: c.o.visible && v, w: [w.x, w.y, w.z].map((n) => n.toFixed(2)), inScene: !!c.o.parent?.parent, state: c.state };
      }, [kind, kind === 'heron' ? 6 : 2.2])));
      await page.waitForTimeout(500);
      await page.evaluate(() => { const p = __game.player; p.position.copy(p.__pin); p.velocity.set(0, 0, 0); });
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${out}/game-close-${kind}.png` });
      await page.evaluate(() => { const W = __game.map.wildlife; W.update = W.__upd; });
      console.log('game', kind, JSON.stringify(info));
    }
  }
} finally {
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
  await browser.close();
  try { process.kill(-server.pid); } catch {}
}
