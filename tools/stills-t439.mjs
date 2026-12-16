// #439 In-game stills of the wildlife in Oro-Medonte (the gym at 5:30 PM): a grazing deer, the heron in the shallows,
// a squirrel by its trunk. Each creature is held in its pose (its update stubbed) while the camera stands off it.
// node tools/stills-t439.mjs <builtDir> <outDir> <prefix>
import { createServer as httpServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [dir, out, pre] = process.argv.slice(2), PORT = Number(process.env.PORT ?? 4941);
mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const server = httpServer((req, res) => { const f = join(dir, decodeURIComponent(req.url.split('?')[0])); if (!existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f)); });
await new Promise((r) => server.listen(PORT, r));
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(1800000);
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai&look=meadow&t=17:30`);
await page.waitForFunction(() => window.__game?.gym361); await page.waitForTimeout(1500); await page.click('#overlay'); await page.waitForTimeout(3000);
await page.evaluate(() => { for (const id of ['oro-gym', 'og-fps']) { const p = document.getElementById(id); if (p) p.style.display = 'none'; } for (const el of document.querySelectorAll('#hud, .hud, [id^="hud"]')) el.style.visibility = 'hidden'; });
const SHOTS = [['deer', 5, 0.6], ['heron', 5.5, 0.9], ['squirrel', 1.6, 0.3]];
for (const [kind, dist, side] of SHOTS) {
  const ok = await page.evaluate(([kind, dist, side]) => {
    const G = window.__game, H = G.map.heightAt, p = G.player;
    let c, o;
    if (kind === 'deer') { c = G.woods.deer[0]; c.on = true; c.state = 'graze'; c.t = 1; c.update = (dt) => { c.t = (c.t + dt) % 3; c.sync(dt); }; o = c.o; }
    else { c = G.map.wildlife.critters.find((x) => x.kind === kind); if (!c) return false; c.update = () => {}; o = c.o; }
    o.visible = true;
    // off its flank, a little ahead; for the heron, whichever side has the highest ground (the shore, not the lake)
    const yaw = c.yaw ?? 0; let a = yaw + Math.PI / 2 * (1 + side * 0.4);
    if (kind === 'heron') { let best = -Infinity; for (let i = 0; i < 16; i++) { const b = i / 16 * Math.PI * 2, h = H(c.pos.x + Math.sin(b) * dist, c.pos.z + Math.cos(b) * dist); if (h > best) { best = h; a = b; } } }
    const x = c.pos.x + Math.sin(a) * dist, z = c.pos.z + Math.cos(a) * dist;
    p.position.set(x, H(x, z), z); p.velocity.set(0, 0, 0);
    p.yaw = Math.atan2(-(c.pos.x - x), -(c.pos.z - z)); p.pitch = kind === 'squirrel' ? -0.5 : kind === 'heron' ? -0.12 : -0.1;
    return true;
  }, [kind, dist, side]);
  if (!ok) { console.log('no', kind); continue; }
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${out}/${pre}-ingame-${kind}.png` });
  console.log(kind);
}
await browser.close(); server.close();
