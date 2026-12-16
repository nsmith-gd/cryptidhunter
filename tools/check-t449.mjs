// #449 Placeholder shore fishing at Lake Simcoe, in the real game: on Open Beach facing the lake the prompt reads
// 'E: fill canteen · hold E: fish'; a tap fills the canteen; holding E ~8 s shows a bar, makes shore noise the Igopogo
// hears, then lands a fish in the pack or 'Nothing biting'. Run: npx vite build --base=./ && node tools/check-t449.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t449';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4749);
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
try {
  await page.goto(`http://localhost:${PORT}/index.html?map=simcoe&seed=4`);
  await page.waitForFunction(() => window.__game?.fishing);
  await page.waitForTimeout(1500);
  await page.click('#prep-panel button[data-act="commit"]');   // commit the trip on the prep screen (pointer lock follows)
  await page.waitForFunction(() => __game.input.locked, null, { timeout: 60000 });
  // stand on Open Beach, a step from the water, facing the lake (north) and looking a little down
  await page.evaluate(() => {
    const G = __game, ob = G.map.camps.find((c) => c.id === 'openBeach'), P = G.player;
    let z = ob.z; while (!G.map.waterAt(ob.x, z - 1.5)) z -= 0.25;   // walk down until the water is 1.5 m ahead
    P.position.set(ob.x, G.map.heightAt(ob.x, z), z); P.velocity.set(0, 0, 0); P.yaw = 0; P.pitch = -0.35;
    G.survival.hydration.canteen.litres = 0.2;   // drunk most of it
  });
  await page.waitForTimeout(600);
  const prompt = await page.evaluate(() => ({ facing: __game.lookLake(), text: document.querySelector('#drink-prompt')?.innerText ?? '' }));
  check(prompt.facing && /E: fill canteen · hold E: fish/.test(prompt.text), `facing the lake on Open Beach the prompt reads "${prompt.text.replace(/\n/g, ' / ')}"`);
  await page.screenshot({ path: `${out}/1-prompt.png` });
  // tap E: the canteen fills
  await page.keyboard.down('KeyE'); await page.waitForTimeout(120); await page.keyboard.up('KeyE'); await page.waitForTimeout(300);
  const litres = await page.evaluate(() => __game.survival.hydration.canteen.litres);
  check(litres > 0.9, `a tap of E fills the canteen (0.2 L -> ${litres.toFixed(2)} L)`);
  // hold E: a cast with a bar and shore noise, then a result
  const before = await page.evaluate(() => ({ fish: __game.survival.nutrition.food.fish ?? 0 }));
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(4000);
  const mid = await page.evaluate(() => ({ active: __game.fishing.active, p: __game.fishing.progress, noise: __game.fishing.noise(), bar: getComputedStyle(document.querySelector('#fish-bar')).display, text: document.querySelector('#drink-prompt')?.innerText }));
  check(mid.active && mid.p > 0.05 && mid.p < 0.95 && mid.bar !== 'none', `mid-cast: a progress bar at ${Math.round(mid.p * 100)}% ("${mid.text}")`);
  check(mid.noise?.level === 0.2 && mid.noise?.radius === 4, 'the cast makes shore noise (level 0.2, radius 4) for the Igopogo');
  await page.screenshot({ path: `${out}/2-fishing.png` });
  await page.waitForFunction(() => !__game.fishing.active, null, { timeout: 30000 });
  await page.keyboard.up('KeyE');
  await page.waitForTimeout(400);
  const res = await page.evaluate(() => ({ casts: __game.fishing.casts, log: __game.fishing.log, fish: __game.survival.nutrition.food.fish ?? 0 }));
  const got = res.log.at(-1);
  check(res.casts === 1 && (got.fish ? res.fish === before.fish + 1 : res.fish === before.fish), `held E: ${got.fish ? 'caught a fish (in the pack)' : '"Nothing biting"'}`);
  await page.screenshot({ path: `${out}/3-result.png` });
  // keep casting until both outcomes have shown, then eat the fish
  const more = await page.evaluate(async () => {
    const G = __game, f = G.fishing, seen = new Set(f.log.map((l) => l.fish));
    for (let i = 0; i < 8 && seen.size < 2; i++) { f.press(); let r = null; while (!r?.done) r = f.update(1 / 30, true, G.player.position); f.release(); seen.add(r.fish); }
    const fish = G.survival.nutrition.food.fish ?? 0, ate = fish ? G.survival.nutrition.eat('fish') : null;
    return { seen: [...seen], fish, ate: ate?.name };
  });
  check(more.seen.length === 2 && more.ate === 'Fish', `both outcomes come up (${more.seen.map((s) => (s ? 'fish' : 'nothing')).join(', ')}); a caught fish can be eaten`);
  // facing inland: no prompt
  await page.evaluate(() => { __game.player.yaw = Math.PI; __game.player.pitch = -0.2; }); await page.waitForTimeout(300);
  check(!(await page.evaluate(() => __game.lookLake())), 'facing inland: no fishing');
  check(errors.length === 0, `no page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
} catch (e) { console.log('FAIL', e.message); fails++; }
await browser.close(); server.kill();
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
