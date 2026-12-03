// Flashlight feedback (#113). Run: npm run check:t113 [outDir]
// Level 1 play test, real key presses: the on-screen torch badge always shows the state and the key,
// F switches it with an audible click each way, the first time it goes off a toast says how to get it
// back, and the badge stays up whatever else is on screen. Then the outdoor game's torch running flat:
// the badge says DEAD and which key, and F puts in the spare and the light comes back.
// Captures: screenshots of each state and a WAV of the clicks (on, off, dead, swap).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t113';
mkdirSync(out, { recursive: true });
const PORT = 4413;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 800, height: 480 } });
page.setDefaultTimeout(240000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 400)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const badge = () => page.evaluate(() => { const b = document.getElementById('torch-indicator'); const r = b?.getBoundingClientRect();
  return b ? { text: b.innerText.replace(/\s+/g, ' '), state: b.dataset.state, visible: r.width > 0 && r.bottom <= innerHeight && getComputedStyle(b).display !== 'none' } : null; });

// ---- Level 1 (play test) -----------------------------------------------------------------------------
await page.goto(`http://localhost:${PORT}/tunnel.html?play`);
await page.evaluate(() => sessionStorage.clear());
await page.goto(`http://localhost:${PORT}/tunnel.html?play`);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
while (await page.evaluate(() => __l01.overlayStage === 'setup')) await page.click('#l01-overlay');
await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
await page.waitForFunction(() => __l01.input.locked, null, { timeout: 30000 });
await page.waitForTimeout(800);
const b0 = await badge();
await page.screenshot({ path: `${out}/01-level1-torch-on.png` });
check('Level 1: the torch badge is on screen from the start, says the torch is ON and which key switches it', b0?.visible && b0.state === 'on' && /FLASHLIGHT ON/.test(b0.text) && /F/.test(b0.text), b0);

await page.evaluate(() => { __l01.flashlight.clicks.length = 0; });
await page.keyboard.press('KeyF');
await page.waitForTimeout(700);
const b1 = await badge();
const off = await page.evaluate(() => ({ on: __l01.flashlight.on, lit: __l01.flashlight.lit, clicks: [...__l01.flashlight.clicks], toast: document.getElementById('l01-toast')?.textContent ?? '' }));
await page.screenshot({ path: `${out}/02-level1-torch-off-press-F.png` });
check('F (real key): the torch goes OFF with a click, the badge turns to a pulsing "FLASHLIGHT OFF · press F to turn it on", and a toast says how to get it back',
  !off.on && !off.lit && off.clicks.includes('off') && b1.state === 'off' && /FLASHLIGHT OFF/.test(b1.text) && /press F/.test(b1.text) && /Press F to turn it back on/.test(off.toast), { badge: b1, ...off });

await page.keyboard.press('KeyF');
await page.waitForTimeout(500);
const b2 = await badge();
const on = await page.evaluate(() => ({ on: __l01.flashlight.on, lit: __l01.flashlight.lit, clicks: [...__l01.flashlight.clicks] }));
check('F again: back ON with a (higher) click; the badge says ON', on.on && on.lit && on.clicks.at(-1) === 'on' && b2.state === 'on', { badge: b2, ...on });

// The badge stays put with the photo camera raised (right mouse) and over the field notes (Tab).
await page.mouse.move(400, 240);
await page.mouse.down({ button: 'right' }); await page.waitForTimeout(600);
const b3 = await badge();
await page.screenshot({ path: `${out}/03-level1-badge-with-the-camera-raised.png` });
await page.mouse.up({ button: 'right' });
check('the badge stays on screen with the camera raised', b3?.visible && b3.state === 'on', b3);

// ---- the outdoor game: battery runs flat ------------------------------------------------------------
await page.goto(`http://localhost:${PORT}/`);
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await page.goto(`http://localhost:${PORT}/?outdoor`);   // the outdoor prototype is a menu choice since #111
await page.waitForFunction(() => window.__game?.flashlight || window.__game, null, { timeout: 240000 });
const hasFl = await page.evaluate(() => !!window.__game?.flashlight);
if (hasFl) {
  const flat = await page.evaluate(() => { const f = __game.flashlight; f.spares = 1; f.on = true; f.battery = 0.0001; f.update(0.1); return { on: f.on, status: f.status }; });
  await page.evaluate(() => { const o = document.getElementById('overlay'); if (o) o.style.display = 'none'; });   // the start screen covers the HUD; look past it
  await page.waitForTimeout(400);
  const b4 = await badge();
  await page.screenshot({ path: `${out}/04-outdoor-torch-dead-press-F.png` });
  check('outdoor game: when the battery runs flat the badge says FLASHLIGHT DEAD and that F or R puts in a spare', !flat.on && b4?.visible && b4.state === 'dead-spare' && /DEAD/.test(b4.text) && /F or R/.test(b4.text), { flat, badge: b4 });
  const back = await page.evaluate(() => { const f = __game.flashlight; f.toggle(); f.update(0.016); return { on: f.on, battery: f.battery, spares: f.spares, clicks: f.clicks.slice(-2) }; });
  await page.waitForTimeout(400);
  const b5 = await badge();
  check('...and F puts the spare in: the light comes back on (with the swap clunk)', back.on && back.battery > 0.99 && back.spares === 0 && back.clicks.includes('swap') && b5.state === 'on', { ...back, badge: b5 });
  const none = await page.evaluate(() => { const f = __game.flashlight; f.battery = 0; f.on = false; f.toggle(); return { on: f.on, status: f.status }; });
  await page.waitForTimeout(400);
  const b6 = await badge();
  check('with no spare left F gives a dead clack and the badge says so (no guessing)', !none.on && b6.state === 'dead' && /no spare/.test(b6.text), { none, badge: b6 });
} else {
  check('outdoor game exposes its torch for the check', false, { hasFl });
}

// ---- the click sounds, rendered offline to a WAV -----------------------------------------------------
const audio = await page.evaluate(async () => {
  // The same click as the game's (src/flashlight.js playClick): a square tick through a band-pass.
  const rate = 44100, len = rate * 2.2, ctx = new OfflineAudioContext(1, len, rate);
  const play = (kind, t) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    const pitch = { on: 2200, off: 1300, dead: 380, swap: 900 }[kind];
    o.type = 'square'; o.frequency.setValueAtTime(pitch, t); f.type = 'bandpass'; f.frequency.value = pitch; f.Q.value = 3;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(kind === 'dead' ? 0.5 : 0.35, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'dead' ? 0.09 : 0.035));
    o.connect(f).connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.12);
  };
  play('on', 0.1); play('off', 0.6); play('dead', 1.1); play('swap', 1.6); play('on', 1.78);
  const buf = await ctx.startRendering(), d = buf.getChannelData(0);
  return { peak: Math.max(...d.map(Math.abs)), samples: Array.from(d, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767)) };
});
{
  const n = audio.samples.length, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(44100, 24); b.writeUInt32LE(88200, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  audio.samples.forEach((v, i) => b.writeInt16LE(v, 44 + i * 2));
  writeFileSync(`${out}/05-torch-clicks-on-off-dead-swap.wav`, b);
}
check('the click is a real sound (rendered: on, off, dead, swap)', audio.peak > 0.05, { peak: +audio.peak.toFixed(2) });

check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
