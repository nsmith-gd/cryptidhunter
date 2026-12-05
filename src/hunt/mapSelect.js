// Map / target selection (L1). The start screen lists the hunting grounds; each has a target
// cryptid. Unlocks (#101, GDD 6.4/7.1): the next destination opens after a successful extraction
// from the previous one plus its target's Documented research milestone, and only while you can
// afford the trip. Picking an unlocked map remembers it at base camp and reloads into it.
// (`?map=` in the address is a developer override and skips locks.)
import { unlockStatus } from '../research/dossier.js';
import { installPixelType } from '../ui/pixelType.js';

export const MAP_CHOICES = [
  // Level 9 (#147, GDD 1.5 L09): the Pine Barrens, $15,000 trip. Greybox; reachable with ?map=pinebarrens
  // (unlock follows the career like every level: after Point Pleasant's Mothman).
  { id: 'pinebarrens', name: 'Pine Barrens', target: 'Jersey Devil', level: 9, tripCents: 1500000,
    after: { map: 'pointpleasant', mapName: 'Point Pleasant', species: 'mothman', speciesName: 'Mothman' },
    blurb: 'Flat sand and pitch pines. Something patrols the open sky: stay under the canopy, and keep your light low.' },
  { id: 'forest', name: 'Pine Hollow Forest', target: 'Bigfoot', level: 1,
    blurb: 'Dense night pines, a creek and a ridge. Bigfoot beds down past the ridge.' },
  // Level 2 (#129, GDD 6.2): a daylight trip into the Oro-Medonte hills, $75 operating cost.
  { id: 'oromedonte', name: 'Oro-Medonte Woods', target: 'Sidehill Gouger', level: 2, tripCents: 7500,
    after: { map: 'forest', mapName: 'Pine Hollow', species: 'bigfoot', speciesName: 'Bigfoot' },
    blurb: 'Rolling hills, a lake and one trail from the car. Back before dusk, or find your way in the dark.' },
  // Trip cost $40 is a placeholder until the economy defines L02's operating cost (assumption).
  { id: 'swamp', name: 'Blackwater Swamp', target: 'Mothman', level: 2, tripCents: 4000,
    after: { map: 'forest', mapName: 'Pine Hollow', species: 'bigfoot', speciesName: 'Bigfoot' },
    blurb: 'Boardwalks over black water and the old bridge. Something circles overhead.' },
];

export const TARGET_BY_MAP = { test: 'Bigfoot', forest: 'Bigfoot', swamp: 'Mothman', oromedonte: 'Sidehill Gouger', simcoe: 'Igopogo', l05: 'Mugwump', ozark: 'Ozark Howler', pointpleasant: 'Mothman', pinebarrens: 'Jersey Devil', cobaltgym: 'Old Yellow Top' };   // simcoe: L03 greybox, ?map=simcoe (#135)

/** What the unlock rule reads from base camp. */
export function unlockContext(camp) {
  return { research: camp.state.research, extractedFrom: camp.state.extractedFrom ?? [], moneyCents: Math.round((camp.state.money ?? 0) * 100) };
}
export function isUnlocked(choice, ctx) { return unlockStatus(choice, ctx).open; }

/**
 * Which map to load: the address wins (dev override), then base camp's remembered choice if it's
 * still unlocked, else the default test yard.
 */
export function resolveMap(search, camp) {
  const url = new URLSearchParams(search).get('map');
  if (url) return url;
  const saved = MAP_CHOICES.find((c) => c.id === camp.state.map);
  return saved && isUnlocked(saved, unlockContext(camp)) ? saved.id : 'test';
}

/**
 * #307 The case board look (the apartment's palette and type): a cork board in its frame, each hunting ground
 * a paper card pinned to it. Locked ones are greyed cards that still say what opens them.
 * #308 The hub type treatment (src/ui/pixelType.js): Tiny5 body, Silkscreen headings and labels, Press Start 2P
 * numbers, at whole multiples of the pixel unit --pt-u. The cards sit square (tilted text can't land on whole
 * pixels) and every colour pair is at least 4.5:1, the locked cards included.
 */
export const CASE_BOARD_CSS = `
#map-picker { position: relative; left: 50%; width: min(calc(var(--pt-u) * 340), 94vw); margin: 0 0 calc(var(--pt-u) * 6) calc(min(calc(var(--pt-u) * 340), 94vw) / -2);
  box-sizing: border-box; padding: calc(var(--pt-u) * 5) calc(var(--pt-u) * 5) calc(var(--pt-u) * 6); text-align: left;
  font: var(--pt-body) / var(--pt-lh-tight) 'CH Tiny5', monospace; color: #3a2814; font-synthesis: none; -webkit-font-smoothing: none;
  background-color: #6a4a28;
  background-image: radial-gradient(#8a6010 1px, transparent 1.5px), radial-gradient(#3a2a1a 1px, transparent 1.5px);
  background-size: 7px 7px, 11px 11px; background-position: 0 0, 3px 5px;
  border: calc(var(--pt-u) * 3) solid #3a2814; box-shadow: inset 0 0 0 var(--pt-u) #a07a48, 0 0 0 var(--pt-u) #0c0b1e, calc(var(--pt-u) * 2) calc(var(--pt-u) * 2) 0 #0c0b1e; }
#map-picker b { font-weight: normal; }
#map-picker .cb-head { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 0 calc(var(--pt-u) * 4); margin: 0 0 calc(var(--pt-u) * 5); padding: var(--pt-u) calc(var(--pt-u) * 4);
  background: #e0dcd0; color: #3a2814; font: 700 var(--pt-head) / calc(var(--pt-head) * 1.5) 'CH Silkscreen', monospace; box-shadow: var(--pt-u) var(--pt-u) 0 #3a2a1a; }
#map-picker .cb-head small { font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; color: #6a4a28; }
#map-picker .cb-head .cb-num { font: var(--pt-num) / var(--pt-lh) 'CH Press Start 2P', monospace; color: #3a2814; margin-left: var(--pt-u); }
#map-picker .cb-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(calc(var(--pt-u) * 120), 1fr)); gap: calc(var(--pt-u) * 5); }
#map-picker button.cb-card { position: relative; display: flex; flex-direction: column; align-items: flex-start; justify-content: flex-start; width: 100%; text-align: left; font: inherit; padding: calc(var(--pt-u) * 5) calc(var(--pt-u) * 4) calc(var(--pt-u) * 4);
  cursor: pointer; border: 0; border-bottom: var(--pt-u) solid #a07a48; background: #e0dcd0; color: #6a4a28; box-shadow: var(--pt-u) var(--pt-u) 0 #3a2a1a; }
#map-picker button.cb-card::before { content: ''; position: absolute; left: 50%; top: calc(var(--pt-u) * -2); width: calc(var(--pt-u) * 4); height: calc(var(--pt-u) * 4); margin-left: calc(var(--pt-u) * -2);
  background: #7a2018; box-shadow: inset calc(var(--pt-u) * -1) calc(var(--pt-u) * -1) 0 #4a0e14, inset var(--pt-u) var(--pt-u) 0 #e07050, var(--pt-u) var(--pt-u) 0 #3a2a1a; }
#map-picker button.cb-card b { display: block; color: #0c0b1e; font: 700 var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; }
#map-picker button.cb-card .cb-blurb { display: block; color: #3a2814; margin-top: calc(var(--pt-u) * 2); }
#map-picker button.cb-card .cb-tag { display: inline-block; margin-top: calc(var(--pt-u) * 3); padding: 0 calc(var(--pt-u) * 2); font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; }
#map-picker button.cb-card.here { background: #fff2c0; outline: var(--pt-u) solid #f0b040; }
#map-picker button.cb-card.here .cb-tag { background: #f0b040; color: #3a2814; }
#map-picker button.cb-card:not(:disabled):hover, #map-picker button.cb-card:not(:disabled):focus { outline: var(--pt-u) solid #c89a20; }
#map-picker button.cb-card:disabled { cursor: not-allowed; background: #8a88a8; color: #141a40; border-bottom-color: #5a5ab0; }
#map-picker button.cb-card:disabled::before { background: #5a5ab0; box-shadow: inset calc(var(--pt-u) * -1) calc(var(--pt-u) * -1) 0 #2a1a6a, inset var(--pt-u) var(--pt-u) 0 #b0a8e0, var(--pt-u) var(--pt-u) 0 #3a2a1a; }
#map-picker button.cb-card:disabled b, #map-picker button.cb-card:disabled .cb-blurb { color: #141a40; }
#map-picker button.cb-card:disabled .cb-tag { display: block; background: #141a40; color: #e0dcd0; font: var(--pt-body) / var(--pt-lh-tight) 'CH Tiny5', monospace; padding: var(--pt-u) calc(var(--pt-u) * 2); }
`;

/** "CHOOSE YOUR HUNT" panel on the start screen. onPick(id) is called for an unlocked map. */
export function showMapPicker({ current, ctx, onPick, root = document.querySelector('#overlay > div') }) {
  if (!root) return null;
  installPixelType();
  if (!document.getElementById('case-board-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'case-board-css', textContent: CASE_BOARD_CSS }));
  const el = document.createElement('div');
  el.id = 'map-picker';
  el.innerHTML = `<div class="cb-head">CHOOSE YOUR HUNT <small>case board · credibility <b class="cb-num">${ctx.research?.credibility ?? 0}</b></small></div><div class="cb-grid">` + MAP_CHOICES.map((c) => {
    const st = unlockStatus(c, ctx), open = st.open, here = c.id === current;
    return `<button data-id="${c.id}" class="cb-card${here ? ' here' : ''}" ${open ? '' : 'disabled'}>` +
      `<b>${c.name}</b>target: ${c.target}<span class="cb-blurb">${c.blurb}</span>` +
      (here ? '<span class="cb-tag">✓ selected</span>' : '') +
      (open ? '' : `<span class="cb-tag">🔒 needs ${st.reasons.join(' + ')}</span>`) + `</button>`;
  }).join('') + '</div>';
  el.addEventListener('click', (e) => {
    e.stopPropagation();                       // don't start the hunt
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.id !== current) onPick?.(b.dataset.id);
  });
  const after = root.querySelector('#camp-panel');
  if (after) after.after(el); else root.prepend(el);
  return el;
}
