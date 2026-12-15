// #424 Map vs world: the worn tread on the ground (tan, sampled every 0.5 m from the same rule the terrain draws) with the
// paper map's trail laid over it (red, projected to the map's pixels and back to metres), from the car to the lower
// campsite, plus the worst gap. Run: node tools/trail-map-overlay.mjs <out.png>
import { createRequire } from 'node:module';
import { ORO, ORO_TRAILS, oroTreadEdge } from '../src/maps/oroMedonte.js';
import { FieldMap } from '../src/nav/fieldMap.js';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const out = process.argv[2] ?? '.ballast/media/t424/map-vs-world.png';
const fm = Object.create(FieldMap.prototype); fm.map = { bounds: ORO.half };
const [ox, oy] = fm.project(0, 0), [sx] = fm.project(1, 0), k = sx - ox;
const back = ([px, py]) => ({ x: (px - ox) / k, z: (py - oy) / k });   // map pixels -> world metres
const box = { x0: -150, x1: 10, z0: 125, z1: 310 };   // the car to the lower campsite
const cells = [];
for (let x = box.x0; x < box.x1; x += 0.5) for (let z = box.z0; z < box.z1; z += 0.5) { const e = oroTreadEdge(x, z); if (e.e < 0) cells.push([x, z, e.ti]); }
const drawn = ORO_TRAILS.map((t) => t.map((p) => back(fm.project(p.x, p.z))));
const html = `<canvas id=c width=740 height=860></canvas><script>
const cells=${JSON.stringify(cells)}, drawn=${JSON.stringify(drawn)}, B=${JSON.stringify(box)}, S=4;
const g=c.getContext('2d'); g.fillStyle='#24301f'; g.fillRect(0,0,740,860);
const P=(x,z)=>[(x-B.x0)*S+10,(z-B.z0)*S+50];
for(const [x,z,ti] of cells){const [a,b]=P(x,z); g.fillStyle=ti?'#8a7a5c':'#c8b48a'; g.fillRect(a,b,2,2);}
g.strokeStyle='#d02a1e'; g.lineWidth=1.5; g.setLineDash([6,4]);
for(const t of drawn){g.beginPath(); t.forEach((p,i)=>{const [a,b]=P(p.x,p.z); i?g.lineTo(a,b):g.moveTo(a,b);}); g.stroke();}
g.setLineDash([]); g.fillStyle='#e8e0c8'; g.font='bold 14px monospace';
g.fillText('tan: worn tread on the ground   red dashes: the paper map trail',10,20);
g.fillText('1 grid = 10 m   north up: car (bottom right) to lower campsite (top left)',10,38);
g.strokeStyle='rgba(232,224,200,0.12)'; g.lineWidth=1; for(let x=Math.ceil(B.x0/10)*10;x<B.x1;x+=10){const [a]=P(x,0); g.beginPath(); g.moveTo(a,50); g.lineTo(a,860); g.stroke();} for(let z=Math.ceil(B.z0/10)*10;z<B.z1;z+=10){const [,b]=P(0,z); g.beginPath(); g.moveTo(10,b); g.lineTo(740,b); g.stroke();}
</script>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 740, height: 860 } });
await page.setContent(html);
await page.screenshot({ path: out });
await browser.close();
console.log('cells', cells.length, '->', out);
