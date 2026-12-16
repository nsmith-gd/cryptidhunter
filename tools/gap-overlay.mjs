// #425 The top-down gap overlay as an image: every gap cell (canopy open 8 m or more) over the whole level, red where
// it is still bare, green where something grows; the trails, lake and clearings drawn for reference.
// Run: node tools/gap-overlay.mjs <gaps.json> <out.png> "<title>"   (gaps.json from the gym: map.gaps, map.trails ...)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [src, out, title = ''] = process.argv.slice(2);
const data = JSON.parse(readFileSync(src, 'utf8'));
const html = `<canvas id=c width=760 height=800></canvas><script>
const D=${JSON.stringify(data)}, T=${JSON.stringify(title)}, H=D.half, S=720/(2*H), g=c.getContext('2d');
g.fillStyle='#1c2418'; g.fillRect(0,0,760,800);
const P=(x,z)=>[20+(x+H)*S, 60+(z+H)*S];
g.fillStyle='#2a3424'; g.fillRect(20,60,720,720);   // under canopy
{ const [lx,lz]=P(D.lake.x,D.lake.z); g.fillStyle='#24406a'; g.beginPath(); g.arc(lx,lz,D.lake.r*S,0,7); g.fill(); }
for (const [x,z,r] of D.clearings) { const [a,b]=P(x,z); g.strokeStyle='#c8b48a'; g.setLineDash([3,3]); g.beginPath(); g.arc(a,b,r*S,0,7); g.stroke(); }
g.setLineDash([]);
let bare=0; for (const [x,z,d,b] of D.cells) { const [a,bb]=P(x-1,z-1); g.fillStyle=b?'#e0302a':'#5aa050'; if(b) bare++; g.fillRect(a,bb,2*S,2*S); }
g.strokeStyle='#e8dcc0'; g.lineWidth=1.2; for (const t of D.trails) { g.beginPath(); t.forEach(([x,z],i)=>{const [a,b]=P(x,z); i?g.lineTo(a,b):g.moveTo(a,b);}); g.stroke(); }
g.fillStyle='#e8e0c8'; g.font='bold 15px monospace'; g.fillText(T,20,24);
g.font='13px monospace'; g.fillText('gap cells '+D.cells.length+' (2 m)   bare (red) '+bare+'   planted (green) '+(D.cells.length-bare)+'   north up, 720 m',20,46);
</script>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 760, height: 800 } });
await page.setContent(html);
await page.screenshot({ path: out });
await browser.close();
console.log('->', out);
