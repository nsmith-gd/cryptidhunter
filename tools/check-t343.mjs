// #343 The Gouger's sign trail and the lead signs. Run: npx vite build --base=./ && node tools/check-t343.mjs [outDir]
//   A three lead signs on the hiking trail, the first within ~2 minutes' walk of the car; different spots on another seed
//   B from each lead the signs run on, gap after gap, all the way to the Gouger
//   C live walking: a lopsided pair every stride with the short print uphill, hair ~15 m, droppings ~30 m, grazing patches
//   D every Gouger sign can be inspected (E: journal) and photographed (evidence)
//   E ordinary deer prints sit near the trail
//   F gym: Show true route, Reroll lead signs, the sign sliders and the found / dropped readout
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t343';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4643);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
let failed = false;
const check = (name, ok, s) => { if (!ok) failed = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s).slice(0, 700)}`); };
const errors = [];
async function open(seed) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    let locked = null;
    Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
    Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
    Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  });
  await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?seed=${seed}`);
  await page.waitForFunction(() => window.__game?.gym343 && document.querySelector('#og-ro b'));
  await page.waitForTimeout(1200);
  return page;
}
const leadsOf = (page) => page.evaluate(() => __game.levelFlow.leadPlan.leads.map((l) => ({ kind: l.kind, s: Math.round(l.s), x: +l.x.toFixed(1), z: +l.z.toFixed(1), placed: !!l.clue && __game.clues.clues.includes(l.clue) })));

try {
  const page = await open(343);
  // ---- A ----
  const leads = await leadsOf(page);
  const walk = await page.evaluate(() => __game.player.walkSpeed ?? __game.player.speed ?? 1.4);
  const other = await open(344);
  const leads2 = await leadsOf(other);
  await other.close();
  check('A three lead signs (print, hair, droppings) on the trail, the first within 2 min walk of the car; another trip puts them elsewhere',
    leads.length === 3 && leads.every((l) => l.placed) && new Set(leads.map((l) => l.kind)).size === 3 && leads[0].s / 1.4 < 120 && JSON.stringify(leads) !== JSON.stringify(leads2),
    { leads, leads2, walk, firstLeadSeconds: Math.round(leads[0].s / 1.4) });

  // ---- B ----
  const B = await page.evaluate(() => {
    const g = __game, go = g.gym343 && g.cryptids.cryptids.find((c) => c.profile.id === 'gouger');
    const signs = g.clues.clues.filter((c) => c.cryptidId === 'gouger').sort((a, b) => a.id - b.id);
    const res = g.levelFlow.leadPlan.leads.map((l) => {
      // From the lead, step to the nearest newer sign within reach, again and again: how close do you get to it?
      let at = l.clue, hops = 0, maxGap = 0;
      const seen = new Set([at.id]);
      for (;;) {
        let best = null, bd = 18;
        for (const c of signs) { if (c.id <= at.id || seen.has(c.id) || c.data?.lead) continue; const d = Math.hypot(c.x - at.x, c.z - at.z); if (d < bd) { bd = d; best = c; } }
        if (!best) break;
        maxGap = Math.max(maxGap, bd); seen.add(best.id); at = best; hops++;
      }
      return { kind: l.kind, hops, maxGap: +maxGap.toFixed(2), endToGouger: Math.round(Math.hypot(at.x - go.agent.x, at.z - go.agent.z)) };
    });
    return { res, signs: signs.length, preroll: g.levelFlow.preroll };
  });
  check('B from every lead the signs run on (no gap over 18 m) to within sight of the Gouger', B.res.every((r) => r.hops > 30 && r.endToGouger < 20), B);

  // ---- C live walking ----
  const C = await page.evaluate(() => {
    const g = __game, go = g.cryptids.cryptids.find((c) => c.profile.id === 'gouger'), trail = g.clueTrails.trailFor(go);
    const firstId = g.clues.nextId;
    g.player.position.set(g.map.exit.x, 0, g.map.exit.z);   // far away: it just grazes along its contour
    let metres = 0, last = { x: go.agent.x, z: go.agent.z };
    for (let i = 0; i < 30 * 240; i++) { g.cryptids.update(1 / 30); g.clueTrails.update(1 / 30); metres += Math.hypot(go.agent.x - last.x, go.agent.z - last.z); last = { x: go.agent.x, z: go.agent.z }; }
    const fresh = g.clues.clues.filter((c) => c.id >= firstId && c.cryptidId === 'gouger');
    const pairs = fresh.filter((c) => c.type === 'footprint');
    const H = g.map.heightAt;
    // The short print is on the uphill side: local +x (cos h, -sin h) side is up when data.up > 0.
    const upOk = pairs.filter((c) => { const h = c.rotationY, rx = Math.cos(h), rz = -Math.sin(h); return Math.sign(H(c.x + rx * 0.6, c.z + rz * 0.6) - H(c.x - rx * 0.6, c.z - rz * 0.6) || 1) === c.data.up; }).length;
    const n = (t) => fresh.filter((c) => c.type === t).length;
    return { metres: Math.round(metres), pairs: pairs.length, upOk, hair: n('hair'), scat: n('scat'), grazed: n('grazed'), life: fresh[0]?.lifetime, state: go.state };
  });
  check('C walking it leaves a pair every ~1 m (short print uphill), hair every ~15 m, droppings every ~30 m, flattened grass where it grazed; 20 min lifetime',
    C.metres > 60 && Math.abs(C.pairs - C.metres) < C.metres * 0.15 && C.upOk === C.pairs && C.hair >= Math.floor(C.metres / 20) && C.scat >= Math.floor(C.metres / 40) && C.grazed >= 1 && C.life === 1200, C);

  // ---- D inspect + photograph ----
  const D = await page.evaluate(() => {
    const g = __game, out = [];
    for (const l of g.levelFlow.leadPlan.leads) {
      const c = l.clue, eye = new g.THREE.Vector3(c.x + 1.2, c.y + 1.6, c.z + 1.2);
      g.camera.position.copy(eye); g.camera.lookAt(c.x, c.y + 0.03, c.z); g.camera.updateMatrixWorld();
      const e = g.journal.record(c);
      const item = g.evidence.photographed();
      out.push({ kind: l.kind, logged: !!e, text: e?.description ?? e?.text ?? null, photo: item?.name ?? null });
    }
    const grazed = g.clues.clues.find((c) => c.type === 'grazed' && !c.found);
    if (grazed) { g.camera.position.set(grazed.x + 1.2, grazed.y + 1.6, grazed.z + 1.2); g.camera.lookAt(grazed.x, grazed.y, grazed.z); g.camera.updateMatrixWorld(); const e = g.journal.record(grazed); out.push({ kind: 'grazed', logged: !!e, text: e?.description ?? e?.text, photo: g.evidence.photographed()?.name ?? null }); }
    return { out, found: document.querySelector('#og-ro').innerText.match(/Signs found[^\n]*\n?[^\n]*/)?.[0] };
  });
  check('D each lead sign and a grazing patch log to the journal (E) and photograph as evidence', D.out.length === 4 && D.out.every((o) => o.logged && o.photo), D);

  // ---- E deer near the trail ----
  const E = await page.evaluate(() => {
    const g = __game, T = g.map.leadSigns.trail;
    const dist = (x, z) => { let b = Infinity; for (let i = 1; i < T.length; i++) { const a = T[i - 1], c = T[i], dx = c.x - a.x, dz = c.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))); b = Math.min(b, Math.hypot(x - a.x - dx * t, z - a.z - dz * t)); } return b; };
    const near = g.clues.clues.filter((c) => c.type === 'deerTrack' && dist(c.x, c.z) < 8);
    return { near: near.length, big: near.filter((c) => c.data?.scale > 1).length };
  });
  check('E ordinary deer prints by the trail to tell apart', E.near > 20, E);

  // ---- F gym ----
  await page.click('#og-route');
  const F1 = await page.evaluate(() => ({ line: !!__game.scene.getObjectByName('debug-path-gouger')?.visible, rings: __game.levelFlow.debugGroup?.visible }));
  const before = await leadsOf(page);
  await page.click('#og-reroll');
  await page.waitForTimeout(500);
  const after = await leadsOf(page);
  const ro = await page.evaluate(() => document.querySelector('#og-ro').innerText);
  const sl = await page.evaluate(() => { const S = __game.gym343.SIGN_SLIDERS; const el = [...document.querySelectorAll('#oro-gym label')].find((l) => /Hair tuft every/.test(l.textContent)).querySelector('input'); el.value = 30; el.dispatchEvent(new Event('input', { bubbles: true })); const go = __game.cryptids.cryptids.find((c) => c.profile.id === 'gouger'); return { hairEvery: go.profile.clues.hair.every.map(Math.round), names: S.map((s) => s[0]) }; });
  check('F gym: the true route and lead rings show, Reroll lays new lead signs, sliders write the sign specs, found / dropped reads out',
    F1.line && F1.rings && JSON.stringify(before) !== JSON.stringify(after) && after.every((l) => l.placed) && /Signs found \/ dropped\s*\d+ \/ \d+/.test(ro) && sl.hairEvery[0] === 26, { F1, before, after, ro: ro.match(/Signs found[^\n]*\n?[^\n]*/)?.[0], sl, errors: errors.slice(0, 3) });

  // ---- captures ----
  await page.click('#overlay');   // into play (pointer lock), so the pause screen is out of the way
  await page.waitForFunction(() => __game.input.locked);
  await page.evaluate(() => { __game.gym343.signs.route = false; __game.gym343.showRoute(); document.querySelector('#og-route').classList.remove('on'); __game.gym343.signs.next = 0; });
  for (let i = 0; i < 3; i++) {
    const kind = await page.evaluate(() => { const l = __game.levelFlow.leadPlan.leads[__game.gym343.signs.next % 3]; __game.gym343.goToLead(); return l.kind; });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/lead-${i + 1}-${kind}.png` });
  }
  // Off the trail: stand on the route a few metres past the first lead, looking along the pairs.
  await page.evaluate(() => {
    const g = __game, l = g.levelFlow.leadPlan.leads[0], signs = g.clues.clues.filter((c) => c.cryptidId === 'gouger' && c.type === 'footprint' && c.id > l.clue.id).sort((a, b) => a.id - b.id);
    const a = signs[4], b = signs[14];
    g.player.position.set(a.x, g.map.heightAt(a.x, a.z), a.z); g.player.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); g.player.pitch = -0.5;
  });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/following-pairs.png` });
  await page.evaluate(() => { const g = __game, c = g.clues.clues.find((x) => x.type === 'grazed'); if (!c) return; g.player.position.set(c.x + 1.5, g.map.heightAt(c.x + 1.5, c.z + 1.5), c.z + 1.5); g.player.yaw = Math.atan2(1.5, 1.5); g.player.pitch = -0.7; });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/grazed-grass.png` });
  await page.evaluate(() => { __game.gym343.signs.route = true; __game.gym343.showRoute(); const g = __game, l = g.levelFlow.leadPlan.leads[1]; g.player.position.set(l.x + 8, g.map.heightAt(l.x, l.z) + 14, l.z + 14); g.player.yaw = Math.atan2(-(l.x - l.x - 8), -(l.z - l.z - 14)); g.player.pitch = -0.6; });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/gym-true-route.png` });
  check('no page errors', errors.length === 0, errors.slice(0, 3));
} catch (e) { failed = true; console.log('FAIL exception', e.message); }
await browser.close();
server.kill();
process.exit(failed ? 1 : 0);
