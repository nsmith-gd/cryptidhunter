// #254 captures: record what the game actually outputs (a tap on the master bus) and its loudness every
// 100 ms: (1) the title after an arrow key, 25 s; Settings -> Music 0 (it should go quiet) and back;
// (2) the story cards turning (3 s each), the briefing, "Click to start", and 8 s into the tunnel.
// Writes t254-title.webm, t254-cards-to-tunnel.webm (Opus) and t254-loudness.json for the graph.
// Run: npm run build && node tools/capture-t254.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = '.ballast/media/t254', PORT = 4764;
mkdirSync(out, { recursive: true });
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(300000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
// In the page: tap a SoundPlayer's master into an analyser (RMS every 100 ms) and a recorder.
const TAP = (getSound) => `(() => {
  const s = ${getSound}, c = s.ctx, a = c.createAnalyser(); a.fftSize = 2048;
  const dest = c.createMediaStreamDestination(); s.master.connect(a); s.master.connect(dest);
  const rec = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus' }), chunks = [];
  rec.ondataavailable = (e) => chunks.push(e.data); rec.start(250);
  const buf = new Float32Array(a.fftSize), t0 = performance.now();
  window.__loud = []; window.__marks = [];
  window.__mark = (n) => window.__marks.push([+((performance.now() - t0) / 1000).toFixed(2), n]);
  window.__tapTimer = setInterval(() => { a.getFloatTimeDomainData(buf); let q = 0; for (const v of buf) q += v * v; const rms = Math.sqrt(q / buf.length); window.__loud.push([+((performance.now() - t0) / 1000).toFixed(2), rms > 0 ? +(20 * Math.log10(rms)).toFixed(1) : -120]); }, 100);
  window.__stopTap = () => new Promise((res) => { clearInterval(window.__tapTimer); rec.onstop = async () => { const b = new Blob(chunks, { type: 'audio/webm' }); const ab = await b.arrayBuffer(); let bin = ''; const u = new Uint8Array(ab); for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode(...u.subarray(i, i + 0x8000)); res({ webm: btoa(bin), loud: window.__loud, marks: window.__marks }); }; rec.stop(); });
})()`;
const save = (name, r) => writeFileSync(`${out}/${name}.webm`, Buffer.from(r.webm, 'base64'));
const result = {};

// 1. The title.
await page.goto(`http://localhost:${PORT}/`);
await page.waitForFunction(() => window.__menu, null, { timeout: 120000 });
await page.waitForTimeout(1500);
const silentBefore = await page.evaluate(() => !window.__menu.sound.sound.ctx);
await page.keyboard.press('ArrowDown');   // the first key: the bed starts
await page.waitForFunction(() => window.__menu.sound.bed.playing && window.__menu.sound.sound.master, null, { timeout: 20000 });
await page.evaluate(TAP('window.__menu.sound.sound'));
await page.evaluate(() => __mark('arrow key: the bed fades in'));
await page.waitForTimeout(25000);
await page.evaluate(() => __mark('Settings: music to 0'));
await page.click('#open-settings');
await page.waitForFunction(() => window.__settingsView, null, { timeout: 10000 });
await page.evaluate(() => { const i = document.querySelector('#settings-view input[data-k="musicVolume"], #settings-view input[name="musicVolume"]') ?? [...document.querySelectorAll('#settings-view input[type=range]')].find((x) => /music/i.test(x.closest('div,label')?.textContent ?? '')); i.value = 0; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
await page.waitForTimeout(4000);
const musicZero = await page.evaluate(() => window.__settingsView.settings.values.musicVolume);
await page.evaluate(() => __mark('music back to 100%'));
await page.evaluate(() => { const i = document.querySelector("#settings-view input[data-k=musicVolume]"); i.value = 1; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
await page.waitForTimeout(3000);
await page.screenshot({ path: `${out}/t254-settings-music-volume.png` });
const title = await page.evaluate(() => window.__stopTap());
save('t254-title', title);
result.title = { loud: title.loud, marks: title.marks, stats: await page.evaluate(() => window.__menu.sound.bed.stats), silentBefore, musicZero };

// 2. The story cards (a fresh career's first trip: the play test shows them), the briefing, the start.
await page.goto(`http://localhost:${PORT}/tunnel.html?play`);
await page.waitForFunction(() => /Click, Space or E/.test(document.body.innerText), null, { timeout: 240000 });
await page.keyboard.press('Shift');   // a key that doesn't turn the card: lets sound start, as your first key would
await page.waitForFunction(() => window.__l01.titleBed.playing && window.__l01.sound.master, null, { timeout: 30000 });
await page.evaluate(TAP('window.__l01.sound'));
await page.evaluate(() => __mark('card 1 (bed fading in)'));
for (let i = 0; i < 4; i++) { await page.waitForTimeout(3000); await page.evaluate((i) => __mark(i < 3 ? `card ${i + 2}` : 'briefing'), i); await page.keyboard.press('Space'); }
await page.waitForFunction(() => window.__l01.warmup.ready, null, { timeout: 120000 });
await page.waitForTimeout(2500);
await page.evaluate(() => __mark('Click to start: 2 s crossfade'));
await page.mouse.click(480, 300);
await page.evaluate(() => { const L = window.__l01; L.input.locked = true; document.dispatchEvent(new Event('pointerlockchange')); });
await page.waitForTimeout(3000);
await page.evaluate(() => __mark('in the tunnel: walking'));
await page.keyboard.down('KeyW'); await page.waitForTimeout(5000); await page.keyboard.up('KeyW');
const cards = await page.evaluate(() => window.__stopTap());
save('t254-cards-to-tunnel', cards);
result.cards = { loud: cards.loud, marks: cards.marks, stats: await page.evaluate(() => window.__l01.titleBed.stats), voices: await page.evaluate(() => window.__l01.sound.voices.map((v) => `${v.cue}/${v.file}@${v.bus}`)), trace: await page.evaluate(() => (window.__l01.trace ?? []).filter((e) => e.type === 'sound-handover')) };
writeFileSync(`${out}/t254-loudness.json`, JSON.stringify(result));
const avg = (loud, a, b) => { const v = loud.filter(([t]) => t >= a && t < b).map((x) => x[1]); return v.length ? +(v.reduce((p, q) => p + q, 0) / v.length).toFixed(1) : null; };
const tm = (r, n) => r.marks.find((m) => m[1].startsWith(n))?.[0];
console.log(JSON.stringify({
  titleSilentBeforeKey: silentBefore, titleBedDb: avg(title.loud, 4, tm(title, 'Settings')), musicZeroDb: avg(title.loud, tm(title, 'Settings') + 1.5, tm(title, 'music back')), musicZero,
  titleStats: result.title.stats, cardsBedDb: avg(cards.loud, 3, tm(cards, 'Click')), crossfadeDb: avg(cards.loud, tm(cards, 'Click'), tm(cards, 'Click') + 2.5), tunnelDb: avg(cards.loud, tm(cards, 'in the tunnel'), 99), cardStats: result.cards.stats, handover: result.cards.trace,
}));
console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 3))}` : 'no page errors');
await browser.close(); server.kill();
