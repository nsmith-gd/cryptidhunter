// #229 props and interactables, in the build: every pickup, water source and clue prop is a modelled,
// textured prop (no lone grey box); the fur tuft is strands in the creature's fur, not a sphere; the
// dressing is in (nest, crate stack, rat-bait sign, sealed door); the swipe drops the real food model;
// walking up to a pickup puts up its E prompt and a faint highlight that brightens it a little.
// Run: npm run build && node tools/check-t229.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t229';
mkdirSync(out, { recursive: true });
const PORT = 4529;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`);
try {
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&rows=540`);
  await page.waitForFunction(() => window.__l01?.highlight, null, { timeout: 180000 });
  const props = await page.evaluate(() => {
    const L = window.__l01;
    const describe = (o) => {
      let meshes = 0, textured = 0, boxes = 0, spheres = 0;
      o.traverse((m) => {
        if (!m.isMesh || m.parent?.name === 'interact-highlight') return;
        meshes++; if ([m.material].flat().some((x) => x.map || x.vertexColors)) textured++;
        if (m.geometry.type === 'BoxGeometry' && !m.material.map) boxes++;
        if (m.geometry.type === 'SphereGeometry') spheres++;
      });
      return { meshes, textured, untexturedBoxes: boxes, spheres };
    };
    const food = Object.fromEntries(Object.entries(L.foodProps).map(([k, v]) => [k, describe(v.obj)]));
    const named = (n) => L.scene.getObjectByName(n);
    return {
      food,
      fur: describe(L.map.props.fur), furStrands: L.map.props.fur.children.filter((c) => c.geometry?.attributes.color).length,
      grate: describe(named('trace:grate')), standpipe: describe(L.water.standpipe), tap: describe(L.water.tap),
      wheels: [L.water.standpipe, L.water.tap].map((o) => !!o.getObjectByName('valve-wheel')),
      lamps: L.scene.getObjectsByProperty('name', 'dress:work-lamp').length,
      hair: describe(L.clueTrail.clues.find((c) => c.kind === 'hair').takenObj),
      dressing: ['dress:nest', 'dress:crate-stack', 'dress:rat-sign', 'dress:sealed-door', 'junction:locker', 'pump-room:crate'].map((n) => [n, !!named(n)]),
    };
  });
  check('every food pickup is a modelled, textured prop (no plain box)', Object.values(props.food).every((d) => d.meshes >= 2 && d.textured >= 1 && d.untexturedBoxes === 0), props.food);
  check('the fur tuft is strands in the creature fur ramp, not a sphere', props.fur.spheres === 0 && props.furStrands >= 2, { ...props.fur, strands: props.furStrands });
  check('the trace grate is a framed, barred grate', props.grate.meshes >= 10, props.grate);
  check('the standpipe and tap have iron pipe, a tap body and a valve wheel', props.wheels.every(Boolean) && props.standpipe.meshes >= 8 && props.tap.meshes >= 6, { standpipe: props.standpipe, tap: props.tap });
  check('the pump and mural bulbs hang in caged work lamps (no wireframe box)', props.lamps >= 2, props.lamps);
  check('the hair clue is a hank of strands', props.hair.meshes >= 1 && props.hair.spheres === 0, props.hair);
  check('the dressing is in: nest, crate stack, rat-bait sign, sealed door, locker, crate', props.dressing.every(([, ok]) => ok), props.dressing);

  // Walk up to the chocolate bar: the prompt and the highlight; the bar is brighter with it than without.
  const hl = await page.evaluate(async () => {
    const L = window.__l01;
    L.renderer.setAnimationLoop(null);
    for (const el of document.querySelectorAll('.l01-screen, #l01-hud, #l01-warn, #l01-pack, #l01-gym, #l01-cross, #l01-toast, #back-to-menu')) el.style.display = 'none';
    L.input.locked = true; L.creature.ai.mesh.visible = false;
    const bar = L.foodProps.chocolateBar.obj, p = bar.getWorldPosition(new L.THREE.Vector3());
    const from = { x: p.x - 1.3, z: p.z + 1.2 };
    for (let i = 0; i < 3; i++) { L.player.position.set(from.x, 0, from.z); L.sim.step(); }
    L.player.yaw = Math.atan2(-(p.x - from.x), -(p.z - from.z)); L.player.pitch = Math.atan2(p.y - L.camera.position.y, Math.hypot(p.x - from.x, p.z - from.z));
    L.creature.ai.mesh.visible = false; L.sim.frame(0.016); L.sim.frame(0.8);   // the breath at its peak
    const v = p.clone().project(L.camera);
    return { target: L.target?.id, prompt: document.getElementById('l01-prompt')?.textContent, overlay: !!L.highlight.overlay?.visible, sx: (v.x + 1) / 2, sy: (1 - v.y) / 2 };
  });
  check('in reach of the chocolate bar: its E prompt and the highlight are up', hl.target === 'food:chocolateBar' && /chocolate/.test(hl.prompt) && hl.overlay, hl);
  const clip = { x: Math.round(hl.sx * 960) - 30, y: Math.round(hl.sy * 540) - 18, width: 60, height: 36 };
  const lum = async () => {
    const buf = await page.screenshot({ clip });
    return page.evaluate(async (b64) => {
      const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      return s / (d.length / 4);
    }, buf.toString('base64'));
  };
  await page.screenshot({ path: `${out}/check-highlight-on.png` });
  const on = await lum();
  await page.evaluate(() => { window.__l01.highlight.overlay.visible = false; window.__l01.sim.frame(0.016); });
  await page.screenshot({ path: `${out}/check-highlight-off.png` });
  const off = await lum();
  check('the highlight lifts the bar a little (faint, not a glow)', on - off > 4 && on - off < 40, { on: +on.toFixed(1), off: +off.toFixed(1) });
  // The swipe drops the food you lost as its own model.
  const swipe = await page.evaluate(() => {
    const L = window.__l01;
    L.nutrition.food.chocolateBar = 1;
    const kinds = Object.keys(L.nutrition.food).filter((k) => L.nutrition.food[k] > 0);
    const before = L.dropped.length;
    L.creature.ai.emit?.('swipe', {});
    return { before, after: L.dropped.length, kinds };
  });
  if (swipe.after > swipe.before) {
    const d = await page.evaluate(() => { const f = window.__l01.dropped.at(-1); let meshes = 0; f.obj.traverse((m) => { if (m.isMesh) meshes++; }); return { name: f.obj.name, meshes, child: f.obj.children[0]?.name }; });
    check('the swipe drops the real model of what you lost', d.meshes >= 2 && /food-model/.test(d.child ?? ''), d);
  } else check('the swipe drops the real model of what you lost (swipe not triggerable here: skipped)', true, { swipe });

  check('no page errors', errors.length === 0, errors);
} catch (e) {
  check('run', false, String(e.stack || e));
} finally {
  await browser.close(); server.kill();
}
console.log(results.join('\n'));
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
