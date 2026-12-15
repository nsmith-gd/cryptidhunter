// #433 The director's check page, index.html?map=oromedonte&dev: F6 opens the profiler panel with its live line
// (fps, average and worst frame time over 2 s). One still with the panel open. SwiftShader draws on the CPU, so the
// numbers in this still are not the director's; it shows where the readout is.
// Run: npx vite build --base=./ && node tools/capture-t433.mjs <outDir>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = '.ballast/media/t433'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4734);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(`http://localhost:${PORT}/index.html?map=oromedonte&dev`);
  await page.waitForFunction(() => window.__game?.profilerPanel);
  await page.waitForTimeout(4000);
  await page.keyboard.press('F6');
  await page.waitForTimeout(6000);
  console.log(await page.evaluate(() => document.querySelector('#prof-stats').textContent));
  console.log('warm', JSON.stringify(await page.evaluate(() => [__game.shaderWarm, __game.oroTiles])));
  await page.screenshot({ path: `${out}/f6-live-readout.png` });
} finally {
  console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
  await browser.close(); try { process.kill(-server.pid); } catch {}
}
