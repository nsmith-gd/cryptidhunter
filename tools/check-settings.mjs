// #223: headless. Title → Settings → move brightness, mouse sensitivity and FOV → Back → reload →
// Settings again: the values have stuck; Continue stays greyed out (no career made); Esc closes;
// Reset to defaults restores them. Then the tunnel picks up FOV and brightness.
// node tools/check-settings.mjs <outDir>   (after vite build)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] ?? '.';
const srv = spawn('npx', ['vite', 'preview', '--port', '4223', '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
let fail = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) fail++; };
const setRange = (k, v) => pg.evaluate(({ k, v }) => { const i = document.querySelector(`#settings-view input[data-k="${k}"]`); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); return i.nextElementSibling.textContent; }, { k, v });
const vals = () => pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('#settings-view input[type=range]')].map((i) => [i.dataset.k, [+i.value, i.nextElementSibling.textContent]])));
try {
  await pg.goto('http://localhost:4223/');
  ok(await pg.$eval('#continue-career', (e) => e.classList.contains('disabled')), 'fresh: Continue greyed out');
  await pg.click('#open-settings'); await pg.waitForSelector('#settings-view');
  const order = await pg.evaluate(() => [...document.querySelectorAll('#settings-view input[type=range]')].map((i) => i.dataset.k).slice(0, 3).join(','));
  ok(order === 'brightness,lookSensitivity,fov', `the three sliders come first: ${order}`);
  console.log('shown', await setRange('brightness', 1.3), await setRange('lookSensitivity', 2.1), await setRange('fov', 88));
  await pg.click('#settings-view input[data-k="captions"]');
  await pg.screenshot({ path: `${out}/01-settings-view.png` });
  await pg.click('#settings-back'); ok(!(await pg.$('#settings-view')), 'Back closes it');
  await pg.reload(); await pg.click('#open-settings'); await pg.waitForSelector('#settings-view');
  const v = await vals(); console.log(v);
  ok(v.brightness[0] === 1.3 && v.lookSensitivity[0] === 2.1 && v.fov[0] === 88, 'after a reload the values have stuck');
  ok(v.fov[1] === '88°' && v.brightness[1] === '×1.30', 'each shows its value');
  ok(!(await pg.$eval('#settings-view input[data-k="captions"]', (e) => e.checked)), 'captions setting stuck (off)');
  await pg.keyboard.press('Escape'); ok(!(await pg.$('#settings-view')), 'Esc closes it');
  ok(await pg.$eval('#continue-career', (e) => e.classList.contains('disabled')), 'settings saved, still no career: Continue greyed out');
  // The tunnel reads them.
  await pg.goto('http://localhost:4223/tunnel.html?play'); await pg.waitForFunction(() => window.__l01?.look, null, { timeout: 60000 });
  const t = await pg.evaluate(() => ({ fov: window.__l01.camera.fov, exp: +window.__l01.look.exposure.toFixed(3), sens: window.__l01.player.lookScale }));
  console.log('tunnel', t); ok(t.fov === 88 && t.sens === 2.1 && Math.abs(t.exp - 3.6 * 1.3) < 0.02, 'the tunnel uses FOV, sensitivity and brightness');
  await pg.goto('http://localhost:4223/'); await pg.click('#open-settings'); await pg.click('#settings-reset');
  const r = await vals(); ok(r.brightness[0] === 1 && r.lookSensitivity[0] === 1 && r.fov[0] === 70, `Reset to defaults: ${JSON.stringify(r)}`);
  await pg.screenshot({ path: `${out}/02-after-reset.png` });
  await pg.keyboard.press('Escape'); await pg.screenshot({ path: `${out}/03-title.png` });
} finally { console.log('page errors', errs.slice(0, 5)); await b.close(); srv.kill(); }
process.exit(fail ? 1 : 0);
