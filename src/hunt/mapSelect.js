// Map / target selection (L1). The start screen lists the hunting grounds; each has a target
// cryptid. Unlocks (#101, GDD 6.4/7.1): the next destination opens after a successful extraction
// from the previous one plus its target's Documented research milestone, and only while you can
// afford the trip. Picking an unlocked map remembers it at base camp and reloads into it.
// (`?map=` in the address is a developer override and skips locks.)
import { unlockStatus } from '../research/dossier.js';
import { STARTER_BOUNTIES } from './bounties.js';
import { EXPEDITION } from './expedition.js';
import { pixelIcon, TARGET_ICON } from '../ui/pixelIcons.js';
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
  // #339 it opens once Level 1 (the Cabbagetown tunnels) is cleared: the editor's lead on the accepted debrief
  { id: 'oromedonte', name: 'Oro-Medonte Woods', target: 'Sidehill Gouger', level: 2, tripCents: 7500,
    after: { l01: true, mapName: 'Level 1' },
    blurb: 'Rolling hills, a lake and one trail from the car. You arrive at 5:30 PM; the Gouger comes out after sunset. Back by dark, or find your way by flashlight.' },   // #421
  // Trip cost $40 is a placeholder until the economy defines L02's operating cost (assumption).
  { id: 'swamp', name: 'Blackwater Swamp', target: 'Mothman', level: 2, tripCents: 4000,
    after: { map: 'forest', mapName: 'Pine Hollow', species: 'bigfoot', speciesName: 'Bigfoot' },
    blurb: 'Boardwalks over black water and the old bridge. Something circles overhead.' },
];

// #447 Levels reached only from the Developer page for now (not on the map list): their trip cost and name.
export const DEV_TRIPS = { simcoe: { name: 'Lake Simcoe', tripCents: 15000 } };
/** The operating cost (cents) and name of a trip to mapId: the map list, then the dev-only levels. */
export function tripFor(mapId) { const c = MAP_CHOICES.find((m) => m.id === mapId) ?? DEV_TRIPS[mapId]; return c ? { name: c.name, tripCents: c.tripCents } : null; }

export const TARGET_BY_MAP = { test: 'Bigfoot', forest: 'Bigfoot', swamp: 'Mothman', oromedonte: 'Sidehill Gouger', simcoe: 'Igopogo', l05: 'Mugwump', ozark: 'Ozark Howler', pointpleasant: 'Mothman', pinebarrens: 'Jersey Devil', cobaltgym: 'Old Yellow Top' };   // simcoe: L03 greybox, ?map=simcoe (#135)

/** What the unlock rule reads from base camp. */
export function unlockContext(camp) {
  return { research: camp.state.research, extractedFrom: camp.state.extractedFrom ?? [], moneyCents: Math.round((camp.state.money ?? 0) * 100), l01Cleared: !!camp.state.l01?.cleared };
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
 * #316 The hunt list as cards on a computer screen (the same cards the desk computer's HUNTS app can show): each card
 * is the target's picture, its name in big type, where it is, the trip cost, the top payout on the bounty board, and
 * either a lock with a short reason ('Finish Pine Hollow') or 'Selected'. The longer briefing sits behind 'More'.
 * Type from src/ui/pixelType.js at whole multiples of the pixel unit --pt-u; every colour pair is 4.5:1 or better on
 * its solid panel.
 */
const money = (cents) => `$${Math.round(cents / 100).toLocaleString('en-CA')}`;
/** The biggest bounty bonus on offer for a target, in cents (0 when the board has none for it). */
export function topPayoutCents(target) {
  const id = String(target).toLowerCase();
  return Math.max(0, ...STARTER_BOUNTIES.filter((b) => b.cryptid === id).map((b) => b.bonus * 100));
}
/** One short reason a hunt is locked: the first thing that opens it. */
export function shortLock(choice, st) {
  const r = st.reasons[0]; if (!r) return '';
  if (/Level 1/.test(r)) return 'Clear Level 1';
  if (/extraction/.test(r)) return `Finish ${choice.after?.mapName ?? 'the last hunt'}`;
  if (/Documented/.test(r)) return `Document ${choice.after?.speciesName ?? 'the target'}`;
  const m = r.match(/\$[\d,]+/); return m ? `Need ${m[0]}` : r;
}
/** The card view model for every hunting ground. */
export function huntCards({ current, ctx }) {
  return MAP_CHOICES.map((c) => {
    const st = unlockStatus(c, ctx), pay = topPayoutCents(c.target);
    return { id: c.id, place: c.name, target: c.target, icon: TARGET_ICON[c.target] ?? 'unknown', open: st.open, here: c.id === current,
      trip: money(c.tripCents ?? EXPEDITION.tripCents), pay: pay ? money(pay) : '—', lock: st.open ? '' : shortLock(c, st), blurb: c.blurb };
  });
}
/** The cards as HTML (no wrapper): buttons carry data-id; locked ones are disabled. */
export function renderHuntCards({ current, ctx }) {
  return huntCards({ current, ctx }).map((k) => `<div class="hc-card${k.here ? ' here' : ''}${k.open ? '' : ' locked'}">` +
    `<button class="hc-pick" data-id="${k.id}" ${k.open ? '' : 'disabled'}>${pixelIcon(k.icon, { cls: 'hc-pic', label: k.target })}` +
    `<span class="hc-txt"><span class="hc-name">${k.target}</span><span class="hc-place">${k.place}</span>` +
    `<span class="hc-stats"><span>TRIP <b>${k.trip}</b></span><span>TOP PAY <b>${k.pay}</b></span></span>` +
    (k.open ? (k.here ? '<span class="hc-tag">✓ SELECTED</span>' : '<span class="hc-tag go">PICK</span>') : `<span class="hc-lock">${pixelIcon('lock', { cls: 'hc-lk' })}${k.lock}</span>`) +
    `</span></button><details class="hc-more"><summary>More</summary><p>${k.blurb}</p></details></div>`).join('');
}

const U = (n) => `calc(var(--pt-u) * ${n})`;
export const HUNT_CARDS_CSS = `
.hunt-screen { box-sizing: border-box; text-align: left; color: #e0dcd0; font: var(--pt-body) / var(--pt-lh) 'CH Tiny5', monospace;
  background: #141a40; border: ${U(3)} solid #3a2814; box-shadow: inset 0 0 0 ${U(1)} #6a4a28, 0 0 0 ${U(1)} #0c0b1e, ${U(2)} ${U(2)} 0 #0c0b1e; padding: ${U(4)}; }
.hunt-screen b { font-weight: normal; }
.hunt-screen .hs-bar { display: flex; justify-content: space-between; align-items: baseline; gap: ${U(4)}; margin: 0 0 ${U(4)}; padding: ${U(1)} ${U(3)};
  background: #0c0b1e; color: #f0b040; font: 700 var(--pt-head) / calc(var(--pt-head) * 1.25) 'CH Silkscreen', monospace; }
.hunt-screen .hs-bar small { font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; color: #b0a8e0; white-space: nowrap; }
.hunt-screen .hs-bar small b { font: var(--pt-num) / var(--pt-lh) 'CH Press Start 2P', monospace; color: #fff2c0; margin-left: ${U(1)}; }
.hunt-screen .hs-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, ${U(150)}), 1fr)); gap: ${U(4)}; align-items: start; }
.hc-card { display: flex; flex-direction: column; background: #0c0b1e; border: ${U(1)} solid #5a5ab0; }
.hc-card.here { border-color: #f0b040; box-shadow: 0 0 0 ${U(1)} #f0b040; }
.hc-card .hc-pick { display: flex; gap: ${U(4)}; align-items: flex-start; width: 100%; text-align: left; font: inherit; color: inherit; background: none; border: 0; padding: ${U(3)}; cursor: pointer; }
.hc-card .hc-pick:not(:disabled):hover, .hc-card .hc-pick:not(:disabled):focus { background: #1f3590; outline: none; }
.hc-card .hc-pick:disabled { cursor: not-allowed; }
.hc-card .hc-pic { flex: none; width: ${U(24)}; height: ${U(24)}; border: ${U(1)} solid #2a1a6a; }
.hc-card .hc-txt { display: flex; flex-direction: column; min-width: 0; gap: ${U(1)}; }
.hc-card .hc-name { font: 700 var(--pt-big) / calc(var(--pt-big) * 1.1) 'CH Silkscreen', monospace; color: #fff2c0; overflow-wrap: anywhere; }
.hc-card .hc-place { font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; color: #b0a8e0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hc-card .hc-stats { display: flex; flex-wrap: wrap; gap: 0 ${U(6)}; font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; color: #b0a8e0; }
.hc-card .hc-stats b { font: var(--pt-num) / var(--pt-lh) 'CH Press Start 2P', monospace; color: #f0b040; margin-left: ${U(1)}; }
.hc-card .hc-tag, .hc-card .hc-lock { align-self: flex-start; margin-top: ${U(1)}; padding: 0 ${U(2)}; font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; }
.hc-card .hc-tag { background: #f0b040; color: #3a2814; }
.hc-card .hc-tag.go { background: #141a40; color: #e0dcd0; box-shadow: inset 0 0 0 ${U(1)} #5a5ab0; }
.hc-card .hc-lock { display: inline-flex; align-items: center; gap: ${U(2)}; background: #141a40; color: #e0dcd0; }
.hc-card .hc-lk { width: ${U(8)}; height: ${U(8)}; }
.hc-card.locked .hc-name { color: #b0a8e0; }
.hc-card .hc-more { border-top: ${U(1)} solid #2a1a6a; padding: 0 ${U(3)}; }
.hc-card .hc-more summary { cursor: pointer; padding: ${U(1)} 0; font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; color: #8090d0; list-style: none; }
.hc-card .hc-more summary::-webkit-details-marker { display: none; }
.hc-card .hc-more summary::before { content: '+ '; }
.hc-card .hc-more[open] summary::before { content: '- '; }
.hc-card .hc-more p { margin: 0 0 ${U(2)}; color: #e0dcd0; }
`;
// The start screen's panel: the screen centred over the start text, wider than the text column.
export const CASE_BOARD_CSS = HUNT_CARDS_CSS + `
#map-picker { position: relative; left: 50%; width: min(${U(330)}, 96vw); margin: 0 0 ${U(6)} calc(min(${U(330)}, 96vw) / -2); }
`;

/** "CHOOSE YOUR HUNT" panel on the start screen. onPick(id) is called for an unlocked map. */
export function showMapPicker({ current, ctx, onPick, root = document.querySelector('#overlay > div') }) {
  if (!root) return null;
  installPixelType();
  if (!document.getElementById('case-board-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'case-board-css', textContent: CASE_BOARD_CSS }));
  const el = document.createElement('div');
  el.id = 'map-picker'; el.className = 'hunt-screen pt';
  el.innerHTML = `<div class="hs-bar">HUNTS <small>CREDIBILITY <b>${ctx.research?.credibility ?? 0}</b></small></div><div class="hs-grid">${renderHuntCards({ current, ctx })}</div>`;
  el.addEventListener('click', (e) => {
    e.stopPropagation();                       // don't start the hunt (the More toggle included)
    const b = e.target.closest('button[data-id]');
    if (!b || b.disabled) return;
    if (b.dataset.id !== current) onPick?.(b.dataset.id);
  });
  const after = root.querySelector('#camp-panel');
  if (after) after.after(el); else root.prepend(el);
  return el;
}
