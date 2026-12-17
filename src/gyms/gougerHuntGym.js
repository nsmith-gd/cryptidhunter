// #460 gyms/oro-medonte.html?hunt: the territorial Gouger, straight away. You stand in the woods beside a trunk, 15 m
// from the Gouger, which opens with its threat display and is then hostile: its first charge comes ~7 s later. A small
// panel reads out its phase, the distance, the time to its next charge and what it has done, with sliders
// for the charge interval, the charge speed and the hide-to-lose-it / lost-you times, and buttons to charge now or start
// over (top right, under the clock). Check: watch the display, then a charge; step behind the trunk as it sets up and it runs into it, dazed.
// #467 After that first charge it closes the gap: sliders for its trigger range, the distance it shadows you at, the length
// of the tell (snort, stamp, head down) and the cooldown between charges.
// #480 Readouts for the wind-up (its length, the one running now and the last) and the post-hit grace, with sliders.
// #481 Fighting back: raise the camera (1) and take a photo within 8 m while it winds up or charges and it breaks off;
// scroll to bait and click to drop one between you and it, and it goes to feed. The panel counts both.
const G = window.__game, { player, cryptids, map } = G;
const gouger = cryptids.cryptids.find((c) => c.profile.id === 'gouger');
const H = gouger?.hunt;

/** A spot in the woods: walkable, a trunk (or rock) 2-3.5 m off to one side, and a clear 15 m line to where the Gouger
 *  stands. Searched outward from where you are. */
function findArena(from, dist = 15) {
  const g = gouger.agent.grid;
  for (let r = 0; r < 120; r += 4) for (let a = 0; a < Math.PI * 2; a += Math.PI / Math.max(1, r / 4)) {
    const px = from.x + Math.cos(a) * r, pz = from.z + Math.sin(a) * r;
    if (!g.isWalkable(px, pz) || Math.hypot(px - G.HUNT.exit.x, pz - G.HUNT.exit.z) < 30) continue;   // well clear of the car (reaching it ends the hunt)
    let trunk = null;
    for (let k = 0; k < 16 && !trunk; k++) for (const tr of [2, 2.5, 3, 3.5]) {
      const b = k / 16 * Math.PI * 2, tx = px + Math.cos(b) * tr, tz = pz + Math.sin(b) * tr;
      if (!g.isWalkable(tx, tz) && g.lineClear(px, pz, px + Math.cos(b) * (tr - 1.2), pz + Math.sin(b) * (tr - 1.2))) { trunk = { x: tx, z: tz, b }; break; }
    }
    if (!trunk) continue;
    for (let k = 0; k < 12; k++) {   // the Gouger off at right angles to the trunk, so you can step behind it
      const b = trunk.b + Math.PI / 2 + (k % 2 ? 1 : -1) * Math.floor(k / 2) * 0.25 + (k >= 6 ? Math.PI : 0);
      const gx = px + Math.cos(b) * dist, gz = pz + Math.sin(b) * dist;
      // in plain view: nothing taller than knee height in the way (it's a low beast in the understory)
      let open = true;
      for (let i = 2; i <= 15 && open; i++) { const k = i / 15; const sx = px + (gx - px) * k, sz = pz + (gz - pz) * k;
        if ((map.flora?.coverAt?.(sx, sz, 0.8) ?? 0) > 0.35) open = false;
        if (map.heightAt(sx, sz) > map.heightAt(px, pz) + 0.6) open = false; }   // no rise of ground in the way (level-ish ground)
      if (open && g.isWalkable(gx, gz) && g.lineClear(px, pz, gx, gz) && Math.abs(map.heightAt(gx, gz) - map.heightAt(px, pz)) < 0.8) return { p: { x: px, z: pz }, g: { x: gx, z: gz }, trunk };
    }
  }
  return null;
}

export function startHunt() {
  if (!H) return null;
  const A = findArena(player.position) ?? findArena(map.landmarks?.meadow ?? player.position);
  if (!A) return null;
  player.position.set(A.p.x, map.heightAt(A.p.x, A.p.z), A.p.z);
  player.velocity?.set?.(0, 0, 0);
  player.yaw = Math.atan2(-(A.g.x - A.p.x), -(A.g.z - A.p.z)); player.pitch = 0;
  gouger.brain?.reset?.(); G.gymGouger.at(A.g.x, A.g.z); H.reset();
  gouger.p = { x: A.p.x, z: A.p.z }; gouger.playerDistance = 15;
  gouger.agent.heading = Math.atan2(-(A.p.x - A.g.x), -(A.p.z - A.g.z));
  H.enter('gym: you are in its territory', { firstCharge: 7 });   // the gym's first charge comes quickly
  G.huntArena = A;
  return A;
}

if (H) {
  const C = H.cfg, mid = { get v() { return (C.interval[0] + C.interval[1]) / 2; }, set v(x) { C.interval = [Math.max(3, x - 25), x + 25]; } };
  const SL = [['Charge interval (s, ±25)', mid, 'v', 10, 120, 1], ['Charge speed (m/s)', C.charge, 'speed', 3, 16, 0.5],
    ['Hide to lose it (s)', C, 'hideTime', 0.5, 10, 0.5], ['Lost you for (s)', C, 'lostTime', 3, 60, 1],
    ['Trigger range (m)', C.close, 'trigger', 4, 25, 0.5], ['Shadow distance (m)', C.close, 'keep', 4, 30, 0.5],
    ['Wind-up length (s, #480: 1.5+)', C, 'setup', 0.3, 3, 0.1], ['Post-hit grace (s, #480: 8+)', C, 'grace', 0, 20, 0.5], ['Charge cooldown (s)', C.close, 'cooldown', 1, 30, 0.5],
    ['Fire safe radius (m, #466)', C, 'fireRadius', 4, 30, 1]];
  const el = Object.assign(document.createElement('div'), { id: 'hunt-gym' });
  Object.assign(el.style, { position: 'fixed', top: '64px', right: '10px', zIndex: 14, background: 'rgba(10,8,6,0.82)',
    color: '#e8dcc8', font: '12px monospace', padding: '6px 10px', border: '1px solid #6a4a2a', borderRadius: '4px', width: '420px' });
  el.innerHTML = `<b style="color:#f0a040">GOUGER HUNT GYM (#460 #467 #480)</b> <span style="color:#998">Esc for the mouse</span><div id="hg-ro" style="white-space:pre;margin:4px 0"></div>
${SL.map(([n, o, k, a, b, s], i) => `<label style="display:flex;gap:6px;align-items:center"><span style="flex:1">${n}</span><input type="range" data-i="${i}" min="${a}" max="${b}" step="${s}" value="${o[k]}" style="width:120px"><span id="hg-v${i}" style="width:34px">${o[k]}</span></label>`).join('')}
<button id="hg-charge">Charge now</button> <button id="hg-close">Close in now</button> <button id="hg-reset">Start over (display, 15 m)</button>`;
  document.body.append(el);
  el.addEventListener('input', (e) => { const i = e.target.dataset.i; if (i == null) return; const [, o, k] = SL[i]; o[k] = +e.target.value; el.querySelector(`#hg-v${i}`).textContent = e.target.value; });
  el.addEventListener('click', (e) => {
    if (e.target.id === 'hg-charge' && H.phase === 'shadow') H.next = 0;
    if (e.target.id === 'hg-reset') startHunt();
    if (e.target.id === 'hg-close') H.closeIn('gym');
  });
  for (const t of ['mousedown', 'click', 'keydown']) el.addEventListener(t, (e) => e.stopPropagation());
  const ro = el.querySelector('#hg-ro');
  setInterval(() => {
    const d = Math.hypot(gouger.agent.x - player.position.x, gouger.agent.z - player.position.z);
    ro.textContent = `phase  ${H.phase ?? 'not hostile'}  (${gouger.state})  ${H.close ? 'CLOSING IN' : 'hanging back'}\ndistance  ${d.toFixed(1)} m    next charge  ${H.toCharge != null ? `${H.toCharge.toFixed(1)} s` : '-'}`
      + `\ncharges ${H.charges}  dazed ${H.dazes}  hits ${H.hits}   hidden ${H.hidden.toFixed(1)} / ${C.hideTime} s  not fooled ${H.notFooled}`
      + `\nflash startles ${H.startles ?? 0} (recharge ${(G.flashStartle?.recharge ?? 0).toFixed(1)} s)  baits taken ${H.baitsTaken ?? 0}  bait carried ${G.bait?.carried ?? 0}`
      + `\nwind-up  ${C.setup.toFixed(1)} s${H.phase === 'setup' ? ` (now ${H.windup.toFixed(1)} s in)` : ''}  last ${H.lastWindup != null ? `${H.lastWindup.toFixed(2)} s` : '-'}    post-hit grace  ${C.grace} s  ${H.grace > 0 ? `CIRCLING ${H.grace.toFixed(1)} s left` : 'over'}`   // #480
      + `\nlast  ${H.log.at(-1) ? `${H.log.at(-1).to}: ${H.log.at(-1).why}` : '-'}`;
  }, 150);
  // Into it as soon as you click into the game (the map and the Gouger are placed by then)
  document.getElementById('overlay')?.addEventListener('click', () => setTimeout(startHunt, 300), { once: true });
  G.huntGym = { startHunt, findArena, hunt: H };
}
