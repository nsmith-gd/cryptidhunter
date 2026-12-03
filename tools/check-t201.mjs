// Body language for the new behaviours (#201). Run: npm run check:t201 [outDir]
// In gyms/tunnel-creature.html: "Put it 8 m ahead in the dark", then the pose buttons. The warning
// (reared tall, head low, arms spread, eyes flared) has to read at a glance at 8 m in the dark: lit
// only by its own eyes, and in torchlight. Measured: how much of the frame around it shows (bright
// pixels) and how wide its silhouette is, warning vs resting. Charge, swipe and duck play too, the
// sound buttons play without errors, and the lookdev gym (gyms/creature.html) has the new poses.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t201';
mkdirSync(out, { recursive: true });
const PORT = 4501;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(240000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 500)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
// How the creature shows on screen. The tunnel behind it is lit, so plain brightness says nothing: the frame
// is rendered with it hidden and shown, and the pixels that change are its footprint (area, width), and of
// those, the warm-lit ones (red well over blue: its amber eyes and eye-light, or the torch on its hide).
const MEASURE = () => {
  const g = __l01, m = g.creature.mesh, cam = g.camera, cv = g.renderer.domElement;
  const v = new g.THREE.Vector3(m.position.x, 1.0, m.position.z).project(cam);
  const W = cv.width, H = cv.height, cx = (v.x + 1) / 2 * W, cy = (1 - v.y) / 2 * H;
  const bw = Math.round(W * 0.2), bh = Math.round(H * 0.5), x0 = Math.max(0, Math.round(cx - bw / 2)), y0 = Math.max(0, Math.round(cy - bh / 2));
  const grab = () => {
    g.renderer.render(g.scene, cam);
    const c2 = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d');
    c2.drawImage(cv, 0, 0); return c2.getImageData(x0, y0, bw, bh).data;
  };
  const shown = grab(); m.visible = false; const hidden = grab(); m.visible = true; grab();
  let area = 0, warm = 0, minX = Infinity, maxX = -Infinity;
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const i = (y * bw + x) * 4, dd = Math.abs(shown[i] - hidden[i]) + Math.abs(shown[i + 1] - hidden[i + 1]) + Math.abs(shown[i + 2] - hidden[i + 2]);
    if (dd > 24) { area++; minX = Math.min(minX, x); maxX = Math.max(maxX, x); if (shown[i] > shown[i + 2] + 40 && shown[i] > 90) warm++; }
  }
  return { area, warm, widthPx: maxX > minX ? maxX - minX : 0, box: [bw, bh] };
};

try {
  await page.goto(`http://localhost:${PORT}/gyms/tunnel-creature.html`);
  await page.waitForFunction(() => window.__l01 && window.__tcGym);
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
  await page.waitForFunction(() => __l01.input.locked);
  // Face it down its tunnel (it starts out at a vantage in sight), then put it 8 m ahead in the dark.
  const at8 = await page.evaluate(() => {
    const g = __l01, m = g.creature.mesh.position, p = g.player;
    p.yaw = Math.atan2(-(m.x - p.position.x), -(m.z - p.position.z)); p.pitch = -0.05;
    for (let i = 0; i < 10; i++) g.sim.step();
    document.getElementById('tc-at8').click();
    for (let i = 0; i < 5; i++) g.sim.step();
    const e = g.trace.filter((x) => x.type === 'gym-at-8m').at(-1);
    p.yaw = Math.atan2(-(m.x - p.position.x), -(m.z - p.position.z)); p.pitch = Math.atan2(1.0 - g.camera.position.y, Math.hypot(m.x - p.position.x, m.z - p.position.z));
    for (let i = 0; i < 3; i++) g.sim.step();
    return { placed: e ?? null, dist: +Math.hypot(m.x - p.position.x, m.z - p.position.z).toFixed(1), torch: g.flashlight.on, visible: g.creature.mesh.visible };
  });
  check('"Put it 8 m ahead in the dark": it stands about 8 m ahead of you, torch off', !!at8.placed && at8.dist > 6.5 && at8.dist < 9.5 && !at8.torch && at8.visible, at8);

  const shoot = async (pose, torch, file, secs = 0.6) => {
    return page.evaluate(([pose, torch, secs, M]) => {
      const g = __l01; if (g.flashlight.on !== torch) g.flashlight.toggle();
      if (pose) document.querySelector(`[data-pose="${pose}"]`).click(); else g.creature.previewPose('idle', 5);
      for (let t = 0; t < secs; t += 1 / 60) g.sim.step();
      return (0, eval)(`(${M})`)();
    }, [pose, torch, secs, MEASURE.toString()]).then(async (r) => { await page.screenshot({ path: `${out}/${file}` }); return r; });
  };
  const restDark = await shoot(null, false, '01-dark-8m-resting.png');
  const warnDark = await shoot('warn', false, '02-dark-8m-warning-eyes-only.png');
  // Lit only by its eyes: resting, two small amber points on a dark shape; warning, the flared eyes light its
  // face and chest and the arms fling out, so the warm patch and the silhouette both grow.
  check('8 m, no torch: the warning reads at a glance: its eyes light it up (3x the warm-lit area) and it spreads (1.5x as wide)',
    warnDark.warm >= 3 * Math.max(1, restDark.warm) && warnDark.widthPx >= 1.5 * Math.max(1, restDark.widthPx), { restDark, warnDark });
  const restTorch = await shoot(null, true, '03-torch-8m-resting.png');
  const warnTorch = await shoot('warn', true, '04-torch-8m-warning.png');
  check('8 m in torchlight: the warning silhouette is much wider than resting (1.5x: arms flung out) and its flared eyes light its face (3x the warm area)',
    warnTorch.widthPx >= 1.5 * restTorch.widthPx && warnTorch.warm >= 3 * Math.max(1, restTorch.warm), { restTorch, warnTorch });
  const state = await page.evaluate(() => ({ ro: document.getElementById('tc-ro').textContent.split('\n')[0], pose: __l01.creature.mesh.userData.pose }));
  check('the gym readout names the pose being played', /pose: warn/.test(state.ro) && state.pose === 'warn', state);

  for (const [pose, file, secs] of [['charge', '05-torch-8m-charge.png', 0.4], ['swipe', '06-torch-8m-swipe-mid-sweep.png', 0.2], ['duck', '07-torch-8m-duck-away.png', 0.5]]) {
    const r = await shoot(pose, true, file, secs);
    const p = await page.evaluate(() => __l01.creature.mesh.userData.pose);
    check(`"${pose}" plays its own pose`, p === pose && r.area > 0, { pose: p, ...r });
  }

  // Sounds: every button plays; the CC0 clips load.
  const snd = await page.evaluate(async () => {
    const g = __l01; for (const b of document.querySelectorAll('[data-cue]')) b.click();
    await new Promise((r) => setTimeout(r, 2500));
    for (const b of document.querySelectorAll('[data-cue]')) b.click();
    return { buttons: [...document.querySelectorAll('[data-cue]')].map((b) => b.dataset.cue), loaded: g.audio.cues.loaded };
  });
  check('sound buttons: hiss, roar, footsteps behind you, debris clatter, lamp buzz; the CC0 clips load', snd.buttons.length === 5 && ['hiss', 'intake', 'rumbleLayer', 'step', 'debris'].every((k) => snd.loaded.includes(k)), snd);

  // In the game: the #200 states drive the poses (the brain's warn -> the warning pose, and so on).
  const inGame = await page.evaluate(() => {
    const g = __l01, c = g.creature, out = {};
    c.preview = null;
    for (const st of ['warn', 'charge', 'swipe', 'duck', 'linger']) { c.ai.mesh.userData.animate(1 / 60, 0, st); out[st] = c.ai.mesh.userData.pose; }
    return out;
  });
  check('in the game its states drive the same poses (warn, charge, swipe, duck; back to idle)', inGame.warn === 'warn' && inGame.charge === 'charge' && inGame.swipe === 'swipe' && inGame.duck === 'duck' && inGame.linger === 'idle', inGame);

  // The lookdev gym has them too.
  await page.goto(`http://localhost:${PORT}/gyms/creature.html?c=a&light=sheet&d=5`);
  await page.waitForFunction(() => window.__gym);
  const look = await page.evaluate(() => [...document.querySelectorAll('#cg-p button')].map((b) => b.dataset.p));
  check('the creature lookdev gym lists the new poses', ['warn', 'charge', 'swipe', 'duck'].every((p) => look.includes(p)), look);
  for (const [pose, secs] of [['warn', 0.6], ['swipe', 0.02]]) {
    await page.evaluate(([p, s]) => { __gym.set({ pose: p, light: 'sheet', d: 5, torch: false }); __gym.animate(s); }, [pose, secs]);
    await page.screenshot({ path: `${out}/0${pose === 'warn' ? 8 : 9}-lookdev-sheet-${pose}.png` });
  }
} catch (e) {
  check('ran without throwing', false, String(e.stack ?? e).slice(0, 400));
}
check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
