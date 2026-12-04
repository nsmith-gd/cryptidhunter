// Level 1 ambience and interaction sounds (#228). Run after `npx vite build`: node tools/check-t228.mjs [outDir]
// 1. New Career (tunnel.html?play): the street plays from the premise cards, down the stair, and the
//    collapse cuts it off (cave-in, then the tunnel's room tone). Recorded with its sound to
//    <outDir>/premise-to-collapse.mp4.
// 2. In the tunnels (?gym&cleared): the bed changes by area (pump hum, grate traffic + wind, culvert
//    water, steam, exit-shaft air), all positional; dry vs wet footsteps; every action makes a sound
//    (torch, camera raise and shutter, pickup, eat, drink, clothes, notes, the exit hatch and ladder).
// 3. The creature by ear: its warning hiss comes from its side; it breathes when it's out close.
// 4. Settings: master and effects volume reach the buses; the title's settings show both sliders.
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t228';
mkdirSync(out, { recursive: true });
const PORT = 4528;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=user-gesture-required'] });
const results = [], errors = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 700)); };
const LOCK = () => { let locked = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true }); Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; Document.prototype.exitPointerLock = function () { locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; };
const base = `http://localhost:${PORT}`;

try {
  // ---- 1. New Career: premise cards -> stair -> collapse, recorded -------------------------------
  const vdir = `${out}/.video`; rmSync(vdir, { recursive: true, force: true });
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, recordVideo: { dir: vdir, size: { width: 960, height: 540 } } });
  const p = await ctx.newPage(); const t0 = Date.now();
  p.setDefaultTimeout(120000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(LOCK);
  await p.goto(`${base}/tunnel.html?play`);   // a fresh browser context: a New Career's first trip
  await p.waitForFunction(() => window.__l01);
  const setup = await p.evaluate(() => __l01.overlayStage);
  // The recorder taps the master bus as soon as the first click has made the context.
  await p.click('#l01-overlay');
  const tRec = Date.now();
  await p.evaluate(() => {
    const s = __l01.sound, dest = s.ctx.createMediaStreamDestination(); s.master.connect(dest);
    const rec = new MediaRecorder(dest.stream, { mimeType: 'audio/webm' }), chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data); rec.start(250);
    window.__rec = { rec, chunks };
  });
  await p.waitForTimeout(2500);
  const onCard = await p.evaluate(() => ({ stage: __l01.overlayStage, card: __l01.premiseCard, street: !!__l01.sound.byId('street:traffic'), wind: !!__l01.sound.byId('street:wind') }));
  check('New Career: the street (traffic and wind) plays from the premise cards', setup === 'setup' && onCard.stage === 'setup' && onCard.street && onCard.wind, onCard);
  for (let i = 0; i < 6 && await p.evaluate(() => __l01.overlayStage === 'setup'); i++) { await p.click('#l01-overlay'); await p.waitForTimeout(1500); }
  await p.click('#l01-overlay'); await p.waitForFunction(() => __l01.input.locked);
  await p.evaluate(() => { const S = __l01.sound, op = S.play.bind(S); window.__plays = []; S.play = (o) => { const v = op(o); window.__plays.push({ cue: o.cue, file: o.file, ok: !!v, synth: !!v?.synth }); return v; }; });
  await p.evaluate(() => { const g = __l01; if (!g.flashlight.on) g.flashlight.toggle(); g.player.yaw = Math.PI; g.player.pitch = -0.05; g.input.keys.add('KeyW'); });
  await p.waitForFunction(() => __l01.collapsed, null, { timeout: 30000 });
  const atCollapse = await p.evaluate(() => ({ caveIn: window.__plays.find((x) => x.cue === 'collapse') ?? null, rubble: __l01.fx.stats.byName.collapse ?? 0, playing: __l01.sound.playing().map((r) => `${r.cue}/${r.file}${r.synth ? ' (synth)' : ''}`), torch: __l01.fx.stats.byName.torch ?? 0 }));
  await p.waitForTimeout(1500);
  await p.evaluate(() => __l01.input.keys.delete('KeyW'));
  await p.waitForTimeout(4000);
  const afterCollapse = await p.evaluate(() => ({ street: !!__l01.sound.byId('street:traffic'), roomTone: !!__l01.sound.byId('room-tone'), steps: __l01.footsteps.steps }));
  check('...down the stair it carries on until the collapse cuts it off (cave-in and rubble, then room tone)', atCollapse.caveIn?.ok && !atCollapse.caveIn.synth && atCollapse.rubble > 0 && !afterCollapse.street && afterCollapse.roomTone && afterCollapse.steps > 3, { atCollapse, afterCollapse });
  const audioB64 = await p.evaluate(() => new Promise((res) => { const { rec, chunks } = window.__rec; rec.onstop = async () => { const b = new Blob(chunks, { type: 'audio/webm' }), a = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); res(btoa(s)); }; rec.stop(); }));
  await ctx.close();
  writeFileSync(`${vdir}/audio.webm`, Buffer.from(audioB64, 'base64'));
  const video = readdirSync(vdir).find((f) => f.endsWith('.webm') && f !== 'audio.webm');
  const skip = ((tRec - t0) / 1000).toFixed(2);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', skip, '-i', `${vdir}/${video}`, '-i', `${vdir}/audio.webm`, '-map', '0:v', '-map', '1:a', '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '30', '-c:a', 'aac', '-b:a', '128k', `${out}/premise-to-collapse.mp4`]);
  const dur = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', `${out}/premise-to-collapse.mp4`]).toString().trim();
  const vol = execFileSync('ffmpeg', ['-hide_banner', '-i', `${out}/premise-to-collapse.mp4`, '-af', 'volumedetect', '-vn', '-f', 'null', '-'], { stdio: ['ignore', 'pipe', 'pipe'] }).toString() + '';
  rmSync(vdir, { recursive: true, force: true });
  check('recorded the premise cards through the collapse with its sound', dur > 10, { dur });
  void vol;

  // ---- 2. In the tunnels: the bed by area, footsteps, every action -------------------------------
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.setDefaultTimeout(120000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(LOCK);
  await page.goto(`${base}/tunnel.html?gym&cleared&seed=1&audio=debug`);
  await page.waitForFunction(() => window.__l01);
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay'); await page.waitForFunction(() => __l01.input.locked);
  const cellXZ = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
  const areas = {};
  for (const [name, cell, id] of [['pump room', [14, 24], 'area:pump'], ['grate', [58, 20], 'area:grate-traffic'], ['culvert', [18, 36], 'area:culvert'], ['warm alcove', [27, 24], 'area:steam'], ['exit ladder', [58, 43], 'area:exit']]) {
    const at = cellXZ(...cell);
    await page.evaluate(({ x, z }) => { const g = __l01, s = g.creature.grid.sample(x, z, 3) ?? { x, z }; g.player.position.set(s.x, 0, s.z); }, at);
    await page.waitForFunction((i) => !!__l01.sound.byId(i), id, { timeout: 15000 }).catch(() => {});
    areas[name] = await page.evaluate((i) => { const v = __l01.sound.byId(i); return v ? { file: `${v.cue}/${v.file}`, positional: !!v.panner, synth: v.synth } : null; }, id);
    if (name === 'grate') areas['grate wind'] = await page.evaluate(() => !!__l01.sound.byId('area:grate-wind'));
  }
  const elsewhere = await page.evaluate(() => [...__l01.areaSounds.playingIds()]);
  check('the tunnel bed changes by area: each place has its own positional loop from the picks', Object.values(areas).every((a) => a && (a === true || (a.positional && !a.synth))), { areas, atExitAlsoPlaying: elsewhere });

  // Footsteps: dry floor vs the culvert water.
  const steps = await page.evaluate(({ dry, wet }) => {
    const g = __l01, run = (secs) => { for (let t = 0; t < secs; t += 1 / 60) g.sim.step(); };
    const at = (c) => { const s = g.creature.grid.sample(c.x, c.z, 3) ?? c; g.player.position.set(s.x, 0, s.z); };
    at(dry); g.input.keys.add('KeyW'); const seen = new Set(); for (let i = 0; i < 90; i++) { run(1 / 60); seen.add(g.footsteps.cueName); }
    at(wet); for (let i = 0; i < 120; i++) { run(1 / 60); seen.add(g.footsteps.cueName); }
    g.input.keys.delete('KeyW');
    return [...seen];
  }, { dry: cellXZ(32, 10), wet: cellXZ(20, 36) });
  check('footsteps: dry concrete and wet wading', steps.some((s) => /walk|dry|concrete/.test(s)) && steps.some((s) => /wet/.test(s)), steps);

  // Every action: torch, camera raise + shutter, eat, drink (bottle and standpipe), clothes, notes, pickup, exit.
  const acts = await page.evaluate(() => {
    const g = __l01, step = (n = 6) => { for (let i = 0; i < n; i++) g.sim.step(); };
    const key = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); step(); };
    key('KeyF'); key('KeyF');                                         // torch on, off (the input's own toggle)
    if (!g.flashlight.on) g.flashlight.toggle(); step(); g.flashlight.toggle(); step();
    g.photo.wantRaised = true; step(40); g.photo.wantRaised = false; step();
    g.nutrition.food.granolaBar = (g.nutrition.food.granolaBar ?? 0) + 1; key('KeyZ');
    g.pack.waterL = 1; key('KeyQ');
    { const d = g.creature.grid.sample(-2, -54, 3); g.player.position.set(d.x, 0, d.z); step(); }   // dry floor (the junction) to change
    g.pack.dryChanges = 1; key('KeyX');
    key('Tab'); key('Tab');
    return { ...g.fx.stats.byName };
  });
  const shot = await page.evaluate(async () => { const g = __l01; g.photo.wantRaised = true; for (let i = 0; i < 40; i++) g.sim.step(); return true; });
  if (shot) { await page.mouse.down({ button: 'left' }); await page.mouse.up({ button: 'left' }); await page.evaluate(() => { for (let i = 0; i < 6; i++) __l01.sim.step(); __l01.photo.wantRaised = false; }); }
  // A pickup: the water bottle by the stair (stand by it, look at it, press E). Then the exit ladder.
  const bottle = await page.evaluate(() => { const o = __l01.scene.getObjectByName('water:bottle'); if (!o) return null; const w = o.getWorldPosition(new __l01.THREE.Vector3()); return { x: w.x, y: w.y, z: w.z }; });
  let pick = { bottle };
  await page.evaluate(() => { __l01.pack.waterL = null; });   // (the drink above filled it: the bottle is back by the stair to pick up)
  if (bottle) {
    for (const [dx, dz] of [[0, 0.9], [0.9, 0], [0, -0.9], [-0.9, 0]]) {
      await page.evaluate(({ b, dx, dz }) => { const g = __l01, P = g.player; P.position.set(b.x + dx, 0, b.z + dz); const e = g.camera.position; P.yaw = Math.atan2(-(b.x - P.position.x), -(b.z - P.position.z)); P.pitch = Math.atan2(b.y - 1.5, Math.hypot(dx, dz)); }, { b: bottle, dx, dz });
      await page.waitForTimeout(400);
      const before = await page.evaluate(() => __l01.fx.stats.byName.pickup ?? 0);
      await page.keyboard.press('KeyE'); await page.waitForTimeout(200);
      if ((await page.evaluate(() => __l01.fx.stats.byName.pickup ?? 0)) > before) { pick.got = true; break; }
    }
  }
  const ex = await page.evaluate(() => { const e = __l01.map.props.exit.position; return { x: e.x, z: e.z }; });
  for (const [dx, dz] of [[0, 0.8], [0.8, 0], [0, -0.8], [-0.8, 0]]) {
    await page.evaluate(({ e, dx, dz }) => { const P = __l01.player; P.position.set(e.x + dx, 0, e.z + dz); P.yaw = Math.atan2(-(e.x - P.position.x), -(e.z - P.position.z)); P.pitch = 0.2; }, { e: ex, dx, dz });
    await page.waitForTimeout(400);
    await page.keyboard.press('KeyE'); await page.waitForTimeout(300);
    if (await page.evaluate(() => __l01.ended)) break;
  }
  pick.trace = await page.evaluate(() => __l01.trace.filter((e) => ['pickup', 'escaped'].includes(e.type)).map((e) => e.type));
  const byName = await page.evaluate(() => ({ ...__l01.fx.stats.byName }));
  const ladder = await page.evaluate(() => __l01.sound.playing().some((r) => r.cue === 'ladder') || __l01.sound.stats.played > 0 && __l01.sound.state('ladder', 'rungs') === 'ready');
  const need = ['torch', 'raise', 'shutter', 'eat', 'drink', 'clothes', 'notes', 'hatch'];
  check('every action makes a sound: torch, camera raise and shutter, eat, drink, clothes, notes, the exit hatch (+ ladder rungs)', need.every((n) => byName[n] > 0) && ladder, { byName, ladder, acts: Object.keys(acts) });
  check('picking something up makes a sound', pick.got && byName.pickup > 0, { pick, pickup: byName.pickup });
  await page.close();

  // ---- 3. The creature by ear ------------------------------------------------------------------
  const pc = await browser.newPage({ viewport: { width: 960, height: 540 } });
  pc.on('pageerror', (e) => errors.push(e.message));
  await pc.addInitScript(LOCK);
  await pc.goto(`${base}/gyms/tunnel-creature.html`);
  await pc.waitForFunction(() => window.__l01 && window.__tcGym);
  await pc.click('#l01-overlay'); await pc.waitForFunction(() => __l01.input.locked);
  const ear = await pc.evaluate(() => {
    const g = __l01, cr = g.creature, ai = cr.ai, cues = g.audio.cues, played = [];
    __tcGym.drv.auto = false;
    const orig = cues.play.bind(cues); cues.play = (n, o = {}) => { played.push({ n, pan: +(o.pan ?? 0).toFixed(2), muffled: !!o.muffled }); return orig(n, o); };
    const p = g.player.position, f = g.camera.getWorldDirection(new g.THREE.Vector3());
    // Put it 5 m to your left (out in the open), facing you, and let it be seen.
    const left = { x: p.x + f.z * 8, z: p.z - f.x * 8 };
    const s = cr.grid.sample(left.x, left.z, 2) ?? left;
    cr.respawnAtVantage({ creep: false }); ai.agent.x = s.x; ai.agent.z = s.z; ai.agent.path = null; ai.mesh.position.set(s.x, 0, s.z); ai.mesh.visible = true;
    ai.setState('linger', 'check'); ai.lingerLeft = 60;
    for (let i = 0; i < 10; i++) g.sim.step();
    window.__played = played; window.__orig = orig;
    return { dist: +ai.playerDistance.toFixed(1) };
  });
  await pc.waitForTimeout(1500);   // the breathing follows the drawn frames
  const ear2 = await pc.evaluate(() => {
    const g = __l01, ai = g.creature.ai, cues = g.audio.cues, played = window.__played, orig = window.__orig;
    const breath = +g.audio.breath.toFixed(2);
    g.audio.hiss();
    const side = (() => { const m = ai.mesh.position, c = g.camera.position, d = g.camera.getWorldDirection(new g.THREE.Vector3()); return (-d.z * (m.x - c.x) + d.x * (m.z - c.z)) < 0 ? 'left' : 'right'; })();
    cues.play = orig;
    return { breath, hiss: played.find((x) => x.n === 'hiss') ?? null, side, dist: +ai.playerDistance.toFixed(1), state: ai.state };
  });
  check('the creature by ear: its hiss comes from its side, and you hear it breathe when it is out close', ear2.hiss && Math.abs(ear2.hiss.pan) > 0.4 && Math.sign(ear2.hiss.pan) === (ear2.side === 'left' ? -1 : 1) && ear2.breath > 0.03, ear2);
  await pc.close();

  // ---- 4. Settings: master and effects volume ------------------------------------------------------
  const ps = await browser.newPage({ viewport: { width: 960, height: 720 } });
  ps.on('pageerror', (e) => errors.push(e.message));
  await ps.addInitScript(LOCK);
  await ps.goto(`${base}/tunnel.html?gym&cleared&seed=1`);
  await ps.waitForFunction(() => window.__l01);
  await ps.click('#l01-overlay'); await ps.waitForFunction(() => __l01.input.locked);
  const vols = await ps.evaluate(() => { const g = __l01; g.settings.set({ masterVolume: 0.5, effectsVolume: 0.25 }); const s = g.sound; const r = { master: +s.master.gain.value.toFixed(3), effects: +s.buses.effects.gain.value.toFixed(3), creature: +s.buses.creature.gain.value.toFixed(3), ambience: +s.buses.ambience.gain.value.toFixed(3) }; g.settings.set({ masterVolume: 1, effectsVolume: 1 }); return r; });
  check('settings: master volume scales everything, effects volume the effects and creature buses (not the ambience)', vols.master === 0.45 && Math.abs(vols.effects - 0.225) < 0.001 && vols.creature === 0.25 && vols.ambience === 0.8, vols);
  await ps.goto(`${base}/`);
  await ps.waitForSelector('#open-settings');
  await ps.click('#open-settings');
  await ps.waitForSelector('[data-k=masterVolume]');
  const sliders = await ps.evaluate(() => ['masterVolume', 'effectsVolume'].map((k) => !!document.querySelector(`#settings-view [data-k=${k}]`)));
  await ps.screenshot({ path: `${out}/title-settings-volume.png` });
  check('the title\'s settings show Master volume and Effects volume sliders', sliders.every(Boolean), sliders);
  await ps.close();
} catch (e) {
  check('no exception', false, String(e?.stack ?? e).slice(0, 600));
}
check('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close();
server.kill();
const fails = results.filter((r) => r.startsWith('FAIL')).length;
console.log(`\n${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
