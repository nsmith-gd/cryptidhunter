// #211: drives tunnel.html?play&audio=debug headless. (1) In game: walks on dry floor, crouches,
// sprints, walks on the stair and in the culvert water, and checks the overlay names each footstep cue
// (screenshots). (2) Records each surface and gait through the real Footsteps player (one step per
// stride at that gait's speed) to <outDir>/footsteps-<gait>.ogg.
// node tools/check-footsteps.mjs <outDir>   (after vite build; needs ffmpeg for the .ogg)
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, unlinkSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] ?? '.';
const srv = spawn('npx', ['vite', 'preview', '--port', '4211', '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
let fail = 0;
try {
  await pg.goto('http://localhost:4211/tunnel.html?play&audio=debug&seed=101&cleared&skipdebrief', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__l01?.footsteps, null, { timeout: 60000 }); console.log('loaded page');
  await pg.evaluate(async () => {
    const L = window.__l01;
    Object.defineProperty(L.input, 'locked', { get: () => true, set() {}, configurable: true });
    for (const e of document.querySelectorAll('.l01-screen, #l01-overlay, #back-to-menu')) e.style.display = 'none';
    L.sound.unlock(); for (let i = 0; i < 100 && !L.sound.ctx; i++) await new Promise((r) => setTimeout(r, 50)); await L.footsteps.load();
  });
  console.log('clips', await pg.evaluate(() => Object.keys(window.__l01.footsteps.clips).join(',')));
  const cue = () => pg.evaluate(() => document.querySelector('#l01-audio-debug')?.textContent ?? '');
  const tp = (where) => pg.evaluate((w) => {
    const L = window.__l01, P = L.player.position;
    if (w === 'stair') { const bx = new L.THREE.Box3().setFromObject(L.map.props.entrance.stair); P.set((bx.min.x + bx.max.x) / 2, 0, bx.min.z + 0.4); L.player.yaw = Math.PI; }
    else if (w === 'wet') {   // the middle of a shallow culvert cell with shallow water on both sides along z
      let best = null;
      for (let x = -130; x < 130; x += 0.5) for (let z = -130; z < 130; z += 0.5) if (['shallow', 'deep'].every((k, i) => i || L.map.surfaceAt(x, z) === 'shallow') && L.map.surfaceAt(x, z + 3) === 'shallow' && L.map.surfaceAt(x, z - 3) === 'shallow' && L.map.surfaceAt(x + 1.5, z) === 'shallow' && L.map.surfaceAt(x - 1.5, z) === 'shallow') { best = { x, z }; break; }
      P.set(best.x, 0, best.z); L.player.yaw = 0;
    }
    else { const e = L.map.props.entrance.position; P.set(e.x, 0, e.z + 14); }
    L.player.velocity.set(0, 0, 0);
  }, where);
  const walk = async (name, keys, ms = 2500) => {
    // #265 the file each step played, in order (sampled on every new step)
    await pg.evaluate(() => { const F = window.__l01.footsteps; window.__played = []; let n = F.steps; window.__stepWatch = setInterval(() => { if (F.steps !== n) { n = F.steps; window.__played.push(F.cueName); } }, 10); });
    for (const k of keys) await pg.keyboard.down(k);
    await pg.waitForTimeout(ms);
    const t = await cue();
    played = await pg.evaluate(() => { clearInterval(window.__stepWatch); return window.__played; });
    await pg.screenshot({ path: `${out}/overlay-${name}.png` });
    for (const k of keys) await pg.keyboard.up(k);
    await pg.waitForTimeout(400);
    return t;
  };
  let played = [];
  // #265 dry floor: the overlay names the one-shot file (concrete-01..05), never the old long clips.
  const checks = [
    ['dry-walk', 'dry', ['KeyW'], /footsteps-walk\/concrete-0[1-6]/],
    ['dry-crouch', 'dry', ['KeyC', 'KeyW'], /footsteps-crouch\/concrete-0[1-6]/],
    ['dry-sprint', 'dry', ['ShiftLeft', 'KeyW'], /footsteps-sprint\/concrete-0[1-6]/],
    ['stair', 'stair', ['KeyW'], 'footsteps-stair/hollow-treads'],
    ['culvert-wading', 'wet', ['KeyW'], 'footsteps-wet/wading-a'],
  ];
  for (const [name, where, keys, want] of checks) {
    await tp(where);
    const dry = where === 'dry';
    const t = await walk(name, keys, where === 'stair' ? 900 : dry ? 6000 : 2500);
    const ok = typeof want === 'string' ? t.includes(want) : want.test(t); if (!ok) fail++;
    console.log(ok ? 'ok  ' : 'FAIL', name, '|', t.split('\n').find((l) => l.startsWith('footsteps')) ?? t);
    if (dry) {   // #265 the steps you walked: one-shot names, never the same one twice running
      const files = played.filter((f) => want.test(f)), repeats = files.filter((f, i) => i && f === files[i - 1]).length;
      const okW = files.length >= 2 && repeats === 0; if (!okW) fail++;
      console.log(okW ? 'ok  ' : 'FAIL', `${name} walked: ${files.length} steps, ${repeats} immediate repeats |`, files.map((f) => f.split('/')[1]).join(' '));
      // and 30 steps of that gait through the same play(): 4-6 files in use, no immediate repeats
      const gait = name.replace('dry-', '');
      const seq = await pg.evaluate((gait) => { const F = window.__l01.footsteps, out = []; for (let k = 0; k < 30; k++) { F.play(gait); out.push(F.cueName); } return out; }, gait);
      const distinct = new Set(seq).size, rep = seq.filter((f, i) => i && f === seq[i - 1]).length;
      const okV = distinct >= 4 && distinct <= 6 && rep === 0 && seq.every((f) => want.test(f)); if (!okV) fail++;
      console.log(okV ? 'ok  ' : 'FAIL', `${name} 30 steps: ${distinct} files, ${rep} immediate repeats`);
    }
  }
  const still = await pg.evaluate(async () => { const n = window.__l01.footsteps.steps; await new Promise((r) => setTimeout(r, 1500)); return window.__l01.footsteps.steps - n; });
  console.log(still === 0 ? 'ok  ' : 'FAIL', 'standing still: no steps', still); if (still) fail++;
  // Records: each gait at its in-tunnel speed, rendered offline from the same slices, stride, pitch and level spread as play().
  await pg.waitForFunction(() => Object.keys(window.__l01.footsteps.clips).length === 5, null, { timeout: 30000 });
  const SPEED = { walk: 2.0, crouch: 1.0, sprint: 3.7, stair: 2.0, wet: 1.4 };
  for (const [gait, speed] of Object.entries(SPEED)) {
    const b64 = await pg.evaluate(async ({ gait, speed }) => {
      const F = window.__l01.footsteps, clip = F.clips[gait], d = window.__l01.FOOTSTEP_CUES[gait], sr = 44100, secs = 6;
      const oc = new OfflineAudioContext(1, sr * secs, sr);
      let t = (d.stride * 0.4) / speed, last = -1;
      while (t < secs - 1) {
        let i = Math.floor(Math.random() * clip.items.length); if (clip.items.length > 1 && i === last) i = (i + 1) % clip.items.length; last = i;
        const sl = clip.items[i], src = oc.createBufferSource(), g = oc.createGain();
        src.buffer = sl.buffer; src.playbackRate.value = 0.93 + Math.random() * 0.14; g.gain.value = d.gain * (0.8 + Math.random() * 0.2);
        src.connect(g).connect(oc.destination); src.start(t, sl.start, sl.end - sl.start);
        t += d.stride / speed;
      }
      const buf = await oc.startRendering(), ch = buf.getChannelData(0), n = ch.length;
      const dv = new DataView(new ArrayBuffer(44 + n * 2)); const w = (o, s) => [...s].forEach((c, k) => dv.setUint8(o + k, c.charCodeAt(0)));
      w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
      dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * 2, true);
      for (let k = 0; k < n; k++) dv.setInt16(44 + k * 2, Math.max(-1, Math.min(1, ch[k])) * 32767, true);
      const u = new Uint8Array(dv.buffer); let s = ''; for (let k = 0; k < u.length; k += 0x8000) s += String.fromCharCode(...u.subarray(k, k + 0x8000));
      return btoa(s);
    }, { gait, speed });
    const wav = `${out}/footsteps-${gait}.wav`;
    writeFileSync(wav, Buffer.from(b64, 'base64'));
    try { execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-c:a', 'libvorbis', '-q:a', '4', `${out}/footsteps-${gait}.ogg`]); unlinkSync(wav); } catch { /* keep the wav */ }
    console.log('recorded', gait, `${speed} m/s`);
  }
} finally {
  console.log('page errors', errs.slice(0, 5));
  await b.close(); srv.kill();
}
process.exit(fail ? 1 : 0);
