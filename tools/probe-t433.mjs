// #433 Oro-Medonte frame cost probe: at the car, the meadow and the tower (gym teleports), per spot: draw calls and
// triangles (main pass vs shadow pass), the top draw-call sources by group, CPU ms of the sim update vs the render
// call, and a still. SwiftShader renders on the CPU, so wall-clock fps here isn't the director's; the draw calls,
// triangles and the JS-side milliseconds are what carry over.
// Run: npx vite build --base=./ && node tools/probe-t433.mjs <outDir> [label]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = '.ballast/media/t433', label = 'now'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4733);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(300000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const result = {};
try {
  await page.addInitScript(() => {   // time every animation-frame callback (the game's whole frame of JS + GL calls)
    const raf = window.requestAnimationFrame.bind(window); window.__cbMs = [];
    window.requestAnimationFrame = (cb) => raf((t) => { const t0 = performance.now(); cb(t); const d = performance.now() - t0; if (window.__probe?.on && d > 1) window.__cbMs.push(d); });
  });
  await page.addInitScript(() => {
    let locked = null;
    Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
    Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
    Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  });
  await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html${process.env.Q ?? ''}`);
  await page.waitForFunction(() => window.__game?.gym361 && document.querySelector('#og-ro b'));
  await page.waitForTimeout(1500);
  await page.click('#overlay');
  await page.waitForFunction(() => __game.input.locked);
  await page.evaluate(() => {
    const g = __game, r = g.renderer, el = document.getElementById('oro-gym'); if (el) el.style.display = 'none';
    g.gym361.holdClock(18 * 60);
    // tally every draw by its top-level group (child of the scene) and pass; time the render call and the whole frame
    const P = window.__probe = { on: false, main: {}, shadow: {}, mainCalls: 0, shadowCalls: 0, mainTris: 0, shadowTris: 0, renderMs: [], frameMs: [], last: 0 };
    let inShadow = false;
    const sm = r.shadowMap, smr = sm.render.bind(sm); sm.render = (...a) => { inShadow = true; try { return smr(...a); } finally { inShadow = false; } };
    const top = (o) => { let n = o, path = o.name || o.type; while (n.parent && n.parent.type !== 'Scene') { n = n.parent; } return (n.name || n.type) + (n !== o ? ` / ${(o.name || o.type).replace(/[~:].*$/, '')}` : ''); };
    const rbd = r.renderBufferDirect.bind(r);
    r.renderBufferDirect = (cam, scene, geo, mat, obj, grp) => {
      if (P.on) { const k = top(obj), b = inShadow ? P.shadow : P.main; b[k] = (b[k] ?? 0) + 1;
        const tri = (grp ? grp.count : geo.index ? geo.index.count : geo.attributes.position?.count ?? 0) / 3 * (obj.isInstancedMesh ? obj.count : 1);
        if (!inShadow) { const g = k.split(' / ')[0] + (k.includes('flora') || k.includes('kit') ? ' / ' + k.split(' / ')[1] : ''); P.tris[g] = (P.tris[g] ?? 0) + tri; }
        if (inShadow) { P.shadowCalls++; P.shadowTris += tri; } else { P.mainCalls++; P.mainTris += tri; } }
      return rbd(cam, scene, geo, mat, obj, grp);
    };
    const rr = r.render.bind(r);
    r.render = (s, c) => { const t = performance.now(); const v = rr(s, c); if (P.on) P.renderMs.push(performance.now() - t); return v; };
    const tick = (t) => { if (P.on && P.last) P.frameMs.push(t - P.last); P.last = t; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const spots = [['car', 'car'], ['meadow', 'meadow'], ['tower', null]];
  for (const [name, tp] of spots) {
    await page.evaluate(([name, tp]) => {
      const g = __game, p = g.player;
      if (tp) g.gymTeleport(tp);
      else { const T = g.map.tower?.world ?? { x: 0, z: 0 }; const x = T.x + 14, z = T.z + 14; p.position.set(x, g.map.heightAt(x, z), z); p.yaw = Math.atan2(-(T.x - x), -(T.z - z)); p.pitch = 0.15; p.velocity.set(0, 0, 0); }
    }, [name, tp]);
    await page.waitForTimeout(4000);
    await page.evaluate(() => { const P = window.__probe; Object.assign(P, { tris: {}, on: false, main: {}, shadow: {}, mainCalls: 0, shadowCalls: 0, mainTris: 0, shadowTris: 0, renderMs: [], frameMs: [], frames: 0 });
      P.on = true; window.__cbMs = []; });
    await page.waitForTimeout(6000);
    const s = await page.evaluate(() => {
      const P = window.__probe; P.on = false; const n = Math.max(1, P.renderMs.length);
      const top = (b) => Object.entries(b).sort((a, c) => c[1] - a[1]).slice(0, 14).map(([k, v]) => [k, +(v / n).toFixed(1)]);
      const avg = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
      const k = __game.kitCull?.stats;
      return { frames: n, drawsMain: +(P.mainCalls / n).toFixed(0), drawsShadow: +(P.shadowCalls / n).toFixed(0), trisMain: Math.round(P.mainTris / n), trisShadow: Math.round(P.shadowTris / n),
        renderMs: +avg(P.renderMs).toFixed(1), cbMs: +avg(window.__cbMs).toFixed(1), cbN: window.__cbMs.length,
        trisBy: Object.entries(P.tris).sort((a, c) => c[1] - a[1]).slice(0, 16).map(([k, v]) => [k, Math.round(v / n / 1000) + 'k']), frameMs: +avg(P.frameMs).toFixed(1), kit: k, topMain: top(P.main), topShadow: top(P.shadow), programs: __game.renderer.info.programs?.length,
          cullMs: (() => { const kc = __game.kitCull; if (!kc) return null; const t0 = performance.now(); for (let i = 0; i < 5; i++) kc.update(true); return +((performance.now() - t0) / 5).toFixed(2); })(),
          warm: __game.shaderWarm ?? null, tiles: __game.oroTiles ?? null };
    });
    result[name] = s;
    console.log(name, JSON.stringify(s));
    await page.screenshot({ path: `${out}/${label}-${name}.png` });
  }
} finally {
  writeFileSync(`${out}/probe-${label}.json`, JSON.stringify(result, null, 1));
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
  await browser.close();
  try { process.kill(-server.pid); } catch {}
}
