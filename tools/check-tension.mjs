// #212: drives tunnel.html?play&audio=debug headless. (1) In game: walk in until the stair caves in
// (the cave-in plays, the beds duck), stand in a light pool (no drone), wait ~20 s in the dark (the
// drone builds, the grain joins), step back into the light (it fades). Screenshots of the readout.
// (2) Renders the collapse, a low-fear and a high-fear stretch and the silence before the reveal from
// the game's own clips and levels to <outDir>/*.ogg.   node tools/check-tension.mjs <outDir>  (after vite build)
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, unlinkSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] ?? '.';
const srv = spawn('npx', ['vite', 'preview', '--port', '4213', '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
let fail = 0;
const ok = (c, msg) => { console.log(c ? 'ok  ' : 'FAIL', msg); if (!c) fail++; };
const simWait = (secs) => pg.evaluate(async (s) => { const L = window.__l01, t0 = L.simTime; while (L.simTime - t0 < s) await new Promise((r) => setTimeout(r, 100)); }, secs);
const st = () => pg.evaluate(() => { const L = window.__l01, T = L.tension; return { fear: Math.round(L.fear.value), dark: +L.creature.darkTime.toFixed(1), level: +T.level.toFixed(2), drone: +T.mix.drone.toFixed(2), grain: +T.mix.grain.toFixed(2), duck: +T.duckMul.toFixed(2), why: T.duckWhy, inPool: !!L.inPool, playing: L.sound.playing().map((r) => `${r.cue}/${r.file}`).join(',') }; });
try {
  await pg.goto('http://localhost:4213/tunnel.html?play&audio=debug&seed=101', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__l01?.tension, null, { timeout: 60000 });
  await pg.evaluate(async () => {
    const L = window.__l01;
    Object.defineProperty(L.input, 'locked', { get: () => true, set() {}, configurable: true });
    for (const e of document.querySelectorAll('.l01-screen, #l01-overlay, #back-to-menu')) e.style.display = 'none';
    L.sound.unlock();
    for (let i = 0; i < 200; i++) { if (L.sound.ctx && ['drone-deep', 'grain-dark'].every((f) => L.sound.state('dread-layer', f) === 'ready') && L.sound.state('collapse', 'cave-in') === 'ready') break; await new Promise((r) => setTimeout(r, 50)); }
  });
  // 1. Walk in until the stair caves in.
  await pg.evaluate(() => { const L = window.__l01; window.__watch = { cave: false, minDuck: 1, why: null };
    const id = setInterval(() => { const W = window.__watch, T = L.tension; if (L.sound.playing().some((r) => r.cue === 'collapse' && r.file === 'cave-in')) W.cave = true;
      if (T.duckMul < W.minDuck) { W.minDuck = +T.duckMul.toFixed(2); W.why = T.duckWhy; } if (L.collapsed && T.duckMul >= 1 && W.minDuck < 1) clearInterval(id); }, 30); });
  await pg.keyboard.down('KeyW');
  await pg.waitForFunction(() => window.__l01.collapsed, null, { timeout: 60000 });
  await pg.keyboard.up('KeyW');
  await pg.waitForTimeout(1500);
  const w = await pg.evaluate(() => window.__watch);
  console.log('collapse watch', w);
  ok(w.cave, 'the cave-in plays at the stair');
  ok(w.minDuck < 0.2 && w.why === 'collapse', 'the beds hush after it');
  await pg.screenshot({ path: `${out}/01-collapse-hush.png` });
  // 2. Into a light pool (the junction's if it has one).
  const pool = await pg.evaluate(() => { const L = window.__l01, P = L.LIGHT_POOLS; const p = P.find((x) => /junction|mural|heron/.test(x.name)) ?? P[0]; L.player.position.set(p.x, 0, p.z); L.player.velocity.set(0, 0, 0); return p.name; });
  await simWait(6);
  let s = await st(); console.log(pool, s);
  ok(s.inPool && s.drone === 0, `silent in the light pool (${pool})`);
  await pg.screenshot({ path: `${out}/02-light-pool-silent.png` });
  // 3. Into the dark nearby, torch on: wait about 20 s.
  const dark = await pg.evaluate(() => {
    const L = window.__l01, p0 = L.player.position.clone(), G = L.creature.grid;
    for (let r = 8; r < 30; r += 1) for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2, x = p0.x + Math.cos(a) * r, z = p0.z + Math.sin(a) * r;
      if (G.isWalkable(x, z) && !L.LIGHT_POOLS.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 2)) { L.player.position.set(x, 0, z); return { x: +x.toFixed(1), z: +z.toFixed(1), r }; }
    }
    return null;
  });
  if (!(await pg.evaluate(() => window.__l01.flashlight.on))) await pg.keyboard.press('KeyF');
  await simWait(10); const mid = await st(); console.log('10 s', mid);
  await simWait(10); s = await st(); console.log('20 s', dark, s);
  ok(mid.drone > 0.05 && s.drone > mid.drone && s.drone > 0.5, 'the drone builds over ~20 s in the dark (torch on)');
  ok(s.grain > 0, 'the grain joins');
  await pg.screenshot({ path: `${out}/03-dark-20s-drone.png` });
  // 4. Back into the light: it fades.
  await pg.evaluate(() => { const L = window.__l01, P = L.LIGHT_POOLS; const p = P.find((x) => /junction|mural|heron/.test(x.name)) ?? P[0]; L.player.position.set(p.x, 0, p.z); });
  await simWait(3); s = await st(); console.log('back in light', s);
  ok(s.drone < 0.1, 'it fades back in the light');
  // Renders from the game's own buffers and levels.
  const R = (name, plan) => pg.evaluate(async ({ plan }) => {
    const L = window.__l01, S = L.sound, T = L.TENSION, sr = 44100, secs = plan.secs, oc = new OfflineAudioContext(1, sr * secs, sr);
    const buf = (c, f) => S.buffers.get(`${c}/${f}`);
    const bus = oc.createGain(); bus.gain.value = S.volumes.ambience; bus.connect(oc.destination);
    if (plan.duck) { const [t0, hold] = plan.duck, g = bus.gain, v = S.volumes.ambience; g.setValueAtTime(v, t0); g.linearRampToValueAtTime(v * T.duck.floor, t0 + T.duck.down); g.setValueAtTime(v * T.duck.floor, t0 + hold); g.linearRampToValueAtTime(v, t0 + hold + T.duck.up); }
    const loop = (c, f, vol, dest = bus) => { const b = buf(c, f); if (!b) return; const s = oc.createBufferSource(), g = oc.createGain(); s.buffer = b; s.loop = true; g.gain.value = vol; s.connect(g).connect(dest); s.start(0, Math.random() * 3); };
    loop('room-tone', 'dungeon', 0.7);
    if (plan.drips) loop('drips', 'basement-drips', 0.9);
    if (plan.dread != null) { const lvl = plan.dread, mix = { drone: lvl * T.drone.max, grain: Math.max(0, Math.min(1, (lvl - T.grainFrom) / (1 - T.grainFrom))) * T.grain.max };
      if (mix.drone > 0) loop('dread-layer', 'drone-deep', mix.drone); if (mix.grain > 0) loop('dread-layer', 'grain-dark', mix.grain); }
    if (plan.caveIn != null) { const s = oc.createBufferSource(), g = oc.createGain(); s.buffer = buf('collapse', 'cave-in'); g.gain.value = S.volumes.effects; s.connect(g).connect(oc.destination); s.start(plan.caveIn); }
    const b = await oc.startRendering(), ch = b.getChannelData(0), n = ch.length;
    const dv = new DataView(new ArrayBuffer(44 + n * 2)); const w = (o, s) => [...s].forEach((c, k) => dv.setUint8(o + k, c.charCodeAt(0)));
    w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * 2, true);
    for (let k = 0; k < n; k++) dv.setInt16(44 + k * 2, Math.max(-1, Math.min(1, ch[k])) * 32767, true);
    const u = new Uint8Array(dv.buffer); let s = ''; for (let k = 0; k < u.length; k += 0x8000) s += String.fromCharCode(...u.subarray(k, k + 0x8000));
    return btoa(s);
  }, { plan }).then((b64) => {
    const wav = `${out}/${name}.wav`; writeFileSync(wav, Buffer.from(b64, 'base64'));
    try { execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-c:a', 'libvorbis', '-q:a', '4', `${out}/${name}.ogg`]); unlinkSync(wav); } catch { /* keep the wav */ }
    console.log('rendered', name);
  });
  await pg.evaluate(async () => { const S = window.__l01.sound; S.load('drips', 'basement-drips'); for (let i = 0; i < 100 && S.state('drips', 'basement-drips') !== 'ready'; i++) await new Promise((r) => setTimeout(r, 50)); });
  await R('collapse-then-hush', { secs: 12, caveIn: 1.5, duck: [1.5, 4.5], drips: true });
  await R('dread-low-fear', { secs: 12, dread: 0.3, drips: true });
  await R('dread-high-fear', { secs: 12, dread: 1, drips: true });
  await R('silence-before-reveal', { secs: 12, duck: [3, 5], drips: true, dread: 0.5 });
} finally {
  console.log('page errors', errs.slice(0, 5));
  await b.close(); srv.kill();
}
process.exit(fail ? 1 : 0);
