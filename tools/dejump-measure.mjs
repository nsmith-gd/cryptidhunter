// #266 Measure the creature and scare one-shots offline, before (main's code, kept verbatim in
// tools/dejump/) and after (this branch), through the bus each plays into, at close range.
//   - <out>/before/<name>.wav and <out>/after/<name>.wav  (mono, 44.1 kHz, 16-bit)
//   - <out>/t266-levels.json and a markdown table on stdout (peak, loudest 50 ms RMS, rise time, vs the beds)
//   - src/l01/oneShotLevels.js  (each one-shot's loudest 50 ms RMS at gain 1: the ceiling's input)
// Run: node tools/dejump-measure.mjs [outDir]   (starts the Vite dev server on this checkout)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t266';
for (const d of ['before', 'after']) mkdirSync(`${out}/${d}`, { recursive: true });
const PORT = 4866;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch();
const page = await browser.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'domcontentloaded' });

// [name, where it plays, registry key (null: not a one-shot the ceiling governs)]
const SOUNDS = [
  ['growl', 'scare: a side passage ahead', 'growl'], ['clatter', 'scare: pebbles from the roof', 'clatter'],
  ['scuttle', 'scare: it runs past / in the dark', 'scuttle'], ['flicker', 'scare: a work lamp dies', 'flicker'],
  ['buzz', 'gym: the lamp buzz cue', 'cue:buzz'], ['hiss', 'the lunge', 'cue:hiss'], ['warn', 'bluff warning (before: the hiss)', 'cue:warn'],
  ['roar', 'bluff charge', 'cue:roar'], ['step', 'its padding while it stalks you', 'cue:step'], ['debris', 'junk you walk into', 'cue:debris'],
  ['thud', 'the swipe connects', 'thud'], ['chitter', 'nothing (unused synth)', null],
  ['flinch', 'your torch lands on it', 'flinch'], ['edge', 'it creeps at the edge of your light', 'edge'],
  ['retreat', 'it is startled and bolts', 'retreat'], ['notices', 'it notices you', 'notices'], ['reveal', 'the pump-room reveal', 'reveal'],
  ['gone', 'where it was last seen', 'gone'], ['rats', 'rats scatter', 'rats'], ['bats', 'bats burst from the roost', 'bats'],
  ['collapse', 'the entrance caves in', null],
];

const res = await page.evaluate(async (SOUNDS) => {
  const [Bc, Bs, Bf, Ac, As, Af, V, C] = await Promise.all(['/tools/dejump/before-creatureCues.js', '/tools/dejump/before-scares.js', '/tools/dejump/before-fauna.js',
    '/src/l01/creatureCues.js', '/src/l01/scareSounds.js', '/src/l01/fauna.js', '/src/l01/creatureVoice.js', '/src/l01/oneShotCeiling.js'].map((u) => import(u)));
  C.ceiling.enabled = false;   // measure each sound as it is, untrimmed
  const SR = 44100, SECS = 4;
  const seed = () => { let s = 1234; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; };
  const clips = {};
  const clip = async (ctx, f) => ctx.decodeAudioData(await (await fetch(`/audio/l01/${f}.ogg`)).arrayBuffer());
  const cam = { position: { x: 0, y: 1.5, z: 0 }, getWorldDirection: (v) => v.set(0, 0, -1) };
  const creature = { mesh: { position: { x: 0, y: 1.5, z: -2 }, visible: true } };
  async function render(bus, fn) {
    seed();
    const ctx = new OfflineAudioContext(2, SR * SECS, SR), dest = ctx.createGain(); dest.gain.value = bus; dest.connect(ctx.destination);
    await fn(ctx, dest);
    const b = await ctx.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), n = L.length;
    const mono = new Float32Array(n); let peak = 0;
    for (let i = 0; i < n; i++) { mono[i] = (L[i] + R[i]) / 2; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
    const w = Math.round(0.05 * SR), hop = Math.round(0.01 * SR); let loud = 0, at = 0;
    for (let s = 0; s + w <= n; s += hop) { let e = 0; for (let i = s; i < s + w; i++) e += (L[i] * L[i] + R[i] * R[i]) / 2; e = Math.sqrt(e / w); if (e > loud) { loud = e; at = s; } }
    let on = 0; while (on < n && Math.max(Math.abs(L[on]), Math.abs(R[on])) < peak * 0.05) on++;
    let pk = 0; for (let i = 0; i < n; i++) if (Math.max(Math.abs(L[i]), Math.abs(R[i])) >= peak * 0.999) { pk = i; break; }
    let last = n - 1; while (last > 0 && Math.abs(mono[last]) < 1e-4) last--;
    const len = Math.min(n, last + Math.round(0.1 * SR));
    const dv = new DataView(new ArrayBuffer(44 + len * 2)), ws = (o, s) => [...s].forEach((c, k) => dv.setUint8(o + k, c.charCodeAt(0)));
    ws(0, 'RIFF'); dv.setUint32(4, 36 + len * 2, true); ws(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, SR, true); dv.setUint32(28, SR * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); ws(36, 'data'); dv.setUint32(40, len * 2, true);
    for (let k = 0; k < len; k++) dv.setInt16(44 + k * 2, Math.max(-1, Math.min(1, mono[k])) * 32767, true);
    const u = new Uint8Array(dv.buffer); let str = ''; for (let k = 0; k < u.length; k += 0x8000) str += String.fromCharCode(...u.subarray(k, k + 0x8000));
    return { peak, loud, rise: Math.max(0, (pk - on) / SR), secs: len / SR, wav: btoa(str) };
  }
  const FX = 0.9, CR = 1.0;   // the effects and creature bus levels (SOUND.buses)
  const OLD_VOICE = { notices: 0.9, edge: 0.55, flinch: 1.0, retreat: 0.95, reveal: 1.0, gone: 0.35 };
  const beforeCues = async (ctx, dest) => { const k = Bc.creatureCues(() => ctx, '/'); await k.preload(); return k; };
  const afterCues = async (ctx) => { const k = Ac.creatureCues(() => ctx, '/'); await k.preload(); return k; };
  const B = {}, A = {};
  for (const n of ['growl', 'clatter', 'scuttle', 'flicker', 'thud', 'chitter']) {
    B[n] = [FX, (ctx, d) => { const s = Bs.beforeScares(() => ctx, () => d); n === 'growl' ? s.growl(0, true) : s[n](0); }];
    if (n !== 'chitter') A[n] = [FX, async (ctx, d) => { const k = await afterCues(ctx); const s = As.scareSounds(() => ctx, () => d, (f) => k.buffer(f)); n === 'growl' ? s.growl(0, false) : s[n](0); }];
  }
  for (const n of ['buzz', 'hiss', 'roar', 'step', 'debris']) B[n] = [CR, async (ctx, d) => (await beforeCues(ctx)).play(n, { dest: d })];
  B.warn = B.hiss;   // the warning used to be the hiss
  for (const n of ['buzz', 'hiss', 'warn', 'roar', 'step', 'debris']) A[n] = [CR, async (ctx, d) => (await afterCues(ctx)).play(n, { dest: d, dist: 2 })];
  for (const [n, g] of Object.entries(OLD_VOICE)) {
    const file = V.CREATURE_CUES[n].clip;
    B[n] = [CR, async (ctx, d) => { const b = await clip(ctx, file), s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), gg = ctx.createGain(); s.buffer = b; lp.type = 'lowpass'; lp.frequency.value = 12000; gg.gain.value = g; s.connect(lp).connect(gg).connect(d); s.start(); }];
    A[n] = [CR, async (ctx, d) => { const v = new V.CreatureVoice({ getContext: () => ctx, creature, camera: cam, base: '/', getDest: () => d }); await v.preload(); v.play(n); }];
  }
  B.rats = [FX, (ctx, d) => { Bf.FAUNA_SOUNDS.squeak(ctx, d); Bf.FAUNA_SOUNDS.scrabble(ctx, d, 0.9, 0.05); }];
  A.rats = [FX, (ctx, d) => { Af.FAUNA_SOUNDS.squeak(ctx, d); Af.FAUNA_SOUNDS.scrabble(ctx, d, 0.9, 0.05); }];
  B.bats = [FX, (ctx, d) => { for (let i = 0; i < 3; i++) Bf.FAUNA_SOUNDS.flutter(ctx, d, 2.5, i * 0.08); }];
  A.bats = [FX, (ctx, d) => Af.FAUNA_SOUNDS.flutter(ctx, d, 2.5)];
  const collapse = [FX, async (ctx, d) => { const b = await clip(ctx, 'collapse/cave-in'), s = ctx.createBufferSource(); s.buffer = b; s.connect(d); s.start(); }];
  B.collapse = collapse; A.collapse = collapse;
  const out = {};
  for (const [n] of SOUNDS) {
    out[n] = {};
    for (const [tag, T] of [['before', B], ['after', A]]) if (T[n]) out[n][tag] = await render(T[n][0], T[n][1]);
  }
  const C0 = C.CEILING;
  return { out, bed: { calm: C.bedRms({}), full: C.bedRms({ drone: 0.85, grain: 0.55 }) }, overBedDb: C0.overBedDb };
}, SOUNDS);

const { CREATURE_CUES: VOICE } = await import('../src/l01/creatureVoice.js');
const db = (v) => (v > 0 ? 20 * Math.log10(v) : -Infinity);
const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '−∞');
const collapse = res.out.collapse.after.loud;
const ceilAt = (bed) => Math.min(bed * 10 ** (res.overBedDb / 20), collapse);
const levels = {}, rows = [], json = { bed: res.bed, collapse, sounds: {} };
for (const [n, where, key] of SOUNDS) {
  const o = res.out[n];
  for (const tag of ['before', 'after']) if (o[tag]) writeFileSync(`${out}/${tag}/${n}.wav`, Buffer.from(o[tag].wav, 'base64'));
  const b = o.before, a = o.after;
  let afterCalm = a?.loud;
  // (the voice trims at its cue gain, so its level is stored at gain 1)
  if (key && a) { levels[key] = +(a.loud / (VOICE[key]?.gain ?? 1)).toFixed(5); afterCalm = Math.min(a.loud, ceilAt(res.bed.calm)); }
  const row = { name: n, where, key, before: b && { peakDb: db(b.peak), loudDb: db(b.loud), rise: b.rise }, after: a && { peakDb: db(a.peak), loudDb: db(a.loud), rise: a.rise, inGameCalmDb: db(afterCalm) } };
  json.sounds[n] = row; rows.push(row);
}
writeFileSync(`${out}/t266-levels.json`, JSON.stringify(json, null, 1));
writeFileSync('src/l01/oneShotLevels.js', `// Generated by tools/dejump-measure.mjs (#266): each creature/scare one-shot's loudest 50 ms RMS (linear)
// as it leaves its bus at gain 1, close up (2 m). Re-run the tool after changing a sound.
export const ONESHOT_LEVELS = ${JSON.stringify(levels, null, 1).replace(/"([a-z:]+)":/g, "'$1':")};
/** The collapse (collapse/cave-in at volume 1 on the effects bus): nothing may be louder. */
export const COLLAPSE_LEVEL = ${collapse.toFixed(5)};
`);
const calm = db(res.bed.calm), full = db(res.bed.full);
console.log(`Beds: room tone alone ${f1(calm)} dB RMS; with full dread ${f1(full)} dB. Ceiling: ${f1(calm + res.overBedDb)} dB (calm) to ${f1(full + res.overBedDb)} dB (full dread); collapse ${f1(db(collapse))} dB.\n`);
console.log('| Sound | Where | Before: peak / loudest 50 ms / rise | After: peak / loudest 50 ms / rise | After, in game over the calm bed | Over the calm bed (before → after) |');
console.log('|---|---|---|---|---|---|');
for (const r of rows) {
  const s = (x) => (x ? `${f1(x.peakDb)} / ${f1(x.loudDb)} dB / ${Math.round(x.rise * 1000)} ms` : '(cut)');
  const over = (x) => (x ? `${x >= 0 ? '+' : ''}${f1(x)}` : '–');
  console.log(`| ${r.name} | ${r.where} | ${s(r.before)} | ${s(r.after)} | ${r.after ? f1(r.after.inGameCalmDb) + ' dB' : '–'} | ${over(r.before?.loudDb - calm)} → ${r.after ? over(r.after.inGameCalmDb - calm) : 'cut'} dB |`);
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : '\nno page errors');
await browser.close(); process.kill(-server.pid);
