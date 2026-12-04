// #297 No more sinking through the floor. In the tunnel-creature gym:
//  1. beside the nest's drain grate, startle it: it steps onto the grate, the lid swings up, it squeezes down
//     (never below the rim while visible), the lid slams; the log says "exit: grate nest"; 6 frames captured;
//  2. out in a tunnel with no grate near: startle it: it runs, stays at floor height, and only hides once it
//     is out of your sight; the log says "exit: ran out of sight".
// Run: npx vite build && node tools/check-t297.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t297';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4597);
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(180000);
const errors = [], consoleLines = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (/^exit: /.test(m.text())) consoleLines.push(m.text()); });
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 600)); };

await page.goto(`http://localhost:${PORT}/gyms/tunnel-creature.html`);
await page.waitForFunction(() => window.__l01 && window.__tcGym, null, { timeout: 120000 });
await page.evaluate(() => {
  const L = window.__l01;
  L.renderer.setAnimationLoop(null); L.input.locked = true;
  for (const el of document.querySelectorAll('.l01-screen, #l01-overlay')) el.style.display = 'none';
  document.getElementById('tc-gym').style.display = 'none';
  window.__hold = { p: null, yaw: 0, pitch: 0 };
  window.__keep = () => { const h = window.__hold; if (h.p) { L.player.position.set(h.p.x, 0, h.p.z); L.player.velocity?.set(0, 0, 0); L.player.yaw = h.yaw; L.player.pitch = h.pitch; } };
  window.__step = (s, each) => { for (let t = 0; t < s; t += 1 / 60) { window.__keep(); L.sim.step(); each?.(); } };
  window.__frame = () => { window.__keep(); L.sim.frame?.(0.016); L.renderer.render(L.scene, L.camera); };
  window.__aim = (x, z) => { const p = L.player.position; window.__hold.yaw = Math.atan2(-(x - p.x), -(z - p.z)); };
});

// 1. Beside the nest grate.
const setup = await page.evaluate(() => {
  const L = window.__l01, ai = L.creature.ai;
  if (L.flashlight.on) L.flashlight.toggle();
  document.getElementById('tc-nestgrate').onclick();
  const p = L.player.position; window.__hold = { p: { x: p.x, z: p.z }, yaw: L.player.yaw, pitch: -0.2 };
  window.__step(0.5);
  const g = L.creature.grates.byId('nest'), m = ai.mesh.position;
  window.__aim((m.x + g.x) / 2, (m.z + g.z) / 2);
  window.__frame();
  return { grate: { x: +g.x.toFixed(1), z: +g.z.toFixed(1) }, creature: { x: +m.x.toFixed(1), z: +m.z.toFixed(1) }, toGrate: +Math.hypot(m.x - g.x, m.z - g.z).toFixed(2), you: +ai.playerDistance.toFixed(1), seen: L.creature.inSight(), state: ai.state, grates: L.creature.grates.list.map((x) => x.id) };
});
check('4 drain grates on the map, one beside the nest', setup.grates.length === 4 && setup.grates.includes('nest'), setup);
check('it stands within 1.5 m of the nest grate, in your sight, still lingering', setup.toGrate <= 1.5 && setup.seen && setup.state === "linger", setup);
// A torch-lit look at the grate before anything happens.
await page.evaluate(() => { const L = window.__l01; if (!L.flashlight.on) L.flashlight.toggle(); window.__step(0.1); window.__frame(); });
await page.screenshot({ path: `${out}/t297-after-00-nest-grate.png` });
await page.evaluate(() => { document.getElementById('tc-startle').onclick(); });
const FRAMES = [0.15, 0.45, 0.65, 0.9, 1.15, 1.45];
const track = { minYVisible: Infinity, minScaleY: Infinity, maxLid: 0, hiddenAt: null, shutAt: null, samples: [] };
let tNow = 0;
for (let i = 0; i < FRAMES.length; i++) {
  const s = await page.evaluate(({ until, from }) => {
    const L = window.__l01, ai = L.creature.ai, g = L.creature.grates.byId('nest'), m = ai.mesh;
    let t = from; const r = { minY: Infinity, minSY: Infinity, maxLid: 0, hiddenAt: null, shutAt: null, wasOpen: false };
    while (t < until) {
      window.__step(1 / 60); t += 1 / 60;
      if (m.visible) { r.minY = Math.min(r.minY, m.position.y); r.minSY = Math.min(r.minSY, m.scale.y / (m.userData.baseScale?.y ?? 1)); }
      else if (r.hiddenAt == null) r.hiddenAt = +t.toFixed(2);
      r.maxLid = Math.max(r.maxLid, g.lid); if (g.lid > 0.5) r.wasOpen = true;
      if (r.wasOpen && g.lid === 0 && r.shutAt == null) r.shutAt = +t.toFixed(2);
    }
    window.__frame();
    return { ...r, t: +t.toFixed(2), state: ai.state, visible: m.visible, lid: +g.lid.toFixed(2), y: +m.position.y.toFixed(3), scaleY: +(m.scale.y / (m.userData.baseScale?.y ?? 1)).toFixed(2), onGrate: +Math.hypot(m.position.x - g.x, m.position.z - g.z).toFixed(2) };
  }, { until: FRAMES[i], from: tNow });
  tNow = s.t;
  track.minYVisible = Math.min(track.minYVisible, s.minY); track.minScaleY = Math.min(track.minScaleY, s.minSY); track.maxLid = Math.max(track.maxLid, s.maxLid);
  track.hiddenAt ??= s.hiddenAt; track.shutAt ??= s.shutAt; track.samples.push({ t: s.t, state: s.state, visible: s.visible, lid: s.lid, scaleY: s.scaleY, onGrate: s.onGrate });
  await page.screenshot({ path: `${out}/t297-strip-${i + 1}.png` });
}
const after = await page.evaluate(() => { window.__step(0.4); const L = window.__l01, ai = L.creature.ai; return { state: ai.state, visible: ai.mesh.visible, lid: L.creature.grates.byId('nest').lid, events: (ai.events ?? []).filter((e) => ['exit', 'grate-open', 'drain'].includes(e.type)).map((e) => `${e.type}${e.grate ? ' ' + e.grate : ''}${e.how ? ' ' + e.how : ''}`) }; });
check('startled by the grate: it leaves by the grate ("exit: grate nest" logged)', consoleLines.filter((l) => l === 'exit: grate nest').length === 1 && after.events.filter((e) => e === 'exit nest grate').length === 1, { consoleLines, events: after.events });
check('the lid swings open, then slams shut', track.maxLid >= 0.99 && after.lid === 0 && after.events.includes('grate-open nest') && after.events.includes('drain nest'), { maxLid: track.maxLid, after });
check('it squeezes down: its body squashes at the rim, never below it while visible', track.minYVisible >= -0.001 && track.minScaleY < 0.4, { minY: track.minYVisible, minScaleY: track.minScaleY });
check('it is on the grate when it goes, then gone (den)', track.samples.some((s) => s.onGrate < 0.15 && s.visible) && !after.visible && after.state === 'den', { samples: track.samples, after });

// 2. Out in a tunnel, no grate near.
const run = await page.evaluate(() => {
  const L = window.__l01, ai = L.creature.ai, cr = L.creature;
  // East gallery vantage: put it 8 m ahead of you down the tunnel, torch on.
  cr.respawnAtVantage();
  const v = cr.vantages.find((x) => x.key === 'east-gallery');
  let me = null, at = null;
  for (const r of [8, 7, 9, 6]) for (let k = 0; k < 24 && !me; k++) { const a = (k / 24) * Math.PI * 2, x = v.x + Math.cos(a) * r, z = v.z + Math.sin(a) * r; if (cr.grid.isWalkable(x, z) && ai.perception.clearLine(v.x, v.z, { x, y: 0, z })) { me = { x, z }; at = { x: v.x, z: v.z }; } }
  ai.agent.x = at.x; ai.agent.z = at.z; ai.agent.path = null; ai.mesh.position.set(at.x, 0, at.z); ai.mesh.visible = true; ai.setState('linger', 'check'); ai.lingerLeft = 30;
  window.__hold = { p: me, yaw: 0, pitch: -0.05 }; window.__aim(at.x, at.z);
  window.__step(0.3);
  const near = cr.grates.nearest(ai.agent.x, ai.agent.z, 1.5);
  document.getElementById('tc-startle').onclick();
  let t = 0, minY = Infinity, hiddenWhileSeen = 0, hiddenAt = null, last = null;
  while (t < 15 && ai.mesh.visible) {
    const m = ai.mesh.position; window.__aim(m.x, m.z);
    window.__step(1 / 60); t += 1 / 60;
    if (ai.mesh.visible) { minY = Math.min(minY, m.y); last = { seen: cr.inSight(), d: +ai.playerDistance.toFixed(1), state: ai.state }; }
    else { hiddenAt = +t.toFixed(2); if (cr.inSight()) hiddenWhileSeen++; last = { ...last, atHide: { seen: cr.inSight(), d: +ai.playerDistance.toFixed(1) } }; }
  }
  window.__step(0.1);
  return { nearGrate: near?.id ?? null, hiddenAt, minY, last, hiddenWhileSeen, events: (ai.events ?? []).filter((e) => ['exit', 'exit-hidden', 'drain'].includes(e.type)).slice(-3).map((e) => `${e.type} ${e.how ?? e.grate ?? ''}`) };
});
check('no grate near: it runs ("exit: ran out of sight" logged), never sinking (stays at floor height)', run.nearGrate === null && consoleLines.includes('exit: ran out of sight') && run.minY >= -0.001 && run.events.some((e) => /^exit(-hidden)? run/.test(e)), { run, consoleLines });
check('it only hides once you can no longer see it', run.hiddenAt != null && run.hiddenWhileSeen === 0, run);
check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
