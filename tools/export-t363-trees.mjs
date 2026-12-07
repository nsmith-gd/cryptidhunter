// #363 Export the Oro-Medonte tree prototypes (OroTreeKit) as one GLB, one named mesh per prototype, for the Blender
// silhouette and triangle check (tools/blender/tree_silhouettes.py). Run: node tools/export-t363-trees.mjs [out.glb]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t363/oro-trees.glb';
mkdirSync(dirname(out), { recursive: true });
const PORT = Number(process.env.PORT ?? 4674);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage();
await page.goto(`http://localhost:${PORT}/lookdev.html?clean&cam=oro-trees&subject=oro-trees`);
await page.waitForFunction(() => window.__lookdev, null, { timeout: 120000 });
await page.evaluate(() => window.__lookdev.ready);
const b64 = await page.evaluate(async () => {
  const THREE = window.__lookdev.THREE;
  const { GLTFExporter } = await import('/node_modules/three/examples/jsm/exporters/GLTFExporter.js');
  const { mergeGeometries } = await import('/node_modules/three/examples/jsm/utils/BufferGeometryUtils.js');
  const kit = window.__lookdev.turntable.children[0].userData.kit;
  const keep = /^(maple|oak|beech|whitePine|hemlock|birch|aspen|cedar|sapling|fallenLog|stump):/;
  const scene = new THREE.Scene();
  for (const [key, proto] of kit.protos) {
    if (!keep.test(key)) continue;
    const geo = mergeGeometries(proto.parts.map((p) => { const g = p.geo.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); return g; }));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x202020 }));
    m.name = key; scene.add(m);
  }
  const buf = await new GLTFExporter().parseAsync(scene, { binary: true });
  let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
});
writeFileSync(out, Buffer.from(b64, 'base64'));
console.log('wrote', out, Buffer.from(b64, 'base64').length, 'bytes');
await browser.close(); process.kill(-server.pid);
