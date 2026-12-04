// Level 1 listening page (#183): hear each priority cue's CC0 candidates through the same shaping the
// tunnel would use (volume, distance low-pass, tunnel echo). #215: each row says what is in the build:
// an 'in build' / 'not yet' badge, the clip(s) the tunnel plays (a button for each), what triggers it
// and where to walk to hear it. Rows come from audioL01Data.js, in the order of
// docs/audio/l01-tunnel-priorities.md.
import { installCrashGuard } from '../core/crashGuard.js';
import { ROWS, SOURCES } from './audioL01Data.js';
import { PRESENCE, shape, whereWords, pick } from '../l01/creaturePresence.js';
import { FearAudio, FEAR_SOUND, playBeat, playBreath, playSting, playExhale, heartFor, breathFor } from '../l01/fearSounds.js';   // #301

installCrashGuard();

const BASE = import.meta.env.BASE_URL;
const clipUrl = (cue, file) => `${BASE}audio/l01/${cue}/${file}.ogg`;
const DIST = { near: { f: 18000, g: 1 }, mid: { f: 2200, g: 0.6 }, far: { f: 700, g: 0.32 } };

// --- audio graph: everything → volume → distance (low-pass + level) → dry + echo send → out ---
let ctx = null, vol, lp, distGain, wet;
function audio() {
  if (ctx) return ctx;
  ctx = new AudioContext();
  vol = ctx.createGain(); lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; distGain = ctx.createGain();
  const conv = ctx.createConvolver(); wet = ctx.createGain();
  conv.buffer = tunnelEcho(ctx);
  vol.connect(lp).connect(distGain);
  distGain.connect(ctx.destination);
  distGain.connect(conv).connect(wet).connect(ctx.destination);
  applyControls();
  return ctx;
}
// A concrete-pipe echo: 2.4 s of decaying noise with a few early slap-backs off the walls.
function tunnelEcho(c) {
  const len = Math.floor(c.sampleRate * 2.4), b = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) * 0.5;
    for (const ms of [23, 41, 67, 97]) { const i = Math.floor(c.sampleRate * ms / 1000) + ch * 7; d[i] += 0.6 * (1 - ms / 140); }
  }
  return b;
}
function applyControls() {
  if (!ctx) return;
  const t = ctx.currentTime, d = DIST[document.querySelector('input[name=dist]:checked').value];
  vol.gain.setTargetAtTime(+document.getElementById('vol').value, t, 0.03);
  lp.frequency.setTargetAtTime(d.f, t, 0.03);
  distGain.gain.setTargetAtTime(d.g, t, 0.03);
  wet.gain.setTargetAtTime(document.getElementById('echo').checked ? 0.5 : 0, t, 0.03);
}
for (const el of document.querySelectorAll('#controls input')) el.addEventListener('input', applyControls);

// --- clips ---
const buffers = new Map();
async function load(cue, file) {
  const url = clipUrl(cue, file);
  if (!buffers.has(url)) {
    buffers.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.arrayBuffer(); })
      .then((a) => audio().decodeAudioData(a)));
  }
  return buffers.get(url);
}
const playing = new Map(); // button → { stop() }
function stop(btn) { playing.get(btn)?.stop(); }
function stopAll() { for (const p of [...playing.values()]) p.stop(); }
document.getElementById('stop-all').onclick = stopAll;
function mark(btn, handle) {
  playing.set(btn, handle); btn.classList.add('playing');
  const done = handle.stop;
  handle.stop = () => { if (playing.get(btn) !== handle) return; playing.delete(btn); btn.classList.remove('playing'); done(); };
}
async function playClip(btn, cue, file, loop) {
  if (playing.has(btn)) return stop(btn);
  const c = audio(); await c.resume();
  const buf = await load(cue, file);
  const src = c.createBufferSource(); src.buffer = buf; src.loop = loop; src.connect(vol); src.start();
  const h = { stop: () => { try { src.stop(); } catch { /* already ended */ } } };
  mark(btn, h);
  src.onended = () => h.stop();
}

// The build's placeholders, as in src/l01/main.js makeAudio() (routed through the same shaping here).
const PLACEHOLDER = {
  rumble(c) {
    const b = c.createBuffer(1, Math.floor(c.sampleRate * 2.5), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = b; f.type = 'lowpass'; f.frequency.value = 220; g.gain.value = 0.9;
    src.connect(f).connect(g).connect(vol); src.start();
    return 2.5;
  },
  chitter(c) {
    for (let i = 0; i < 5; i++) {
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.07;
      o.type = 'square'; o.frequency.setValueAtTime(900 + Math.random() * 500, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      o.connect(g).connect(vol); o.start(t); o.stop(t + 0.07);
    }
    return 0.4;
  },
};
async function playPlaceholder(btn, kind) {
  const c = audio(); await c.resume();
  const secs = PLACEHOLDER[kind](c);
  const h = { stop: () => {} }; mark(btn, h);
  setTimeout(() => h.stop(), secs * 1000);
}

// --- dread layer: base drone + dark grain, rising with time in the dark ---
// 0 s: nothing. The drone fades in over the first ~30 s and opens up (low-pass rises); the grain joins
// after ~40 s and is full by ~100 s. 120 s is as bad as it gets. In game this would follow Fear.
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
export function dreadMix(t) {
  return { drone: 0.95 * smooth(t / 30), grain: 0.8 * smooth((t - 40) / 60), cutoff: 260 + 4200 * smooth(t / 110) };
}
const dread = { nodes: null, t: 0, base: 'drone-deep', sweep: null };
function dreadApply() {
  const m = dreadMix(dread.t);
  document.getElementById('dark-readout').textContent = `${Math.round(dread.t)} s in the dark: drone ${Math.round(m.drone * 100)}%, grain ${Math.round(m.grain * 100)}%`;
  if (!dread.nodes) return;
  const now = ctx.currentTime, n = dread.nodes;
  n.drone.gain.setTargetAtTime(m.drone, now, 0.15); n.grain.gain.setTargetAtTime(m.grain, now, 0.15); n.f.frequency.setTargetAtTime(m.cutoff, now, 0.15);
}
async function dreadStart() {
  const c = audio(); await c.resume();
  const [base, grain] = await Promise.all([load('dread-layer', dread.base), load('dread-layer', 'grain-dark')]);
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.connect(vol);
  const mk = (buf) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.loop = true; g.gain.value = 0; s.connect(g).connect(f); s.start(); return [s, g]; };
  const [s1, drone] = mk(base), [s2, gr] = mk(grain);
  dread.nodes = { drone, grain: gr, f, srcs: [s1, s2] };
  dreadApply();
}
function dreadStop() {
  clearInterval(dread.sweep); dread.sweep = null;
  for (const s of dread.nodes?.srcs ?? []) try { s.stop(); } catch { /* ended */ }
  dread.nodes = null;
}

// --- silence on purpose: room tone, then the duck before a reveal, then the reveal ---
async function playSilenceDemo(btn) {
  if (playing.has(btn)) return stop(btn);
  const c = audio(); await c.resume();
  const [tone, hit] = await Promise.all([load('room-tone', 'dungeon'), load('wheel-reveal', 'breath-creak')]);
  const s = c.createBufferSource(), g = c.createGain(), t = c.currentTime;
  s.buffer = tone; s.loop = true; s.connect(g).connect(vol);
  g.gain.setValueAtTime(1, t); g.gain.setValueAtTime(1, t + 3); g.gain.linearRampToValueAtTime(0.03, t + 3.4); // the duck
  g.gain.setValueAtTime(0.03, t + 6); g.gain.linearRampToValueAtTime(1, t + 9);
  const r = c.createBufferSource(); r.buffer = hit; r.connect(vol); r.start(t + 5.6);
  s.start(t);
  const h = { stop: () => { for (const x of [s, r]) try { x.stop(); } catch { /* ended */ } } };
  mark(btn, h); setTimeout(() => h.stop(), 11000);
}

// --- page ---
const esc = (s) => String(s).replace(/[<&]/g, (ch) => (ch === '<' ? '&lt;' : '&amp;'));
function rowHtml(r) {
  // #215 What the tunnel plays for this cue: the badge, the clip(s), the trigger and where to hear it.
  const b = r.build, inB = b?.status === 'in build';
  const label = (f) => esc(r.cands.find((c) => c.file === f)?.label ?? f);
  const badge = `<span class="badge ${inB ? 'in' : 'not'}">${inB ? 'in build' : 'not yet'}</span>`;
  const inGame = b ? `<div class="ingame ${inB ? '' : 'not'}"><b>In the tunnel:</b> ${b.files.length ? b.files.map((f) => `<button class="pick" data-file="${f}">&#9654; ${label(f)}</button>`).join(' + ') : (inB ? '<i>a mixing rule, no clip of its own</i>' : '<i>not in the tunnel yet: hear the candidates below</i>')}
      <div><b>Trigger:</b> ${esc(b.trigger)}</div><div><b>Hear it:</b> ${esc(b.hear)}</div></div>` : '';
  const cands = r.cands.map((c) => `<button data-file="${c.file}"${c.dir ? ` data-dir="${c.dir}"` : ''}${b?.files.includes(c.file) ? ' class="chosen" title="the one in the tunnel"' : ''}>&#9654; ${esc(c.label)}${r.kind === 'bed' ? ' (loop)' : ''}${b?.files.includes(c.file) ? ' &#10003;' : ''}</button>`).join('');
  const srcKeys = [...new Set(r.cands.flatMap((c) => c.src))];
  const src = r.cands.length
    ? `Source: ${srcKeys.map((k) => `<a href="${SOURCES[k].url}" target="_blank" rel="noopener">${esc(SOURCES[k].title)}</a> (${esc(SOURCES[k].author)})`).join(', ')}. Licence: CC0 1.0, public domain. ${[...new Set(r.cands.map((c) => c.dir ?? r.cue))].map((d) => `<a href="${BASE}audio/l01/${d}/CREDITS.md" target="_blank">CREDITS.md${d !== r.cue ? ` (${d})` : ''}</a>`).join(', ')}`
    : 'No clip: this is a mixing rule. The demo uses the room tone and the reveal candidate from this page.';
  const extra = r.dread ? `<div class="dread">
      <label>Base drone <select id="dread-base"><option value="drone-deep">Deep drone</option><option value="drone-horror">Horror drone</option></select></label>
      <button id="dread-play">&#9654; Play the layer</button> <button id="dread-grow">&#9654; Grow it (0 → 2 min in 40 s)</button><br>
      <label>Time in the dark <input id="dark" type="range" min="0" max="120" step="1" value="0"></label> <span id="dark-readout"></span>
    </div>` : '';
  const pres = r.presence ? `<div class="dread presence">
      <label>It is <select id="pr-mode"><option value="hidden">hidden in a side chamber</option><option value="creep" selected>creeping to a vantage ahead</option><option value="linger">lingering at the edge of the light</option><option value="retreat">retreating down a branch</option></select></label>
      <button id="pr-play">&#9654; Play its presence</button><br>
      <label>Distance by tunnel <input id="pr-dist" type="range" min="0" max="200" step="2" value="24"></label> <span id="pr-dist-v"></span><br>
      <label>Left / right <input id="pr-pan" type="range" min="-1" max="1" step="0.05" value="-0.6"></label> <span id="pr-pan-v"></span>
      <label><input id="pr-corner" type="checkbox" checked> around a corner</label>
      <label><input id="pr-moving" type="checkbox" checked> you are walking</label>
      <div id="pr-readout" class="readout"></div><div id="pr-caption" class="caption"></div>
    </div>` : '';
  const demo = r.silence ? '<button id="silence-demo">&#9654; Hear the duck before a reveal</button>' : '';
  return `<section class="row" id="cue-${r.cue}" data-cue="${r.cue}" data-kind="${r.kind}">
    <div class="n">${r.n}</div>
    <div>
      <h2><span class="tier ${r.tier}">${r.tier}</span>${esc(r.title)}${badge}</h2>
      <div class="meta"><b>Planned for:</b> ${esc(r.where)} · <b>Trigger:</b> ${esc(r.trigger)}</div>
      ${inGame}
      <div class="btns">${cands}${demo}</div>
      ${extra}${pres}
      <div class="src">${src}</div>
    </div></section>`;
}
const root = document.getElementById('rows');
// #269 the tone rule, above the list
document.getElementById('tone-rule').innerHTML = '<b>Tone rule:</b> dread and presence over shocks. Breaths and near-human murmurs from around corners are the scariest tools; builds end in silence, never a sting. Press the top five in order: rows 1 to 5.';
root.innerHTML = ROWS.map(rowHtml).join('');
{ // #215 the tally: how much of the list the tunnel plays
  const n = (t) => ROWS.filter((r) => r.tier === t), inB = (rs) => rs.filter((r) => r.build?.status === 'in build').length;
  document.getElementById('tally').textContent = ['must', 'should', 'could'].map((t) => `${t}: ${inB(n(t))} of ${n(t).length} in build`).join(' · ') + ' · "not yet" rows are being built this cycle (#265-#268)';
}
root.addEventListener('click', (e) => {
  const btn = e.target.closest('button'); if (!btn) return;
  const row = btn.closest('.row'); const cue = row.dataset.cue;
  if (btn.dataset.file) playClip(btn, btn.dataset.dir || cue, btn.dataset.file, row.dataset.kind === 'bed');
});
document.getElementById('silence-demo').onclick = (e) => playSilenceDemo(e.currentTarget);

const darkEl = document.getElementById('dark'), dPlay = document.getElementById('dread-play'), dGrow = document.getElementById('dread-grow');
darkEl.oninput = () => { dread.t = +darkEl.value; dreadApply(); };
const dreadToggle = async (on) => {
  if (!on) { dreadStop(); dPlay.classList.remove('playing'); dGrow.classList.remove('playing'); return; }
  if (!dread.nodes) await dreadStart();
  dPlay.classList.add('playing');
};
dPlay.onclick = () => dreadToggle(!dread.nodes);
dGrow.onclick = async () => {
  if (dread.sweep) return dreadToggle(false);
  dread.t = 0; darkEl.value = 0; await dreadToggle(true); dGrow.classList.add('playing');
  const t0 = performance.now();
  dread.sweep = setInterval(() => { dread.t = Math.min(120, (performance.now() - t0) / 1000 * 3); darkEl.value = dread.t; dreadApply(); if (dread.t >= 120) { clearInterval(dread.sweep); dread.sweep = null; dGrow.classList.remove('playing'); } }, 100);
};
document.getElementById('dread-base').onchange = async (e) => { dread.base = e.target.value; if (dread.nodes) { dreadStop(); await dreadToggle(true); } };
dreadApply();
document.getElementById('stop-all').addEventListener('click', () => dreadToggle(false));

// --- #267 creature presence: the tunnel's own pacing and shaping (creaturePresence.js), here with a
// picked state, a distance by tunnel and a side instead of the creature's real position. Each sound goes
// clip -> low-pass (distance) -> gain -> stereo pan -> out, as in the tunnel (where a 3D panner does the side).
const pres = { on: false, timer: null, since: 0, heard: [], mode: 'creep' };
const prEl = (id) => document.getElementById(id);
function presSettings() {
  const mode = prEl('pr-mode').value, m = +prEl('pr-dist').value, pan = +prEl('pr-pan').value;
  const bearing = pan * Math.PI / 2, where = whereWords(m, !prEl('pr-corner').checked, bearing);
  return { mode, m, pan, where, ...shape(mode, m), moving: prEl('pr-moving').checked };
}
function presReadout(extra = '') {
  const p = presSettings(), M = PRESENCE.modes[p.mode];
  prEl('pr-dist-v').textContent = `${p.m} m`;
  prEl('pr-pan-v').textContent = p.pan < -0.2 ? 'left' : p.pan > 0.2 ? 'right' : 'centre';
  prEl('pr-readout').textContent = `${p.mode}: one sound every ${M.every[0]}–${M.every[1]} s · level ${p.gain.toFixed(2)} · low-pass ${p.cut} Hz` +
    (M.stillStops ? ' · stops while you stand still' : '') + (M.fade ? ` · fades out over ${M.fade} s` : '') + (extra ? ` · ${extra}` : '');
}
async function presTick() {
  if (!pres.on) return;
  const p = presSettings(), M = PRESENCE.modes[p.mode];
  if (p.mode !== pres.mode) { pres.mode = p.mode; pres.since = performance.now(); }
  const age = (performance.now() - pres.since) / 1000;
  let note = '';
  if (M.stillStops && !p.moving) note = 'holding its breath: you are standing still';
  else if (M.fade && age > M.fade) note = 'gone (change state or press play to hear it leave again)';
  else {
    const c = audio(); await c.resume();
    const file = pick(M.mix, Math.random()), buf = await load(PRESENCE.cue, file);
    const g = M.fade ? p.gain * Math.max(0, 1 - age / M.fade) : p.gain;
    const src = c.createBufferSource(), lpf = c.createBiquadFilter(), gn = c.createGain(), pn = c.createStereoPanner();
    src.buffer = buf; lpf.type = 'lowpass'; lpf.frequency.value = p.cut; lpf.Q.value = 0.5; gn.gain.value = g; pn.pan.value = p.pan;
    src.connect(lpf).connect(gn).connect(pn).connect(vol); src.start();
    const cap = `[${PRESENCE.sounds[file]}, ${p.where.words}]`;
    prEl('pr-caption').textContent = cap;
    note = `last: ${file} at ${g.toFixed(2)}`;
    pres.heard.push({ file, mode: p.mode, gain: +g.toFixed(2), cut: p.cut, pan: p.pan, caption: cap });
  }
  presReadout(note);
  const [a, b] = M.every;
  pres.timer = setTimeout(presTick, (M.stillStops && !p.moving ? 0.5 : a + Math.random() * (b - a)) * 1000);
}
function presToggle(on) {
  pres.on = on; clearTimeout(pres.timer);
  prEl('pr-play').classList.toggle('playing', on);
  if (on) { pres.since = performance.now(); pres.mode = prEl('pr-mode').value; presTick(); }
}
prEl('pr-play').onclick = () => presToggle(!pres.on);
for (const id of ['pr-mode', 'pr-dist', 'pr-pan', 'pr-corner', 'pr-moving']) prEl(id).addEventListener('input', () => presReadout());
prEl('pr-mode').addEventListener('change', () => { if (pres.on) { clearTimeout(pres.timer); presTick(); } });
document.getElementById('stop-all').addEventListener('click', () => presToggle(false));
presReadout();

// --- #301 Hear your fear: the heartbeat, your breathing and the band cues, driven by a fear slider exactly as
// the tunnel drives them from the fear meter (fearSounds.js). Tick "In light" to hear the breath settle.
const fearBox = document.createElement('section');
fearBox.className = 'dread'; fearBox.id = 'fear301';
fearBox.innerHTML = `<h2 style="font-size:15px;margin:0 0 4px;color:#fff">Hear your fear (#301): heartbeat, breathing, band cues</h2>
  <div class="meta">In the tunnel these follow your fear meter: no heartbeat while calm, a faint one from the uneasy band (35) that gets faster and louder to terrified (70+); your breathing quickens and goes shallow, and settles as soon as you stand in a lamp or bulb; a short low sting when you move up a band, a soft exhale when you drop back to calm. The warning hiss makes the heart jump. All of it sits under the creature's own sounds.</div>
  <label>Fear <input id="fear-v" type="range" min="0" max="100" step="1" value="0"> <b id="fear-n">0</b></label>
  <label><input id="fear-light" type="checkbox"> In light</label>
  <button id="fear-play">&#9654; Play (follow the slider)</button> <button id="fear-sweep">&#9654; Sweep calm → terrified → calm (40 s)</button> <button id="fear-hiss">Warning hiss (the heart jumps)</button>
  <div class="btns"><span class="meta">One at a time:</span> <button data-f="beat-u">heartbeat, uneasy</button><button data-f="beat-t">heartbeat, terrified</button><button data-f="breath-c">breath, calm</button><button data-f="breath-t">breath, terrified</button><button data-f="sting-u">sting: calm → uneasy</button><button data-f="sting-t">sting: uneasy → terrified</button><button data-f="exhale">exhale: back to calm</button></div>
  <div class="readout" id="fear-readout" style="margin-top:6px;color:#9fb4c8;font-size:12px"></div>`;
document.querySelector('header').appendChild(fearBox);
const fear301 = { audio: null, on: false, raf: 0, last: 0, sweep: null, cues: [] };
const fv = () => +prEl('fear-v').value;
function fearFrame(now) {
  if (!fear301.on) return;
  const dt = Math.min(0.1, (now - (fear301.last || now)) / 1000); fear301.last = now;
  const cues = fear301.audio.update(dt, { fear: fv(), inLight: prEl('fear-light').checked });
  if (cues.length) fear301.cues.push(...cues.map((c) => ({ cue: c, fear: fv() })));
  prEl('fear-n').textContent = fv();
  prEl('fear-readout').textContent = fear301.audio.model.line() + (fear301.cues.length ? ` · last cue: ${fear301.cues.at(-1).cue}` : '');
  fear301.raf = requestAnimationFrame(fearFrame);
}
async function fearToggle(on) {
  fear301.on = on; cancelAnimationFrame(fear301.raf); fear301.last = 0;
  prEl('fear-play').classList.toggle('playing', on);
  if (!on) { clearInterval(fear301.sweep); fear301.sweep = null; prEl('fear-sweep').classList.remove('playing'); return; }
  const c = audio(); await c.resume();
  fear301.audio ??= new FearAudio({ getCtx: () => ctx, dest: () => vol });
  fear301.raf = requestAnimationFrame(fearFrame);
}
prEl('fear-play').onclick = () => fearToggle(!fear301.on);
prEl('fear-v').oninput = () => { prEl('fear-n').textContent = fv(); };
prEl('fear-sweep').onclick = async () => {
  if (fear301.sweep) return fearToggle(false);
  await fearToggle(true); prEl('fear-sweep').classList.add('playing');
  const t0 = performance.now();
  fear301.sweep = setInterval(() => { const t = (performance.now() - t0) / 1000, k = t < 25 ? t / 25 : Math.max(0, 1 - (t - 25) / 15); prEl('fear-v').value = Math.round(k * 95); if (t > 40) { clearInterval(fear301.sweep); fear301.sweep = null; prEl('fear-sweep').classList.remove('playing'); } }, 100);
};
prEl('fear-hiss').onclick = async () => { if (!fear301.on) await fearToggle(true); fear301.audio.startle(); };
fearBox.addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-f]'); if (!b) return;
  const c = audio(); await c.resume(); const t = c.currentTime + 0.05, F = b.dataset.f;
  if (F.startsWith('beat')) { const h = heartFor(F === 'beat-u' ? 40 : 92); for (let i = 0; i < 6; i++) playBeat(c, vol, t + i * 60 / h.bpm, h.gain, h.bpm); }
  else if (F.startsWith('breath')) { const br = breathFor(F === 'breath-c' ? 0.05 : 0.95); let tt = t; for (let i = 0; i < 3; i++) tt += playBreath(c, vol, tt, br); }
  else if (F === 'exhale') playExhale(c, vol, t, FEAR_SOUND.exhale.gain);
  else playSting(c, vol, t, FEAR_SOUND.sting.gain, F === 'sting-t' ? 'terrified' : 'uneasy');
});
document.getElementById('stop-all').addEventListener('click', () => fearToggle(false));

// Test hooks (tools/check-t183.mjs).
window.__audio = {
  fear301, fearToggle, ROWS, dreadMix, presence: pres, presSettings, presToggle, get dread() { return { t: dread.t, on: !!dread.nodes }; }, get playing() { return playing.size; },
  get controls() { return ctx && { vol: vol.gain.value, cutoff: lp.frequency.value, dist: distGain.gain.value, wet: wet.gain.value }; },
  async loadAll() {
    const out = [];
    for (const r of ROWS) for (const c of r.cands) { const b = await load(c.dir ?? r.cue, c.file); out.push({ cue: r.cue, file: c.file, secs: b.duration, ch: b.numberOfChannels }); }
    return out;
  },
};
