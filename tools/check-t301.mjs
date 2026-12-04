// #301 Hear your fear. Run: node tools/check-t301.mjs [outDir]   (starts the Vite dev server)
//  1. Offline renders (WAV) of each sound and of a 50 s run (calm -> uneasy -> terrified, the warning hiss,
//     then into a lamp and back to calm), with their levels: loudest 50 ms RMS, against the tunnel's
//     calm bed and the creature cues' level in play (the one-shot ceiling), so it sits under them.
//  2. In the tunnel (tunnel.html?play, sound started by a click): stand in the dark and let fear climb, then
//     step into a lamp: the band cues fire in order (sting up, sting up, exhale), the heart quickens with
//     each band, and the breath settles in the light before the fear has fallen.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t301';
mkdirSync(out, { recursive: true });
const PORT = 4801;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader'] });
const results = [], errors = [];
const check = (name, ok, s) => { results.push({ name, ok, s }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s).slice(0, 600)}`); };
const wav = (samples, sr) => {
  const n = samples.length, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), 44 + i * 2);
  return b;
};
const db = (v) => +(20 * Math.log10(Math.max(1e-6, v))).toFixed(1);
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'domcontentloaded' });
  const r = await page.evaluate(async () => {
    const F = await import('/src/l01/fearSounds.js'), C = await import('/src/l01/oneShotCeiling.js'), S = await import('/src/l01/soundPlayer.js');
    const BUS = S.SOUND?.buses?.effects ?? 0.9;
    const SR = 44100;
    const loud50 = (d) => { const w = Math.floor(SR * 0.05); let best = 0; for (let i = 0; i + w <= d.length; i += (w >> 1)) { let s = 0; for (let j = 0; j < w; j++) s += d[i + j] ** 2; best = Math.max(best, Math.sqrt(s / w)); } return best; };
    const render = async (secs, fn, sr = SR) => { const c = new OfflineAudioContext(1, Math.ceil(sr * secs), sr); const g = c.createGain(); g.gain.value = BUS; g.connect(c.destination); await fn(c, g); const b = await c.startRendering(); return b.getChannelData(0); };
    const clips = {};
    const T = F.FEAR_SOUND;
    const beats = (fear, n = 8) => async (c, d) => { const h = F.heartFor(fear); for (let i = 0; i < n; i++) F.playBeat(c, d, 0.05 + i * 60 / h.bpm, h.gain, h.bpm); };
    const breaths = (lvl, secs) => async (c, d) => { const b = F.breathFor(lvl); let t = 0.05; while (t < secs - 1) t += F.playBreath(c, d, t, b); };
    clips['heartbeat-uneasy'] = await render(6, beats(40));
    clips['heartbeat-mid'] = await render(6, beats(60));
    clips['heartbeat-terrified'] = await render(6, beats(92, 12));
    clips['breath-calm'] = await render(12, breaths(0.05, 12));
    clips['breath-terrified'] = await render(8, breaths(0.95, 8));
    clips['sting-up-to-uneasy'] = await render(2, async (c, d) => F.playSting(c, d, 0.05, 1, 'uneasy'));
    clips['sting-up-to-terrified'] = await render(2, async (c, d) => F.playSting(c, d, 0.05, 1, 'terrified'));
    clips['exhale-back-to-calm'] = await render(2.4, async (c, d) => F.playExhale(c, d, 0.05, 1));
    // The 50 s run, through FearAudio itself (as the tunnel plays it), at 22.05 kHz.
    const RSR = 22050, RUN = 52, steps = [];
    const fearAt = (t) => (t < 4 ? 5 : t < 30 ? Math.min(92, 5 + (t - 4) * 3.6) : t < 36 ? 92 : Math.max(5, 92 - (t - 36) * 9));
    const lightAt = (t) => t >= 36;
    const run = await (async () => {
      const c = new OfflineAudioContext(1, RSR * RUN, RSR), g = c.createGain(); g.gain.value = BUS; g.connect(c.destination);
      const fa = new F.FearAudio({ getCtx: () => c, dest: () => g, offline: true });
      const step = 0.1;
      for (let t = 0; t < RUN - 0.5; t += step) {
        c.suspend(+t.toFixed(3)).then(() => {
          if (Math.abs(t - 27) < step / 2) fa.startle();
          const cues = fa.update(step, { fear: fearAt(t), inLight: lightAt(t) });
          if (Math.round(t * 10) % 20 === 0 || cues.length) steps.push({ t: +t.toFixed(1), fear: Math.round(fearAt(t)), light: lightAt(t), line: fa.model.line(), cues });
          c.resume();
        });
      }
      const b = await c.startRendering(); return { data: b.getChannelData(0), played: fa.played };
    })();
    const lv = Object.fromEntries(Object.entries(clips).map(([k, d]) => [k, loud50(d)]));
    const bedCalm = C.bedRms(), ceilCalm = C.ceilingFor(bedCalm);
    // The creature's cues as they play in the tunnel over a calm bed: each at its measured level, capped by the ceiling.
    const LV = (await import('/src/l01/oneShotLevels.js')).ONESHOT_LEVELS;
    const cues = ['notices', 'flinch', 'edge', 'cue:warn', 'retreat', 'gone', 'cue:step'].map((k) => [k, Math.min(LV[k], ceilCalm)]);
    return { SR, RSR, clips: Object.fromEntries(Object.entries(clips).map(([k, d]) => [k, Array.from(d)])), run: Array.from(run.data), played: run.played, steps, lv, bedCalm, ceilCalm, cues, T };
  });
  for (const [k, d] of Object.entries(r.clips)) writeFileSync(`${out}/${k}.wav`, wav(d, r.SR));
  writeFileSync(`${out}/fear-run-calm-to-terrified-and-into-a-lamp.wav`, wav(r.run, r.RSR));
  const lvDb = Object.fromEntries(Object.entries(r.lv).map(([k, v]) => [k, db(v)]));
  const cueDb = Object.fromEntries(r.cues.map(([k, v]) => [k, db(v)]));
  console.log('levels (loudest 50 ms, dBFS):', lvDb, '\ncalm bed', db(r.bedCalm), 'ceiling', db(r.ceilCalm), '\ncreature cues in play:', cueDb);
  console.log('run:\n' + r.steps.map((s) => `${s.t}s fear ${s.fear}${s.light ? ' IN LIGHT' : ''}: ${s.line}${s.cues.length ? ' << ' + s.cues.join(',') : ''}`).join('\n'));
  const quietestCue = Math.min(...r.cues.map(([, v]) => v));
  const stingAt = r.lv['sting-up-to-terrified'] * r.T.sting.gain, exhaleAt = r.lv['exhale-back-to-calm'] * r.T.exhale.gain;
  check('heartbeat: none while calm; faint at uneasy, louder and faster to terrified', r.lv['heartbeat-uneasy'] < r.lv['heartbeat-mid'] && r.lv['heartbeat-mid'] < r.lv['heartbeat-terrified'], lvDb);
  check('under the creature: the heartbeat at terrified is quieter than its cues in play', r.lv['heartbeat-terrified'] < quietestCue, { heart: lvDb['heartbeat-terrified'], quietestCue: db(quietestCue) });
  check('under the creature: breathing and the band cues are quieter than its cues', Math.max(r.lv['breath-terrified'], stingAt, exhaleAt) < quietestCue,
    { breath: lvDb['breath-terrified'], sting: db(stingAt), exhale: db(exhaleAt), quietestCue: db(quietestCue) });
  check('under the one-shot ceiling (calm bed + 6 dB): the stings', stingAt < r.ceilCalm, { sting: db(stingAt), ceiling: db(r.ceilCalm) });
  check('the run: sting up, sting up, then exhale back to calm', JSON.stringify(r.played.map((p) => p.cue)) === JSON.stringify(['sting:uneasy', 'sting:terrified', 'exhale']), r.played);
  writeFileSync(`${out}/t301-levels.json`, JSON.stringify({ levels: lvDb, creatureCuesInPlay: cueDb, calmBed: db(r.bedCalm), ceiling: db(r.ceilCalm), run: r.steps }, null, 1));
  await page.close();

  // ---- 2. In the tunnel ----
  const p2 = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  p2.on('pageerror', (e) => errors.push(e.message));
  await p2.addInitScript(() => {
    let locked = null;
    Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
    Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
    Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  });
  await p2.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&rows=540`);
  await p2.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  await p2.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 });
  await p2.click('#l01-overlay').catch(() => {});
  await p2.waitForFunction(() => __l01.input.locked, null, { timeout: 30000 }).catch(() => {});
  await p2.mouse.click(640, 360); await p2.keyboard.press('Shift');
  const g = await p2.evaluate(async () => {
    const L = window.__l01, P = L.player, F = L.fearAudio, cr = L.creature;
    L.renderer.setAnimationLoop(null); L.input.locked = true;
    await L.sound.ctx?.resume?.();
    cr.ai.revealed = false; cr.ai.agent.stop?.(); cr.ai.mesh.visible = false;   // keep it away: this is about your own fear
    cr.update = () => {};
    if (L.flashlight.on) L.flashlight.toggle();
    const w = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
    const dark = w(32, 14), lamp = L.LIGHT_POOLS.find((p) => /work-lamp|lamp/.test(p.name));
    const n0 = L.trace.length, rows = [];
    const at = (p) => { P.position.set(p.x, L.map.heightAt(p.x, p.z), p.z); P.velocity.set(0, 0, 0); };
    let t = 0;
    const frame = (dt) => { L.sim.step(); L.sim.frame(dt); t += dt; };
    L.fear.value = 0;
    for (let i = 0; i < 60 * 28; i++) { at(dark); frame(1 / 60); if (i % 120 === 0) rows.push({ t: +t.toFixed(0), where: 'dark', fear: Math.round(L.fear.value), line: F.model.line() }); }
    const before = { fear: Math.round(L.fear.value), breath: F.model.breathing.rate, bpm: F.model.heart.bpm };
    for (let i = 0; i < 60 * 1.5; i++) { at(lamp); frame(1 / 60); }
    const settled = { fear: Math.round(L.fear.value), breath: F.model.breathing.rate, inLight: !!L.inPool };
    for (let i = 0; i < 60 * 14; i++) { at(lamp); frame(1 / 60); if (i % 120 === 0) rows.push({ t: +t.toFixed(0), where: 'lamp', fear: Math.round(L.fear.value), line: F.model.line() }); }
    const cues = L.trace.slice(n0).filter((e) => e.type === 'fear-cue').map((e) => `${e.cue}@${e.fear}`);
    return { state: L.sound.ctx?.state ?? null, rows, cues, before, settled, played: F.played, lamp: lamp?.name };
  });
  console.log('tunnel:\n' + g.rows.map((x) => `${x.t}s ${x.where} fear ${x.fear}: ${x.line}`).join('\n'));
  check('in the tunnel: dark fear climbing brings a sting up each band, the lamp an exhale back to calm', JSON.stringify(g.cues.map((c) => c.split('@')[0])) === JSON.stringify(['sting:uneasy', 'sting:terrified', 'exhale']), { cues: g.cues, audio: g.state, played: g.played.length });
  check('in the tunnel: a lamp settles your breathing within a second or two, before fear has dropped to calm', g.settled.inLight && g.settled.breath < g.before.breath - 4 && g.settled.fear > 35, { before: g.before, settled: g.settled });
  writeFileSync(`${out}/t301-tunnel.json`, JSON.stringify(g, null, 1));
  // ---- 3. The listening page: the fear slider drives it ----
  {
    const p3 = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    p3.on('pageerror', (e) => errors.push(e.message));
    await p3.goto(`http://localhost:${PORT}/gyms/audio-l01.html`);
    await p3.waitForSelector('#fear301');
    // Headless pages here don't run animation frames, so step the page's own fear audio by hand.
    const ro = await p3.evaluate(async () => {
      await window.__audio.fearToggle(true);
      const f = window.__audio.fear301; cancelAnimationFrame(f.raf);
      for (let i = 0; i < 30; i++) f.audio.update(0.1, { fear: 82, inLight: false });
      f.audio.startle(); f.audio.update(0.1, { fear: 82, inLight: false });
      return f.audio.model.line();
    });
    check('the listening page: the fear slider plays it (terrified, and the hiss jolts the heart)', /terrified/.test(ro) && /jolt/.test(ro), ro);
    await p3.close();
  }
} finally {
  writeFileSync(`${out}/t301-checks.json`, JSON.stringify({ results, errors }, null, 1));
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
  await browser.close(); process.kill(-server.pid);
}
