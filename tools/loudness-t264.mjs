// #264 Loudness of the title / story-card bed next to the tunnel, measured offline (no speakers, no real time):
// the game's own sound code (SoundPlayer, TitleBed, TunnelAmbience, Footsteps) rendered into an
// OfflineAudioContext at the default Settings volumes, then measured with ffmpeg's ebur128 (BS.1770):
// integrated LUFS, short-term (3 s) max, momentary (400 ms) max and true peak.
//   title   60 s of the title bed from the first key (fade-in, the rooms, a far train, a gust), with four story
//           cards turned over at 30-39 s (the page-turn on the effects bus)
//   tunnel  60 s of the tunnel reference: the room tone plus your footsteps walking (the bed you hear as you set off)
// The game's timers (the bed's train and gust schedule) run on the render's clock, so a minute takes a second or two.
// Run: node tools/loudness-t264.mjs [label] [outDir]     (env ROOT: the checkout to measure, default this one)
// Writes <outDir>/<label>-title.wav, <label>-tunnel.wav (16-bit, 48 kHz stereo) and <label>-loudness.json.
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const label = process.argv[2] ?? 'after', out = resolve(process.argv[3] ?? '.ballast/media/t264');
const ROOT = resolve(process.env.ROOT ?? '.'), PORT = Number(process.env.PORT ?? 4791), SECS = Number(process.env.SECS ?? 60), RATE = 48000;
mkdirSync(out, { recursive: true });
// vite itself (not through npx), so killing it at the end really stops the server and the next run gets the port.
const server = spawn(process.execPath, [resolve(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 4000));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('page error', e.message));
await page.goto(`http://localhost:${PORT}/audio/l01/room-tone/CREDITS.md`);   // any page on the server: the modules import from it

const render = (which) => page.evaluate(async ({ which, SECS, RATE }) => {
  const { SoundPlayer } = await import('/src/l01/soundPlayer.js');
  let seed = 264; const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  // The game's own timers on the render clock.
  const queue = []; let now = 0;
  const realST = window.setTimeout;
  window.setTimeout = (f, ms = 0) => { queue.push({ at: now + ms / 1000, f }); return queue.length; };
  window.clearTimeout = (id) => { if (queue[id - 1]) queue[id - 1].f = null; };
  const ctx = new OfflineAudioContext(2, Math.round(SECS * RATE), RATE);
  const sound = new SoundPlayer({ base: '/audio/l01/', AudioContextCtor: function () { return ctx; } });
  Object.defineProperty(sound, 'running', { get: () => true });
  ctx.resume = () => Promise.resolve();   // (unlock resumes a suspended context; an offline one starts on render)
  sound.unlock();
  delete ctx.resume;
  // Default Settings volumes (every slider at 100%), applied the way the menu and the tunnel apply them.
  const volumes = { masterVolume: 1, musicVolume: 1, effectsVolume: 1 };
  const { SOUND } = await import('/src/l01/soundPlayer.js');
  sound.setVolume('master', SOUND.master * volumes.masterVolume);
  sound.setVolume('music', SOUND.buses.music * volumes.musicVolume);
  sound.setVolume('effects', SOUND.buses.effects * volumes.effectsVolume);
  const each = [];   // called every step with the render time
  const marks = [];
  if (which === 'title') {
    const { TitleBed, BED } = await import('/src/l01/titleBed.js');
    const bed = new TitleBed({ sound, rand });
    await bed.load();
    await bed.start();
    const turns = [30, 33, 36, 39];
    each.push((t) => { while (turns.length && t >= turns[0]) { turns.shift(); bed.paper(); marks.push([+t.toFixed(2), 'card turned']); } });
    marks.push([0, `bed starts (fade-in ${BED.fadeIn} s)`]);
  } else {
    const { TunnelAmbience } = await import('/src/l01/tunnelAmbience.js');
    const { Footsteps } = await import('/src/l01/footsteps.js');
    const amb = new TunnelAmbience({ sound, rand });
    await sound.load('room-tone', 'dungeon');
    amb.nextDrip = 1e9;   // the room tone alone (no drips)
    const steps = new Footsteps({ ctx: () => ctx, dest: () => sound.out('effects'), base: '/', rand });
    await steps.load();
    amb.update(0, { pos: { x: 0, y: 0, z: 0 }, down: true });
    let last = 0;
    each.push((t) => { amb.update(t - last, { pos: { x: 0, y: 0, z: 0 }, down: true }); steps.update(t - last, { speed: 3.2, grounded: true }); last = t; });
    marks.push([0, 'room tone in (1 s), walking at 3.2 m/s']);
  }
  const step = 1024 / RATE;
  const tick = () => {
    now = ctx.currentTime;
    for (const q of queue) if (q.f && q.at <= now) { const f = q.f; q.f = null; try { f(); } catch (e) { console.warn(e); } }
    for (const f of each) f(now);
    const next = ctx.currentTime + step;
    if (next < SECS - step) ctx.suspend(next).then(tick);
    ctx.resume();
  };
  ctx.suspend(step).then(tick);
  const buf = await ctx.startRendering();
  window.setTimeout = realST;
  // 16-bit PCM, interleaved, base64.
  const L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length, pcm = new Int16Array(n * 2);
  for (let i = 0; i < n; i++) { pcm[2 * i] = Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))); pcm[2 * i + 1] = Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))); }
  const u = new Uint8Array(pcm.buffer); let bin = '';
  for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return { pcm: btoa(bin), marks };
}, { which, SECS, RATE });

function wav(path, pcmB64) {
  const data = Buffer.from(pcmB64, 'base64'), h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  writeFileSync(path, Buffer.concat([h, data]));
}

/** ffmpeg ebur128: integrated, short-term max, momentary max, true peak (and the short-term curve every 0.5 s). */
function measure(path) {
  return spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-v', 'verbose', '-i', path, '-af', 'ebur128=peak=true:framelog=verbose', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 }).stderr;   // ffmpeg logs to stderr
}
function parse(log) {
  const frames = [...log.matchAll(/t:\s*([\d.]+)\s+TARGET:.*?M:\s*(-?[\d.]+|-inf)\s+S:\s*(-?[\d.]+|-inf)/g)].map((m) => [+m[1], parseFloat(m[2]), parseFloat(m[3])]);
  const sum = log.slice(log.lastIndexOf('Summary:'));
  const num = (re) => { const m = sum.match(re); return m ? parseFloat(m[1]) : null; };
  const finite = (a) => a.filter((v) => Number.isFinite(v));
  return {
    integratedLUFS: num(/I:\s*(-?[\d.]+) LUFS/), truePeakDBTP: num(/Peak:\s*(-?[\d.]+) dBFS/), lra: num(/LRA:\s*(-?[\d.]+) LU/),
    shortTermMaxLUFS: +Math.max(...finite(frames.map((f) => f[2]))).toFixed(1), momentaryMaxLUFS: +Math.max(...finite(frames.map((f) => f[1]))).toFixed(1),
    curve: frames.filter((f, i) => i % 5 === 0).map(([t, m, s]) => [+t.toFixed(1), Number.isFinite(m) ? m : null, Number.isFinite(s) ? s : null]),
  };
}

const result = { label, root: ROOT, secs: SECS, rate: RATE, volumes: 'Settings defaults (master, music, effects at 100%)' };
for (const which of ['title', 'tunnel']) {
  const r = await render(which), path = `${out}/${label}-${which}.wav`;
  wav(path, r.pcm);
  result[which] = { ...parse(measure(path)), marks: r.marks };
  const m = result[which];
  console.log(`${label} ${which.padEnd(6)} integrated ${m.integratedLUFS} LUFS, short-term max ${m.shortTermMaxLUFS}, momentary max ${m.momentaryMaxLUFS}, true peak ${m.truePeakDBTP} dBTP`);
}
writeFileSync(`${out}/${label}-loudness.json`, JSON.stringify(result, null, 1));
await browser.close(); server.kill();
