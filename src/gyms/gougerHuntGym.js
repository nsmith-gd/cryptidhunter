// #460 gyms/oro-medonte.html?hunt: the territorial Gouger, straight away. You stand in the woods beside a trunk, 15 m
// from the Gouger, which opens with its threat display and is then hostile: its first charge comes ~7 s later. A small
// panel (top centre) reads out its phase, the distance, the time to its next charge and what it has done, with sliders
// for the charge interval, the charge speed and the hide-to-lose-it / lost-you times, and buttons to charge now or start
// over. Check: watch the display, then a charge; step behind the trunk as it sets up and it runs into it, dazed.
const G = window.__game, { player, cryptids, map } = G;
const gouger = cryptids.cryptids.find((c) => c.profile.id === 'gouger');
const H = gouger?.hunt;

/** A spot in the woods: walkable, a trunk (or rock) 2-3.5 m off to one side, and a clear 15 m line to where the Gouger
 *  stands. Searched outward from where you are. */
function findArena(from, dist = 15) {
  const g = gouger.agent.grid;
  for (let r = 0; r < 120; r += 4) for (let a = 0; a < Math.PI * 2; a += Math.PI / Math.max(1, r / 4)) {
    const px = from.x + Math.cos(a) * r, pz = from.z + Math.sin(a) * r;
    if (!g.isWalkable(px, pz)) continue;
    let trunk = null;
    for (let k = 0; k < 16 && !trunk; k++) for (const tr of [2, 2.5, 3, 3.5]) {
      const b = k / 16 * Math.PI * 2, tx = px + Math.cos(b) * tr, tz = pz + Math.sin(b) * tr;
      if (!g.isWalkable(tx, tz) && g.lineClear(px, pz, px + Math.cos(b) * (tr - 1.2), pz + Math.sin(b) * (tr - 1.2))) { trunk = { x: tx, z: tz, b }; break; }
    }
    if (!trunk) continue;
    for (let k = 0; k < 12; k++) {   // the Gouger off at right angles to the trunk, so you can step behind it
      const b = trunk.b + Math.PI / 2 + (k % 2 ? 1 : -1) * Math.floor(k / 2) * 0.25 + (k >= 6 ? Math.PI : 0);
      const gx = px + Math.cos(b) * dist, gz = pz + Math.sin(b) * dist;
      if (g.isWalkable(gx, gz) && g.lineClear(px, pz, gx, gz) && Math.abs(map.heightAt(gx, gz) - map.heightAt(px, pz)) < 5) return { p: { x: px, z: pz }, g: { x: gx, z: gz }, trunk };
    }
  }
  return null;
}

export function startHunt() {
  if (!H) return null;
  const A = findArena(player.position);
  if (!A) return null;
  player.position.set(A.p.x, map.heightAt(A.p.x, A.p.z), A.p.z);
  player.velocity?.set?.(0, 0, 0);
  player.yaw = Math.atan2(-(A.g.x - A.p.x), -(A.g.z - A.p.z)); player.pitch = 0;
  gouger.brain?.reset?.(); G.gymGouger.at(A.g.x, A.g.z); H.reset();
  gouger.p = { x: A.p.x, z: A.p.z }; gouger.playerDistance = 15;
  gouger.agent.heading = Math.atan2(-(A.p.x - A.g.x), -(A.p.z - A.g.z));
  const first = H.cfg.firstCharge; H.cfg.firstCharge = [6, 8];   // the gym's first charge comes quickly
  H.enter('gym: you are in its territory'); H.cfg.firstCharge = first;
  G.huntArena = A;
  return A;
}

if (H) {
  const C = H.cfg, mid = { get v() { return (C.interval[0] + C.interval[1]) / 2; }, set v(x) { C.interval = [Math.max(3, x - 25), x + 25]; } };
  const SL = [['Charge interval (s, ±25)', mid, 'v', 10, 120, 1], ['Charge speed (m/s)', C.charge, 'speed', 3, 16, 0.5],
    ['Hide to lose it (s)', C, 'hideTime', 0.5, 10, 0.5], ['Lost you for (s)', C, 'lostTime', 3, 60, 1]];
  const el = Object.assign(document.createElement('div'), { id: 'hunt-gym' });
  Object.assign(el.style, { position: 'fixed', top: '64px', left: '50%', transform: 'translateX(-50%)', zIndex: 14, background: 'rgba(10,8,6,0.82)',
    color: '#e8dcc8', font: '12px monospace', padding: '6px 10px', border: '1px solid #6a4a2a', borderRadius: '4px', width: '420px' });
  el.innerHTML = `<b style="color:#f0a040">GOUGER HUNT GYM (#460)</b> <span style="color:#998">Esc for the mouse</span><div id="hg-ro" style="white-space:pre;margin:4px 0"></div>
${SL.map(([n, o, k, a, b, s], i) => `<label style="display:flex;gap:6px;align-items:center"><span style="flex:1">${n}</span><input type="range" data-i="${i}" min="${a}" max="${b}" step="${s}" value="${o[k]}" style="width:120px"><span id="hg-v${i}" style="width:34px">${o[k]}</span></label>`).join('')}
<button id="hg-charge">Charge now</button> <button id="hg-reset">Start over (display, 15 m)</button>`;
  document.body.append(el);
  el.addEventListener('input', (e) => { const i = e.target.dataset.i; if (i == null) return; const [, o, k] = SL[i]; o[k] = +e.target.value; el.querySelector(`#hg-v${i}`).textContent = e.target.value; });
  el.addEventListener('click', (e) => {
    if (e.target.id === 'hg-charge' && H.phase === 'shadow') H.next = 0;
    if (e.target.id === 'hg-reset') startHunt();
  });
  for (const t of ['mousedown', 'click', 'keydown']) el.addEventListener(t, (e) => e.stopPropagation());
  const ro = el.querySelector('#hg-ro');
  setInterval(() => {
    const d = Math.hypot(gouger.agent.x - player.position.x, gouger.agent.z - player.position.z);
    ro.textContent = `phase  ${H.phase ?? 'not hostile'}  (${gouger.state})\ndistance  ${d.toFixed(1)} m    next charge  ${H.toCharge != null ? `${H.toCharge.toFixed(1)} s` : '-'}`
      + `\ncharges ${H.charges}  dazed ${H.dazes}  hits ${H.hits}   hidden ${H.hidden.toFixed(1)} / ${C.hideTime} s`
      + `\nlast  ${H.log.at(-1) ? `${H.log.at(-1).to}: ${H.log.at(-1).why}` : '-'}`;
  }, 150);
  // Into it as soon as you click into the game (the map and the Gouger are placed by then)
  document.getElementById('overlay')?.addEventListener('click', () => setTimeout(startHunt, 300), { once: true });
  G.huntGym = { startHunt, findArena, hunt: H };
}
