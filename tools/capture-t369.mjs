// #369 Sidehill Gouger round 4 captures. Run: npx vite build --base=./ && node tools/capture-t369.mjs [outDir] [part ...]
//   views : look-dev front / three-quarter / side (close camera, the hillside, angles 0 / 40 / 90)
//   gait  : walk-cycle frames on its hillside (level, even) and on flat ground (lean + hobble), front-on; saved as
//           numbered PNGs; tools/sheet-t369.py turns them into the GIFs and the side-by-side sheet
//   game  : in the game (gyms/oro-medonte.html) at play distance, at the meadow, day and dusk
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const [out = '.ballast/media/t369', ...parts] = process.argv.slice(2);
const want = (p) => !parts.length || parts.includes(p);
mkdirSync(out, { recursive: true });
const PORT = 4781;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [];
const newPage = async (w, h) => { const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); p.setDefaultTimeout(240000); p.on('pageerror', (e) => errors.push(e.message)); return p; };

if (want('views')) {
  const page = await newPage(1920, 1080);
  for (const [view, angle] of [['front', 0], ['three-quarter', 40], ['side', 90]]) {
    await page.goto(`http://localhost:${PORT}/lookdev.html?clean&cam=close&subject=gouger&angle=${angle}`);
    await page.waitForFunction(() => window.__lookdev, null, { timeout: 60000 });
    await page.evaluate(() => window.__lookdev.ready);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/sidehill-gouger-r4-${view}.png` });
    console.log('saved', view);
  }
  await page.close();
}

if (want('gait')) {
  const page = await newPage(960, 540);
  for (const [name, subject] of [['hill', 'gouger'], ['flat', 'gouger-flat']]) {
    await page.goto(`http://localhost:${PORT}/lookdev.html?clean&cam=close&subject=${subject}&angle=0`);
    await page.waitForFunction(() => window.__lookdev, null, { timeout: 60000 });
    await page.evaluate(() => window.__lookdev.ready);
    await page.evaluate((flat) => {
      let m = null; window.__lookdev.scene.traverse((o) => { if (o.name === 'cryptid-gouger') m = o; });
      if (flat) m.userData.crossSlope = 0;
      window.__gouger = m;
      for (let i = 0; i < 40; i++) m.userData.animate(1 / 30, 1.0, 'roam');   // into the walk
    }, name === 'flat');
    mkdirSync(`${out}/gait-${name}`, { recursive: true });
    for (let f = 0; f < 14; f++) {
      const g = await page.evaluate(() => { window.__gouger.userData.animate(0.05, 1.0, 'roam'); const g = window.__gouger.userData.gait; return { lean: +g.lean.toFixed(3), hobble: +g.hobble.toFixed(2) }; });
      await page.waitForTimeout(350);
      await page.screenshot({ path: `${out}/gait-${name}/${String(f).padStart(2, '0')}.png` });
      if (f === 0) console.log('gait', name, JSON.stringify(g));
    }
  }
  await page.close();
}

if (want('game')) {
  const page = await newPage(1920, 1080);
  await page.addInitScript(() => {
    let locked = null;
    Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
    Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
    Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  });
  await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
  await page.waitForFunction(() => window.__game?.gymGouger && window.__game?.gym361);
  await page.waitForTimeout(1500);
  await page.mouse.click(150, 450);
  await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 15000 }).catch(() => {});
  for (const [name, min, d] of [['ingame-day', 15 * 60 + 30, 9], ['ingame-dusk', 19 * 60 + 15, 9], ['ingame-day-close', 15 * 60 + 30, 5]]) {
    const info = await page.evaluate(([min, d]) => {
      const g = __game, P = g.player, H = g.map.heightAt, L = g.map.landmarks;
      document.getElementById('oro-gym').style.display = 'none';
      g.gym361.holdClock(min);
      const go = g.cryptids.cryptids.find((c) => c.profile.id === 'gouger');
      // the gouger on the meadow slope; pick the spot nearby whose cross-slope best fits its legs
      const m = L.meadow; let best = null;
      for (let dx = -16; dx <= 16; dx += 2) for (let dz = -16; dz <= 16; dz += 2) {
        const x = m.x + dx, z = m.z + dz, e = 1, gx = (H(x + e, z) - H(x - e, z)) / 2, gz = (H(x, z + e) - H(x, z - e)) / 2, s = Math.hypot(gx, gz);
        if (!best || Math.abs(s - 0.47) < Math.abs(best.s - 0.47)) best = { x, z, s, gx, gz };
      }
      g.gymGouger.at(best.x, best.z);
      // face it along the contour with its left (short) side uphill: heading so that its left points up the gradient
      const up = Math.atan2(best.gx, best.gz);   // direction of the uphill vector in x,z
      const heading = Math.atan2(best.gz, -best.gx);   // its left (-cos h, sin h) points up the gradient
      go.agent.heading = heading; go.mesh.rotation.y = heading; go.agent.stop?.();
      for (let i = 0; i < 30; i++) { go.agent.x = best.x; go.agent.z = best.z; go.agent.heading = heading; go.perception?.reset?.(); g.sim.step(); }
      // the camera 9 m off, uphill and to the side (looking down over the meadow grass), hands put away (#355: 1 / 2)
      g.loadout.hands?.stowAll('capture');
      const ux = Math.sin(up), uz = Math.cos(up), a = up + 0.9;
      const cx = best.x + Math.sin(a) * d, cz = best.z + Math.cos(a) * d;
      P.position.set(cx, H(cx, cz), cz); P.velocity.set(0, 0, 0);
      const tx = go.mesh.position.x - cx, tz = go.mesh.position.z - cz, ty = go.mesh.position.y + 0.6 - (H(cx, cz) + 1.6);
      P.yaw = Math.atan2(-tx, -tz); P.pitch = Math.atan2(ty, Math.hypot(tx, tz));
      g.input.consumeMouse();
      g.sim.step(); g.sim.frame(0);
      return { slope: +best.s.toFixed(2), gait: go.mesh.userData.gait, dist: +Math.hypot(tx, tz).toFixed(1), ux, uz };
    }, [min, d]);

    await page.screenshot({ path: `${out}/sidehill-gouger-r4-${name}.png` });
    console.log('saved', name, JSON.stringify(info));
  }
  await page.close();
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
await browser.close();
server.kill();
