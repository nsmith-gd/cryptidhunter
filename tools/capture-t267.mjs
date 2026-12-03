// #267 creature presence captures. Run: node tools/capture-t267.mjs [outDir]
// (1) A recording of each state as the tunnel shapes it (creaturePresence.js: its pacing, level and
//     low-pass by metres of tunnel, its side), over the tunnel's room tone: state-*.ogg.
// (2) In the tunnel (tunnel.html?gym&cleared&audio=debug): torch off at the heron-mural junction, the
//     creature in its den, then creeping in the west branch, then lingering close: the debug overlay
//     (presence ranked, named, with where it comes from) and the caption. Plus the trace events.
// (3) The listening page's presence controls.
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { PRESENCE, shape, whereWords, pick } from '../src/l01/creaturePresence.js';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t267';
mkdirSync(out, { recursive: true });
const A = 'public/audio/l01';

// ---- (1) the four states, rendered offline with the game's own numbers ----
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
// Each plan: secs, and a function giving at time t: { m, pan (-1 left .. 1 right), seen, moving, fadeAge }.
const PLANS = {
  hidden: { secs: 34, label: 'Hidden in a side chamber, 120 m by tunnel, around the corner to your left', at: () => ({ m: 120, pan: -0.7, seen: false, moving: false }) },
  creep: { secs: 28, label: 'Creeping to a vantage ahead: from 56 m down the passage ahead, closing to 16 m', at: (t) => ({ m: Math.round(56 - t * 1.45), pan: 0.15, seen: true, moving: true }) },
  linger: { secs: 30, label: 'Lingering at the edge of the light, 6 m to your right: you walk (0-10 s), stop (10-20 s), walk on', at: (t) => ({ m: 6, pan: 0.75, seen: true, moving: t < 10 || t >= 20 }) },
  retreat: { secs: 14, label: 'Retreating down a branch: from 8 m, going away to the left, fading out', at: (t) => ({ m: Math.round(8 + t * 4), pan: -0.4 - Math.min(0.4, t * 0.05), seen: t < 3, moving: false }) },
};
const renders = [];
for (const [mode, plan] of Object.entries(PLANS)) {
  const M = PRESENCE.modes[mode], ev = [];
  let t = mode === 'retreat' ? 0.3 : 1.0;
  while (t < plan.secs - 3) {
    const p = plan.at(t);
    if (M.stillStops && !p.moving) { t += 0.5; continue; }
    if (M.fade && t > M.fade) break;
    const file = pick(M.mix, rnd()), s = shape(mode, p.m);
    const gain = M.fade ? s.gain * Math.max(0, 1 - t / M.fade) : s.gain;
    ev.push({ t: +t.toFixed(2), file, gain: +gain.toFixed(3), cut: s.cut, pan: p.pan, m: p.m, caption: `[${PRESENCE.sounds[file]}, ${whereWords(p.m, p.seen, p.pan * Math.PI / 2).words}]` });
    t += M.every[0] + rnd() * (M.every[1] - M.every[0]);
  }
  const ins = ['-stream_loop', '-1', '-i', `${A}/room-tone/dungeon.ogg`], flt = [`[0:a]atrim=0:${plan.secs},volume=0.35,pan=stereo|c0=c0|c1=c0[bed]`];
  ev.forEach((e, i) => {
    ins.push('-i', `${A}/presence/${e.file}.ogg`);
    const l = Math.cos((e.pan + 1) * Math.PI / 4), r = Math.sin((e.pan + 1) * Math.PI / 4);
    flt.push(`[${i + 1}:a]lowpass=f=${e.cut}:width_type=q:w=0.5,volume=${e.gain},pan=stereo|c0=${l.toFixed(3)}*c0|c1=${r.toFixed(3)}*c0,adelay=${Math.round(e.t * 1000)}|${Math.round(e.t * 1000)}[e${i}]`);
  });
  flt.push(`[bed]${ev.map((_, i) => `[e${i}]`).join('')}amix=inputs=${ev.length + 1}:normalize=0:duration=first,afade=t=out:st=${plan.secs - 1}:d=1[m]`);
  const f = `${out}/state-${mode}.ogg`;
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...ins, '-filter_complex', flt.join(';'), '-map', '[m]', '-t', String(plan.secs), '-c:a', 'libvorbis', '-q:a', '5', f]);
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', f, '-filter_complex', 'showwavespic=s=1200x160:split_channels=1:colors=#ffd88a|#9fb4c8', '-frames:v', '1', `${out}/state-${mode}-wave.png`]);
  renders.push({ mode, file: `state-${mode}.ogg`, label: plan.label, secs: plan.secs, events: ev });
  console.log(mode, ev.length, 'sounds');
}
writeFileSync(`${out}/state-renders.json`, JSON.stringify(renders, null, 1));

// ---- (2) + (3) in the browser ----
const PORT = 4767;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&rows=540&audio=debug`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  const shots = [
    // [name, creature cell, its state for presence, seconds to stand, you moving]
    ['den', null, null, 70, false],
    ['creep-west', [25, 10], 'creep', 0, false],
    ['linger-close', [34, 10], 'linger', 0, true],
  ];
  const trace = [];
  for (const [name, cell, mode, secs, moving] of shots) {
    const r = await page.evaluate(async ({ cell, mode, secs, moving }) => {
      const L = window.__l01, S = L.sound, P = L.player;
      S.unlock(); await Promise.all(['breath-slow', 'breath-deep', 'exhale-wet', 'murmur', 'hum', 'shuffle', 'shuffle-b'].map((f) => S.load('presence', f)));
      L.renderer.setAnimationLoop(null); L.input.locked = true;
      for (const el of document.querySelectorAll('.l01-screen, #l01-hud, #l01-warn, #l01-pack, #l01-gym, #l01-toast, #l01-prompt, #l01-photo-hint, #back-to-menu')) el.style.display = 'none';
      const w = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
      const pos = w(32, 10);
      if (L.flashlight.on) L.flashlight.toggle();
      const n0 = L.trace.length;
      for (let i = 0; i < Math.max(30, secs * 60); i++) { P.position.set(pos.x, L.map.heightAt(pos.x, pos.z), pos.z); P.velocity.set(0, 0, 0); P.yaw = 0; P.pitch = 0.05; L.sim.step(); }
      if (cell) { L.presence.heard.length = 0; L.presence.emit(mode, mode === 'linger' ? 'breath-slow' : 'breath-deep', { at: w(...cell), pos, yaw: 0 }); }
      for (let k = 0; k < 3; k++) L.sim.frame(0.3);
      await new Promise((r) => setTimeout(r, 400));
      return { trace: L.trace.slice(n0).filter((e) => e.type === 'creature-presence'), lines: L.presence.lines(), state: L.creature.state, caption: document.getElementById('captions')?.innerText };
    }, { cell, mode, secs, moving });
    await page.screenshot({ path: `${out}/ingame-${name}.png` });
    trace.push(...r.trace);
    console.log(name, r.state, JSON.stringify(r.caption), '\n' + r.lines);
  }
  writeFileSync(`${out}/trace-presence.json`, JSON.stringify(trace, null, 1));
  await page.close();
}
{
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/gyms/audio-l01.html`);
  await page.waitForFunction(() => window.__audio);
  await page.evaluate(() => document.getElementById('cue-presence').scrollIntoView());
  await page.selectOption('#pr-mode', 'linger');
  await page.click('#pr-play');
  await page.waitForTimeout(1500);
  const a = await page.evaluate(() => ({ heard: __audio.presence.heard.length, caption: document.getElementById('pr-caption').textContent, readout: document.getElementById('pr-readout').textContent }));
  await page.locator('#cue-presence').screenshot({ path: `${out}/gym-presence-controls.png` });
  await page.uncheck('#pr-moving');
  await page.waitForTimeout(6000);
  const b = await page.evaluate(() => ({ heard: __audio.presence.heard.length, readout: document.getElementById('pr-readout').textContent }));
  console.log('gym', JSON.stringify(a), JSON.stringify(b));
  await page.close();
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close();
server.kill();
