// #374 Sidehill Gouger round 6 captures. Run: npx vite build --base=./ && node tools/capture-t374.mjs [outDir] [part ...]
//   views : look-dev front / three-quarter / side (close camera, the hillside, angles 0 / 40 / 60: the side taken a little off square so the hill's fall line tilts across the frame)
//   gait  : walk-cycle frames on its hillside (level, even) and on flat ground (lean + hobble), front-on; saved as
//           numbered PNGs; tools/sheet-t374.py turns them into the GIFs and the side-by-side sheet
//   game  : in the game (gyms/oro-medonte.html): the staged reveal (gym 'Gouger reveal'), 6 m, dusk and day
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const [out = '.ballast/media/t374', ...parts] = process.argv.slice(2);
const want = (p) => !parts.length || parts.includes(p);
mkdirSync(out, { recursive: true });
const PORT = 4784;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [];
const newPage = async (w, h) => { const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); p.setDefaultTimeout(240000); p.on('pageerror', (e) => errors.push(e.message)); return p; };

if (want('views')) {
  const page = await newPage(1920, 1080);
  for (const [view, angle] of [['front', 0], ['three-quarter', 40], ['side', 60]]) {
    await page.goto(`http://localhost:${PORT}/lookdev.html?clean&cam=close&subject=gouger&angle=${angle}`);
    await page.waitForFunction(() => window.__lookdev, null, { timeout: 60000 });
    await page.evaluate(() => window.__lookdev.ready);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/sidehill-gouger-r6-${view}.png` });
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
  if (process.env.CONE_DEBUG) await page.addInitScript(() => { window.__coneDebug = 1; });
  await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
  await page.waitForFunction(() => window.__game?.gymGouger && window.__game?.gym361);
  await page.waitForTimeout(1500);
  await page.mouse.click(150, 450);
  await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 15000 }).catch(() => {});
  for (const [name, dusk] of [['ingame-dusk', true], ['ingame-day', false]]) {
    const info = await page.evaluate((dusk) => {
      const g = __game;
      document.getElementById('oro-gym').style.display = 'none';
      const R = g.gymReveal.go({ dusk });
      const go = g.cryptids.cryptids.find((c) => c.profile.id === 'gouger');
      g.loadout.hands?.stowAll('capture');   // #355: 1 / 2 put the camera and torch away
      
      for (let i = 0; i < 40; i++) { go.agent.x = R.x; go.agent.z = R.z; go.agent.heading = R.heading; go.agent.stop?.(); go.perception?.reset?.(); g.sim.step(); }
      g.input.consumeMouse(); g.sim.step(); g.sim.frame(0);
      // the beast's height on screen (its bounding box projected), as a share of the frame
      const box = new g.THREE.Box3().setFromObject(go.mesh), cam = g.camera ?? g.player.camera;
      let lo = 1, hi = -1; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) { const v = new g.THREE.Vector3(x, y, z).project(cam); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); }
      let hits = null;
      if (window.__coneDebug && !dusk) { const rc = new g.THREE.Raycaster(); rc.setFromCamera(new g.THREE.Vector2(950 / 960 - 1, 1 - 636 / 540), cam); hits = rc.intersectObjects(g.scene.children, true).slice(0, 6).map((h) => `${h.object.name}|${h.object.parent?.name}|${h.object.type}|${h.object.material?.color?.getHexString?.()}|${h.distance.toFixed(2)}`); }
      return { hits, slope: +R.s.toFixed(2), deg: +(Math.atan(R.s) * 57.3).toFixed(1), skyBehind: R.skyBehind, gait: go.mesh.userData.gait, frameHeight: +((hi - lo) / 2).toFixed(3) };
    }, dusk);
    await page.screenshot({ path: `${out}/sidehill-gouger-r6-${name}.png` });
    console.log('saved', name, JSON.stringify(info));
  }
  await page.close();
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
await browser.close();
server.kill();
