// Map / target selection (L1). The start screen lists the hunting grounds; each has a target
// cryptid. Unlocks (#101, GDD 6.4/7.1): the next destination opens after a successful extraction
// from the previous one plus its target's Documented research milestone, and only while you can
// afford the trip. Picking an unlocked map remembers it at base camp and reloads into it.
// (`?map=` in the address is a developer override and skips locks.)
import { unlockStatus } from '../research/dossier.js';
import { HUB_TYPE_CSS, HUB_SURFACES as S } from '../ui/hubType.js';   // #308 the hub screens' shared type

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
 * #308 The shared hub type (ui/hubType.js): Hub Pixel at whole-pixel sizes, cards square to the screen (a rotated
 * pixel font blurs), text only on the paper, cream, locked and tag surfaces' inks, and the board wider than the start
 * panel so two cards fit side by side at the bigger type.
 */
const PA = S.paper.ink, CR = S.cream.ink, LK = S.locked.ink, TG = S.tag.ink;
export const CASE_BOARD_CSS = HUB_TYPE_CSS + `
#map-picker { margin: 0 calc(50% - min(560px, 47vw)) 16px; padding: 14px 16px 18px; text-align: left; color: ${PA.text};
  background-color: #6a4a28;
  background-image: radial-gradient(#8a6010 1px, transparent 1.5px), radial-gradient(#3a2a1a 1px, transparent 1.5px);
  background-size: 7px 7px, 11px 11px; background-position: 0 0, 3px 5px;
  border: 8px solid #3a2814; box-shadow: inset 0 0 0 2px #a07a48, 0 0 0 2px #0c0b1e, 6px 6px 0 #0c0b1e; }
#map-picker .cb-head { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px; margin: 0 0 14px; padding: 6px 12px; background: ${S.paper.panel}; color: ${PA.head};
  box-shadow: 4px 4px 0 #3a2a1a; }
#map-picker .cb-head small { color: ${PA.label}; }
#map-picker .cb-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 420px), 1fr)); gap: 18px 16px; }
#map-picker button.cb-card { position: relative; display: block; align-self: start; width: 100%; text-align: left; padding: 16px 14px 12px;
  cursor: pointer; border: 0; border-bottom: 4px solid #a07a48; background: ${S.paper.panel}; color: ${PA.text}; box-shadow: 4px 4px 0 #3a2a1a; }
#map-picker button.cb-card::before { content: ''; position: absolute; left: 50%; top: -6px; width: 12px; height: 12px; margin-left: -6px;
  background: #7a2018; box-shadow: inset -2px -2px 0 #4a0e14, inset 2px 2px 0 #e07050, 2px 2px 0 #3a2a1a; }
#map-picker button.cb-card b { color: ${PA.head}; }
#map-picker button.cb-card .cb-blurb { display: block; color: ${PA.dim}; margin-top: 6px; }
#map-picker button.cb-card .cb-tag { display: inline-block; margin-top: 8px; padding: 0 6px; letter-spacing: var(--hp); }
#map-picker button.cb-card.here { background: ${S.cream.panel}; outline: 4px solid #f0b040; color: ${CR.text}; }
#map-picker button.cb-card.here b { color: ${CR.head}; } #map-picker button.cb-card.here .cb-blurb { color: ${CR.dim}; }
#map-picker button.cb-card.here .cb-tag { background: ${S.amber.panel}; color: ${S.amber.ink.text}; }
#map-picker button.cb-card:not(:disabled):hover, #map-picker button.cb-card:not(:disabled):focus { outline: 4px solid #c89a20; }
#map-picker button.cb-card:disabled { cursor: not-allowed; background: ${S.locked.panel}; color: ${LK.text}; border-bottom-color: #5a5ab0; }
#map-picker button.cb-card:disabled::before { background: #5a5ab0; box-shadow: inset -2px -2px 0 #2a1a6a, inset 2px 2px 0 #b0a8e0, 2px 2px 0 #3a2a1a; }
#map-picker button.cb-card:disabled b { color: ${LK.text}; } #map-picker button.cb-card:disabled .cb-blurb { color: ${LK.dim}; }
#map-picker button.cb-card:disabled .cb-tag { display: block; background: ${S.tag.panel}; color: ${TG.text}; letter-spacing: 0; padding: 4px 8px; }
`;

/** "CHOOSE YOUR HUNT" panel on the start screen. onPick(id) is called for an unlocked map. */
export function showMapPicker({ current, ctx, onPick, root = document.querySelector('#overlay > div') }) {
  if (!root) return null;
  if (!document.getElementById('case-board-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'case-board-css', textContent: CASE_BOARD_CSS }));
  const el = document.createElement('div');
  el.id = 'map-picker'; el.className = 'hub-type';
  el.innerHTML = `<div class="cb-head"><span class="ht-head">CHOOSE YOUR HUNT</span> <small>case board · credibility ${ctx.research?.credibility ?? 0}</small></div><div class="cb-grid">` + MAP_CHOICES.map((c) => {
    const st = unlockStatus(c, ctx), open = st.open, here = c.id === current;
    return `<button data-id="${c.id}" class="cb-card${here ? ' here' : ''}" ${open ? '' : 'disabled'}>` +
      `<b>${c.name}</b> — target: ${c.target}<span class="cb-blurb">${c.blurb}</span>` +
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
