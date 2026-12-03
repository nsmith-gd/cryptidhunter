// Tunnel sound player (#210). Run after `npm run build`: npm run check:t210 [outDir]
// Checks: no audio before the first click/key; the click starts it; room tone (priority 3) loads from
// public/audio/l01/room-tone and plays once you're down the stair; drips (priority 9) play from the
// clip, positioned (PannerNode), denser in the culvert and pump room; ?audio=debug lists what plays;
// a file that fails to load falls back to the synth. Then records 30 s of the first walk
// (screen + the master bus) to <outDir>/first-walk-30s.mp4.
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readdirSync, renameSync, rmSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t210';
mkdirSync(out, { recursive: true });
const PORT = 4510;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=user-gesture-required'] });
const results = [], errors = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 600)); };
const LOCK = () => { let locked = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true }); Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; Document.prototype.exitPointerLock = function () { locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; };
const START_Z = (3 - 24 + 0.5) * 4;

try {
  // ---- 1. the player in the level ------------------------------------------------------------------
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.setDefaultTimeout(120000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(LOCK);
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&seed=1&cleared&audio=debug`);
  await page.waitForFunction(() => window.__l01);
  const before = await page.evaluate(() => ({ ctx: !!__l01.sound.ctx, overlay: document.getElementById('l01-audio-debug')?.textContent ?? null }));
  check('no audio before the first click or key; the debug overlay says it is waiting', !before.ctx && /waiting/.test(before.overlay ?? ''), before);
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
  await page.waitForFunction(() => __l01.input.locked);
  const unlocked = await page.evaluate(() => ({ state: __l01.sound.ctx?.state, buses: Object.keys(__l01.sound.buses) }));
  check('the first click starts the AudioContext, with ambience/effects/creature buses', unlocked.state === 'running' && unlocked.buses.join() === 'ambience,effects,creature', unlocked);

  // Down the stair: room tone from the file, drips around you.
  await page.evaluate((z) => { const g = __l01; g.player.position.set(0.5 * 4 - 2, 0, z + 12); }, START_Z);
  await page.waitForFunction(() => __l01.sound.byId('room-tone') && __l01.ambience.drips >= 2, null, { timeout: 60000 });
  const playing = await page.evaluate(() => { const s = __l01.sound; return { rows: s.playing(), roomTone: s.state('room-tone', 'dungeon'), drips: s.state('drips', 'basement-drips'), onsets: s.onsets.get('drips/basement-drips')?.length, dripCount: __l01.ambience.drips, overlay: document.getElementById('l01-audio-debug').textContent }; });
  const rt = playing.rows.find((r) => r.cue === 'room-tone');
  check('room tone plays from room-tone/dungeon.ogg at priority 3, looped, on the ambience bus', playing.roomTone === 'ready' && rt && rt.priority === 3 && rt.loop && !rt.synth && rt.bus === 'ambience', { rt, state: playing.roomTone });
  check('drips play from drips/basement-drips.ogg (single drips cut at detected onsets)', playing.drips === 'ready' && playing.onsets >= 5 && playing.dripCount >= 2, { onsets: playing.onsets, drips: playing.dripCount });
  check('?audio=debug lists what is playing with cue, priority and volume', /room-tone\/dungeon/.test(playing.overlay) && /^\s+3 room-tone/m.test(playing.overlay), playing.overlay);
  await page.screenshot({ path: `${out}/01-audio-debug-overlay.png` });

  // Positional drips around the player; denser in the culvert and pump room.
  const pos = await page.evaluate(() => {
    const g = __l01, s = g.sound, A = g.ambience, cell = (c) => ({ x: (c.x - 32 + 0.5) * 4, z: (c.y - 24 + 0.5) * 4 });
    const count = (c) => { for (const v of [...s.voices]) if (v.cue === 'drips') s.stop(v); const p = cell(c), n0 = A.scheduled; let d = []; for (let t = 0; t < 90; t += 0.05) { A.update(0.05, { pos: { x: p.x, z: p.z }, down: true }); const v = s.voices.at(-1); if (v?.cue === 'drips' && v.panner) d.push(Math.hypot(v.position.x - p.x, v.position.z - p.z)); } return { n: A.scheduled - n0, maxDist: +Math.max(...d).toFixed(1), positioned: d.length > 0 }; };
    return { junction: count({ x: 32, y: 10 }), culvert: count({ x: 18, y: 36 }), pump: count({ x: 14, y: 24 }) };
  });
  check('drips are positioned around the player (PannerNode, within 10 m)', pos.junction.positioned && pos.junction.maxDist <= 10, pos.junction);
  check('drips are denser in the culvert and the pump room than at the junction', pos.culvert.n > pos.junction.n * 1.5 && pos.pump.n > pos.junction.n * 1.5, pos);
  const listener = await page.evaluate(() => { const L = __l01.sound.ctx.listener, c = __l01.camera.position; return { lx: +L.positionX.value.toFixed(2), cx: +c.x.toFixed(2), lz: +L.positionZ.value.toFixed(2), cz: +c.z.toFixed(2) }; });
  check('the listener follows the camera', Math.abs(listener.lx - listener.cx) < 0.5 && Math.abs(listener.lz - listener.cz) < 0.5, listener);
  await page.close();

  // ---- 2. a file that fails to load: the synth plays instead ---------------------------------------
  const p2 = await browser.newPage({ viewport: { width: 960, height: 540 } });
  p2.on('pageerror', (e) => errors.push(e.message));
  await p2.addInitScript(LOCK);
  await p2.route('**/audio/l01/room-tone/**', (r) => r.fulfill({ status: 404, body: '' }));
  await p2.goto(`http://localhost:${PORT}/tunnel.html?gym&seed=1&cleared&audio=debug`);
  await p2.waitForFunction(() => window.__l01);
  await p2.click('#l01-overlay'); await p2.waitForFunction(() => __l01.input.locked);
  await p2.evaluate((z) => { __l01.player.position.set(0, 0, z + 12); }, START_Z);
  await p2.waitForFunction(() => __l01.sound.byId('room-tone'), null, { timeout: 60000 });
  const fb = await p2.evaluate(() => ({ state: __l01.sound.state('room-tone', 'dungeon'), synth: __l01.sound.byId('room-tone').synth, overlay: document.getElementById('l01-audio-debug').textContent.split('\n').find((l) => /room-tone/.test(l)) }));
  check('a cue whose file fails to load falls back to the old synth', fb.state === 'failed' && fb.synth && /synth/.test(fb.overlay), fb);
  await p2.close();

  // ---- 3. record 30 s of the first walk: screen + the master bus ----------------------------------
  const vdir = `${out}/.video`; rmSync(vdir, { recursive: true, force: true });
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, recordVideo: { dir: vdir, size: { width: 960, height: 540 } } });
  const p3 = await ctx.newPage(); const t0 = Date.now();
  p3.setDefaultTimeout(120000);
  p3.on('pageerror', (e) => errors.push(e.message));
  await p3.addInitScript(LOCK);
  await p3.goto(`http://localhost:${PORT}/tunnel.html?gym&seed=1&cleared&audio=debug`);
  await p3.waitForFunction(() => window.__l01);
  await p3.click('#l01-overlay'); await p3.waitForFunction(() => __l01.input.locked);
  const tRec = Date.now();
  await p3.evaluate(() => {
    const s = __l01.sound, dest = s.ctx.createMediaStreamDestination(); s.master.connect(dest);
    const rec = new MediaRecorder(dest.stream, { mimeType: 'audio/webm' }), chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data); rec.start(250);
    window.__rec = { rec, chunks };
    // The walk: down the stair passage to the junction, then west along the brick gallery.
    const g = __l01, P = g.player; g.input.keys.add('KeyW');
    window.__walk = setInterval(() => { const jz = (10 - 24 + 0.5) * 4; if (P.position.z < jz - 0.5) { P.yaw = Math.PI; } else { P.yaw = Math.PI / 2; } P.pitch = -0.05; }, 50);
    if (!g.flashlight.on) g.flashlight.toggle();
  });
  await p3.waitForTimeout(30000);
  const audioB64 = await p3.evaluate(() => new Promise((res) => { clearInterval(window.__walk); const { rec, chunks } = window.__rec; rec.onstop = async () => { const b = new Blob(chunks, { type: 'audio/webm' }), a = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); res(btoa(s)); }; rec.stop(); }));
  const walk = await p3.evaluate(() => ({ drips: __l01.ambience.drips, z: +__l01.player.position.z.toFixed(1), x: +__l01.player.position.x.toFixed(1) }));
  await ctx.close();
  writeFileSync(`${vdir}/audio.webm`, Buffer.from(audioB64, 'base64'));
  const video = readdirSync(vdir).find((f) => f.endsWith('.webm') && f !== 'audio.webm');
  const skip = ((tRec - t0) / 1000).toFixed(2);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', skip, '-i', `${vdir}/${video}`, '-i', `${vdir}/audio.webm`, '-t', '30', '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '30', '-c:a', 'aac', '-b:a', '128k', `${out}/first-walk-30s.mp4`]);
  const dur = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', `${out}/first-walk-30s.mp4`]).toString().trim();
  rmSync(vdir, { recursive: true, force: true });
  check('recorded 30 s of the first walk with its sound', dur >= 28 && dur <= 31 && walk.drips > 3, { dur, walk });
} catch (e) {
  check('no exception', false, String(e));
}
check('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close();
server.kill();
const fails = results.filter((r) => r.startsWith('FAIL')).length;
console.log(`\n${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
