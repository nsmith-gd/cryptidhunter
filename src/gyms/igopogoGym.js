// #451 Igopogo gym (gyms/igopogo.html): the Lake Simcoe shore with the real game running, committed straight away on a
// throwaway career, you on the Point at night with the camera (right mouse raises it, click shoots). A side panel:
//   · the seed (change it and Restart), time scale 1× / 4× / 16× (the hunt clock and the Igopogo run faster together)
//   · sliders for the IGOPOGO schedule: first window, gap, duration and wary (min-max), diveNoise and cancelLead
//   · a 'Shore noise' slider (a steady noise at you) and a 'Clap' button (one loud burst), both heard over the water
//   · 'Skip to next window' (it rises in ~7 s where it is, after its tell) and teleports to the Point, West Dune, East Rocks, Open Beach
//   · readouts: state (down / up / wary / shadowing), next zone and the countdown to the rise, noise heard at that zone,
//     the last photo's subject and score, and a scrolling trace log (plan / surface / dive / withdraw / cancel, with why).
// F1 hides / shows the panel, F9 restarts, Esc frees the mouse for the panel.
import '../main.js';
import { IGOPOGO, heardAt } from '../cryptids/igopogo.js';

const G = window.__game, { player, map, hunt, expedition, igopogo, photo } = G;
const S = igopogo.schedule;

// Straight into play: no briefing, the trip committed on the throwaway career.
if (expedition && !expedition.committed) expedition.commit();
hunt.start();

// ---- time scale: the hunt clock and the Igopogo (rise, shadowing) run `scale` times faster --------------------------
const clock = { scale: 1 };
const huntUpdate = hunt.update.bind(hunt);
hunt.update = (dt) => { const t = hunt.elapsed; huntUpdate(dt); if (hunt.stage === 'search' || hunt.stage === 'extract') hunt.elapsed = t + dt * clock.scale; };

// ---- gym noise at the player, heard over the water like any shore noise ----------------------------------------------
// shoreRadius: how far the shore noise carries through air (m); over water it reaches hearOverWater times that, so the
// default 20 m is heard ~60 m out, past the Point's surfacing zone. The readout shows what actually reaches it.
export const GYM_NOISE = { shore: 0, shoreRadius: 20, clap: { level: 0.7, radius: 20, time: 1.2 } };
let clapLeft = 0, lastHeard = 0;
const gymNoise = (zone) => {
  const P = player.position, clap = clapLeft > 0 ? GYM_NOISE.clap.level : 0;
  return Math.max(heardAt(zone, { x: P.x, z: P.z, level: GYM_NOISE.shore, radius: GYM_NOISE.shoreRadius }),
    heardAt(zone, { x: P.x, z: P.z, level: clap, radius: GYM_NOISE.clap.radius }));
};
const igoUpdate = igopogo.update.bind(igopogo);
igopogo.update = (t, dt, noiseAt, ctx) => {
  clapLeft = Math.max(0, clapLeft - dt);
  // what it hears at the zone it's about to use (or where it is, shadowing), for the readout
  igoUpdate(t, dt * clock.scale, (zone) => { const v = Math.max(noiseAt(zone), gymNoise(zone)); lastHeard = v; return v; }, ctx);
};

// ---- places --------------------------------------------------------------------------------------------------------
const place = (id) => [...map.observation, ...map.camps].find((p) => p.id === id);
const SPOTS = { point: 'The Point', westDune: 'West Dune', eastRocks: 'East Rocks', openBeach: 'Open Beach' };
function teleport(id) {
  const p = place(id); if (!p) return;
  // face the nearest surfacing zone, looking a touch down at the water
  const z = map.surfacing.reduce((a, b) => (Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a));
  player.position.set(p.x, map.heightAt(p.x, p.z), p.z); player.velocity.set(0, 0, 0);
  player.yaw = Math.atan2(-(z.x - p.x), -(z.z - p.z)); player.pitch = -0.06;
}
teleport('point');

/** Rise in ~2 s: if it's down, the next window starts now (wariness and a flight cleared), where it is. */
function skipToWindow() {
  const t = hunt.elapsed;
  if (S.state === 'up') return;
  S.next.start = +(t + 7).toFixed(1);   // #492 room for its 5 s tell first
  S.trace.push({ t: +t.toFixed(1), type: 'plan', zone: S.next.zone.id, at: S.next.start, why: 'gym: skip to next window' });
  igopogo.waryUntil = 0; igopogo.fleeTo = null;
}

function stateNow() {
  const t = hunt.elapsed;
  if (S.state === 'up') return 'up';
  if ((igopogo.waryUntil ?? 0) > t) return 'wary';
  return igopogo.shadowing ? 'shadowing' : 'down';
}

// ---- panel ---------------------------------------------------------------------------------------------------------
const css = `#igo-gym { position: fixed; top: 0; right: 0; bottom: 0; width: 310px; z-index: 30; overflow-y: auto; box-sizing: border-box; padding: 8px 10px;
  background: #0c0b1ee8; color: #e0dcd0; font: 12px/1.45 monospace; border-left: 1px solid #f0b040; }
#igo-gym h3 { margin: 10px 0 4px; color: #f0b040; font-size: 12px; letter-spacing: 1px; }
#igo-gym .ro { display: grid; grid-template-columns: 110px 1fr; gap: 0 6px; }
#igo-gym .ro b { color: #fff2c0; font-weight: 400; }
#igo-gym label { display: grid; grid-template-columns: 1fr 70px; gap: 0 6px; align-items: center; margin: 2px 0; }
#igo-gym label input { grid-column: 1 / -1; width: 100%; }
#igo-gym label span:last-of-type { text-align: right; color: #fff2c0; }
#igo-gym button { margin: 2px 2px 2px 0; padding: 2px 6px; font: 12px monospace; background: #1f3590; color: #e0dcd0; border: 1px solid #5a5ab0; cursor: pointer; }
#igo-gym button.on { background: #f0b040; color: #3a2814; border-color: #8a6010; }
#igo-gym input[type=number] { width: 90px; font: 12px monospace; background: #141a40; color: #e0dcd0; border: 1px solid #5a5ab0; }
#igo-gym #igo-log { height: 190px; overflow-y: auto; background: #141a40; padding: 3px 5px; white-space: pre; font-size: 11px; }
#igo-gym .hint { color: #c8c4e8; font-size: 11px; }`;
document.head.append(Object.assign(document.createElement('style'), { textContent: css }));

// [label, object, key, min, max, step]; pairs are [min, max] arrays edited one end at a time
const SLIDERS = [
  ['First window: earliest (s)', IGOPOGO.firstWindow, 0, 0, 300, 5], ['First window: latest (s)', IGOPOGO.firstWindow, 1, 0, 400, 5],
  ['Gap: shortest (s)', IGOPOGO.gap, 0, 10, 400, 5], ['Gap: longest (s)', IGOPOGO.gap, 1, 10, 500, 5],
  ['Duration: shortest (s)', IGOPOGO.duration, 0, 5, 90, 1], ['Duration: longest (s)', IGOPOGO.duration, 1, 5, 120, 1],
  ['diveNoise (heard at the zone)', IGOPOGO, 'diveNoise', 0.05, 1, 0.01],
  ['cancelLead (s before a rise)', IGOPOGO, 'cancelLead', 0, 60, 1],
  ['Wary: shortest (s)', IGOPOGO.wary, 0, 0, 300, 5], ['Wary: longest (s)', IGOPOGO.wary, 1, 0, 400, 5],
  ['Shore noise at you (level)', GYM_NOISE, 'shore', 0, 1, 0.01],
  ['Shore noise carries (m, ×3 over water)', GYM_NOISE, 'shoreRadius', 2, 40, 1],
];
const panel = Object.assign(document.createElement('div'), { id: 'igo-gym' });
panel.innerHTML = `<b style="color:#f0b040">IGOPOGO GYM</b> <span class="hint">· #451 · F1 panel · F9 restart · right mouse raise camera, click shoot</span>
<h3>LIVE</h3><div class="ro" id="igo-ro"></div>
<h3>RUN</h3><span>Seed </span><input type="number" id="igo-seed" value="${G.seed}"> <button id="igo-restart">Restart</button><br>
${[1, 4, 16].map((v) => `<button data-scale="${v}"${v === 1 ? ' class="on"' : ''}>${v}×</button>`).join('')}
<button id="igo-skip">Skip to next window</button>
<h3>NOISE</h3><button id="igo-clap">Clap</button><span class="hint"> one loud burst at you (${GYM_NOISE.clap.level}, ${GYM_NOISE.clap.radius} m, ${GYM_NOISE.clap.time} s)</span>
<h3>TELEPORT</h3>${Object.entries(SPOTS).map(([id, n]) => `<button data-tp="${id}">${n}</button>`).join('')}
<h3>SCHEDULE (IGOPOGO)</h3>${SLIDERS.map(([n, o, k, a, b, st], i) => `<label><span>${n}</span><span id="igo-v${i}"></span><input type="range" min="${a}" max="${b}" step="${st}" value="${o[k]}" data-i="${i}"></label>`).join('')}
<div class="hint">Shore noise is heard over the water (×${IGOPOGO.hearOverWater} reach). Above diveNoise during a window it withdraws ("withdraw: noisy shore"); in the last cancelLead seconds before a rise it calls the rise off ("cancel"). First-window changes replan the first rise if it hasn't come yet.</div>
<h3>TRACE</h3><div id="igo-log"></div>
<div class="hint">Esc frees the mouse for the panel; click the view to play again.</div>`;
document.body.append(panel);
addEventListener('keydown', (e) => {
  if (e.code === 'F1' && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); panel.style.display = panel.style.display === 'none' ? '' : 'none'; }
  if (e.code === 'F9' && !e.repeat) { e.preventDefault(); location.reload(); }
}, { capture: true });
const showVal = (i) => { const [, o, k] = SLIDERS[i]; panel.querySelector(`#igo-v${i}`).textContent = String(+(+o[k]).toFixed(2)); };
SLIDERS.forEach((_, i) => showVal(i));
panel.addEventListener('input', (e) => {
  const i = e.target.dataset.i; if (i == null) return;
  const [, o, k] = SLIDERS[i]; o[k] = +e.target.value; showVal(i);
  if (Array.isArray(o)) { const j = k ? 0 : 1; if (k ? o[1] < o[0] : o[0] > o[1]) { o[j] = o[k]; } SLIDERS.forEach((s, n) => { if (s[1] === o) { panel.querySelector(`input[data-i="${n}"]`).value = o[s[2]]; showVal(n); } }); }
  if (o === IGOPOGO.firstWindow && !S.windows.length && S.state === 'down') { const [a, b] = o; S.plan(0, a + Math.random() * (b - a)); }
});
panel.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.scale) { clock.scale = +b.dataset.scale; panel.querySelectorAll('[data-scale]').forEach((x) => x.classList.toggle('on', x === b)); }
  if (b.dataset.tp) teleport(b.dataset.tp);
  if (b.id === 'igo-skip') skipToWindow();
  if (b.id === 'igo-clap') clapLeft = GYM_NOISE.clap.time;
  if (b.id === 'igo-restart') { const q = new URLSearchParams(location.search); q.set('seed', panel.querySelector('#igo-seed').value); location.search = q.toString().replace(/=(&|$)/g, '$1'); }
});

// ---- readouts ------------------------------------------------------------------------------------------------------
const ro = panel.querySelector('#igo-ro'), logEl = panel.querySelector('#igo-log');
let logN = 0;
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function readout() {
  const t = hunt.elapsed, st = stateNow(), n = S.next;
  const when = S.state === 'up' ? `up · ${Math.max(0, S.upAt + n.length - t).toFixed(0)} s left` : `rises in ${Math.max(0, n.start - t).toFixed(0)} s`;
  const shot = photo.log.at(-1);
  const P = player.position, here = [...map.observation, ...map.camps].find((p) => Math.hypot(p.x - P.x, p.z - P.z) < 8);
  const rows = [
    ['Hunt clock', `${fmt(t)} · ${clock.scale}×`],
    ['State', st.toUpperCase()],
    ['Next zone', `${n.zone.name ?? n.zone.id} · ${when}`],
    ['Heard there', `${lastHeard.toFixed(2)} (dives at ${IGOPOGO.diveNoise.toFixed(2)})${clapLeft > 0 ? ' · CLAP' : ''}`],
    ['Windows', `${S.windows.length} done · ${S.windows.filter((w) => w.cut).length} cut short`],
    ['You', here ? (here.name ?? here.id).replace(/^the /, 'The ') : `${P.x.toFixed(0)}, ${P.z.toFixed(0)}`],
    ['Last photo', shot ? `${shot.subject ?? 'nothing'} · score ${shot.score ?? 0}${shot.subject ? ` · ${shot.distance?.toFixed?.(0) ?? '?'} m` : ''}` : 'none yet'],
  ];
  ro.innerHTML = rows.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('');
  if (S.trace.length !== logN) {
    for (const e of S.trace.slice(logN)) logEl.textContent += `${fmt(e.t)}  ${e.type}${e.zone ? ` @${e.zone}` : ''}${e.type === 'plan' && e.at != null ? ` → ${fmt(e.at)}` : ''}${e.why ? `: ${e.why}` : ''}\n`;
    logN = S.trace.length; logEl.scrollTop = logEl.scrollHeight;
  }
}
setInterval(readout, 200);
readout();
G.igopogoGym = { clock, GYM_NOISE, skipToWindow, teleport, stateNow, clap: () => { clapLeft = GYM_NOISE.clap.time; }, get heard() { return lastHeard; } };
