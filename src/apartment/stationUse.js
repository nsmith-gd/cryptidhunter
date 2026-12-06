// #315 Using the stations: walk up to the desk computer, the case board or the front door, look at it, press E.
//   demoCareer()                               a career state for the gym: $250 savings, Bigfoot documented, a last trip
//   useTargets(stations, local)                the three usable stations as world-space boxes, with their prompts
//   pickTarget(targets, eye, dir, pos, reach)  which one you're looking at within reach (horizontal metres), or null
//   StationScreens                             the full-screen views: the computer desktop (HUNTS, SHOP, LEDGER) on a
//                                              CRT, the flat case board, the door's existing prep and commit panel,
//                                              #324 the packing table (stock, trip cost, cash after, 'Pack & go to door')
//                                              and the gear bench (owned gear and its condition, a link to the shop)
// #324 The screens are page text over the room, never part of the 3D render, so the world's pixel rows (360/540/720)
// don't touch them; their type is one pixel unit bigger than the hub's (40 px body at 1080p, 32 at 720p).
// The shop is the basecamp.js shop and buy flow (a ledger purchase from base-camp cash); the hunts are mapSelect.js's
// list with its unlock rule; the door mounts hunt/expedition.js's prep panel. Pixel type from src/ui/pixelType.js.
import * as THREE from 'three';
import { Ledger, formatCAD } from '../economy/ledger.js';
import { freshCamp, buy, renderShopRows, CAMP_CSS, CAMP_ITEMS, packForTrip } from '../l01/basecamp.js';
import { MAP_CHOICES, TARGET_BY_MAP, renderHuntCards, HUNT_CARDS_CSS } from '../hunt/mapSelect.js';
import { unlockStatus } from '../research/dossier.js';
import { Expedition, EXPEDITION } from '../hunt/expedition.js';
import { CAMP, GEAR_NAMES, huntSummary } from '../hunt/camp.js';
import { installPixelType, pixelTypeVars } from '../ui/pixelType.js';
import { BOARD_ITEMS } from './propArt314.js';

export const REACH = 1.5;   // metres from where you stand to the thing you use

/** A demo career for the gym: the starting savings, one trip to Pine Hollow behind you, Bigfoot documented. */
export function demoCareer() {
  const ledger = new Ledger();
  const camp = freshCamp(); camp.stock.lunch = 1;
  const state = {
    camp, unlocked: [], map: 'forest', gear: { ...CAMP.starter }, extractedFrom: ['forest'], attemptSeq: 1, activeAttempt: null,
    wear: { camera: 0.85, flashlight: 0.6, nightVision: 0.45, trailCamera: 0.9, audioLure: 0.7 },   // #324 condition after one trip (1 = new)
    research: { credibility: 3, awarded: ['bigfoot:located', 'bigfoot:documented'], species: { bigfoot: { name: 'Bigfoot', milestones: { lead: true, located: true, documented: true } } } },
  };
  const lastHunt = { n: 1, outcome: 'complete', earned: 84, photosLost: 0, evidenceLost: 0, sold: [{ subject: 'Bigfoot', score: 42, value: 84 }], evidenceSold: [] };
  return { ledger, state, lastHunt, save() {}, newAttemptId() { state.attemptSeq += 1; return `A${state.attemptSeq}`; } };
}

/** The last trip's result line ("Made it out: +$84."), or a first-night line. */
export function resultLine(career) { return career.lastHunt ? huntSummary(career.lastHunt).split('\n')[0] : 'No trips yet.'; }

// Usable parts of each station, in the station's own frame (origin on the floor at the wall, +z into the room).
const USE = {
  computer: { label: 'E · Use computer', box: [[-0.42, 0.74, 0.04], [0.22, 1.2, 0.62]] },
  board: { label: 'E · Read board', box: [[-0.64, 1.08, -0.01], [0.64, 2.02, 0.07]] },
  door: { label: 'E · Leave for the hunt', box: [[-0.46, 0.0, -0.03], [0.46, 2.06, 0.1]] },
  shelf: { label: 'E · Pack for the trip', box: [[-0.98, 0.0, -0.01], [1.1, 1.86, 0.62]] },
  bench: { label: 'E · Check your gear', box: [[-0.76, 0.0, -0.01], [0.76, 1.9, 0.64]] },
};
export const USE_LABELS = Object.freeze(Object.fromEntries(Object.entries(USE).map(([k, v]) => [k, v.label])));

/** The usable stations as world boxes (#324: all five). stations: spareRoom's list; local(group, x, y, z) -> world point. */
export function useTargets(stations, local) {
  return stations.filter((s) => USE[s.key]).map((s) => {
    const [a, b] = USE[s.key].box, box = new THREE.Box3();
    for (const x of [a[0], b[0]]) for (const y of [a[1], b[1]]) for (const z of [a[2], b[2]]) box.expandByPoint(local(s.group, x, y, z));
    return { key: s.key, label: USE[s.key].label, box };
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

// #324 What's on the shelf and the bench: the kit you own (durable gear, the starter kit's consumables, home supplies).
const DURABLE = ['camera', 'flashlight', 'nightVision', 'knockStick', 'binoculars', 'whistle', 'fieldRecorder', 'bivy', 'tent', 'canteen', 'trailCamera', 'audioLure'];
export function ownedGear(state) {
  const g = state.gear ?? {}, wear = state.wear ?? {};
  const kit = DURABLE.filter((k) => g[k] > 0).map((k) => ({ key: k, name: GEAR_NAMES[k] ?? k, n: g[k], condition: wear[k] ?? 1 }));
  const bought = (state.camp?.owned ?? []).map((k) => { const it = CAMP_ITEMS.find((i) => i.key === k); return { key: k, name: it?.name ?? k, n: 1, condition: wear[k] ?? 1, bought: true }; });
  return [...kit, ...bought];
}
export function conditionWord(c) { return c >= 0.9 ? 'GOOD' : c >= 0.65 ? 'WORN' : c >= 0.4 ? 'TIRED' : 'NEEDS REPAIR'; }
export function packList(state) {
  const g = state.gear ?? {}, st = state.camp?.stock ?? {}, pk = state.camp?.packed ?? {};
  const consumables = Object.entries(g).filter(([k, n]) => n > 0 && !DURABLE.includes(k)).map(([k, n]) => ({ name: GEAR_NAMES[k] ?? k, n }));
  const supplies = CAMP_ITEMS.filter((i) => i.kind === 'supply' && (st[i.key] ?? 0) + (pk[i.key] ?? 0) > 0).map((i) => ({ name: i.name, n: (st[i.key] ?? 0) + (pk[i.key] ?? 0), home: true }));
  return [...consumables, ...supplies];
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
`;
export const STATION_CSS = `
#st-use { position: fixed; inset: 0; z-index: 20; display: flex; align-items: center; justify-content: center; background: #0c0b1ef2;
  font: var(--pt-body) / var(--pt-lh) 'CH Tiny5', monospace; color: #e0dcd0; }
#st-use.hidden { display: none; }
#st-use button { font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; cursor: pointer; }
#st-use .num { font: var(--pt-num) / var(--pt-lh) 'CH Press Start 2P', monospace; }
#st-use .esc { position: absolute; left: 50%; bottom: calc(var(--pt-u) * 6); transform: translateX(-50%); color: #b0a8e0; font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; }
/* The CRT: a sun-yellowed beige case, a dark bezel, a cold screen with faint scanlines. */
#st-use .crt { position: relative; width: min(calc(var(--pt-u) * 400), 92vw); aspect-ratio: 4 / 3; max-height: 84vh; box-sizing: border-box;
  padding: calc(var(--pt-u) * 14) calc(var(--pt-u) * 16) calc(var(--pt-u) * 22); background: #c8b8a0; border-radius: calc(var(--pt-u) * 8);
  box-shadow: inset calc(var(--pt-u) * -3) calc(var(--pt-u) * -3) 0 #8a7a70, inset calc(var(--pt-u) * 3) calc(var(--pt-u) * 3) 0 #e0d0b8, 0 0 0 var(--pt-u) #3a2814; }
#st-use .crt::after { content: 'CH-1990'; position: absolute; left: calc(var(--pt-u) * 16); bottom: calc(var(--pt-u) * 7); color: #6a5a50; font: var(--pt-label) / 1 'CH Silkscreen', monospace; }
#st-use .crt .led { position: absolute; right: calc(var(--pt-u) * 18); bottom: calc(var(--pt-u) * 8); width: calc(var(--pt-u) * 4); height: calc(var(--pt-u) * 2); background: #3a8a40; }
#st-use .screen { position: relative; width: 100%; height: 100%; box-sizing: border-box; overflow: hidden; border-radius: calc(var(--pt-u) * 4);
  background: #1f3590; box-shadow: 0 0 0 calc(var(--pt-u) * 3) #141a40, inset 0 0 calc(var(--pt-u) * 12) #141a40;
  background-image: repeating-linear-gradient(#1f359000 0 calc(var(--pt-u) * 2), #19307a calc(var(--pt-u) * 2) calc(var(--pt-u) * 3)); }
#st-use .bar { display: flex; justify-content: space-between; padding: var(--pt-u) calc(var(--pt-u) * 4); background: #e0dcd0; color: #141a40; font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; }
#st-use .icons { display: flex; flex-direction: column; gap: calc(var(--pt-u) * 2); padding: calc(var(--pt-u) * 3) calc(var(--pt-u) * 6); width: calc(var(--pt-u) * 44); }
#st-use .icon { display: flex; flex-direction: column; align-items: center; gap: calc(var(--pt-u) * 2); background: none; border: 0; color: #e0dcd0; padding: calc(var(--pt-u) * 2); }
#st-use .icon img { width: calc(var(--pt-u) * 20); height: calc(var(--pt-u) * 20); image-rendering: pixelated; }
#st-use .icon:hover span, #st-use .icon:focus span { background: #f0b040; color: #3a2814; }
#st-use .icon span { padding: 0 var(--pt-u); }
#st-use .win { position: absolute; left: calc(var(--pt-u) * 58); right: calc(var(--pt-u) * 8); top: calc(var(--pt-u) * 18); bottom: calc(var(--pt-u) * 8);
  display: flex; flex-direction: column; background: #e0dcd0; color: #141a40; box-shadow: calc(var(--pt-u) * 2) calc(var(--pt-u) * 2) 0 #0c0b1e; }
#st-use .win.hidden { display: none; }
#st-use .win-t { display: flex; justify-content: space-between; align-items: center; padding: var(--pt-u) calc(var(--pt-u) * 3); background: #2a1a6a; color: #e0dcd0; font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; }
#st-use .win-t button { background: #e0dcd0; color: #2a1a6a; border: 0; padding: 0 calc(var(--pt-u) * 2); }
#st-use .win-b { flex: 1; overflow-y: auto; padding: calc(var(--pt-u) * 4) calc(var(--pt-u) * 5); }
#st-use .row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: calc(var(--pt-u) * 4); align-items: center; padding: calc(var(--pt-u) * 2) 0; border-bottom: var(--pt-u) solid #b0a8e0; }
#st-use .row small { color: #2a1a50; }
#st-use .row b { font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; font-weight: 700; }
#st-use .row button { background: #f0b040; color: #3a2814; border: 0; padding: 0 calc(var(--pt-u) * 3); box-shadow: var(--pt-u) var(--pt-u) 0 #8a6010; }
#st-use .row button.here { background: #3a8a40; color: #e0dcd0; box-shadow: var(--pt-u) var(--pt-u) 0 #1e4a28; }
#st-use .row.locked { color: #5a5470; }
#st-use .row .tag { font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; color: #3a2a50; }
#st-use .row .why { color: #7a2018; }
#st-use .icon.on span { background: #e0dcd0; color: #141a40; }
#st-use .note { margin-top: calc(var(--pt-u) * 3); color: #7a2018; min-height: var(--pt-lh); }
#st-use .big { display: grid; grid-template-columns: auto 1fr; gap: calc(var(--pt-u) * 3) calc(var(--pt-u) * 8); }
#st-use .big dt { font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; color: #3a2a50; }
#st-use .big dd { margin: 0; }
/* The case board, flat and readable: cork, cards in rows. */
#st-use .board { width: min(calc(var(--pt-u) * 440), 94vw); max-height: 86vh; overflow-y: auto; box-sizing: border-box; padding: calc(var(--pt-u) * 6);
  background: #8e6234; border: calc(var(--pt-u) * 4) solid #3a2814; box-shadow: inset 0 0 0 var(--pt-u) #a07a48; }
#st-use .board h2 { margin: 0 0 calc(var(--pt-u) * 4); padding: var(--pt-u) calc(var(--pt-u) * 4); background: #e0dcd0; color: #3a2814; font: 700 var(--pt-head) / 1.5 'CH Silkscreen', monospace; }
#st-use .board h3 { display: inline-block; margin: calc(var(--pt-u) * 5) 0 calc(var(--pt-u) * 3); padding: 0 calc(var(--pt-u) * 2); background: #3a2814; color: #f0d898; font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; }
#st-use .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(calc(var(--pt-u) * 96), 1fr)); gap: calc(var(--pt-u) * 4); }
#st-use .card { background: #d8d0c0; color: #2a1a6a; padding: calc(var(--pt-u) * 3) calc(var(--pt-u) * 4); box-shadow: var(--pt-u) var(--pt-u) 0 #3a2a1a; border-top: calc(var(--pt-u) * 2) solid #7a2018; }
#st-use .card.sticky { background: #d8c078; border-top-color: #c8a868; }
#st-use .card.lead { border-top-color: #3a8a40; }
#st-use .card.lead.locked { background: #8a88a8; color: #141a40; border-top-color: #5a5ab0; }
#st-use .card b { display: block; color: #7a2018; font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; }
#st-use .card.lead b { color: #1e4a28; } #st-use .card.lead.locked b { color: #141a40; }
#st-use .door { width: min(calc(var(--pt-u) * 380), 94vw); }
#st-use .door h2 { margin: 0 0 calc(var(--pt-u) * 4); color: #f0b040; font: 700 var(--pt-head) / 1.5 'CH Silkscreen', monospace; }
/* #324 The door's prep panel in the station type: the pixel body font, night panel, high-contrast text. */
#st-use #prep-panel { font: var(--pt-body) / var(--pt-lh) 'CH Tiny5', monospace !important; background: #141a40 !important; color: #e0dcd0 !important;
  border: var(--pt-u) solid #f0b040 !important; padding: calc(var(--pt-u) * 3) calc(var(--pt-u) * 5) !important; }
#st-use #prep-panel * { font: inherit !important; color: inherit !important; }
#st-use #prep-panel > div:first-child { color: #f0b040 !important; font: 700 var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace !important; }
#st-use #prep-panel span[style*="width"] { width: 11em !important; color: #b0a8e0 !important; }
#st-use #prep-panel button { font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace !important; color: #3a2814 !important; background: #f0b040 !important; border: 0 !important; padding: var(--pt-u) calc(var(--pt-u) * 4) !important; }
#st-use .door .gone { margin-top: calc(var(--pt-u) * 4); color: #f0d898; }
/* #324 The packing table and the gear bench: a paper sheet on a dark clipboard. */
#st-use .sheet { width: min(calc(var(--pt-u) * 330), 94vw); max-height: 86vh; overflow-y: auto; box-sizing: border-box; padding: calc(var(--pt-u) * 6);
  background: #e0dcd0; color: #141a40; border: calc(var(--pt-u) * 4) solid #3a2814; box-shadow: calc(var(--pt-u) * 2) calc(var(--pt-u) * 2) 0 #0c0b1e; }
#st-use .sheet h2 { margin: 0 0 calc(var(--pt-u) * 4); padding: var(--pt-u) calc(var(--pt-u) * 4); background: #3a2814; color: #f0b040; font: 700 var(--pt-head) / 1.5 'CH Silkscreen', monospace; }
#st-use .sheet.pack .cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0 calc(var(--pt-u) * 10); }
#st-use .sheet h3 { margin: calc(var(--pt-u) * 4) 0 calc(var(--pt-u) * 2); color: #2a1a6a; font: 700 var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; }
#st-use .sheet ul { margin: 0; padding: 0; list-style: none; }
#st-use .sheet li { display: flex; justify-content: space-between; gap: calc(var(--pt-u) * 4); padding: var(--pt-u) 0; border-bottom: var(--pt-u) solid #b0a8e0; }
#st-use .sheet li .c { font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; padding: 0 calc(var(--pt-u) * 2); }
#st-use .sheet .c.good { background: #3a8a40; color: #e0dcd0; } #st-use .sheet .c.worn { background: #c89a20; color: #141a40; }
#st-use .sheet .c.tired { background: #e07050; color: #141a40; } #st-use .sheet .c.bad { background: #7a2018; color: #e0dcd0; }
#st-use .sheet .sums { display: grid; grid-template-columns: auto auto; justify-content: space-between; gap: var(--pt-u) calc(var(--pt-u) * 8); margin-top: calc(var(--pt-u) * 3); }
#st-use .sheet .sums b { font: var(--pt-num) / var(--pt-lh) 'CH Press Start 2P', monospace; font-weight: 400; text-align: right; }
#st-use .sheet .go { margin-top: calc(var(--pt-u) * 5); background: #f0b040; color: #3a2814; border: 0; padding: var(--pt-u) calc(var(--pt-u) * 5); box-shadow: var(--pt-u) var(--pt-u) 0 #8a6010; }
#st-use .sheet .go:disabled { background: #8a88a8; color: #141a40; box-shadow: none; cursor: default; }
#st-use .sheet .hint { color: #3a2a50; margin-top: calc(var(--pt-u) * 2); }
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
    // #324 One pixel unit above the hub's, set on the screens themselves (the world's render rows never reach them).
    const win = doc.defaultView;
    this.applyType = () => { for (const [k, v] of Object.entries(pixelTypeVars(win.innerHeight, win.devicePixelRatio || 1, 1))) { this.el.style.setProperty(k, v); this.prompt.style.setProperty(k, v); } };
    this.applyType(); win.addEventListener('resize', this.applyType);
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

  /** Open a station's screen: 'computer' | 'board' | 'door' | 'shelf' | 'bench'. */
  show(key) {
    this.open = key; this.app = null; this.left = null;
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
    else if (k === 'shelf') this.el.innerHTML = this.shelf();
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

  /** The next trip: its hunting ground and cost. */
  nextTrip() {
    const s = this.career.state, c = MAP_CHOICES.find((m) => m.id === s.map) ?? MAP_CHOICES.find((m) => m.id === 'forest');
    return { choice: c, tripCents: c.tripCents ?? EXPEDITION.tripCents };
  }

  /** #324 The packing table: what goes down with you, what the trip costs, and the cash left after paying for it. */
  shelf() {
    const { choice, tripCents } = this.nextTrip(), cash = this.cash, committed = !!this.expedition?.committed;
    const after = cash >= tripCents ? cash - tripCents : cash;
    const items = packList(this.career.state).map((i) => `<li><span>${esc(i.name)}${i.home ? ' <small>(from home)</small>' : ''}</span><b>×${i.n}</b></li>`).join('');
    const gear = ownedGear(this.career.state).map((g) => esc(g.name)).join(', ');
    return `<div class="sheet pack"><h2>PACKING TABLE</h2><div>Next trip: <b>${esc(choice.name)}</b> · target ${esc(TARGET_BY_MAP[choice.id] ?? choice.target)}</div>` +
      `<div class="cols"><div><h3>IN THE PACK</h3><ul>${items}</ul></div><div><h3>GEAR YOU CARRY</h3><div>${gear}</div>` +
      `<div class="sums"><span>Trip cost</span><b id="st-trip">${formatCAD(tripCents)}</b><span>Cash now</span><b>${formatCAD(cash)}</b>` +
      `<span>Cash after paying</span><b id="st-after">${formatCAD(after)}</b></div></div></div>` +
      (committed ? `<button class="go" disabled>TRIP ALREADY PAID</button><div class="hint">You've committed to this trip. The door takes you out.</div>`
        : `<button class="go" data-act="pack">PACK &amp; GO TO DOOR</button><div class="hint">Packs your supplies; you pay for the trip at the door, once.</div>`) + `</div>`;
  }

  /** #324 The gear bench: everything you own and the shape it's in, and the way to the shop. */
  bench() {
    const rows = ownedGear(this.career.state).map((g) => {
      const w = conditionWord(g.condition), cls = { GOOD: 'good', WORN: 'worn', TIRED: 'tired', 'NEEDS REPAIR': 'bad' }[w];
      return `<li><span>${esc(g.name)}${g.n > 1 ? ` ×${g.n}` : ''}${g.bought ? ' <small>(bought)</small>' : ''}</span><span class="c ${cls}">${w} ${Math.round(g.condition * 100)}%</span></li>`;
    }).join('');
    return `<div class="sheet bench"><h2>GEAR BENCH</h2><h3>YOUR GEAR</h3><ul>${rows}</ul>` +
      `<button class="go" data-act="to-shop">OPEN THE SHOP ON THE COMPUTER</button><div class="hint">Better gear and supplies are on the desk computer's SHOP.</div></div>`;
  }

  door() {
    return `<div class="door"><h2>LEAVE FOR THE HUNT</h2><div id="st-prep"></div>${this.left ? `<div class="gone" id="st-gone">${esc(this.left)}</div>` : ''}</div>`;
  }

  /** The door: the existing expedition prep and commit panel (hunt/expedition.js) for the next trip. */
  // #324 One expedition per trip, kept between visits, so the door commits (and charges) it once.
  mountPrep() {
    const { choice: c, tripCents } = this.nextTrip();
    const root = this.el.querySelector('#st-prep');
    if (!this.expedition || (!this.expedition.committed && this.expedition.mapName !== c.name)) this.expedition = new Expedition({ camp: this.career, loadout: null, mapName: c.name, target: TARGET_BY_MAP[c.id] ?? c.target, tripCents });
    this.expedition.mount(root, { onCommit: (r) => {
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
    if (b.dataset.act === 'pack') { this.packed = packForTrip(this.career.state, `trip:${this.career.state.attemptSeq}`); this.career.save(); this.show('door'); return; }
    if (b.dataset.act === 'to-shop') { this.show('computer'); this.openApp('shop'); return; }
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
