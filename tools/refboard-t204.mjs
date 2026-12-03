// Tunnel look reference board (#204): lays out the sourced references (refs.json + thumbnails in a folder)
// as three look-target boards, each with the current tunnel beside it and annotations, plus a
// recommendation board and a credits sheet, and renders them to PNGs.
// Run: node tools/refboard-t204.mjs <dir with refs.json, A1.jpg.., nowA.png..> [outDir]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const dir = resolve(process.argv[2]);
const out = resolve(process.argv[3] || '.ballast/media/t204');
mkdirSync(out, { recursive: true });
const refs = JSON.parse(readFileSync(`${dir}/refs.json`, 'utf8'));
for (const l of Object.values(refs)) for (const r of l) r.title = r.title.replace(/\. - DPLA - .*$/, ' (DPLA)');
const img = (f) => `data:${f.endsWith('.png') ? 'image/png' : 'image/jpeg'};base64,${readFileSync(`${dir}/${f}`).toString('base64')}`;
const esc = (s) => String(s).replace(/[<&>]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' }[c]));

// The three targets, annotated (palette = look-bible colours; numbers are estimates read off the references).
const TARGETS = {
  A: {
    name: 'A · Warm torch-on-brick',
    line: 'Victorian brick egg sewer, warm caged bulbs and the torch every 8–12 m, ultramarine dark between the pools.',
    palette: [['#0c0b1e', 'night floor'], ['#141a40', 'shadow'], ['#2a1a6a', 'violet fill'], ['#3a2a1a', 'umber'], ['#6a2a1a', 'brick'], ['#8a6010', 'pool edge'], ['#c89a20', 'pool mid'], ['#f0b040', 'bulb core']],
    notes: [
      ['Palette', 'Brick and rust #6a2a1a under warm pools that fall #f0b040 → #c89a20 → #8a6010; every gap between pools sinks to #141a40 / #2a1a6a, never black. One cold note per frame (storm-drain shaft #5a5ab0).'],
      ['Texel density', 'Refs ≈ 32 px/m (Dusk) to 64 px/m (Lunacid). Keep 32 px/m world: a brick course is 4 texels tall, 8 long, with 1-texel mortar; 64 px/m on the creature.'],
      ['Polygon budget', 'Refs 2k–15k tris on screen. A tunnel segment ≈ 3–6k: a 10–12-facet barrel vault, bevelled ribs every 4 m, a raised walkway lip, pipes and grates.'],
      ['Light and fog', '3–4 banded ellipse pools on the floor and wall from caged bulbs and the torch; additive cones on each bulb; exponential haze #141a40 at 0.04 so the run steps back in 3 value planes.'],
      ['Camera and FOV', '70° vertical, eye 1.65 m. The vanishing point sits low and off-centre; a rib or pipe frames one side in near-dark foreground.'],
    ],
  },
  B: {
    name: 'B · Cold sodium and wet concrete',
    line: '1940s concrete storm sewers: flat cold fill, wet floors catching glints, a far sodium lamp as the only warmth.',
    palette: [['#141a40', 'shadow'], ['#8a88a8', 'concrete cold'], ['#8090d0', 'cold fill'], ['#d8e4ff', 'tube'], ['#5a5ab0', 'shaft'], ['#8a6010', 'sodium dark'], ['#c89a20', 'sodium mid']],
    notes: [
      ['Palette', 'Concrete #8a88a8 lit by #8090d0 cold fill, tubes at #d8e4ff, water #141a40 with #8090d0 glints; warm only as a distant sodium pool #c89a20.'],
      ['Texel density', '32 px/m concrete with stain runs and form-board seams; wet floor uses roughness 0.4 for 1–3 texel glints.'],
      ['Polygon budget', 'Boxy culverts and round pipes: 2–4k tris per view; 12-facet pipe sections.'],
      ['Light and fog', 'Cold key from tubes or drain shafts, denser haze (0.05) so long runs fade; reflections and glints carry the shape more than pools.'],
      ['Camera and FOV', '70°, longer sightlines down straight culverts; symmetrical framing.'],
    ],
  },
  C: {
    name: 'C · Near-black with one hard key light',
    line: 'Almost everything dark; one hard source (the torch, a lamp, a red pool) and the image is what that single light finds.',
    palette: [['#0c0b1e', 'night floor'], ['#141a40', 'shadow'], ['#2a1a6a', 'violet'], ['#f0b040', 'key warm'], ['#fff2c0', 'hot'], ['#7a2018', 'signal red']],
    notes: [
      ['Palette', '85–95% of the frame at #0c0b1e/#141a40; one key colour (#f0b040 or #8090d0), a red accent at most.'],
      ['Texel density', 'Detail barely reads: 16–32 px/m is enough; effort goes into the lit subject.'],
      ['Polygon budget', '1–2k tris visible at a time; the dark does the work.'],
      ['Light and fog', 'One hard spot with crisp shadows; fog swallows everything at 10–15 m; the torch is the main light.'],
      ['Camera and FOV', 'Tighter 60–65°, composed like a still: subject in the key, a silhouette or shadow telling the rest.'],
    ],
  },
};
const NOW = { A: ['nowA.png', 'Level 1 now: the heron mural bulb on brick', '6/9 look checks · fails: darkness floor, warm+cold, focal pool'],
  B: ['nowB.png', 'Level 1 now: the flooded culvert under the storm drain', '5/9 · fails: darkness floor, night values (98% dark), warm+cold, focal pool'],
  C: ['nowC.png', 'Level 1 now: the pump-room reveal', '6/9 · fails: darkness floor (pixels below #0c0b1e), night values (95% dark), warm+cold'] };

const CSS = `body{margin:0;background:#0c0b1e;color:#e0dcd0;font:15px/1.45 Georgia,serif}
.b{width:1800px;padding:28px 34px;box-sizing:border-box}
h1{font:bold 34px monospace;letter-spacing:3px;color:#f0b040;margin:0 0 4px} .line{color:#b0a8e0;margin:0 0 16px;font-size:17px}
.row{display:flex;gap:18px} .refs{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;flex:1}
.ref{background:#141a40;padding:6px;border:1px solid #2a1a6a} .ref img{width:100%;height:210px;object-fit:cover;display:block}
.ref .n{font:bold 12px monospace;color:#f0b040} .ref .c{font-size:11.5px;color:#b0a8e0} .ref .k{font:10px monospace;color:#8a88a8}
.now{width:560px;background:#1a0f12;border:2px solid #e07050;padding:8px} .now img{width:100%} .now b{font:bold 14px monospace;color:#e07050}
.notes{margin-top:16px;display:grid;grid-template-columns:repeat(5,1fr);gap:12px} .note{background:#141a40;padding:10px;border-top:3px solid #c89a20}
.note h3{margin:0 0 4px;font:bold 13px monospace;color:#f0b040;letter-spacing:1px} .note p{margin:0;font-size:13px}
.sw{display:flex;gap:6px;margin:6px 0 0} .sw div{font:10px monospace;color:#e0dcd0;text-align:center} .sw i{display:block;width:62px;height:26px;border:1px solid #000}
table{border-collapse:collapse;width:100%;font-size:13px} td{border-bottom:1px solid #2a1a6a;padding:4px 6px;vertical-align:top} td:first-child{font:bold 13px monospace;color:#f0b040}
a{color:#5aa0ff}`;

function targetHtml(k) {
  const t = TARGETS[k], list = refs[k], [nowImg, cap, check] = NOW[k];
  return `<div class="b"><h1>${esc(t.name)}</h1><div class="line">${esc(t.line)}</div>
  <div class="row"><div class="refs">${list.map((r, i) => `<div class="ref"><img src="${img(r.thumb)}"><div class="n">${k}${i + 1} · ${esc(r.title)}</div>
    <div class="c">${esc(r.note)}</div><div class="k">${esc(r.by)} · ${esc(r.licence)} · ${esc(r.src)}</div></div>`).join('')}</div>
  <div class="now"><b>THE GAP · ${esc(cap)}</b><img src="${img(nowImg)}"><div style="font:12px monospace;color:#c8a888;margin-top:6px">Look check (look kit): ${esc(check)}</div>
  <div class="sw">${t.palette.map(([h, n]) => `<div><i style="background:${h}"></i>${h}<br>${esc(n)}</div>`).join('')}</div></div></div>
  <div class="notes">${t.notes.map(([h, p]) => `<div class="note"><h3>${esc(h.toUpperCase())}</h3><p>${esc(p)}</p></div>`).join('')}</div></div>`;
}
const recHtml = `<div class="b"><h1>RECOMMENDATION · A, warm torch-on-brick (in the bible's violet dark)</h1>
<div class="line">Why it suits a shy creature watching from the dark</div>
<div class="row"><div style="flex:1;font-size:17px">
<p><b>It is the real place.</b> The tunnels under Cabbagetown's parks are Victorian brick egg-shaped sewers (the 1915 Garrison Creek photo, A6). Warm light on old brick is what those tunnels look like by lantern, and it gives the brick its colour (#6a2a1a) instead of the grey of B's modern concrete.</p>
<p><b>Pools with gaps are the creature's stage.</b> A gives a chain of warm pools with ultramarine dark between them. The creature lives at the edge of a pool: a hunched shape against the lit brick behind it, red eyeshine in the gap, gone when the torch swings over. C is all gap and no stage (the photo needs light on it); B lights everything evenly and leaves nowhere to hide.</p>
<p><b>It fits the bible.</b> Warm practical pools banded into 3–4 rings, one cold note (the storm-drain shaft), visible light cones on the bulbs, darks that stay violet. C fails the bible's darkness floor and value bands by design (it is the same failure the tunnel has now: 95–98% of the frame black).</p>
<p><b>The gap today:</b> the tunnel is mostly A's geometry (brick, arches) lit like C. Every beat fails the darkness floor (pixels under #0c0b1e) and warm + cold presence; three of four are too dark overall. Closing the gap: lift the darks to #141a40, add a caged bulb and its cone every 8–12 m, put one cold shaft in each long run, and band the pools.</p></div>
<div class="now" style="width:700px"><b>A next to the tunnel today</b><img src="${img('A6.jpg')}"><img src="${img('nowA.png')}" style="margin-top:8px"></div></div></div>`;
const credits = `<div class="b"><h1>REFERENCES AND CREDITS</h1><div class="line">Game images are the publishers' own Steam store screenshots, shown small for internal reference; Toronto sewer photos are from Wikimedia Commons with their licences.</div>
<table>${Object.entries(refs).flatMap(([k, l]) => l.map((r, i) => `<tr><td>${k}${i + 1}</td><td>${esc(r.title)} — ${esc(r.by)}</td><td>${esc(r.licence)}</td><td><a>${esc(r.src)}</a><br><span style="font-size:11px;color:#8a88a8">${esc(r.img)}</span></td></tr>`)).join('')}</table></div>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1800, height: 1000 } });
const pages = [['board-1-target-A-warm-torch-on-brick', targetHtml('A')], ['board-2-target-B-cold-sodium-wet-concrete', targetHtml('B')], ['board-3-target-C-near-black-one-key', targetHtml('C')], ['board-4-recommendation', recHtml], ['board-5-credits', credits]];
for (const [name, body] of pages) {
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${body}</body></html>`, { waitUntil: 'load' });
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
}
await browser.close();
// The credits as text too.
const md = ['# #204 Tunnel look reference board: sources', ''];
for (const [k, l] of Object.entries(refs)) l.forEach((r, i) => md.push(`- **${k}${i + 1}** ${r.title} — ${r.by} · ${r.licence} · ${r.src} (image: ${r.img}) — ${r.note}`));
writeFileSync(`${out}/references.md`, md.join('\n') + '\n');
console.log('ok', pages.length);
