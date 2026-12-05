// #308 Captures of the three hub screens at 1080p and 720p: the results sheet (after a real escape, with a photo),
// HOME · THE APARTMENT (Go home from the results) and the 'choose your hunt' cards (index.html?outdoor).
// For every visible line of text it records the font, the size in screen pixels, its contrast against the panel
// behind it, and whether that panel is solid; the summary lists the smallest size and the lowest contrast per screen.
// Run: node tools/capture-t308.mjs <before|after> [outDir]   (env ROOT: the checkout to serve, default this one)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const prefix = process.argv[2] || 'after';
const out = resolve(process.argv[3] || '.ballast/media/t308');
const ROOT = resolve(process.env.ROOT ?? '.'), PORT = Number(process.env.PORT ?? 4808);
mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, [resolve(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 4000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [], report = {};

// In the page: every visible text run under `root`, with its size, font, colour and the panel behind it.
const AUDIT = (sel) => {
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const rgba = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] ?? 1]; };
  const panelOf = (el) => { for (let n = el; n && n !== document.documentElement; n = n.parentElement) { const c = rgba(getComputedStyle(n).backgroundColor); if (c && c[3] >= 0.5) return { c, alpha: c[3], el: n }; } return null; };
  const root = document.querySelector(sel); if (!root) return null;
  const rows = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let t = w.nextNode(); t; t = w.nextNode()) {
    const s = t.textContent.trim(); if (!s) continue;
    const el = t.parentElement, cs = getComputedStyle(el), r = el.getBoundingClientRect();
    if (cs.visibility === 'hidden' || cs.display === 'none' || r.width === 0 || +cs.opacity === 0) continue;
    let op = 1; for (let n = el; n; n = n.parentElement) op *= +getComputedStyle(n).opacity;
    const fg = rgba(cs.color), p = panelOf(el);
    const bg = p ? p.c : [12, 11, 30, 0];
    const fgc = fg.slice(0, 3).map((v, i) => v * op * fg[3] + bg[i] * (1 - op * fg[3]));
    const L1 = lum(fgc), L2 = lum(bg), contrast = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    rows.push({ text: s.slice(0, 40), px: +(parseFloat(cs.fontSize) * devicePixelRatio).toFixed(1), font: cs.fontFamily.split(',')[0].replace(/"/g, ''), weight: cs.fontWeight,
      contrast: +contrast.toFixed(2), panelAlpha: p ? +p.alpha.toFixed(2) : 0, transform: cs.transform !== 'none' });
  }
  const min = (k) => rows.reduce((a, r) => (r[k] < a[k] ? r : a), rows[0]);
  return { n: rows.length, smallest: min('px'), lowestContrast: min('contrast'), seeThrough: rows.filter((r) => r.panelAlpha < 0.85).map((r) => r.text).slice(0, 8), rows };
};

for (const [w, h] of [[1920, 1080], [1280, 720]]) {
  const tag = `${h}p`;
  // 1. The results sheet after a run (?play&survival=fast), out by the ladder with a good photo, then 2. Go home.
  {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${PORT}/tunnel.html?play&survival=fast`);
    await page.waitForFunction(() => window.__l01?.photo, null, { timeout: 180000 });
    await page.evaluate(() => {
      const L = window.__l01;
      L.renderer.setAnimationLoop(null);
      L.renderer.render(L.scene, L.camera);
      const thumb = L.renderer.domElement.toDataURL('image/jpeg', 0.7);
      L.pack.furSample = { kind: 'fur', eventId: 'fur-capture' };
      L.photo.records.push({ id: 'L01-F3', kind: 'creature', type: 'EV03', typeName: 'Creature photograph', family: 'Imagery', source: { kind: 'creature', id: 'tunnel-monster', actual: 'the tunnel creature' },
        eventId: 'sighting:tunnel-monster:120', attemptId: 'L01', time: 120, location: { x: 0, z: 0 }, frame: 3, thumb,
        quality: { C: 0.9, I: 0.8, K: 0.9, P: 0.85, integrity: 1, Q: 68, light: 0.7, steadiness: 1, problems: [], diagnostic: true } });
      L.escape('the maintenance ladder');
      for (const el of document.querySelectorAll('.l01-screen')) if (el.id !== 'l01-end') el.classList.add('hidden');
    });
    await page.evaluate(() => document.fonts?.ready);
    await page.waitForTimeout(600);
    report[`results-${tag}`] = await page.evaluate(AUDIT, '#l01-end');
    await page.screenshot({ path: `${out}/${prefix}-results-${tag}.png` });
    await page.click('#l01-to-camp');
    await page.waitForSelector('#l01-camp:not(.hidden) .camp', { timeout: 60000 });
    await page.waitForTimeout(4000);   // the room render settles behind the panel
    await page.evaluate(() => document.fonts?.ready);
    report[`home-${tag}`] = await page.evaluate(AUDIT, '#l01-camp .camp');
    await page.screenshot({ path: `${out}/${prefix}-home-${tag}.png` });
    await page.close();
  }
  // 3. The hunt cards.
  {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${PORT}/index.html?outdoor`);
    await page.waitForSelector('#map-picker', { timeout: 180000 });
    await page.waitForTimeout(1500);
    await page.evaluate(() => { document.getElementById('map-picker').scrollIntoView({ block: 'center' }); return document.fonts?.ready; });
    await page.waitForTimeout(300);
    report[`hunt-${tag}`] = await page.evaluate(AUDIT, '#map-picker');
    await page.screenshot({ path: `${out}/${prefix}-hunt-${tag}.png` });
    await page.close();
  }
}
const summary = Object.fromEntries(Object.entries(report).map(([k, v]) => [k, v && { lines: v.n, smallestPx: v.smallest?.px, smallestText: v.smallest?.text, lowestContrast: v.lowestContrast?.contrast, lowestText: v.lowestContrast?.text, fonts: [...new Set(v.rows.map((r) => `${r.font} ${r.weight}`))], seeThrough: v.seeThrough, tilted: v.rows.filter((r) => r.transform).length }]));
writeFileSync(`${out}/${prefix}-audit.json`, JSON.stringify({ summary, report, errors }, null, 1));
console.log(JSON.stringify({ summary, errors }, null, 1));
await browser.close(); server.kill();
