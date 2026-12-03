import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const S = process.argv[2];
const server = spawn('npx', ['vite', 'preview', '--port', '4487', '--strictPort'], { stdio: 'ignore', cwd: '/home/user/cryptidhunter' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 1060 } });
await page.goto('http://localhost:4487/tunnel.html?gym&cleared&seed=101');
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
await page.evaluate(() => {
  const L = __l01, T = L.THREE;
  L.renderer.setAnimationLoop(null); document.querySelectorAll('.l01-screen,#l01-hud,#l01-warn,#l01-pack,#back-to-menu,#l01-toast,#l01-gym').forEach((e) => e.style.display = 'none');
  L.input.locked = true; if (L.flashlight.on) L.flashlight.toggle(); for (let i = 0; i < 40; i++) L.sim.step();
  L.scene.fog = null;
  // Hide everything above 2.5 m except lights (the vault/ceiling), so we look down on the floor.
  L.scene.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); const b = new T.Box3().setFromObject(o); if (b.min.y > 2.4 || (o.material?.side === T.BackSide)) o.visible = false; } });
  const cam = new T.OrthographicCamera(-130, 130, 98, -98, 0.1, 200); cam.position.set(0, 60, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0);
  for (const p of L.LIGHT_POOLS) {
    const pts = []; for (let k = 0; k <= 32; k++) { const a = k / 32 * Math.PI * 2; pts.push(new T.Vector3(p.x + Math.cos(a) * p.r, 0.3, p.z + Math.sin(a) * p.r)); }
    const line = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0x00ff88 })); L.scene.add(line);
  }
  L.renderer.setSize(1400, 1060, false); L.renderer.domElement.style.width = '1400px'; L.renderer.domElement.style.height = '1060px'; L.renderer.domElement.style.left = '0px'; L.renderer.domElement.style.top = '0px';
  L.renderer.render(L.scene, cam);
});
await page.screenshot({ path: `${S}/top.png` });
await browser.close(); server.kill(); process.exit(0);
