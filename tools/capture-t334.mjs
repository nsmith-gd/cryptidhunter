// #334 captures: the weighted retreat on #302's lit stage (a plain floor with a 0.5 m grid, so planted feet read
// against their marks), driven by the creature's real nav agent in the tunnel gym, plus one in-tunnel frame set
// with the torch on. Strips and GIFs to .ballast/media/t334/.
// Run: node tools/capture-t334.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t334';
mkdirSync(out, { recursive: true });
const PORT = 4836;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/gyms/tunnel-creature.html`);
await page.waitForFunction(() => window.__l01 && window.__tcGym, null, { timeout: 180000 });
await page.evaluate(() => {
  const L = window.__l01; L.renderer.setAnimationLoop(null); L.input.locked = true;
  for (const el of document.querySelectorAll('.l01-screen, #back-to-menu, #tc-gym, #l01-toast, #l01-hud, #l01-pack, #l01-prompt')) el.style.display = 'none';
  if (L.flashlight.on) L.flashlight.toggle();
  window.__tcGym.drv.auto = false;   // the gym's own behaviour plan off: nothing else moves it mid-run
  window.__setup = (spot, key, torch = false) => {
    const G = window.__tcGym, c = L.creature, ai = c.ai, P = L.player;
    L.fear.value = 0;
    const me = { x: (spot[0] - 32 + 0.5) * 4, z: (spot[1] - 24 + 0.5) * 4 };
    P.position.set(me.x, 0, me.z); P.velocity.set(0, 0, 0); P.yaw = spot[2]; P.pitch = -0.1;
    for (let i = 0; i < 3; i++) L.sim.step();
    const at = G.putAhead(spot[3] ?? 7); c.preview = null; c.respawnAtVantage({ creep: false });
    ai.agent.x = at.x; ai.agent.z = at.z; ai.agent.path = null; ai.agent.currentSpeed = 0; ai.agent.heading = Math.atan2(-(me.x - at.x), -(me.z - at.z));
    ai.syncMesh(); ai.mesh.visible = true;
    if (torch && !L.flashlight.on) L.flashlight.toggle();
    if (!torch && L.flashlight.on) L.flashlight.toggle();
    c.previewPose('idle', 0.5); for (let i = 0; i < 30; i++) L.sim.step();
    c.previewRetreat(G.retreatGoal(at, key), key === 'slink' ? 'withdraw' : 'startled', key === 'slink' ? 1.9 : undefined);
  };
  // The stage: the creature alone on a lit floor. view: 'side' (beside it), 'chase' (behind and above, for the bank).
  window.__stageShot = (view) => {
    const T = L.THREE, m = L.creature.ai.mesh;
    if (!window.__stage) {
      const sc = new T.Scene(); sc.background = new T.Color(0x2a2d33);
      sc.add(new T.HemisphereLight(0xdde4ff, 0x3a3226, 2.2)); const d = new T.DirectionalLight(0xffffff, 2.5); d.position.set(-3, 5, 2); sc.add(d);
      sc.add(new T.GridHelper(400, 800, 0x8a8f99, 0x555a63));
      window.__stage = { sc, cam: new T.PerspectiveCamera(40, 960 / 540, 0.1, 100) };
    }
    const { sc, cam } = window.__stage, parent = m.parent, p = m.position, h = m.rotation.y;
    if (!window.__camAnchor || view === 'side-fixed') window.__camAnchor ??= { x: p.x, z: p.z };
    sc.add(m);
    if (view === 'chase') { cam.position.set(p.x + Math.sin(h) * 3.2, 1.7, p.z + Math.cos(h) * 3.2); cam.lookAt(p.x, 0.45, p.z); }
    else { const a = window.__camAnchor; cam.position.set(a.x + 5.5, 1.1, a.z); cam.lookAt(p.x, 0.45, p.z); }
    L.renderer.render(sc, cam);
    parent?.add(m);
  };
});
const shoot = async (name, frames, every, view, prep) => {
  const dir = `${out}/f-${name}`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  await page.evaluate(prep);
  for (let f = 0; f < frames; f++) {
    await page.evaluate(({ every, view }) => {
      const L = window.__l01; for (let i = 0; i < every; i++) L.sim.step();
      if (view === 'game') { L.sim.frame(0.016); L.renderer.render(L.scene, L.camera); } else window.__stageShot(view);
    }, { every, view });
    await page.screenshot({ path: `${dir}/${String(f).padStart(2, '0')}.png` });
  }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(Math.round(60 / every / 2)), '-i', `${dir}/%02d.png`, '-vf', 'scale=480:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse', `${out}/${name}.gif`]);
  const cols = Math.min(8, frames), pick = Math.max(1, Math.floor(frames / cols));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${dir}/%02d.png`, '-vf', `select=not(mod(n\\,${pick})),scale=320:-1,tile=${cols}x1`, '-frames:v', '1', `${out}/${name}-strip.png`]);
  rmSync(dir, { recursive: true, force: true });
};
// The push-off, side on: a beat facing you, the crouch, the 0.4 s speed-up (camera fixed, it runs out of frame).
await shoot('stage-pushoff-side', 16, 3, 'side', () => { window.__camAnchor = null; window.__setup([32, 6, 0], '180'); });
// Round a corner, from behind: it slows for the bend and banks into it, head and tail trailing.
await shoot('stage-corner-chase', 24, 4, 'chase', () => window.__setup([44, 15, Math.PI], 'corner'));
// The slink-off at walking speed: same gait, no crouch.
await shoot('stage-slink-side', 16, 6, 'side', () => { window.__camAnchor = null; window.__setup([32, 6, 0], 'slink'); });
// In the tunnel, torch on it, 5 m off: it crouches and bolts away down the passage.
await shoot('tunnel-bolt-torch', 12, 4, 'game', () => window.__setup([32, 6, 0, 5], '180', true));
console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'captured, no page errors');
await browser.close(); server.kill();
