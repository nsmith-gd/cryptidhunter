// #419 Render the new woods sounds offline (in the browser's OfflineAudioContext) to .ogg for review:
// the daylight bed (60 s standing still), a bird lifting off, a squirrel bolting, a deer bounding, the Gouger running off.
// node tools/render-t419.mjs [outDir]
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2] ?? '.ballast/media/t419'; mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4919);
const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch();
const page = await browser.newPage();
if (process.env.DBG) { page.on('framenavigated', (f) => console.log('NAV', f.url())); page.on('console', (m) => console.log('CON', m.text())); page.on('pageerror', (e) => console.log('ERR', e.message)); }
await page.route('**/__blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>render</title>' }));
await page.goto(`http://localhost:${PORT}/__blank.html`);   // a blank same-origin page to import the modules from
const render = () => page.evaluate(async () => {
  const { buildDreadAudio } = await import('/src/hunt/dread.js');
  const { makeWoodsSound } = await import('/src/wildlife/woodsLife.js');
  const { litterThud } = await import('/src/wildlife/rustle.js');
  const SR = 44100;
  const toWav = (buf) => {   // 16-bit stereo PCM
    const n = buf.length, ch = [buf.getChannelData(0), buf.getChannelData(buf.numberOfChannels > 1 ? 1 : 0)], b = new DataView(new ArrayBuffer(44 + n * 4));
    const w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); b.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 2, true);
    b.setUint32(24, SR, true); b.setUint32(28, SR * 4, true); b.setUint16(32, 4, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 4, true);
    let peak = 0; for (const c of ch) for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(c[i]));
    for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) b.setInt16(44 + i * 4 + k * 2, Math.max(-1, Math.min(1, ch[k][i])) * 32767, true);
    const u8 = new Uint8Array(b.buffer); let bin = ''; for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
    return { b64: btoa(bin), peak };   // base64: a 10 MB array of numbers is too big to hand back
  };
  const res = {};
  { // the day bed: 60 s at 3:30 PM, calm
    const ctx = new OfflineAudioContext(2, SR * 60, SR), a = buildDreadAudio(ctx, ctx.destination, { daylight: true });
    a.setTime(15.5 * 60); a.set(0); a.scheduleUntil(60);
    res['day-bed-60s'] = toWav(await ctx.startRendering());
  }
  const woods = async (kind, d) => {   // a critter at d m, ahead and a little to the right
    const ctx = new OfflineAudioContext(2, SR * 3, SR);
    const old = globalThis.AudioContext; globalThis.AudioContext = function () { return ctx; };
    const snd = makeWoodsSound();
    snd(kind, { x: d * 0.3, z: -d }, { position: { x: 0, z: 0 }, yaw: 0 }); globalThis.AudioContext = old;
    return toWav(await ctx.startRendering());
  };
  res['bird-flush-8m'] = await woods('flush', 8);
  res['squirrel-bolt-6m'] = await woods('bolt', 6);
  res['deer-bound-20m'] = await woods('bound', 20);
  { // the Gouger running off: its strides as GougerSounds plays them (one sound every 1.0-1.3 s), going from 15 m to 45 m
    const ctx = new OfflineAudioContext(2, SR * 8, SR), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.connect(ctx.destination);
    for (let t = 0.1, d = 15; t < 7; t += 1.0 + Math.random() * 0.3, d += 5) {
      const g = ctx.createGain(); g.gain.value = Math.max(0.08, 1 - d / 50) * 0.7; g.connect(ctx.destination);
      for (let i = 0, s = t; i < 2; i++) { litterThud(ctx, g, s, { vol: 0.85 + Math.random() * 0.15, weight: 1 }); litterThud(ctx, g, s + 0.13 + Math.random() * 0.07, { vol: 0.4 + Math.random() * 0.15, weight: 0.4 }); s += 0.42 + Math.random() * 0.12; }
    }
    res['gouger-run-off'] = toWav(await ctx.startRendering());
  }
  return res;
});
let clips; for (let i = 0; i < 8 && !clips; i++) { try { clips = await render(); } catch (e) { if (i === 7) throw e; await page.waitForLoadState('load'); await page.waitForTimeout(4000); } }   // vite may reload once while it optimises deps
for (const [name, { b64, peak }] of Object.entries(clips)) {
  const wav = `${out}/${name}.wav`; writeFileSync(wav, Buffer.from(b64, 'base64'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libvorbis', '-q:a', '4', `${out}/${name}.ogg`]); unlinkSync(wav);
  console.log(name, 'peak', peak.toFixed(3));
}
await browser.close(); await server.close();
