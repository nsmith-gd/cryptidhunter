// #473 Forest from the fire lookout's deck at dusk (the Oro-Medonte gym, 7 PM): a still each way (N, E, S, W) and,
// with `pan`, a slow 360-degree turn (frames -> pan.mp4). Logs draw calls, triangles and the forest tiers drawn.
// node tools/capture-t473.mjs <outDir> <prefix> [pan] [tint]
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [out, prefix = 'after', ...flags] = process.argv.slice(2), PORT = Number(process.env.PORT ?? 4973); mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(900000);
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai`);
await page.waitForFunction(() => window.__game?.gym361 && window.__game?.kitCull, null, { timeout: 900000 }); await page.waitForTimeout(2000);
const free = await page.evaluate(() => { const o = document.getElementById('overlay'); for (let y = 700; y > 0; y -= 20) for (let x = 10; x < 1280; x += 40) if (document.elementFromPoint(x, y) === o) return { x, y }; return { x: 640, y: 360 }; });
await page.mouse.click(free.x, free.y); await page.waitForTimeout(2000);
await page.evaluate((tint) => { const g = __game; document.getElementById('oro-gym')?.style.setProperty('display', 'none');
  g.gym361.holdClock(g.gym361.LOOK_TIME.dusk); if (tint) g.gym473?.setTint(true); }, flags.includes('tint'));
// at the deck's rail looking out (the gym's Deck buttons stand the same way)
const place = (yaw) => page.evaluate((yaw) => { const g = __game, p = g.player, d = g.map.ladders[0].deck, fx = -Math.sin(yaw), fz = -Math.cos(yaw), o = Math.max(0, d.half - 0.7);
  p.position.set(d.x + fx * o, d.y + 0.05, d.z + fz * o); p.velocity.set(0, 0, 0); p.yaw = yaw; p.pitch = -0.1; }, yaw);
await page.evaluate(() => { for (const el of document.body.children) if (el !== __game.renderer.domElement && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; });
const stats = () => page.evaluate(() => { const g = __game, i = g.renderer.info.render; return { calls: i.calls, tris: i.triangles, onDeck: !!g.ladders.onDeck(), lift: +g.kitCull.lift.toFixed(2), cull: g.kitCull.stats,
  tiers: (g.kitCull.tiers ?? []).map((t) => `${t.mesh.name}:${t.mesh.count}`).join(' ') }; });
const log = { prefix, views: {} };
for (const [name, yaw] of [['north', 0], ['east', -Math.PI / 2], ['south', Math.PI], ['west', Math.PI / 2]]) {
  await place(yaw); await page.waitForTimeout(7000); await place(yaw); await page.waitForTimeout(3000);
  await page.screenshot({ path: `${out}/${prefix}-deck-${name}.jpg`, quality: 88 });
  log.views[name] = await stats(); console.log(name, JSON.stringify(log.views[name]));
}
if (flags.includes('pan')) {
  const dir = `${out}/pan-frames`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  await place(0); await page.waitForTimeout(4000);
  const N = 120;
  for (let k = 0; k < N; k++) {
    await place(-k * 2 * Math.PI / N); await page.waitForTimeout(1600);
    await page.screenshot({ path: `${dir}/f${String(k).padStart(3, '0')}.png`, clip: { x: 0, y: 0, width: 1280, height: 720 } });
    if (k % 20 === 0) console.log('pan', k);
  }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '12', '-i', `${dir}/f%03d.png`, '-vf', 'scale=960:540:flags=neighbor', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', `${out}/${prefix}-deck-pan360.mp4`]);
  rmSync(dir, { recursive: true, force: true });
}
writeFileSync(`${out}/${prefix}-log.json`, JSON.stringify(log, null, 1));
await browser.close(); await server.close();
