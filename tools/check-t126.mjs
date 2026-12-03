// Level 1 survival teaching (#126). Run after `npm run build`: npm run check:t126
// Each of food, warmth, wetness, the torch, the pack and navigation: a HUD readout, a threshold that fires one
// contextual hint, and a way back (eat, warm alcove, dry clothes, spare battery, eat to free space, compass).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const PORT = 4526;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [], results = [];
page.on('pageerror', (e) => errors.push(e.message));
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 400)); };
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
const key = async (code) => page.evaluate((c) => dispatchEvent(new KeyboardEvent('keydown', { code: c })), code);
const toastText = () => page.evaluate(() => document.getElementById('l01-toast').textContent);
const run = (secs) => page.evaluate((n) => { for (let i = 0; i < n; i++) __l01.sim.step(); }, Math.round(secs * 60));
try {
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=1`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay'); await page.waitForFunction(() => __l01.input.locked);
  await page.evaluate(() => { const g = __l01; const h = g.map.heat[0]; g.player.position.set(h.x, 0, h.z); g.sim.step(); });   // the warm alcove: dry, quiet
  await page.screenshot({ path: `${process.argv[2] ?? '.'}/hud.png` }).catch(() => {});
  const hud = await page.evaluate(() => document.getElementById('l01-hud').innerText);
  check('the HUD shows HUNGER, BODY, TORCH, PACK and COMPASS', ['HUNGER', 'BODY', 'TORCH', 'PACK', 'COMPASS'].every((w) => hud.includes(w)), hud.replace(/\n/g, ' | '));

  // Food: hunger threshold -> hint; Z eats -> HUNGER refills.
  const f = await page.evaluate(() => { const g = __l01; g.nutrition.food.trailSnack = 2; g.nutrition.energy = 55; g.sim.step(); return { e: g.nutrition.energy }; });
  const fh = await toastText(); await key('KeyZ'); await run(10);
  const fe = await page.evaluate(() => __l01.nutrition.energy);
  check('hunger: a hint at the threshold, and eating (Z) refills it', /stomach/.test(fh) && fe > f.e + 8, { hint: fh, before: f.e, after: fe });

  // Wetness: soaked -> hint; X changes into dry clothes.
  await page.evaluate(() => { __l01.thermo.wetness = 60; __l01.sim.step(); });
  const wh = await toastText(); await key('KeyX'); const wet = await page.evaluate(() => __l01.thermo.wetness);
  check('wetness: a hint when soaked, and dry clothes (X) clear it', /dry clothes/.test(wh) && wet < 1, { hint: wh, wet });

  // Warmth: cold -> hint; the steam main warms you back.
  const c0 = await page.evaluate(() => { const g = __l01; g.thermo.core = 36.0; g.sim.step(); return g.thermo.core; });
  const ch = await toastText(); await run(40);
  const c1 = await page.evaluate(() => ({ core: __l01.thermo.core, near: __l01.thermo.nearHeat }));
  check('warmth: a hint when cold, and the warm alcove warms you', /cold/.test(ch) && c1.core > c0 + 0.1 && !!c1.near, { hint: ch, before: c0, after: c1 });

  // Torch: drains only while on; half -> trade-off hint; low -> swap hint; R swaps the spare.
  const t = await page.evaluate(() => { const g = __l01, fl = g.flashlight; if (!fl.on) fl.toggle(); const a = fl.battery; fl.update(10); const on = a - fl.battery;
    fl.toggle(); const b = fl.battery; fl.update(10); const off = b - fl.battery; fl.toggle(); return { life: fl.batteryLife, on: +on.toFixed(4), off: +off.toFixed(4) }; });
  await page.evaluate(() => { __l01.flashlight.battery = 0.45; __l01.sim.step(); }); const th = await toastText();
  await page.evaluate(() => { __l01.flashlight.battery = 0.1; __l01.sim.step(); }); const tl = await toastText();
  await key('KeyR'); const tr = await page.evaluate(() => ({ battery: __l01.flashlight.battery, spares: __l01.flashlight.spares, hud: document.getElementById('l01-hud').innerText.match(/TORCH.*/)?.[0] }));
  check('torch: drains only while on (a real battery, not infinite)', t.life < 1e6 && t.on > 0 && t.off === 0, t);
  check('torch: a trade-off hint at half, a swap hint when low, and R swaps in the spare', /wall lamps/.test(th) && /spare/.test(tl) && tr.battery > 0.99 && tr.spares === 0, { th, tl, tr });

  // Pack: fill it -> nearly-full hint; a pickup that won't fit is refused; eating frees space.
  const p = await page.evaluate(() => { const g = __l01; g.nutrition.food.soupFlask = 7; g.sim.step(); const full = g.packLitres(); const fit = g.roomFor(1.2, 'test flask');
    return { full, fit }; });
  const ph = await toastText();
  await page.evaluate(() => __l01.sim.frame?.(0)); await page.screenshot({ path: `${process.argv[2] ?? '.'}/pack-full.png` }).catch(() => {});
  const p2 = await page.evaluate(() => { const g = __l01; g.nutrition.food.soupFlask = 2; return { litres: g.packLitres(), fit: g.roomFor(1.2, 'test flask') }; });
  check('pack: litres on the HUD, a refusal when full, and room again after eating', p.full > 10 && p.fit === false && /No room/.test(ph) && p2.fit === true, { p, ph, p2 });
  const pn = await page.evaluate(() => { const g = __l01; g.nutrition.food.soupFlask = 7; g.teacher.shown.pack = false; g.sim.step(); return document.getElementById('l01-toast').textContent; });
  check('pack: a hint when nearly full', /nearly full/.test(pn), pn);
  await page.evaluate(() => { __l01.nutrition.food.soupFlask = 0; });

  // Navigation: the compass turns with you; lost for a while far from places -> bearing hint; notes keep bearings.
  const n = await page.evaluate(() => { const g = __l01; const read = () => document.getElementById('l01-compass').textContent;
    g.player.yaw = 0; g.sim.step(); g.sim.frame?.(0); const a = read(); g.player.yaw = -Math.PI / 2; g.sim.step(); g.sim.frame?.(0); const b = read(); return { a, b }; });
  check('compass: the strip turns with your view', n.a !== n.b && /\[(N|E|S|W|NE|NW|SE|SW)\]/.test(n.a), n);
  const l = await page.evaluate(() => { const g = __l01; const j = g.foundPlaces(); const st = g.TEACH126.hints;
    // 20+ m from every found place, after the lost timer
    let spot = null; for (let x = -60; x < 60 && !spot; x += 2) for (let z = 0; z < 100 && !spot; z += 2) if (g.creature.grid.isWalkable(x, z) && j.every((p) => Math.hypot(p.x - x, p.z - z) > st.lostFrom + 4)) spot = [x, z];
    g.player.position.set(spot[0], 0, spot[1]); g.teacher.sincePlace = st.lostAfter + 1; g.sim.step();
    dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab' })); return { places: j.map((p) => p.name), spot, notes: document.getElementById('l01-notes').textContent }; });
  const lh = await toastText();
  await page.evaluate(() => __l01.sim.frame?.(0)); await page.screenshot({ path: `${process.argv[2] ?? '.'}/lost-hint-notes.png` }).catch(() => {});
  check('navigation: lost far from places -> a hint with the compass bearing; notes list bearings', /Lost\?.* m (N|E|S|W|NE|NW|SE|SW)\b/.test(lh) && / m (N|E|S|W|NE|NW|SE|SW)/.test(l.notes), { lh, l });
} catch (e) { check('no exception', false, String(e)); }
check('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close(); server.kill();
const fails = results.filter((x) => x.startsWith('FAIL')).length;
console.log(`\n${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
