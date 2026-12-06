// #329 The texel-density sheet: before vs after, per texture, from the audit JSONs (tools/audit-texels-t329.mjs),
// plus before/after close-ups from tools/capture-t329.mjs. Writes docs/art/t329-texel-density.html (self-contained:
// crops copied beside it) and renders it to docs/art/t329-texel-density.png.
// Run: node tools/sheet-t329.mjs
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const M = '.ballast/media/t329', OUT = 'docs/art';
mkdirSync(`${OUT}/t329`, { recursive: true });
const load = (l) => JSON.parse(readFileSync(`${M}/texels-${l}.json`, 'utf8'));
const before = load('before'), after = load('after');
const rename = { '(unnamed canvas)': 'apt-lino' };   // the lino had no name before the audit named it
const agg = (j) => {
  const m = new Map();
  for (const r of j.list) {
    const k = rename[r.texture] ?? r.texture, e = m.get(k) ?? { group: r.group, tex: r.tex, v: [], flags: new Set() };
    for (let i = 0; i < r.count; i++) e.v.push(r.texelsPerPx);
    for (const f of r.filterFlags) e.flags.add(f.replace(/^min /, ''));
    m.set(k, e);
  }
  return m;
};
const B = agg(before), A = agg(after);
const names = [...new Set([...B.keys(), ...A.keys()])].sort((p, q) => ((B.get(p) ?? A.get(p)).group.localeCompare((B.get(q) ?? A.get(q)).group)) || p.localeCompare(q));
const X = (v) => Math.max(0, Math.min(100, (Math.log2(v) + 4) / 8 * 100));   // log2 axis 1/16..16
const bar = (e) => {
  if (!e) return '<div class="bar"></div>';
  const lo = Math.min(...e.v), hi = Math.max(...e.v), out = e.v.filter((v) => v < 0.5 || v > 2).length;
  const dots = e.v.map((v) => `<i class="${v < 0.5 || v > 2 ? 'bad' : 'ok'}" style="left:${X(v)}%"></i>`).join('');
  return `<div class="bar"><b class="band"></b><b class="one"></b><span class="rng" style="left:${X(lo)}%;width:${Math.max(0.6, X(hi) - X(lo))}%"></span>${dots}</div><small>${lo.toFixed(2)}–${hi.toFixed(2)} · ${out ? `<em>${out} outlier${out > 1 ? 's' : ''}</em>` : 'all in band'} · ${e.tex} · ${[...e.flags].join(', ') || 'Nearest, no mips'}</small>`;
};
const count = (m) => { let n = 0, o = 0, f = 0; for (const e of m.values()) { n += e.v.length; o += e.v.filter((v) => v < 0.5 || v > 2).length; f += e.flags.size ? e.v.length : 0; } return { n, o, f }; };
const cb = count(B), ca = count(A);
const crops = [];
for (const [shot, x, y, w, h] of [['desk', 620, 120, 680, 520], ['wall', 980, 300, 700, 600], ['room', 600, 200, 700, 520]]) {
  for (const p of ['before', 'after']) {
    const src = `${M}/${p}-${shot}-540.png`; if (!existsSync(src)) continue;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-vf', `crop=${w}:${h}:${x}:${y}`, `${OUT}/t329/${p}-${shot}-540-crop.png`]);
  }
  crops.push(shot);
}
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Apartment Texel Density</title>
<style>
:root { --bg: #0c0b1e; --panel: #141a40; --ink: #e0dcd0; --dim: #8a88a8; --ok: #5aa0ff; --bad: #e07050; --band: #1f3590; --warm: #f0b040; }
@media (prefers-color-scheme: light) { :root:not([data-theme="dark"]) { --bg: #f4f1ea; --panel: #e6e1d6; --ink: #1c1a2e; --dim: #5a5870; --band: #c8d0f0; } }
:root[data-theme="dark"] { --bg: #0c0b1e; }
body { background: var(--bg); color: var(--ink); font: 13px/1.45 ui-monospace, Menlo, monospace; margin: 0; padding: 24px 16px; }
main { max-width: 1180px; margin: 0 auto; } h1 { font-size: 20px; margin: 0 0 4px; color: var(--warm); } h2 { font-size: 15px; margin: 28px 0 8px; }
p { color: var(--dim); max-width: 860px; } .k { color: var(--ink); }
.sum { display: flex; gap: 12px; flex-wrap: wrap; margin: 14px 0; } .sum div { background: var(--panel); padding: 10px 14px; min-width: 150px; } .sum b { display: block; font-size: 22px; }
table { width: 100%; border-collapse: collapse; } td, th { padding: 5px 6px; vertical-align: top; border-bottom: 1px solid var(--panel); text-align: left; } th { color: var(--dim); font-weight: normal; }
td:first-child { white-space: nowrap; } .g { color: var(--dim); }
.bar { position: relative; height: 14px; background: var(--panel); min-width: 220px; } .bar .band { position: absolute; left: ${X(0.5)}%; width: ${X(2) - X(0.5)}%; top: 0; bottom: 0; background: var(--band); }
.bar .one { position: absolute; left: ${X(1)}%; width: 1px; top: 0; bottom: 0; background: var(--ink); opacity: .5; }
.bar .rng { position: absolute; top: 6px; height: 2px; background: var(--dim); } .bar i { position: absolute; top: 3px; width: 6px; height: 8px; margin-left: -3px; }
.bar i.ok { background: var(--ok); } .bar i.bad { background: var(--bad); } small { color: var(--dim); } em { color: var(--bad); font-style: normal; }
.axis { display: flex; justify-content: space-between; color: var(--dim); font-size: 11px; }
.pics { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; } .pics figure { margin: 0; } .pics img { width: 100%; image-rendering: pixelated; display: block; } figcaption { color: var(--dim); }
@media (max-width: 700px) { .pics { grid-template-columns: 1fr; } td:nth-child(2) { display: none; } }
</style></head><body><main>
<h1>Apartment texel density, before and after (#329)</h1>
<p>Texels per screen pixel for every textured surface in the apartment and the street outside it, seen from 2.5 m at 540 rows with the 70° field of view (154 screen pixels per metre). <span class="k">Target: about 1 texel per pixel</span>; the shaded band is 0.5–2x, and <em>orange</em> marks outliers. Each mark is one mesh. Log scale from 1/16 to 16.</p>
<div class="sum"><div>Before<b>${cb.o} / ${cb.n}</b>outliers</div><div>After<b>${ca.o} / ${ca.n}</b>outliers</div><div>Before<b>${cb.f}</b>mipmapped or not Nearest</div><div>After<b>${ca.f}</b>mipmapped or not Nearest</div></div>
<table><tr><th>texture</th><th>group</th><th>before</th><th>after</th></tr>
<tr><td></td><td></td><td><div class="axis"><span>1/16</span><span>1/4</span><span>1</span><span>4</span><span>16</span></div></td><td><div class="axis"><span>1/16</span><span>1/4</span><span>1</span><span>4</span><span>16</span></div></td></tr>
${names.map((n) => `<tr><td>${n}</td><td class="g">${(B.get(n) ?? A.get(n)).group}</td><td>${bar(B.get(n))}</td><td>${bar(A.get(n))}</td></tr>`).join('\n')}
</table>
<h2>Close-ups at 540 rows, pixel filter on (left: before, right: after)</h2>
<div class="pics">${crops.map((s) => `<figure><img src="t329/before-${s}-540-crop.png" alt="${s} before"><figcaption>${s} · before</figcaption></figure><figure><img src="t329/after-${s}-540-crop.png" alt="${s} after"><figcaption>${s} · after</figcaption></figure>`).join('')}</div>
</main></body></html>`;
writeFileSync(`${OUT}/t329-texel-density.html`, html);
const browser = await pw.chromium.launch();
const page = await browser.newPage({ viewport: { width: 1220, height: 900 }, colorScheme: 'dark' });
await page.goto('file://' + process.cwd() + `/${OUT}/t329-texel-density.html`);
await page.screenshot({ path: `${OUT}/t329-texel-density.png`, fullPage: true });
await browser.close();
console.log(`sheet: ${names.length} textures; before ${cb.o}/${cb.n} outliers, after ${ca.o}/${ca.n}`);
