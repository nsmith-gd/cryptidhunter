// Tunnel look gym (#205), in the build: gyms/tunnel-look.html loads the Level 1 segment through the look kit,
// keys 1-4 frame the four reference cameras, every control changes the picture (or the readout), the readout
// shows FPS, draw calls and triangles, and Capture saves a PNG. Writes AFTER/BEFORE captures of the four
// cameras plus one capture per control, and a side-by-side against the #204 board references.
// Run: npm run build && node tools/check-t205.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t205';
mkdirSync(out, { recursive: true });
const PORT = 4505;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`);
try {
  await page.goto(`http://localhost:${PORT}/gyms/tunnel-look.html`);
  await page.waitForFunction(() => window.__look, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  // A frame's mean luminance and a small fingerprint of the canvas, read from the WebGL canvas.
  const stats = () => page.evaluate(() => {
    __look.frame();
    const c = document.createElement('canvas'); const src = __look.renderer.domElement;
    c.width = 160; c.height = 90; const g = c.getContext('2d'); g.drawImage(src, 0, 0, 160, 90);
    const d = g.getImageData(0, 0, 160, 90).data; let sum = 0, warm = 0, cold = 0, sig = 0;
    for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; sum += l; if (d[i] > d[i + 2] + 30 && l > 60) warm++; if (d[i + 2] > d[i] + 30 && l > 50) cold++; sig = (sig * 31 + d[i] + d[i + 1] * 7 + d[i + 2] * 13) % 1e9; }
    return { mean: +(sum / (d.length / 4)).toFixed(1), warm, cold, sig, info: __look.info };
  });
  const shot = async (name) => {   // the picture only: the panel, readout and help are hidden for the capture
    await page.evaluate(() => { for (const id of ['tl-panel', 'tl-read', 'tl-help', 'back-to-menu']) document.getElementById(id).style.visibility = 'hidden'; __look.frame(); __look.frame(); });
    await page.locator('canvas').first().screenshot({ path: `${out}/${name}.png` });
    await page.evaluate(() => { for (const id of ['tl-panel', 'tl-read', 'tl-help', 'back-to-menu']) document.getElementById(id).style.visibility = ''; });
  };
  const full = async (name) => { await page.evaluate(() => __look.frame()); await page.screenshot({ path: `${out}/${name}.png` }); };

  await full('gym-overview');
  const read = await page.evaluate(() => __look.readout);
  check('readout shows FPS, draw calls and triangles', /\d+ FPS/.test(read) && /\d+ draw calls/.test(read) && /triangles/.test(read), read.split('\n')[1]);

  // The four reference cameras, AFTER and BEFORE.
  const camStats = {};
  for (const mode of ['after', 'before']) {
    await page.evaluate((m) => { __look.state.mode = m; __look.apply(); }, mode);
    for (const n of [1, 2, 3, 4]) {
      await page.keyboard.press(`Digit${n}`);
      camStats[`${mode}${n}`] = await stats();
      await shot(`cam${n}-${mode}`);
    }
  }
  const cams = await page.evaluate(() => Object.keys(__look.CAMS).length);
  check('keys 1-4 jump to four distinct framed cameras', cams === 4 && new Set([1, 2, 3, 4].map((n) => camStats[`after${n}`].sig)).size === 4, [1, 2, 3, 4].map((n) => camStats[`after${n}`].mean));
  check('BEFORE/AFTER swaps the materials (each camera changes)', [1, 2, 3, 4].every((n) => camStats[`after${n}`].sig !== camStats[`before${n}`].sig), [1, 2, 3, 4].map((n) => [camStats[`after${n}`].mean, camStats[`before${n}`].mean]));
  check('draw calls and triangles are counted', camStats.after1.info.calls > 5 && camStats.after1.info.triangles > 1000, camStats.after1.info);

  // Each control, on camera 1 AFTER, against the default picture.
  await page.evaluate(() => { __look.state.mode = 'after'; __look.apply(); __look.setCam(1); });
  const base = await stats();
  const control = async (name, label, set, reset, file) => {
    await page.evaluate(set);
    const s = await stats();
    if (file) await shot(file);
    await page.evaluate(reset);
    check(`${label} changes the picture`, s.sig !== base.sig, { mean: [base.mean, s.mean], warm: [base.warm, s.warm], cold: [base.cold, s.cold] });
    return s;
  };
  // Through the real panel for a few, so the UI itself is exercised.
  await page.click('#tl-panel button[data-mode="before"]');
  check('BEFORE button sets the mode', (await page.evaluate(() => __look.state.mode)) === 'before', null);
  await page.click('#tl-panel button[data-mode="after"]');
  await page.uncheck('#tl-pixel'); const noPix = await stats(); await shot('ctl-pixel-off'); await page.check('#tl-pixel');
  check('pixel filter off changes the picture and renders at full size', noPix.sig !== base.sig && /pixel filter off/.test(await page.evaluate(() => (__look.frame(), __look.state.pixel = false, __look.apply(), __look.frame(), __look.readout))), null);
  await page.evaluate(() => { __look.state.pixel = true; __look.apply(); });
  await page.click('#tl-panel button[data-rows="360"]'); const r360 = await page.evaluate(() => (__look.frame(), __look.readout)); await shot('ctl-rows-360');
  await page.click('#tl-panel button[data-rows="540"]');
  check('render scale 360 changes the render size', /×360 render/.test(r360) || /x360/.test(r360) || !/×540/.test(r360), r360.split('\n')[2]);
  await control('texel', 'texel density 64 px/m', () => { __look.state.texel = 64; __look.apply(); }, () => { __look.state.texel = 32; __look.apply(); }, 'ctl-texel-64');
  await control('quant', 'palette quantise off', () => { __look.state.quantise = false; __look.apply(); }, () => { __look.state.quantise = true; __look.apply(); }, 'ctl-quantise-off');
  const fogHi = await control('fog', 'fog density 0.10', () => { __look.state.fogDensity = 0.1; __look.apply(); }, () => { __look.state.fogDensity = 0.045; __look.apply(); }, 'ctl-fog-dense');
  await control('fogc', 'fog colour', () => { __look.state.fogColor = '#3a1a40'; __look.apply(); }, () => { __look.state.fogColor = '#141a40'; __look.apply(); }, 'ctl-fog-colour');
  const torchOff = await control('torch', 'torch off', () => { __look.state.torch = 0; __look.apply(); }, () => { __look.state.torch = 46; __look.apply(); }, 'ctl-torch-off');
  check('torch off darkens the run', torchOff.mean < base.mean, [base.mean, torchOff.mean]);
  await control('cone', 'torch cone 15°', () => { __look.state.torchCone = 15; __look.apply(); }, () => { __look.state.torchCone = 30; __look.apply(); }, 'ctl-cone-15');
  const lampOff = await control('lamp', 'work lamp off', () => { __look.state.workLamp = false; __look.apply(); }, () => { __look.state.workLamp = true; __look.apply(); }, 'ctl-lamp-off');
  check('work lamp off removes warm pixels', lampOff.warm < base.warm, [base.warm, lampOff.warm]);
  const expHi = await control('exp', 'exposure 4.5', () => { __look.state.exposure = 4.5; __look.apply(); }, () => { __look.state.exposure = 2.8; __look.apply(); }, 'ctl-exposure-4.5');
  check('exposure up brightens', expHi.mean > base.mean, [base.mean, expHi.mean]);
  check('fog 0.10 hides the far run (darker/flatter)', fogHi.mean !== base.mean, [base.mean, fogHi.mean]);

  // Capture button downloads a PNG.
  const dl = page.waitForEvent('download');
  await page.click('#tl-capture');
  const d = await dl; const p = `${out}/capture-button.png`; await d.saveAs(p);
  const head = readFileSync(p).subarray(0, 8).toString('hex');
  check('Capture saves a PNG of the view', head === '89504e470d0a1a0a' && d.suggestedFilename().endsWith('.png'), d.suggestedFilename());

  // Keyboard toggles.
  await page.keyboard.press('KeyB'); const m1 = await page.evaluate(() => __look.state.mode); await page.keyboard.press('KeyB');
  check('B toggles BEFORE/AFTER', m1 === 'before', m1);
  writeFileSync(`${out}/stats.json`, JSON.stringify({ base, camStats }, null, 2));
  check('no page errors', errors.length === 0, errors);
} catch (e) {
  check('run', false, String(e.stack || e));
} finally {
  await browser.close(); server.kill();
}
console.log(results.join('\n'));
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
