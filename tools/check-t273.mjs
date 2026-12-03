// #273 No abrupt sound in the first minutes. Walks the director's path with a level meter on the game's
// master output: title (wait 10 s) → New Career → premise cards → take control → Esc/resume three times →
// Quit to title → Continue. Checks: the story-card bed plays under the cards; the 2 s crossfade into the
// tunnel happens once; no ambient one-shot in the first 20 s; Esc ducks the tunnel (quieter, never silent)
// and resuming brings it back with no burst; Quit fades out before the title, whose bed fades back in;
// Continue fades in to the tunnel. Saves level traces (JSON + PNG) and a recording of the tunnel part.
// Run: npm run build && node tools/check-t273.mjs [tag] [distDir]   (tag 'before' measures another build)
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const tag = process.argv[2] ?? 'after', dist = resolve(process.argv[3] ?? 'dist');
const out = resolve('.ballast/media/t273'); mkdirSync(out, { recursive: true });
const PORT = tag === 'before' ? 4875 : 4876, BASE = `http://127.0.0.1:${PORT}`;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', dist], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
let fails = 0; const check = (name, ok, info) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info !== undefined ? ' ' + JSON.stringify(info) : ''}`); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  // The level meter: every 50 ms, the RMS and peak (dBFS) of whatever sound player is on this page.
  window.__meter = { samples: [], marks: [], t0: performance.now() };
  window.__mark = (label) => window.__meter.marks.push({ t: (performance.now() - window.__meter.t0) / 1000, label });
  const tap = () => {
    const s = window.__l01?.sound ?? window.__menu?.sound?.sound;
    if (!s?.master || s.__tapped) return;
    s.__tapped = true;
    const c = s.ctx;
    // An AudioWorklet meter: RMS and peak of every 20 ms of audio, stamped with audio time (the main thread is
    // too busy drawing to sample on time). Audio time is mapped to page time by the smallest delivery delay.
    const code = `registerProcessor('m273', class extends AudioWorkletProcessor { constructor() { super(); this.n = 0; this.s = 0; this.p = 0; }
      process(ins) { const x = ins[0]?.[0]; if (x) for (const v of x) { this.s += v * v; this.p = Math.max(this.p, Math.abs(v)); this.n++; }
        if (this.n >= sampleRate * 0.02) { this.port.postMessage({ at: currentTime, rms: Math.sqrt(this.s / this.n), peak: this.p }); this.n = 0; this.s = 0; this.p = 0; } return true; } });`;
    let off = Infinity;
    c.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'application/javascript' }))).then(() => {
      const node = new AudioWorkletNode(c, 'm273'); s.master.connect(node);
      const db = (v) => (v > 1e-7 ? 20 * Math.log10(v) : -140);
      node.port.onmessage = (e) => {
        const now = (performance.now() - window.__meter.t0) / 1000; off = Math.min(off, now - e.data.at);
        window.__meter.samples.push({ t: +(e.data.at + off).toFixed(3), rms: +db(e.data.rms).toFixed(1), peak: +db(e.data.peak).toFixed(1), state: c.state });
      };
    });
    // Record the tunnel's master (a clip for the director).
    if (window.__l01 && window.MediaRecorder) {
      const d = c.createMediaStreamDestination(); s.master.connect(d);
      const rec = new MediaRecorder(d.stream, { mimeType: 'audio/webm;codecs=opus' }), chunks = [];
      rec.ondataavailable = (e) => chunks.push(e.data); rec.start(500);
      window.__stopRec = () => new Promise((res) => { rec.onstop = async () => { const b = new Blob(chunks); const a = new Uint8Array(await b.arrayBuffer()); let s2 = ''; for (const x of a) s2 += String.fromCharCode(x); res(btoa(s2)); }; rec.stop(); });
    }
  };
  setInterval(tap, 100);
});
const race = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
const meter = () => race(page.evaluate(() => window.__meter), 5000);
const mark = (l) => page.evaluate((l) => window.__mark(l), l);
const wait = (ms) => page.waitForTimeout(ms);
const legs = {};
const save = (name, m) => { legs[name] = m; writeFileSync(`${out}/${tag}-${name}.json`, JSON.stringify(m)); };
// Biggest rise in level (dB) over any 100 ms (two meter windows), among windows above the noise floor.
// Biggest jump in level (dB): the mean power of each 100 ms against the 300 ms before it (20 ms meter steps),
// with the 'before' floored at -55 dB (a fade up from silence is not a startle). A 0.3 s fade reads about 8 dB.
const burst = (s, from = 0, to = 1e9) => {
  const r = s.filter((x) => x.state === 'running'), P = r.map((x) => 10 ** (x.rms / 10)); let w = 0, at = null;
  for (let i = 20; i < r.length; i++) {
    if (r[i].t < from || r[i].t > to) continue;
    const now = P.slice(i - 4, i + 1).reduce((a, b) => a + b, 0) / 5, prev = Math.max(P.slice(i - 20, i - 5).reduce((a, b) => a + b, 0) / 15, 10 ** -5.5);
    const d = 10 * Math.log10(now / prev); if (d > w) { w = d; at = r[i].t; }
  }
  return { rise: +w.toFixed(1), at };
};
const level = (s, from, to) => { const xs = s.filter((x) => x.t >= from && x.t <= to && x.state === 'running').map((x) => x.rms); return xs.length ? +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : null; };
const silent = (s, from, to) => s.filter((x) => x.t >= from && x.t <= to && x.state === 'running' && x.rms < -75).length;
const clickIn = async () => { for (let i = 0; i < 20 && !(await page.evaluate(() => window.__l01?.input.locked)); i++) { await page.mouse.click(480, 300); await wait(350); } };

try {
  // 1. Title, wait 10 s (a click on empty space wakes the sound if the browser needs one).
  await page.goto(`${BASE}/`); await page.evaluate(() => localStorage.clear()); await page.goto(`${BASE}/`);
  await page.mouse.click(30, 520); await mark('title'); await wait(10000);
  await mark('new career'); await page.locator('#new-career').click();
  let title = await meter();
  for (let i = 0; i < 40; i++) { try { const x = await meter(); if (!x.marks.some((k) => k.label === 'new career')) break; title = x; } catch { break; } await wait(40); }   // the last reading before the page changes
  save('title', title);
  check('title: the bed is playing after 10 s', (level(title.samples, 6, 10.5) ?? -140) > -65, { level: level(title.samples, 6, 10.5) });
  const lastTitle = title.samples.at(-1);   // the bed's level as the page changes
  check('title → New Career: the bed fades out before the page changes (no cut)', !lastTitle || lastTitle.rms < (level(title.samples, 6, 10) ?? 0) - 6, { last: lastTitle?.rms, before: level(title.samples, 6, 10) });
  // 2. The tunnel: premise cards.
  await page.waitForURL(/tunnel\.html/);
  await page.waitForFunction(() => window.__l01?.sim && (window.__l01.warmup?.ready ?? true), null, { timeout: 240000 });
  await mark('cards'); await page.mouse.click(480, 300); await wait(4500);
  let m = await meter();
  check('premise cards: the story-card bed plays under them', (level(m.samples, m.marks.at(-1).t + 3, 99) ?? -140) > -65, { level: level(m.samples, m.marks.at(-1).t + 3, 99), bed: await page.evaluate(() => __l01.titleBed.playing) });
  check('premise cards: no burst as the bed comes in or a card turns', burst(m.samples, m.marks.at(-1).t, 99).rise < 10, burst(m.samples, m.marks.at(-1).t, 99));
  // 3. Through the cards and the briefing, take control.
  await clickIn(); await mark('control');
  const t0 = (await meter()).marks.at(-1).t;
  await page.evaluate(() => { const g = __l01; window.__oneShots = () => ({ drips: g.ambience.drips, presence: g.trace.filter((e) => e.type === 'creature-presence').length, gusts: g.gust?.state.gusts ?? 0, hiss: g.areaSounds?.state?.['area:steam-hiss']?.at ?? 0 }); });
  // Stand for 18 s (your own steps are measured by #265, not here), then walk on a little.
  await wait(18000);
  const early = await page.evaluate(() => __oneShots());
  m = await meter();
  await page.keyboard.down('KeyW'); await wait(2500); await page.keyboard.up('KeyW'); await wait(1500);
  check('the 2 s crossfade into the tunnel fired once', (await page.evaluate(() => __l01.trace.filter((e) => e.type === 'sound-handover').length)) === 1);
  check('no ambient one-shots (drips, breathing, gusts) in the first ~18 s of control', early.drips === 0 && early.presence === 0 && early.gusts === 0, early);
  check('taking control: no burst', burst(m.samples, t0, t0 + 18).rise < 10, burst(m.samples, t0, t0 + 18));
  check('taking control: no dead silence', silent(m.samples, t0 + 0.5, t0 + 18) === 0, { silent: silent(m.samples, t0 + 0.5, t0 + 18) });
  // 4. Esc and resume, three times.
  const pauses = [];
  for (let i = 0; i < 3; i++) {
    const before = (await meter()).samples.at(-1).t;
    await page.keyboard.press('Escape'); await page.evaluate(() => document.exitPointerLock()); await mark(`pause ${i + 1}`);
    await wait(2500); const mid = (await meter()).samples.at(-1).t;
    await clickIn(); await mark(`resume ${i + 1}`); await wait(3000);
    const s = (await meter()).samples;
    pauses.push({ playing: level(s, before - 2, before), paused: level(s, mid - 1.5, mid), back: level(s, mid + 1.5, mid + 3.5), burst: burst(s, before, mid + 3.5).rise, silent: silent(s, before, mid + 3.5) });
  }
  check('Esc ducks the tunnel (quieter) and never to silence', pauses.every((p) => p.paused < p.playing - 3 && p.silent === 0), pauses);
  check('resume brings it back with no burst', pauses.every((p) => p.burst < 10 && p.back > p.paused + 3), pauses.map((p) => p.burst));
  check('the crossfade did not restart on any resume', (await page.evaluate(() => __l01.trace.filter((e) => e.type === 'sound-handover').length)) === 1);
  // 5. Quit to title.
  await page.keyboard.press('Escape'); await page.evaluate(() => document.exitPointerLock()); await wait(1200);
  const clip = await race(page.evaluate(() => window.__stopRec?.()), 15000).catch(() => null);
  console.log('recording', clip ? `${Math.round(clip.length * 0.75 / 1024)} KB` : 'none');
  if (clip) { writeFileSync(`${out}/${tag}-tunnel-path.webm`, Buffer.from(clip, 'base64')); }
  await mark('quit'); const preQuit = await meter(); await page.locator('#back-to-menu').click();
  let tun = preQuit;
  for (let i = 0; i < 40; i++) { try { const x = await meter(); if (!x.marks.some((k) => k.label === 'quit')) break; tun = x; } catch { break; } await wait(40); }   // the last reading before the page changes
  await page.waitForURL((u) => !/tunnel\.html/.test(u.href)); save('tunnel', tun);
  console.log('on the title again');
  const qt = tun.marks.find((x) => x.label === 'quit').t, lastT = tun.samples.at(-1);
  check('Quit to title: the tunnel fades out before the page changes (no cut)', lastT.rms < (level(tun.samples, qt - 1, qt) ?? 0) - 10, { at: lastT.rms, before: level(tun.samples, qt - 1, qt) });
  // 6. The title bed back in, then Continue.
  await wait(6000);
  const back = await meter(); save('title-back', back);
  // (13 dB: the title bed's own far drips can stand that far over a quiet moment; #264 sets the title mix)
  check('back on the title: its bed fades back in', (level(back.samples, 3.5, 6.5) ?? -140) > -65 && burst(back.samples).rise < 13, { level: level(back.samples, 3.5, 6.5), burst: burst(back.samples) });
  await page.locator('#continue-career').click();
  await page.waitForURL(/tunnel\.html/);
  await page.waitForFunction(() => window.__l01?.sim && (window.__l01.warmup?.ready ?? true), null, { timeout: 240000 });
  await wait(1500); await clickIn(); await mark('continue control'); await wait(5000);
  const cont = await meter(); save('continue', cont);
  const tc = cont.marks.at(-1).t;
  check('Continue: fades in to the tunnel, no burst, no silence', burst(cont.samples, tc - 1, tc + 5).rise < 10 && silent(cont.samples, tc + 0.3, tc + 5) === 0, { burst: burst(cont.samples, tc - 1, tc + 5), silent: silent(cont.samples, tc + 0.3, tc + 5), resumed: await page.evaluate(() => __l01.trace.find((e) => e.type === 'attempt-start')?.resumed) });
  check('no page errors', errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close(); server.kill();
  writeFileSync(`${out}/${tag}-levels.json`, JSON.stringify(legs));
  try { execFileSync('python3', [resolve('tools/plot-t273.py'), `${out}/${tag}-levels.json`, `${out}/${tag}-levels.png`, tag], { stdio: 'inherit' }); } catch (e) { console.log('plot failed', e.message); }
  process.exit(fails ? 1 : 0);
}
