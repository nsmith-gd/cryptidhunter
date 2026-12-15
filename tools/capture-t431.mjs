// #431 The fire tower and the trail: blazes from the car, the walk up to the tower (no pop), its feet, the ladder, the
// deck's look-around and the map with "you are here". node tools/capture-t431.mjs <outDir>
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2], PORT = Number(process.env.PORT ?? 4931); mkdirSync(out, { recursive: true });
const ONLY = process.env.ONLY?.split(',');
const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(300000);
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai`);
await page.waitForFunction(() => window.__game?.gymTeleport); await page.waitForTimeout(1500); await page.click('#overlay'); await page.waitForTimeout(1500);
await page.evaluate(() => { const g = __game; g.gym361?.holdClock(g.gym361.LOOK_TIME.day); const p = document.querySelector('#oro-gym'); if (p) p.style.display = 'none'; });
const put = (x, z, yaw, pitch = 0, y = null) => page.evaluate(([x, z, yaw, pitch, y]) => {
  const g = __game, p = g.player; p.position.set(x, y ?? g.map.heightAt(x, z), z); p.velocity.set(0, 0, 0); p.yaw = yaw; p.pitch = pitch;
}, [x, z, yaw, pitch, y]);
const shot = async (name, wait = 7000) => { if (ONLY && !ONLY.some((o) => name.startsWith(o))) return; await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${name}.jpg`, quality: 85 }); console.log('shot', name); };
const info = await page.evaluate(() => { const g = __game, m = g.map; return { start: m.playerStart, tower: { x: m.tower.world.x, y: m.tower.world.y, z: m.tower.world.z }, ladder: m.ladders[0], blazes: m.blazes.marks.length, posts: m.blazes.posts.length, trailEnd: m.trails[0].at(-1) }; });
console.log(JSON.stringify(info));
const T = info.tower, yawTo = (fx, fz, tx, tz) => Math.atan2(-(tx - fx), -(tz - fz));

// 1. from the car: the trail and its first blazes
const first = await page.evaluate(() => { const m = __game.map.blazes.marks[0]; return [m.at.x, m.at.z]; });
await put(info.start.x, info.start.z, yawTo(info.start.x, info.start.z, ...first), -0.03);
await shot('01-car-trail-blazes');
// 2. a blaze close up, and the next one along
const b = await page.evaluate(() => { const m = __game.map.blazes.marks; const k = m.findIndex((x) => !x.post && x.tree); const a = m[k]; return { x: a.at.x, y: a.at.y, z: a.at.z, yaw: a.yaw }; });
await put(b.x + Math.sin(b.yaw) * 2.6, b.z + Math.cos(b.yaw) * 2.6, b.yaw, -0.05);
await shot('02-blaze-close');
// 3. walking up to the tower from the south: no pop between steps
for (const d of [170, 120, 90, 70, 50, 35, 25, 15]) {
  const x = T.x + 2, z = T.z + d;
  await put(x, z, yawTo(x, z, T.x, T.z), Math.min(0.75, Math.atan2(30, d) * 0.8));
  await shot(`03-approach-${String(d).padStart(3, '0')}m`);
}
// 3b. the pop check: the same view with the far stand-in drawn and hidden (and twice drawn, for the frame-to-frame noise)
for (const d of [32, 70, 120]) {
  if (ONLY && !ONLY.includes('pop')) break;
  const x = T.x + 2, z = T.z + d;
  await put(x, z, yawTo(x, z, T.x, T.z), Math.min(0.75, Math.atan2(30, d) * 0.8));
  await page.waitForTimeout(6000);
  for (const [tag, hide] of [['a', false], ['b', false], ['hidden', true]]) {
    await page.evaluate(([hide]) => { __game.map.tower.core.layers.set(hide ? 7 : 0); }, [hide]);
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${out}/pop-${d}-${tag}.png` });
  }
  await page.evaluate(() => { __game.map.tower.core.layers.set(0); });
  console.log('pop', d, 'coreT', await page.evaluate(() => __game.map.tower.coreT?.toFixed(3)));
}
// 4. the feet in their footings
await put(T.x + 7.5, T.z + 1.0, yawTo(T.x + 7.5, T.z + 1.0, T.x + 3.5, T.z + 3.5), -0.42, T.y + 1.2);   // a step up on the bank, looking down at the south-east leg's footing
await shot('04-footings');
// 5. the ladder: E at its foot, then climbing
const L = info.ladder;
await put(L.bottom.x + 1.0, L.bottom.z, Math.PI / 2, 0.2);   // facing the ladder (west) from the east
await page.waitForTimeout(1500);
const offer = await page.evaluate(() => { __game.ladders.update(); return __game.ladders.offer?.at ?? null; });
console.log('offer at foot:', offer, await page.textContent('#ladder-prompt'));
await shot('05-ladder-foot-prompt', 2500);
await page.keyboard.press('KeyE'); await page.waitForTimeout(300);
console.log('on ladder:', await page.evaluate(() => !!__game.ladders.active));
await page.keyboard.down('KeyW'); await page.waitForTimeout(6000);
await page.evaluate(() => { __game.player.pitch = 0.9; });
await shot('06-climbing', 1500);
console.log('climbed m:', await page.evaluate(() => __game.ladders.active?.s?.toFixed(1)));
await page.evaluate(() => { const a = __game.ladders.active; a.s = __game.ladders.len(a.l) - 0.6; __game.player.pitch = -0.2; });
await page.waitForTimeout(8000);
await page.keyboard.up('KeyW');
const top = await page.evaluate(() => ({ active: !!__game.ladders.active, deck: !!__game.ladders.onDeck(), y: __game.player.position.y.toFixed(2) }));
console.log('top:', JSON.stringify(top));
// 6. the look-around from the deck
const deckY = await page.evaluate(() => __game.player.position.y);
for (const [name, yaw, dx, dz] of [['south-car', Math.PI, 0.6, 2.6], ['east-lake', -Math.PI / 2 - 0.5, 2.6, 0.4], ['north', 0, -0.4, -2.6], ['west-ridges', Math.PI / 2 + 0.4, -2.6, 0.6]]) {
  await page.evaluate(([yaw, dx, dz, y]) => { const p = __game.player, d = __game.map.ladders[0].deck; p.position.set(d.x + dx, y, d.z + dz); p.yaw = yaw; p.pitch = -0.1; }, [yaw, dx, dz, deckY]);
  await shot(`07-deck-${name}`);
}
// 7. the map: you are here
await page.evaluate(() => { const p = __game.player; p.yaw = Math.PI; p.pitch = -0.3; });
await page.keyboard.press('KeyM');
await shot('08-map-on-deck', 4000);
console.log('hint:', await page.textContent('#field-map .hint'));
await page.keyboard.press('KeyM');
// 8. back down: face the gate, E, S
await page.evaluate(() => { const p = __game.player, l = __game.ladders.ladders[0]; p.position.copy(l.exit); p.yaw = -Math.PI / 2; p.pitch = -0.6; });
await page.waitForTimeout(2000);
console.log('offer on deck:', await page.evaluate(() => { __game.ladders.update(); return __game.ladders.offer?.at ?? null; }));
await shot('09-deck-gate-prompt', 1500);
await page.keyboard.press('KeyE'); await page.waitForTimeout(3000);
await page.keyboard.down('KeyS');
await page.evaluate(() => { const a = __game.ladders.active; if (a) a.s = 1.0; });
await page.waitForTimeout(5000);
await page.keyboard.up('KeyS');
console.log('down:', await page.evaluate(() => ({ active: !!__game.ladders.active, y: __game.player.position.y.toFixed(2), ground: __game.map.heightAt(__game.player.position.x, __game.player.position.z).toFixed(2) })));
await page.keyboard.press('KeyM'); await page.waitForTimeout(3000);
console.log('hint below:', await page.textContent('#field-map .hint'));
await shot('10-map-below', 1500);
await browser.close(); await server.close();
