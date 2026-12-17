// #473 The Oro-Medonte gym's FOREST LOD section: the tree level-of-detail distances live (near end: where full trees
// start handing over to cards; band width: each crossfade's length; mid->far start; far cull: the far cards' reach on the
// ground, stretched 1.8x on the fire tower deck; far dissolve: the band they fade out over before it), a toggle that tints
// each tier (full trees amber, mid cards blue, far cards pink), the four fire-tower deck views, and a readout of draw
// calls and frame time (2 s rolling average and worst, and the worst since the last reset) against the 60 fps budget.

export const FRAME_BUDGET_MS = 16.6;
const FIELDS = [['near', 'Near end (m)', 20, 140, 1], ['band', 'Band width (m)', 2, 60, 1], ['far', 'Mid → far start (m)', 60, 260, 1], ['cull', 'Far cull (m)', 120, 600, 5], ['end', 'Far dissolve (m)', 5, 120, 1]];
// The deck's four compass views: standing at that side's rail, facing out (yaw: the view looks along -sin, -cos).
export const DECK_VIEWS = [['N', 0, -1, 0], ['E', 1, 0, -Math.PI / 2], ['S', 0, 1, Math.PI], ['W', -1, 0, Math.PI / 2]];

export function buildForestLodPanel(G, panel, { goDeck } = {}) {
  const cull = G.kitCull;
  const sec = document.createElement('div'); sec.id = 'forest-lod';
  if (!cull?.setLod) { sec.innerHTML = '<h3>FOREST LOD (#473)</h3><div class="hint">No impostors in this run (?nolod or ?nocull).</div>'; panel.append(sec); return null; }
  const cfg = cull.lodConfig();
  sec.innerHTML = `<h3>FOREST LOD (#473)</h3>
${FIELDS.map(([k, n, a, b, st]) => `<label><span>${n}</span><span id="fl-v-${k}">${cfg[k]}</span><input type="range" min="${a}" max="${b}" step="${st}" value="${cfg[k]}" data-fl="${k}"></label>`).join('')}
<button id="fl-tint">Tint tiers: off</button><button id="fl-reset">Worst: reset</button>${DECK_VIEWS.map(([n]) => `<button data-deck="${n}">Deck ${n}</button>`).join('')}
<div class="hint">Tint: full trees amber, near cards blue, far cards pink. Deck buttons stand you at that rail of the fire tower.</div>
<div class="ro" id="fl-ro"></div>`;
  panel.append(sec);
  sec.addEventListener('input', (e) => {
    const k = e.target.dataset.fl; if (!k) return;
    const now = cull.setLod({ ...cull.lodConfig(), [k]: Number(e.target.value) });
    for (const [f] of FIELDS) { sec.querySelector(`#fl-v-${f}`).textContent = now[f]; const inp = sec.querySelector(`[data-fl="${f}"]`); if (Number(inp.value) !== now[f]) inp.value = now[f]; }
  });
  const st = { worst: 0 };
  sec.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'fl-tint') { cull.setTint(!cull.tinted); b.classList.toggle('on', cull.tinted); b.textContent = `Tint tiers: ${cull.tinted ? 'on' : 'off'}`; }
    if (b.id === 'fl-reset') st.worst = 0;
    if (b.dataset.deck && goDeck) { goDeck(DECK_VIEWS.find((v) => v[0] === b.dataset.deck)); st.worst = 0; }
  });
  const ro = sec.querySelector('#fl-ro'), ts = []; let last = 0, shown = 0;
  const tick = (t) => {
    if (last) { const dt = t - last; ts.push([t, dt]); while (ts.length && t - ts[0][0] > 2000) ts.shift(); if (ts.length > 20) st.worst = Math.max(st.worst, dt); }
    last = t;
    if (t - shown > 300 && ts.length && sec.offsetParent !== null) {
      shown = t;
      const ms = ts.map((x) => x[1]), avg = ms.reduce((a, b) => a + b, 0) / ms.length, worst = Math.max(...ms), k = cull.stats, fs = G.frameStats ?? {};
      const tiers = (cull.tiers ?? []).map((x) => `${x.mesh.name.replace('lod-', '')} ${(cull.items.find((i) => i.im === x.mesh)?.twin.count ?? 0)}`).join(' · ');
      ro.textContent = `draw calls ${fs.calls ?? '-'} · ${((fs.tris ?? 0) / 1e6).toFixed(2)} M tris\nframe ${avg.toFixed(1)} ms avg (2 s) · worst ${worst.toFixed(0)} ms (2 s) · ${st.worst.toFixed(0)} ms since reset\nbudget ${FRAME_BUDGET_MS} ms: ${avg <= FRAME_BUDGET_MS ? 'OK' : 'OVER'}\ncards: ${tiers}\nreach ${k?.reach ?? '-'} m · kit drawn ${k?.drawn ?? '-'}`;
      ro.style.color = avg <= FRAME_BUDGET_MS ? '#a0f0a0' : '#ffa080';
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  G.forestLod = { st, ro };
  return sec;
}
