// #315 Using the stations: walk up to the desk computer, the case board or the front door, look at it, press E.
//   demoCareer()                               a career state for the gym: $250 savings, Bigfoot documented, a last trip
//   useTargets(stations, local)                the three usable stations as world-space boxes, with their prompts
//   pickTarget(targets, eye, dir, pos, reach)  which one you're looking at within reach (horizontal metres), or null
//   StationScreens                             the full-screen views: the computer desktop (HUNTS, SHOP, LEDGER) on a
//                                              CRT, the flat case board, and the door's existing prep and commit panel
// The shop is the basecamp.js shop and buy flow (a ledger purchase from base-camp cash); the hunts are mapSelect.js's
// list with its unlock rule; the door mounts hunt/expedition.js's prep panel. Pixel type from src/ui/pixelType.js.
import * as THREE from 'three';
import { Ledger, formatCAD } from '../economy/ledger.js';
import { freshCamp, buy, renderShopRows, packForTrip, CAMP_CSS } from '../l01/basecamp.js';
import { MAP_CHOICES, TARGET_BY_MAP, renderHuntCards, HUNT_CARDS_CSS } from '../hunt/mapSelect.js';
import { unlockStatus } from '../research/dossier.js';
import { Expedition, EXPEDITION } from '../hunt/expedition.js';
import { CAMP, GEAR_NAMES, huntSummary } from '../hunt/camp.js';
import { installPixelType } from '../ui/pixelType.js';
import { BOARD_ITEMS } from './propArt314.js';

export const REACH = 1.5;   // metres from where you stand to the thing you use

/** A demo career for the gym: the starting savings, one trip to Pine Hollow behind you, Bigfoot documented. */
export function demoCareer() {
  const ledger = new Ledger();
  const camp = freshCamp(); camp.stock.lunch = 1;
  const state = {
    camp, unlocked: [], map: 'forest', gear: { ...CAMP.starter }, extractedFrom: ['forest'], attemptSeq: 1, activeAttempt: null,
    research: { credibility: 3, awarded: ['bigfoot:located', 'bigfoot:documented'], species: { bigfoot: { name: 'Bigfoot', milestones: { lead: true, located: true, documented: true } } } },
  };
  const lastHunt = { n: 1, outcome: 'complete', earned: 84, photosLost: 0, evidenceLost: 0, sold: [{ subject: 'Bigfoot', score: 42, value: 84 }], evidenceSold: [] };
  return { ledger, state, lastHunt, save() {}, newAttemptId() { state.attemptSeq += 1; return `A${state.attemptSeq}`; } };
}

/** The last trip's result line ("Made it out: +$84."), or a first-night line. */
export function resultLine(career) { return career.lastHunt ? huntSummary(career.lastHunt).split('\n')[0] : 'No trips yet.'; }

// ---- #324 the packing table: pack once, the door commits that pack once ------------------------------------------
const tripOf = (state) => MAP_CHOICES.find((m) => m.id === state.map) ?? MAP_CHOICES.find((m) => m.id === 'forest');

/** What the Pack screen shows: owned stock, the trip cost, cash after paying, and whether you can pack (and why not). */
export function packModel(career) {
  const s = career.state, packed = s.packedTrip ?? null, c = tripOf(s);
  const tripCents = packed?.tripCents ?? c.tripCents ?? EXPEDITION.tripCents, cash = career.ledger.cash;
  const affordable = cash >= tripCents;
  return {
    map: packed?.map ?? c.id, mapName: packed?.mapName ?? c.name, tripCents, cash, after: cash - tripCents, affordable,
    stock: { lunch: s.camp?.stock?.lunch ?? 0, snack: s.camp?.stock?.snack ?? 0 },
    packed, committed: !!packed?.attemptId,
    canPack: affordable && !packed,
    why: packed ? (packed.attemptId ? 'Already on the road: this trip is paid.' : 'Packed. The door is next.')
      : affordable ? '' : `Not enough cash: the trip costs ${formatCAD(tripCents)} and you have ${formatCAD(cash)}.`,
  };
}

/** Pack & go: records the pack once (nothing is charged here). A second press, or packing while broke, does nothing. */
export function recordPack(career) {
  const m = packModel(career), s = career.state;
  if (m.packed) return { ok: true, duplicate: true, packed: m.packed };
  if (!m.affordable) return { ok: false, reason: m.why };
  const kit = s.camp ? packForTrip(s, `pack#${s.attemptSeq ?? 0}`).packed : null;
  s.packedTrip = { map: m.map, mapName: m.mapName, tripCents: m.tripCents, kit, attemptId: null };
  career.save();
  return { ok: true, packed: s.packedTrip };
}

/** The door's half: commit a recorded pack exactly once through the Expedition prep path. null if nothing is packed. */
export function commitPacked(career, expedition) {
  const p = career.state.packedTrip;
  if (!p) return null;
  if (p.attemptId) return { ok: true, duplicate: true, attemptId: p.attemptId, charged: 0 };
  const r = expedition.commit();
  if (r.ok && !r.duplicate) { p.attemptId = r.attemptId; career.save(); }
  return r;
}

// ---- #324 the gear bench: what you own and what shape it's in ------------------------------------------------------
const SHOP_GEAR_NAMES = { dryClothes: 'Spare dry clothing bundle', boots: 'Hiking boots' };
/** Condition 0..1 as a word. */
export const conditionWord = (c) => (c >= 0.85 ? 'Good' : c >= 0.5 ? 'Worn' : c > 0 ? 'Damaged' : 'Broken');
/**
 * The bench list: the kit in state.gear (count > 0) and the gear bought at the shop (camp.owned), each with a condition.
 * Condition comes from state.gearCondition[key] (0..1) when the game tracks it; the starter kit has no wear yet, so it reads Good.
 */
export function benchModel(career) {
  const s = career.state, cond = s.gearCondition ?? {};
  const rows = Object.entries(s.gear ?? {}).filter(([, n]) => n > 0).map(([key, n]) => ({ key, name: GEAR_NAMES[key] ?? key, count: n, condition: cond[key] ?? 1 }));
  for (const key of s.camp?.owned ?? []) if (!rows.some((r) => r.key === key)) rows.push({ key, name: SHOP_GEAR_NAMES[key] ?? GEAR_NAMES[key] ?? key, count: 1, condition: cond[key] ?? 1 });
  return rows.map((r) => ({ ...r, word: conditionWord(r.condition) }));
}

// Usable parts of each station, in the station's own frame (origin on the floor at the wall, +z into the room).
const USE = {
  computer: { label: 'E · Use computer', box: [[-0.42, 0.74, 0.04], [0.22, 1.2, 0.62]] },
  board: { label: 'E · Read board', box: [[-0.64, 1.08, -0.01], [0.64, 2.02, 0.07]] },
  door: { label: 'E · Leave for the hunt', box: [[-0.46, 0.0, -0.03], [0.46, 2.06, 0.1]] },
  // #324 the packing table lives in the shelf station's group (table centre x 0.55, top 0.74, the open pack on it)
  pack: { station: 'shelf', label: 'E · Pack for the trip', box: [[0.05, 0.6, 0.05], [1.05, 1.3, 0.6]] },
  bench: { label: 'E · Check gear', box: [[-0.75, 0.85, 0.0], [0.75, 1.8, 0.6]] },
};
export const USE_LABELS = Object.freeze(Object.fromEntries(Object.entries(USE).map(([k, v]) => [k, v.label])));

/** The usable stations (computer, board, door, pack, bench) as world boxes. stations: spareRoom's list; local(group, x, y, z) -> world point. */
export function useTargets(stations, local) {
  return Object.entries(USE).flatMap(([key, u]) => {
    const s = stations.find((st) => st.key === (u.station ?? key)); if (!s) return [];
    const [a, b] = u.box, box = new THREE.Box3();
    for (const x of [a[0], b[0]]) for (const y of [a[1], b[1]]) for (const z of [a[2], b[2]]) box.expandByPoint(local(s.group, x, y, z));
    return [{ key, label: u.label, box }];
  });
}

const ray = new THREE.Ray(), hit = new THREE.Vector3();
/** What you're looking at: the nearest box the view ray hits whose hit point is within reach (horizontal). */
export function pickTarget(targets, eye, dir, pos = eye, reach = REACH) {
  ray.set(eye, dir);
  let best = null, bestD = Infinity;
  for (const t of targets) {
    if (!ray.intersectBox(t.box, hit)) continue;
    const d = Math.hypot(hit.x - pos.x, hit.z - pos.z), along = hit.distanceTo(eye);
    if (d <= reach && along < bestD) { best = t; bestD = along; }
  }
  return best;
}

// ---- the screens ------------------------------------------------------------------------------------------------
// Little pixel icons, 16 x 16, drawn once: a folded map with a pin, a shopping bag, a ledger book.
const ICONS = {
  hunts: (p) => { p('#c8b890', 1, 3, 14, 11); p('#8a8a40', 2, 9, 5, 4); p('#5a5ab0', 9, 5, 2, 8); p('#6a4a28', 5, 3, 1, 11); p('#6a4a28', 10, 3, 1, 11); p('#7a2018', 6, 1, 3, 3); p('#7a2018', 7, 4, 1, 3); p('#e07050', 6, 1, 1, 1); },
  shop: (p) => { p('#7a2018', 2, 5, 12, 10); p('#4a0e14', 2, 14, 12, 1); p('#e07050', 2, 5, 12, 1); p('#d8c8b0', 5, 1, 1, 5); p('#d8c8b0', 10, 1, 1, 5); p('#d8c8b0', 5, 1, 6, 1); p('#f0b040', 6, 8, 4, 4); p('#8a6010', 7, 9, 2, 2); },
  ledger: (p) => { p('#2a1a6a', 2, 1, 12, 14); p('#5a5ab0', 3, 1, 1, 14); p('#e0dcd0', 5, 3, 7, 10); p('#8a88a8', 6, 5, 5, 1); p('#8a88a8', 6, 7, 5, 1); p('#8a88a8', 6, 9, 3, 1); p('#3a8a40', 9, 9, 2, 3); p('#3a8a40', 8, 10, 4, 1); },
};
const iconURL = (key) => {
  const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d');
  ICONS[key]((col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); });
  return c.toDataURL();
};

const STATION_316_CSS = `
#st-use .st-hunts { border-width: var(--pt-u); padding: calc(var(--pt-u) * 2); }
#st-use .st-hunts .hs-grid { grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(var(--pt-u) * 120)), 1fr)); gap: calc(var(--pt-u) * 2); }
#st-use .st-shop { background: #0c0b1e; color: #e0dcd0; padding: calc(var(--pt-u) * 2); font: var(--pt-body) / var(--pt-lh) 'CH Tiny5', monospace; }
#st-use .st-shop button { background: #f0b040; color: #3a2814; border: 0; padding: 0 calc(var(--pt-u) * 3); font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; cursor: pointer; }
#st-use .st-shop .note { color: #f0b040; min-height: var(--pt-lh); }
#st-use .camp-shop .cs-why, #st-use .camp-shop .cs-what, #st-use .camp-shop .cs-row.locked .cs-name, #st-use .camp-shop .cs-row.locked .cs-price { color: #d0cce8; }
#st-use .camp-shop .cs-ic { width: calc(var(--pt-up1)); height: calc(var(--pt-up1)); }
#st-use .camp-shop .cs-row { grid-template-columns: calc(var(--pt-up1) + var(--pt-u) * 2) 1fr auto auto; }
#st-use .hunt-screen .hs-bar small, #st-use .hc-card .hc-place, #st-use .hc-card .hc-stats { color: #d0cce8; }
`;
// #324 Station screens read one pixel-font size up from the hub screens (--pt-up*), sized from the window like all pixel type
// (src/ui/pixelType.js), never from the world's render rows: the overlay is plain HTML over the canvas, so 360/540/720 rows
// change the room behind it and nothing in it. Text colours are kept at 7:1 or better against their own panels.
export const STATION_CSS = `
#st-use { --pt-body: var(--pt-up1); --pt-label: var(--pt-up1); --pt-num: var(--pt-up1); --pt-head: var(--pt-up2); --pt-big: var(--pt-up3); --pt-lh: var(--pt-lh-up);
  position: fixed; inset: 0; z-index: 20; display: flex; align-items: center; justify-content: center; box-sizing: border-box;
  padding: calc(var(--pt-lh) + 4vh) 2vw 2vh; background: #0c0b1ef7; font: var(--pt-body) / var(--pt-lh) 'CH Tiny5', monospace; color: #f0ece0;
  image-rendering: auto; transform: none; zoom: 1; }
#st-use.hidden { display: none; }
#st-use button { font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; cursor: pointer; }
#st-use .num { font: var(--pt-num) / var(--pt-lh) 'CH Press Start 2P', monospace; }
#st-use .esc { position: absolute; left: 50%; top: 1.5vh; transform: translateX(-50%); padding: 0 calc(var(--pt-u) * 3); background: #0c0b1e; color: #f0ece0; box-shadow: 0 0 0 var(--pt-u) #f0b040; white-space: nowrap; font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; }
/* The CRT: a sun-yellowed beige case, a dark bezel, a cold screen with faint scanlines. */
#st-use .crt { position: relative; width: min(calc(var(--pt-u) * 480), 96vw); height: min(calc(var(--pt-u) * 330), calc(100vh - var(--pt-lh) - 7vh)); box-sizing: border-box;
  padding: calc(var(--pt-u) * 14) calc(var(--pt-u) * 16) calc(var(--pt-u) * 22); background: #c8b8a0; border-radius: calc(var(--pt-u) * 8);
  box-shadow: inset calc(var(--pt-u) * -3) calc(var(--pt-u) * -3) 0 #8a7a70, inset calc(var(--pt-u) * 3) calc(var(--pt-u) * 3) 0 #e0d0b8, 0 0 0 var(--pt-u) #3a2814; }
#st-use .crt::after { content: 'CH-1990'; position: absolute; left: calc(var(--pt-u) * 16); bottom: calc(var(--pt-u) * 7); color: #3a2814; font: var(--pt-label) / 1 'CH Silkscreen', monospace; }
#st-use .crt .led { position: absolute; right: calc(var(--pt-u) * 18); bottom: calc(var(--pt-u) * 8); width: calc(var(--pt-u) * 4); height: calc(var(--pt-u) * 2); background: #3a8a40; }
#st-use .screen { position: relative; width: 100%; height: 100%; box-sizing: border-box; overflow: hidden; border-radius: calc(var(--pt-u) * 4);
  background: #1f3590; box-shadow: 0 0 0 calc(var(--pt-u) * 3) #141a40, inset 0 0 calc(var(--pt-u) * 12) #141a40;
  background-image: repeating-linear-gradient(#1f359000 0 calc(var(--pt-u) * 2), #19307a calc(var(--pt-u) * 2) calc(var(--pt-u) * 3)); }
#st-use .bar { display: flex; justify-content: space-between; padding: var(--pt-u) calc(var(--pt-u) * 4); background: #e0dcd0; color: #141a40; font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; }
#st-use .icons { display: flex; flex-direction: column; gap: calc(var(--pt-u) * 6); padding: calc(var(--pt-u) * 8) calc(var(--pt-u) * 6); width: calc(var(--pt-u) * 44); }
#st-use .icon { display: flex; flex-direction: column; align-items: center; gap: calc(var(--pt-u) * 2); background: none; border: 0; color: #e0dcd0; padding: calc(var(--pt-u) * 2); }
#st-use .icon img { width: calc(var(--pt-u) * 32); height: calc(var(--pt-u) * 32); image-rendering: pixelated; }
#st-use .icon:hover span, #st-use .icon:focus span { background: #f0b040; color: #3a2814; }
#st-use .icon span { padding: 0 var(--pt-u); }
#st-use .win { position: absolute; left: calc(var(--pt-u) * 58); right: calc(var(--pt-u) * 8); top: calc(var(--pt-u) * 18); bottom: calc(var(--pt-u) * 8);
  display: flex; flex-direction: column; background: #e0dcd0; color: #141a40; box-shadow: calc(var(--pt-u) * 2) calc(var(--pt-u) * 2) 0 #0c0b1e; }
#st-use .win.hidden { display: none; }
#st-use .win-t { display: flex; justify-content: space-between; align-items: center; padding: var(--pt-u) calc(var(--pt-u) * 3); background: #2a1a6a; color: #e0dcd0; font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; }
#st-use .win-t button { background: #e0dcd0; color: #2a1a6a; border: 0; padding: 0 calc(var(--pt-u) * 2); }
#st-use .win-b { flex: 1; overflow-y: auto; padding: calc(var(--pt-u) * 4) calc(var(--pt-u) * 5); }
#st-use .row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: calc(var(--pt-u) * 4); align-items: center; padding: calc(var(--pt-u) * 2) 0; border-bottom: var(--pt-u) solid #b0a8e0; }
#st-use .row small { color: #2a1a40; }
#st-use .row b { font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; font-weight: 700; }
#st-use .row button { background: #f0b040; color: #3a2814; border: 0; padding: 0 calc(var(--pt-u) * 3); box-shadow: var(--pt-u) var(--pt-u) 0 #8a6010; }
#st-use .row button.here { background: #3a8a40; color: #e0dcd0; box-shadow: var(--pt-u) var(--pt-u) 0 #1e4a28; }
#st-use .row.locked { color: #3a3450; }
#st-use .row .tag { font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; color: #3a2a50; }
#st-use .row .why { color: #7a2018; }
#st-use .icon.on span { background: #e0dcd0; color: #141a40; }
#st-use .note { margin-top: calc(var(--pt-u) * 3); color: #7a2018; min-height: var(--pt-lh); }
#st-use .big { display: grid; grid-template-columns: auto 1fr; gap: calc(var(--pt-u) * 3) calc(var(--pt-u) * 8); }
#st-use .big dt { font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; color: #3a2a50; }
#st-use .big dd { margin: 0; }
/* The case board, flat and readable: cork, cards in rows. */
#st-use .board { width: min(calc(var(--pt-u) * 480), 96vw); max-height: calc(100vh - var(--pt-lh) - 7vh); overflow-y: auto; box-sizing: border-box; padding: calc(var(--pt-u) * 6);
  background: #8e6234; border: calc(var(--pt-u) * 4) solid #3a2814; box-shadow: inset 0 0 0 var(--pt-u) #a07a48; }
#st-use .board h2 { margin: 0 0 calc(var(--pt-u) * 4); padding: var(--pt-u) calc(var(--pt-u) * 4); background: #e0dcd0; color: #3a2814; font: 700 var(--pt-head) / 1.5 'CH Silkscreen', monospace; }
#st-use .board h3 { margin: calc(var(--pt-u) * 5) 0 calc(var(--pt-u) * 3); color: #f0d898; font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; }
#st-use .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(calc(var(--pt-u) * 96), 1fr)); gap: calc(var(--pt-u) * 4); }
#st-use .card { background: #d8d0c0; color: #2a1a6a; padding: calc(var(--pt-u) * 3) calc(var(--pt-u) * 4); box-shadow: var(--pt-u) var(--pt-u) 0 #3a2a1a; border-top: calc(var(--pt-u) * 2) solid #7a2018; }
#st-use .card.sticky { background: #d8c078; border-top-color: #c8a868; }
#st-use .card.lead { border-top-color: #3a8a40; }
#st-use .card.lead.locked { background: #b8b6d4; color: #141a40; border-top-color: #5a5ab0; }
#st-use .card b { display: block; color: #7a2018; font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; }
#st-use .card.lead b { color: #1e4a28; } #st-use .card.lead.locked b { color: #141a40; }
#st-use .door { width: min(calc(var(--pt-u) * 440), 96vw); max-height: calc(100vh - var(--pt-lh) - 7vh); overflow-y: auto; }
/* The door's prep panel (hunt/expedition.js) styles itself inline at 13 px: in the station view it takes the station type. */
#st-use #prep-panel { font: calc(var(--pt-u) * 8) / calc(var(--pt-u) * 11) 'CH Tiny5', monospace !important; color: #f0ece0 !important; background: #1a1838 !important; border-color: #f0b040 !important; padding: calc(var(--pt-u) * 4) calc(var(--pt-u) * 5) !important; }
#st-use #prep-panel * { font-size: inherit !important; line-height: inherit !important; }
#st-use #prep-panel [style*="8f8468"] { color: #c8c4e8 !important; }
#st-use #prep-panel button { font: calc(var(--pt-u) * 8) / calc(var(--pt-u) * 11) 'CH Silkscreen', monospace !important; padding: var(--pt-u) calc(var(--pt-u) * 3) !important; }
#st-use .pack { width: min(calc(var(--pt-u) * 320), 96vw); max-height: calc(100vh - var(--pt-lh) - 7vh); overflow-y: auto; box-sizing: border-box; padding: calc(var(--pt-u) * 6); background: #1a1838; box-shadow: 0 0 0 var(--pt-u) #f0b040; }
#st-use .pack h2 { margin: 0 0 calc(var(--pt-u) * 4); color: #f0b040; font: 700 var(--pt-head) / 1.5 'CH Silkscreen', monospace; }
#st-use .pack .big dt { color: #c8c4e8; }
#st-use .pack .short { color: #ff8a70; }
#st-use .pack .go { margin-top: calc(var(--pt-u) * 5); background: #f0b040; color: #3a2814; border: 0; padding: var(--pt-u) calc(var(--pt-u) * 4); box-shadow: var(--pt-u) var(--pt-u) 0 #8a6010; }
#st-use .pack .go:disabled { background: #4a4660; color: #c8c4e8; box-shadow: none; cursor: not-allowed; }
#st-use .pack .note { color: #f0d898; }
#st-use .pack.bench { width: min(calc(var(--pt-u) * 440), 96vw); }
#st-use .bench .gear { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(var(--pt-u) * 170)), 1fr)); column-gap: calc(var(--pt-u) * 10); }
#st-use .bench .gear li { display: flex; justify-content: space-between; gap: calc(var(--pt-u) * 4); padding: calc(var(--pt-u) * 1.5) 0; border-bottom: var(--pt-u) solid #3a3660; }
#st-use .bench .gear small { color: #c8c4e8; }
#st-use .bench .gear b { font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; color: #8ad890; }
#st-use .bench .g-worn b { color: #f0d898; } #st-use .bench .g-damaged b, #st-use .bench .g-broken b { color: #ff8a70; }
#st-use .bench .empty { color: #f0d898; }
#st-use .door h2 { margin: 0 0 calc(var(--pt-u) * 4); color: #f0b040; font: 700 var(--pt-head) / 1.5 'CH Silkscreen', monospace; }
#st-use .door .gone { margin-top: calc(var(--pt-u) * 4); color: #f0d898; }
#st-prompt { position: fixed; left: 50%; bottom: 18%; transform: translateX(-50%); z-index: 4; pointer-events: none; padding: var(--pt-u) calc(var(--pt-u) * 4);
  background: #0c0b1ee6; color: #e0dcd0; box-shadow: 0 0 0 var(--pt-u) #f0b040; font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; }
#st-prompt b { color: #f0b040; font-weight: 400; }
#st-prompt.hidden { display: none; }
`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class StationScreens {
  /** career: { ledger, state, lastHunt, save(), newAttemptId() } (demoCareer() in the gym). */
  constructor({ career, doc = document, onClose = () => {}, onLeave = null } = {}) {
    this.career = career; this.doc = doc; this.onClose = onClose; this.onLeave = onLeave;
    installPixelType(doc);
    if (!doc.getElementById('station-use-css')) doc.head.append(Object.assign(doc.createElement('style'), { id: 'station-use-css', textContent: STATION_CSS + HUNT_CARDS_CSS + CAMP_CSS.slice(CAMP_CSS.indexOf('.camp-shop {'), CAMP_CSS.indexOf('#l01-camp #camp-note')) + STATION_316_CSS }));
    this.el = Object.assign(doc.createElement('div'), { id: 'st-use', className: 'hidden pt' });
    this.prompt = Object.assign(doc.createElement('div'), { id: 'st-prompt', className: 'hidden pt' });
    doc.body.append(this.el, this.prompt);
    this.open = null; this.app = null;
    this.el.addEventListener('click', (e) => this.click(e));
  }

  /** Show or hide the 'E · …' prompt for a target (null hides it). */
  showPrompt(t) {
    const label = t && !this.open ? t.label : '';
    if (this.prompt.dataset.label === label) return;
    this.prompt.dataset.label = label;
    this.prompt.innerHTML = label ? `<b>E</b> · ${esc(label.slice(4))}` : '';
    this.prompt.classList.toggle('hidden', !label);
  }

  /** Open a station's screen: 'computer' | 'board' | 'door' | 'pack' | 'bench'. */
  show(key) {
    this.open = key; this.app = null; if (key !== 'door') this.left = null;
    this.render();
    this.el.classList.remove('hidden'); this.showPrompt(null);
  }

  close() {
    if (!this.open) return;
    this.open = null; this.app = null;
    this.el.classList.add('hidden'); this.el.innerHTML = '';
    this.onClose();
  }

  /** Open one app on the desktop: 'hunts' | 'shop' | 'ledger'. */
  openApp(app) { this.app = app; this.note = ''; this.render(); }

  get cash() { return this.career.ledger.cash; }

  render() {
    const k = this.open;
    if (k === 'computer') this.el.innerHTML = this.desktop();
    else if (k === 'board') this.el.innerHTML = this.board();
    else if (k === 'door') { this.el.innerHTML = this.door(); this.mountPrep(); }
    else if (k === 'pack') this.el.innerHTML = this.packScreen();
    else if (k === 'bench') this.el.innerHTML = this.bench();
    this.el.insertAdjacentHTML('beforeend', `<div class="esc">ESC · back to the room</div>`);
  }

  desktop() {
    const apps = [['hunts', 'HUNTS'], ['shop', 'SHOP'], ['ledger', 'LEDGER']];
    const icons = apps.map(([k, n]) => `<button class="icon${this.app === k ? ' on' : ''}" data-app="${k}"><img alt="" src="${(this.icons ??= {})[k] ??= iconURL(k)}"><span>${n}</span></button>`).join('');
    const win = this.app ? `<div class="win" data-win="${this.app}"><div class="win-t">${this.app.toUpperCase()}.EXE <button data-act="close-app">X</button></div><div class="win-b">${this[`app_${this.app}`]()}</div></div>` : '';
    return `<div class="crt"><div class="screen"><div class="bar"><span>CRYPTID-OS</span><span>CASH <span class="num" id="st-cash">${formatCAD(this.cash)}</span></span></div>` +
      `<div class="icons">${icons}</div>${win}</div><i class="led"></i></div>`;
  }

  // #316 The same hunt cards and shop rows as the start screen and the HOME panel (mapSelect.js, basecamp.js).
  app_hunts() {
    const s = this.career.state, ctx = { research: s.research, extractedFrom: s.extractedFrom ?? [], moneyCents: this.cash };
    return `<div class="hunt-screen st-hunts"><div class="hs-grid">${renderHuntCards({ current: s.map, ctx })}</div></div>`;
  }

  app_shop() {
    return `<div class="st-shop"><ul class="camp-shop">${renderShopRows(this.career.state, this.cash)}</ul>` +
      `<div class="note" id="st-note">${esc(this.note ?? '')}</div></div>`;
  }

  app_ledger() {
    const s = this.career.state;
    return `<dl class="big"><dt>CASH</dt><dd class="num" id="st-ledger-cash">${formatCAD(this.cash)}</dd>` +
      `<dt>CREDIBILITY</dt><dd class="num">${s.research?.credibility ?? 0}</dd>` +
      `<dt>LAST TRIP</dt><dd id="st-last">${esc(resultLine(this.career))}</dd>` +
      `<dt>NEXT TRIP</dt><dd>${esc(MAP_CHOICES.find((c) => c.id === s.map)?.name ?? 'Pine Hollow Forest')}</dd></dl>`;
  }

  board() {
    const notes = BOARD_ITEMS.filter((it) => it.lines).map((it) => `<div class="card${it.kind === 'sticky' ? ' sticky' : ''}"><b>${esc(it.lines[0])}</b>${it.lines.slice(1).map(esc).join('<br>')}</div>`).join('');
    const s = this.career.state, ctx = { research: s.research, extractedFrom: s.extractedFrom ?? [], moneyCents: this.cash };
    const leads = MAP_CHOICES.map((c) => { const st = unlockStatus(c, ctx); return `<div class="card lead${st.open ? '' : ' locked'}"><b>${esc(c.target.toUpperCase())}</b>${esc(c.name)}<br>${st.open ? esc(c.blurb) : `Needs ${esc(st.reasons.join(' + '))}`}</div>`; }).join('');
    const pics = BOARD_ITEMS.filter((it) => !it.lines).map((it) => ({ map: 'Map of Cabbagetown, the drain ringed in red', clipping: 'Clipping: DRAIN BEAST?', tunnel: 'Photo: the tunnel mouth, eyeshine inside', silhouette: 'Photo: a tall blurred figure in the trees', footprint: 'Photo: a three-toed print by the ruler' }[it.key])).filter(Boolean);
    return `<div class="board"><h2>THE CASE BOARD</h2><h3>NOTES</h3><div class="cards">${notes}</div>` +
      `<h3>LEADS</h3><div class="cards">${leads}</div><h3>PINNED UP</h3><div class="cards">${pics.map((p) => `<div class="card sticky">${esc(p)}</div>`).join('')}</div></div>`;
  }

  // #324 The packing table: what's in stock, what the trip costs, what's left after paying. Pack once, then the door.
  packScreen() {
    const m = packModel(this.career), st = m.stock;
    const stock = [st.lunch ? `${st.lunch} packed lunch${st.lunch > 1 ? 'es' : ''}` : '', st.snack ? `${st.snack} trail snack${st.snack > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ') || 'nothing extra (the starter kit always comes)';
    const kit = m.packed?.kit ? [m.packed.kit.lunch ? `${m.packed.kit.lunch} lunch` : '', m.packed.kit.snack ? `${m.packed.kit.snack} snack` : ''].filter(Boolean).join(', ') || 'the starter kit' : '';
    return `<div class="pack"><h2>PACK FOR THE TRIP</h2><dl class="big">` +
      `<dt>TRIP</dt><dd>${esc(m.mapName)}</dd>` +
      `<dt>STOCK</dt><dd id="st-stock">${esc(m.packed ? `In the pack: ${kit}` : stock)}</dd>` +
      `<dt>TRIP COST</dt><dd class="num" id="st-trip">${formatCAD(m.tripCents)}</dd>` +
      `<dt>CASH NOW</dt><dd class="num">${formatCAD(m.cash)}</dd>` +
      `<dt>AFTER PAYING</dt><dd class="num${m.affordable ? '' : ' short'}" id="st-after">${formatCAD(m.after)}</dd></dl>` +
      `<button class="go" data-act="pack" id="st-pack"${m.canPack ? '' : ' disabled'}>PACK &amp; GO TO DOOR</button>` +
      `<div class="note" id="st-why">${esc(m.why)}</div></div>`;
  }

  // #324 The gear bench: what you own, its condition, and a way to the shop.
  bench() {
    const rows = benchModel(this.career);
    const list = rows.length
      ? `<ul class="gear">${rows.map((r) => `<li class="g-${r.word.toLowerCase()}"><span>${esc(r.name)}${r.count > 1 ? ` <small>×${r.count}</small>` : ''}</span><b>${r.word.toUpperCase()}</b></li>`).join('')}</ul>`
      : `<p class="empty" id="st-empty">The bench is bare: you don't own any gear yet. The shop on the computer sells the basics.</p>`;
    return `<div class="pack bench"><h2>GEAR BENCH</h2>${list}<button class="go" data-act="to-shop" id="st-to-shop">OPEN THE SHOP ON THE COMPUTER</button></div>`;
  }

  door() {
    return `<div class="door"><h2>LEAVE FOR THE HUNT</h2><div id="st-prep"></div>${this.left ? `<div class="gone" id="st-gone">${esc(this.left)}</div>` : ''}</div>`;
  }

  /** The door: the existing expedition prep and commit panel (hunt/expedition.js) for the next trip. */
  mountPrep() {
    const s = this.career.state, p = s.packedTrip, c = MAP_CHOICES.find((m) => m.id === (p?.map ?? s.map)) ?? MAP_CHOICES.find((m) => m.id === 'forest');
    const root = this.el.querySelector('#st-prep');
    // #324 One Expedition per trip, kept across door visits, so walking back to the door can't charge it again.
    if (!this.expedition || this.expedition.mapName !== c.name) this.expedition = new Expedition({ camp: this.career, loadout: null, mapName: c.name, target: TARGET_BY_MAP[c.id] ?? c.target, tripCents: p?.tripCents ?? c.tripCents ?? EXPEDITION.tripCents });
    const packed = commitPacked(this.career, this.expedition);
    if (packed?.ok && !packed.duplicate) this.left = `Committed (${packed.attemptId}): ${formatCAD(packed.charged ?? 0)} paid for the packed trip. In the game this drives you out to ${c.name}; the gym stays here.`;
    if (packed?.ok && !packed.duplicate) this.onLeave?.(packed);
    if (this.left && !this.el.querySelector('#st-gone')) this.el.querySelector('.door')?.insertAdjacentHTML('beforeend', `<div class="gone" id="st-gone">${esc(this.left)}</div>`);
    this.expedition.mount(root, { onCommit: (r) => {
      if (s.packedTrip && !s.packedTrip.attemptId && r.attemptId) s.packedTrip.attemptId = r.attemptId;
      if (r.resumed) { this.close(); return; }   // 'Back to the field' after committing: the gym has no field, back to the room
      this.left = `Committed (${r.attemptId}): ${formatCAD(r.charged ?? 0)} paid. In the game this drives you out to ${c.name}; the gym stays here.`;
      this.onLeave?.(r);
      const g = this.el.querySelector('#st-gone'); if (g) g.textContent = this.left; else this.el.querySelector('.door')?.insertAdjacentHTML('beforeend', `<div class="gone" id="st-gone">${esc(this.left)}</div>`);
    } });
  }

  click(e) {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.app) { this.openApp(b.dataset.app); return; }
    if (b.dataset.act === 'close-app') { this.app = null; this.render(); return; }
    if (b.dataset.act === 'to-shop') { this.close(); this.show('computer'); this.openApp('shop'); return; }
    if (b.dataset.act === 'pack') { if (!b.disabled && recordPack(this.career).ok) this.close(); return; }
    if (b.dataset.buy) {
      const r = buy(this.career.ledger, this.career.state, b.dataset.buy);
      this.note = r.ok ? `Bought: ${r.item.name}. Cash now ${formatCAD(r.cash)}.` : `Can't buy: ${r.reason}.`;
      this.career.save(); this.render(); return;
    }
    if (b.dataset.id && !b.disabled) { this.career.state.map = b.dataset.id; this.career.save(); this.render(); return; }
    if (b.dataset.map) { this.career.state.map = b.dataset.map; this.career.save(); this.render(); }
  }

  /** Keyboard while a screen is open: Esc closes it. Returns true if the key was used. */
  key(code) {
    if (!this.open) return false;
    if (code === 'Escape') { this.close(); return true; }
    return true;   // nothing else reaches the room while a screen is open
  }
}
