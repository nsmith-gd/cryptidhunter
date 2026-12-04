// #292 The photo rule, in game (tunnel.html?play): the creature at the grate in the streetlight.
//  2. Flashlight on, beam on it: it squints and turns away (eyes flared); the viewfinder says "Your light is on
//     it: eyes flared, turned away"; the photo grades 1 (Weak) with that problem first.
//  1. Flashlight off, same spot: the viewfinder reads the frame, the photo grades 2+ and "This photo clears the
//     level" shows. Run: npm run build && node tools/check-t292.mjs [outDir]
import { gradeOf } from '../src/evidence/quality.js';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t292';
mkdirSync(out, { recursive: true });
const PORT = 4792;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const page = await ctx.newPage();
page.setDefaultTimeout(300000);
const results = [], errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 700)); };
try {
  await page.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101`);
  await page.waitForFunction(() => window.__l01?.warmup?.ready, null, { timeout: 300000 });
  await page.evaluate(() => window.__l01.renderer.domElement.requestPointerLock()); await page.waitForTimeout(300);
  // Set the scene: you 6 m up the grate passage, the creature lingering under the grate in the streetlight.
  await page.evaluate(() => {
    const L = window.__l01, P = L.player, ai = L.creature.ai;
    L.renderer.setAnimationLoop(null);
    const v = L.creature.vantages.find((x) => x.key === 'grate'), from = { x: v.x, z: v.z - 6 };
    window.__at = { v, from };
    window.__hold = (n, torch) => {
      for (let i = 0; i < n; i++) {
        if (L.flashlight.on !== torch) L.flashlight.toggle();
        P.position.set(from.x, L.map.heightAt(from.x, from.z), from.z); P.velocity.set(0, 0, 0);
        Object.assign(ai.agent, { x: v.x, z: v.z, path: null }); ai.mesh.position.set(v.x, 0, v.z); ai.mesh.visible = true;
        if (ai.state !== 'linger') { ai.setState('linger', 'check'); } ai.lingerLeft = 60;
        P.yaw = Math.atan2(-(v.x - from.x), -(v.z - from.z)); P.pitch = Math.atan2(0.8 - 1.6, 6);
        ai.mesh.rotation.y = Math.atan2(-(from.x - v.x), -(from.z - v.z));
        L.sim.step();
        if (i >= n - 12) L.sim.frame(0.05);   // the pose eases in per drawn frame
      }
    };
    window.__shoot = () => {
      Object.assign(L.photo, { enabled: true, raise: 1, cooldown: 0, lookSpeed: 0 }); L.photo.film = Math.max(L.photo.film, 1);
      const live = L.photo.liveCheck(), e = L.photo.snap(), q = e?.evidence?.quality;
      return { live: live && { key: live.key, text: live.text }, result: e?.result, Q: q?.Q, problems: q?.problems, diagnostic: q?.diagnostic, light: q?.light,
        beamed: !!L.creature.ai.mesh.userData.beamed, toast: document.getElementById('l01-toast')?.textContent ?? '', levelPhoto: L.trace.filter((x) => x.type === 'level-photo').length };
    };
  });
  // 1. Flashlight off, the streetlight on it.
  await page.evaluate(() => __hold(40, false));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/t292-01-torch-off-streetlight.png` });
  const off = await page.evaluate(() => __shoot());
  off.grade = off.Q != null ? gradeOf(off.Q).grade : null;
  await page.evaluate(() => __hold(10, false)); await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/t292-02-clears-the-level.png` });
  check('flashlight off under the grate: not beamed, the photo grades 2 or better', !off.beamed && off.result === 'HIT' && off.grade >= 2, off);
  check('...and "This photo clears the level" shows', off.levelPhoto === 1 && /clears the level/.test(off.toast), { toast: off.toast, levelPhoto: off.levelPhoto });
  // 2. Beam on it (after the good shot: the rule is about the light, not the order).
  await page.evaluate(() => __hold(30, true));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/t292-03-beam-on-it-squints.png` });
  const on = await page.evaluate(() => __shoot());
  on.grade = on.Q != null ? gradeOf(on.Q).grade : null;
  await page.evaluate(() => __hold(20, true)); await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/t292-04-beam-shot-feedback.png` });
  check('beam on it: it squints and turns away (the beam test is true)', on.beamed, on);
  check('beam on it: the viewfinder names it "Your light is on it: eyes flared, turned away"', on.live?.text === 'Your light is on it: eyes flared, turned away', on.live);
  check('beam on it: the photo grades 1 with that problem first', on.result === 'HIT' && on.grade === 1 && on.problems?.[0] === 'Your light is on it: eyes flared, turned away', on);
  check('no page errors', errors.length === 0, errors.slice(0, 5));
  writeFileSync(`${out}/t292-check.json`, JSON.stringify({ results, on, off }, null, 1));
} finally { await browser.close(); server.kill(); }
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
