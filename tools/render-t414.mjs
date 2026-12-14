// #414 Render the recorded woods sounds offline (OfflineAudioContext, the game's own code and clips) to .ogg for the
// listening page: the day bed standing still (60 s away from water, 30 s by the creek), a bird lifting off (with its
// call), a squirrel bolting (with its chatter), a deer bounding, the dusk burst. Adapted from tools/render-t419.mjs.
// node tools/render-t414.mjs [outDir]
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2] ?? '.ballast/media/t414'; mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4914);
const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch();
const page = await browser.newPage();
if (process.env.DBG) { page.on('framenavigated', (f) => console.log('NAV', f.url())); page.on('console', (m) => console.log('CON', m.text())); page.on('pageerror', (e) => console.log('ERR', e.message)); }
await page.route('**/__blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>render</title>' }));
await page.goto(`http://localhost:${PORT}/__blank.html`);   // a blank same-origin page to import the modules from
const render = () => page.evaluate(async () => {
  const { buildDreadAudio } = await import('/src/hunt/dread.js');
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
  const { clipBank } = await import('/src/wildlife/woodsClips.js');
  const { woodsSoundInto, WOODS_CALLS } = await import('/src/wildlife/woodsLife.js');
  let seed = 414; const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const res = {};
  const bed = async (secs, water) => {
    const ctx = new OfflineAudioContext(2, SR * secs, SR), bank = clipBank(ctx, { root: '/' }); await bank.ready;
    const a = buildDreadAudio(ctx, ctx.destination, { daylight: true, random, bank });
    a.setTime(15.5 * 60); a.set(0); a.setWater(water, { at: 0 }); a.scheduleUntil(secs);
    const r = toWav(await ctx.startRendering()); r.info = { loaded: bank.loaded, birds: a.birds, gusts: a.gusts, rustles: a.rustles }; return r;
  };
  res['day-bed-60s'] = await bed(60, Infinity);
  res['day-bed-creek-30s'] = await bed(30, 3);
  WOODS_CALLS.flushCall = 1; WOODS_CALLS.boltChatter = 1;   // the renders carry the call (in game: half the time or so)
  const woods = async (kind, d, secs = 4) => {   // a critter at d m, ahead and a little to the right
    const ctx = new OfflineAudioContext(2, SR * secs, SR), bank = clipBank(ctx, { root: '/' }); await bank.ready;
    const played = woodsSoundInto(ctx, ctx.destination, kind, { x: d * 0.3, z: -d }, { position: { x: 0, z: 0 }, yaw: 0 }, { random, bank, t0: 0.05 });
    const r = toWav(await ctx.startRendering()); r.info = { played }; return r;
  };
  res['bird-flush-8m'] = await woods('flush', 8);
  res['squirrel-bolt-6m'] = await woods('bolt', 6, 5);
  res['deer-bound-20m'] = await woods('bound', 20);
  res['dusk-burst-4m'] = await woods('burst', 4, 3);
  return res;
});
let clips; for (let i = 0; i < 8 && !clips; i++) { try { clips = await render(); } catch (e) { if (i === 7) throw e; await page.waitForLoadState('load'); await page.waitForTimeout(4000); } }   // vite may reload once while it optimises deps
for (const [name, { b64, peak, info }] of Object.entries(clips)) {
  const wav = `${out}/${name}.wav`; writeFileSync(wav, Buffer.from(b64, 'base64'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libvorbis', '-q:a', '4', `${out}/${name}.ogg`]); unlinkSync(wav);
  console.log(name, 'peak', peak.toFixed(3), JSON.stringify(info ?? {}));
}
await browser.close(); await server.close();
