// #391 Rocks: stills from the teleports the ticket names (3:30 PM, panel hidden) and a hillside overview, plus a rock
// census. node tools/capture-t391.mjs <outDir> <suffix>
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2] ?? '.ballast/media/t391', suffix = process.argv[3] ?? 'after'; mkdirSync(out, { recursive: true });
const SPOTS = (process.env.SPOTS ?? 'northCliffFoot,northCliffTop,ridgeTop,climb,hillside,outcrop,outcrop2,streamLedge').split(',');
const PORT = Number(process.env.PORT ?? 4893);
const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai`);
await page.waitForFunction(() => window.__game?.gym361 && window.__game.gymTeleport);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForTimeout(1500);
// the hillside overview: high on the north ridge, looking south-east down its face over the valley to the middle ridge
const FEATS = process.env.FEATS ? JSON.parse(process.env.FEATS) : null;   // the feature views, for shooting main's 'before' from the same spots
const HILL = JSON.parse(process.env.HILL ?? '{"x":-40,"z":-262,"tx":-10,"tz":-150,"pitch":-0.2}');
for (const id of SPOTS) {
  const at = await page.evaluate(([id, H, FE]) => { const g = __game; g.gym361.holdClock(g.gym361.LOOK_TIME.day);
    const F = (FE ?? g.map.rockFeatures ?? []).filter((f) => (id === 'streamLedge' ? f.kind === 'stream ledge' : /^outcrop/.test(id) ? f.kind === 'outcrop' : false))[id === 'outcrop2' ? 1 : 0];
    if (F) { const p = g.player.position; p.set(F.look.x, g.map.heightAt(F.look.x, F.look.z) + 0.02, F.look.z); g.player.yaw = Math.atan2(-(F.x - F.look.x), -(F.z - F.look.z)); g.player.pitch = Math.atan2(g.map.heightAt(F.x, F.z) + 0.6 - (p.y + 1.65), Math.hypot(F.x - F.look.x, F.z - F.look.z)); }
    else if (id === 'hillside') { const p = g.player.position; p.set(H.x, g.map.heightAt(H.x, H.z) + 0.02, H.z); g.player.yaw = Math.atan2(-(H.tx - H.x), -(H.tz - H.z)); g.player.pitch = H.pitch; }
    else g.gymTeleport(id);
    g.player.velocity.set(0, 0, 0);
    document.querySelector('#oro-gym').style.display = 'none'; const p = g.player.position; return [p.x, p.y, p.z].map((v) => v.toFixed(1)).join(','); }, [id, HILL, FEATS]);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${id}-${suffix}.png` });
  console.log(id, at);
}
const census = await page.evaluate(() => { const g = __game; return { features: g.map.rockFeatures ?? null, stats: g.map.rocks?.stats ?? null, loose: g.map.looseRocks ?? null, colliders: g.map.colliders.length }; });
console.log('census', JSON.stringify(census));
writeFileSync(`${out}/census-${suffix}.json`, JSON.stringify(census, null, 1));
console.log(errs.length ? errs.join('\n') : 'no page errors');
await browser.close(); await server.close();
