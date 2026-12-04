// Creature cues (#213), in the build. gyms/tunnel-creature.html: the six CC0 clips load and decode; with
// the creature put out at a vantage in sight, "it noticed you" (intake) fires once as its perception
// crosses aware and the claw scrapes repeat while it's out at the edge of the light; flinch / startled /
// reveal / gone play hiss-spit, chitter-scuttle-a, breath-creak and a quiet far-scrape at its mesh (gone:
// where it was last seen); a creature on your left pans left, one behind you is low-passed; no square-wave
// chitter is made any more while it watches you. tunnel.html?play&audio=debug shows the cue readout.
// Run: npm run build && node tools/check-t213.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t213';
mkdirSync(out, { recursive: true });
const PORT = 4513;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`);
// Count oscillators by type (the old chitters were square waves).
await page.addInitScript(() => {
  window.__osc = { square: 0, other: 0 };
  const C = window.AudioContext; if (!C) return;
  const orig = C.prototype.createOscillator;
  C.prototype.createOscillator = function () {
    const o = orig.call(this);
    // The torch's switch click is a square tick at a fixed pitch (2200/1300/900/380 Hz); the old creature
    // chitters were square bursts at random pitches. Count only those.
    let t = 'sine'; Object.defineProperty(o, 'type', { get: () => t, set: (v) => { t = v; }, configurable: true });
    const setF = o.frequency.setValueAtTime.bind(o.frequency);
    o.frequency.setValueAtTime = (f, at) => { if (t === 'square') window.__osc[Number.isInteger(f) ? 'other' : 'square']++; return setF(f, at); };
    return o;
  };
});
const base = `http://localhost:${PORT}/`;
try {
  await page.goto(`${base}gyms/tunnel-creature.html?audio=debug`);
  await page.waitForFunction(() => window.__tcGym && window.__l01?.voice, null, { timeout: 120000 });
  await page.evaluate(() => { const i = window.__l01.input; Object.defineProperty(i, 'locked', { get: () => true, set() {}, configurable: true }); for (const e of document.querySelectorAll('#l01-overlay, .l01-screen')) e.style.display = 'none'; window.__tcGym.drv.auto = false; });
  await page.mouse.click(640, 360);   // a gesture for the audio context
  const L = '__l01';
  // 1) The six clips load and decode.
  const clips = await page.evaluate(async () => {
    const c = window.__l01.voice, ctx = c.getContext(); await ctx.resume?.();
    c.preload(); await Promise.all([...c.loading.values()]);
    return [...c.buffers].map(([k, b]) => [k, b ? +b.duration.toFixed(2) : null]);
  });
  check('all six creature clips load and decode', clips.length === 6 && clips.every(([, d]) => d > 0.2), clips);

  // 2) Out at a vantage in sight: intake once as it notices you, then the scrapes.
  const out1 = await page.evaluate(async (L) => {
    const g = window[L], cr = g.creature;
    cr.ai.perception.setStage('unaware'); g.voice.wasAware = false;
    const ok = cr.respawnAtVantage({ creep: false });
    const t0 = performance.now(); const seen = new Set();
    while (performance.now() - t0 < 25000) {
      await new Promise((r) => setTimeout(r, 250));
      for (const e of g.voice.log) seen.add(e.name);
      if (seen.has('notices') && g.voice.log.filter((e) => e.name === 'edge').length >= 2) break;
    }
    return { ok, state: cr.state, stage: cr.ai.perception.stage, log: g.voice.log.map((e) => `${e.name}@${e.dist}m`), notices: g.voice.log.filter((e) => e.name === 'notices').length, edge: g.voice.log.filter((e) => e.name === 'edge').length };
  }, L);
  check('it notices you: one intake as its perception crosses aware', out1.ok && out1.notices === 1, out1);
  check('while it is out at the edge of the light, the claw scrapes repeat at its position', out1.edge >= 2, out1.log);
  check('no square-wave chitter while it watches you (the synth stare is gone)', await page.evaluate(() => window.__osc.square) === 0, await page.evaluate(() => window.__osc));
  await page.screenshot({ path: `${out}/gym-debug-readout.png` });

  // 3) The event cues, through the creature's own event stream, and their placement.
  const ev = await page.evaluate(async (L) => {
    const g = window[L], cr = g.creature, cam = g.camera, m = cr.mesh;
    const f = new g.THREE.Vector3(); cam.getWorldDirection(f); f.y = 0; f.normalize();
    const left = new g.THREE.Vector3(f.z, 0, -f.x);                          // 90° to the left of where you face
    const put = (v, d) => { m.position.set(cam.position.x + v.x * d, 0, cam.position.z + v.z * d); m.visible = true; };
    const res = {};
    put(left, 6); cr.ai.emit('flinch', {}); res.flinch = g.voice.log.at(-1);
    put(f, 8); cr.ai.emit('startled', { why: 'your light' }); res.startled = g.voice.log.at(-1);
    put(f.clone().negate(), 7); cr.ai.emit('reveal', {}); res.reveal = g.voice.log.at(-1);
    put(f, 12); const seenAt = m.position.clone(); cr.ai.emit('reveal-gone', {}); m.visible = false; m.position.set(0, -50, 0);
    cr.ai.emit('gone', {}); res.gone = g.voice.log.at(-1); res.goneAt = Math.hypot(seenAt.x - cam.position.x, seenAt.z - cam.position.z).toFixed(1);
    await new Promise((r) => setTimeout(r, 600));
    return res;
  }, L);
  check('flinch plays hiss-spit at it (on your left: panned left)', ev.flinch?.clip === 'flinch/hiss-spit' && ev.flinch.pan < -0.5, ev.flinch);
  check('startled plays chitter-scuttle-a at it', ev.startled?.clip === 'retreat-chitter/chitter-scuttle-a' && !ev.startled.behind, ev.startled);
  check('reveal plays breath-creak at it (behind you: the duller version)', ev.reveal?.clip === 'wheel-reveal/breath-creak' && ev.reveal.behind, ev.reveal);
  check('gone plays a quiet far-scrape where it was last seen', ev.gone?.clip === 'gone/far-scrape' && Math.abs(ev.gone.dist - Number(ev.goneAt)) < 1.5, { gone: ev.gone, lastSeen: ev.goneAt });
  const read = await page.evaluate(() => document.getElementById('creature-cues')?.textContent ?? null);
  check('?audio=debug lists the cues with clip, distance and side', !!read && /hiss-spit/.test(read) && /far-scrape/.test(read), read?.split('\n').slice(0, 4));
  await page.screenshot({ path: `${out}/gym-debug-readout-events.png` });

  // 4) The tunnel itself: tunnel.html?play&audio=debug carries the same cues and readout.
  await page.goto(`${base}tunnel.html?play&audio=debug`);
  await page.waitForFunction(() => window.__l01?.voice, null, { timeout: 120000 });
  check('tunnel.html?play&audio=debug has the creature cues and the readout', await page.evaluate(() => !!document.getElementById('creature-cues') && !!window.__l01.voice), null);
  check('no page errors', errors.length === 0, errors);
} catch (e) {
  check('run', false, String(e.stack || e));
} finally {
  await browser.close(); server.kill();
}
console.log(results.join('\n'));
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
