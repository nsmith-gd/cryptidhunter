// #345 Gouger stealth approach. Run: npx vite build --base=./ && node tools/check-t345.mjs [outDir]
//   A walk (W) straight at the grazing Gouger from 45 m, looking at it: it bolts far out (about 20 m)
//   B reset, crouch-walk (C + W) in the same way: you get much closer (about 6 m) before anything happens
//   (SwiftShader runs the sim at roughly a quarter of real time, so distances moved per wall-clock second are small.)
//   C step inside 5 m: it goes side-on, huffs and stamps (display + 'huff' event), then flees along the slope
//   D the HUD noise pip moves quiet -> heard/startled; the three stealth sliders are on the panel
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t345';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4645);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
let failed = false;
const check = (name, ok, s) => { if (!ok) failed = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s).slice(0, 700)}`); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gym340 && document.querySelector('#og-ro b'));
await page.waitForTimeout(1500);
await page.click('#overlay');
await page.waitForFunction(() => __game.input.locked);

// Put the Gouger at the meadow (grazing, unaware) and the player `d` m off, facing it; hold the aim each tick.
const setup = (d) => page.evaluate((d) => {
  const g = __game, G = g.gym340.gouger, L = g.map.landmarks;
  g.gymTeleport('meadow');
  g.gymGouger.at(L.meadow.x, L.meadow.z);
  G.flees = 0; G.perception.reset(); G.perception.memory = [];
  const p = g.player.position; let dx = p.x - G.agent.x, dz = p.z - G.agent.z; const n = Math.hypot(dx, dz) || 1;
  p.x = G.agent.x + dx / n * d; p.z = G.agent.z + dz / n * d; p.y = g.map.heightAt(p.x, p.z);
  g.player.velocity.set(0, 0, 0); g.player.noise = 0; g.player.noiseRadius = 0;
  window.__aim = setInterval(() => { const q = g.player.position; g.player.yaw = Math.atan2(-(G.agent.x - q.x), -(G.agent.z - q.z)); g.player.pitch = -0.05; }, 30);
  window.__huffs = g.cryptidEvents.filter((e) => e.type === 'huff').length;
}, d);
const sample = () => page.evaluate(() => { const g = __game, G = g.gym340.gouger; return { why: G.lastWhy, state: G.state, d: +G.playerDistance.toFixed(1), aware: +G.perception.awareness.toFixed(2), hear: +G.perception.hearLevel.toFixed(2), see: +G.perception.sightLevel.toFixed(2), pip: g.noisePip.state, crouch: g.player.crouching, huffs: g.cryptidEvents.filter((e) => e.type === 'huff').length - window.__huffs }; });
const stopAim = () => page.evaluate(() => clearInterval(window.__aim));

async function approach(label, keys, from, until = 1.5) {
  await setup(from);
  for (const k of keys) await page.keyboard.down(k);
  const log = []; let s, reacted = null;
  for (let i = 0; i < 500; i++) {
    await page.waitForTimeout(120);
    s = await sample(); log.push(s);
    if (!reacted && ['flee', 'display'].includes(s.state)) { reacted = s; break; }
    if (s.d < until) break;
  }
  for (const k of keys) await page.keyboard.up(k);
  await stopAim();
  const pips = [...new Set(log.map((x) => x.pip))];
  console.log(`  ${label}: reacted ${reacted ? `${reacted.state} at ${reacted.d} m` : 'never'} · pips ${pips.join('>')} · last ${JSON.stringify(s)}`);
  return { reacted, pips, last: s, log };
}

// A walking
const A = await approach('walk', ['KeyW'], 45);
await page.screenshot({ path: `${out}/walk-bolts.png` });
check('A walking at it: it bolts far out (15-26 m)', A.reacted && A.reacted.state === 'flee' && A.reacted.d >= 15 && A.reacted.d <= 26, A.reacted);
// B crouching
const B = await approach('crouch', ['KeyC', 'KeyW'], 30);
check('B crouch-walking: you get within ~6 m before it reacts (<= 8 m)', B.reacted && B.reacted.d <= 8, { reacted: B.reacted, minD: Math.min(...B.log.map((x) => x.d)) });
check('B ...and the reaction at that range is the personal-space display, not a far bolt', B.reacted?.state === 'display' || (B.reacted && B.reacted.d < 6), B.reacted);
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/crouch-display.png` });
// C inside 5 m: display then flee along the slope
await page.keyboard.down('KeyC'); await page.waitForTimeout(400);   // already crouched when placed (as after a crouched approach)
await setup(5.6);
await page.keyboard.down('KeyW');
let C = [], s;
for (let i = 0; i < 60; i++) { await page.waitForTimeout(100); s = await sample(); C.push(s); if (s.state === 'display') { await page.keyboard.up('KeyW'); } if (s.state === 'flee' && C.some((x) => x.state === 'display')) break; }
await page.keyboard.up('KeyW'); await page.keyboard.up('KeyC'); await stopAim();
const startY = await page.evaluate(() => { const G = __game.gym340.gouger; return { y: __game.map.heightAt(G.agent.x, G.agent.z), x: G.agent.x, z: G.agent.z }; });
await page.waitForTimeout(7000);
const endY = await page.evaluate(() => { const G = __game.gym340.gouger; return { y: __game.map.heightAt(G.agent.x, G.agent.z), x: G.agent.x, z: G.agent.z, state: G.state, why: G.lastWhy }; });
const moved = Math.hypot(endY.x - startY.x, endY.z - startY.z), climb = Math.abs(endY.y - startY.y);
const seq = C.map((x) => x.state).filter((v, i, a) => a[i - 1] !== v);
check('C inside 5 m: display (huff + stamp) then flee', seq.includes('display') && seq.indexOf('flee') > seq.indexOf('display') && s.huffs >= 1, { seq, huffs: s.huffs });
check('C ...it flees along the slope (moves far, little height change)', moved > 4 && climb < moved * 0.35, { moved: +moved.toFixed(1), climb: +climb.toFixed(1), state: endY.state, why: endY.why });
await page.screenshot({ path: `${out}/inside-5m-flees.png` });
// D pip + sliders
const D = await page.evaluate(() => ({ labels: [...document.querySelectorAll('#oro-gym label span:first-child')].map((x) => x.textContent).filter((t) => /crouch hearing|freeze time|personal space/i.test(t)), pip: document.querySelector('#noise-pip')?.innerText }));
check('D noise pip shows quiet then heard/startled; three stealth sliders on the panel', A.pips.includes('quiet') && A.pips.some((p) => p === 'heard' || p === 'startled') && D.labels.length === 3, { walkPips: A.pips, crouchPips: B.pips, ...D });
check('no page errors', errors.length === 0, errors);
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
