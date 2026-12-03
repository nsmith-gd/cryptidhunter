// Base camp between Level 1 trips (#88): the Toronto apartment (GDD 10, D21). Greybox: one screen
// with your cash and a short supplier list. Headless rules here; the screen is in l01/main.js.
//
//   Supplies   consumed stock (GDD 3.2 class C). Bought into your stock at home, packed for the next
//              trip down, and whatever you didn't eat comes home with you (GDD 7: preserve consumed
//              supplies, retain recovered property).
//   Gear       durable items (class D), bought once and owned for every later trip. GDD D20: an
//              "upgrade" is a better item, never a permanent stat.
//   Unlocks    the GDD 3.2 "Unlock" column: Level 1 items are on sale from the start; Level 2 items
//              appear once Level 1 is cleared (the editor's lead opens the Level 2 preparation list).
//              Money alone never opens a list (GDD 3.1).
//
// Every purchase is a ledger transaction (economy/ledger.js), so cash can never go below zero and the
// record is the same one the rest of the economy uses. State lives in the persisted L01 record
// (career.s.camp): the real save in the game, the session fixture in ?play and ?gym.

import { formatCAD } from '../economy/ledger.js';

export const CAMP_ITEMS = Object.freeze([
  { id: 'A01', key: 'lunch', name: 'Packed lunch', kind: 'supply', cents: 800, unlock: 'L01', max: 3,
    what: 'One more packed lunch in your pack from the start (a big meal: +40 HUNGER).' },
  { id: 'B04', key: 'dryClothes', name: 'Spare dry clothing bundle', kind: 'gear', cents: 2000, unlock: 'L01', max: 1,
    what: 'A second change of dry clothes on every trip: X works twice.' },
  { id: 'A02', key: 'snack', name: 'Trail snack', kind: 'supply', cents: 400, unlock: 'L02', max: 4,
    what: 'Quick energy in your pocket from the start (+15 HUNGER).' },
  { id: 'B05', key: 'boots', name: 'Hiking boots', kind: 'gear', cents: 9000, unlock: 'L02', max: 1,
    what: 'Replace the walking shoes: wading soaks you half as fast.' },
]);

const byId = Object.fromEntries(CAMP_ITEMS.map((i) => [i.id, i]));
/** Food kind in survival/nutrition.js for each supply. */
export const SUPPLY_FOOD = { lunch: 'packedLunch', snack: 'trailSnack' };

export const freshCamp = () => ({ stock: { lunch: 0, snack: 0 }, owned: [], packed: null, bought: [] });
const campOf = (state) => (state.camp ??= freshCamp());

/** Is this item on sale yet? L01 items always; L02 items once Level 1 is cleared (L02 unlocked). */
export function isUnlocked(item, state) {
  return item.unlock === 'L01' || (state.unlocked ?? []).includes(item.unlock);
}

/** How many you have: supplies in stock at home, gear owned (0/1). */
export function have(item, state) {
  const c = campOf(state);
  return item.kind === 'gear' ? (c.owned.includes(item.key) ? 1 : 0) : (c.stock[item.key] ?? 0);
}

/** The shop as the screen shows it: each item with whether you can buy it and why not. */
export function shopModel(state, cash) {
  return CAMP_ITEMS.map((item) => {
    const n = have(item, state);
    const unlocked = isUnlocked(item, state);
    const full = n >= item.max;
    const why = !unlocked ? 'on sale once Level 1 is cleared' : full ? (item.kind === 'gear' ? 'owned' : `pack is full (${item.max})`) : cash < item.cents ? `need ${formatCAD(item.cents)}` : null;
    return { ...item, have: n, unlocked, canBuy: !why, why };
  });
}

/**
 * Buy one. Debits the ledger (an idempotent, never-negative purchase) and adds the item to your stock
 * or gear. Returns { ok, reason?, item, cash }.
 */
export function buy(ledger, state, id) {
  const item = byId[id];
  if (!item) return { ok: false, reason: 'no such item' };
  const row = shopModel(state, ledger.cash).find((r) => r.id === id);
  if (!row.canBuy) return { ok: false, reason: row.why, item, cash: ledger.cash };
  const r = ledger.purchase(ledger.nextId(`camp:${id}`), item.cents, item.name);
  if (!r.ok) return { ok: false, reason: r.reason, item, cash: ledger.cash };
  const c = campOf(state);
  if (item.kind === 'gear') c.owned.push(item.key);
  else c.stock[item.key] = (c.stock[item.key] ?? 0) + 1;
  c.bought.push({ id, cents: item.cents });
  return { ok: true, item, cash: ledger.cash };
}

/**
 * Pack for a trip down. tripKey names this trip (attempt + retry), so reloading the page mid-trip
 * doesn't pack the stock twice. Moves all supplies in stock into the pack. Returns the loadout:
 * { food: { packedLunch, trailSnack } extra items, dryChanges, waterResist, packed: {lunch, snack} }.
 */
export function packForTrip(state, tripKey) {
  const c = campOf(state);
  if (!c.packed || c.packed.trip !== tripKey) {
    c.packed = { trip: tripKey, lunch: c.stock.lunch ?? 0, snack: c.stock.snack ?? 0 };
    c.stock.lunch = 0; c.stock.snack = 0;
  }
  return loadout(state);
}

/** What the next (or current) trip carries on top of the fixed L01 starter kit. */
export function loadout(state) {
  const c = campOf(state), p = c.packed ?? { lunch: 0, snack: 0 };
  return {
    food: { packedLunch: p.lunch, trailSnack: p.snack },
    dryChanges: 1 + (c.owned.includes('dryClothes') ? 1 : 0),
    waterResist: c.owned.includes('boots') ? 0.5 : 0,
    packed: { lunch: p.lunch, snack: p.snack },
    owned: [...c.owned],
  };
}

/**
 * The trip is over (out, or blacked out): the bought supplies you didn't eat come home. left: the
 * food still in your pack ({ packedLunch, trailSnack }). Only what you packed from home can come back.
 */
export function unpack(state, left = {}) {
  const c = campOf(state), p = c.packed;
  if (!p) return { lunch: 0, snack: 0 };
  const back = { lunch: Math.min(p.lunch, left.packedLunch ?? 0), snack: Math.min(p.snack, left.trailSnack ?? 0) };
  c.stock.lunch = (c.stock.lunch ?? 0) + back.lunch;
  c.stock.snack = (c.stock.snack ?? 0) + back.snack;
  c.packed = null;
  return back;
}

/** One line for the briefing: what you brought from home this trip ('' if nothing extra). */
export function packedLine(lo) {
  const bits = [];
  if (lo.packed.lunch) bits.push(`${lo.packed.lunch} extra packed lunch${lo.packed.lunch > 1 ? 'es' : ''}`);
  if (lo.packed.snack) bits.push(`${lo.packed.snack} trail snack${lo.packed.snack > 1 ? 's' : ''}`);
  if (lo.dryChanges > 1) bits.push('a spare change of dry clothes');
  if (lo.waterResist) bits.push('hiking boots');
  return bits.length ? `From home: ${bits.join(', ')}.` : '';
}

/** The apartment screen (greybox HTML). Buttons carry data-buy="<id>"; "go back down" is #camp-go. */
export function renderCamp({ state, cash, note = '', goLabel = 'Go back down' }) {
  const rows = shopModel(state, cash).map((r) => `<tr class="${r.unlocked ? '' : 'locked'}">` +
    `<td><b>${r.name}</b> <small>${r.kind === 'gear' ? 'gear, kept' : 'supply'}</small><br><small>${r.what}</small></td>` +
    `<td>${formatCAD(r.cents)}</td><td>${r.kind === 'gear' ? '' : `×${r.have}`}</td>` +
    `<td>${r.canBuy ? `<button data-buy="${r.id}">Buy</button>` : `<small>${r.why}</small>`}</td></tr>`).join('');
  const lo = loadout(state), c = campOf(state);
  const next = [c.stock.lunch ? `${c.stock.lunch} extra packed lunch${c.stock.lunch > 1 ? 'es' : ''}` : '', c.stock.snack ? `${c.stock.snack} trail snack${c.stock.snack > 1 ? 's' : ''}` : '',
    lo.dryChanges > 1 ? 'spare dry clothes' : '', lo.waterResist ? 'hiking boots' : ''].filter(Boolean);
  return `<div class="camp"><b class="t">HOME · THE APARTMENT</b><br><i>Your spare room in Toronto: a desk, a shelf, hand-me-down gear.</i><br><br>` +
    `Cash <b id="camp-cash">${formatCAD(cash)}</b><br>` +
    `<table class="camp-shop">${rows}</table>` +
    `<small>Next trip you'll take the starter kit${next.length ? ` plus: <b>${next.join(', ')}</b>` : ''}.</small><br>` +
    `${note ? `<div id="camp-note">${note}</div>` : '<div id="camp-note"></div>'}` +
    `<br><button id="camp-go">${goLabel}</button></div>`;
}

export const CAMP_CSS = `
#l01-camp .camp { max-width: 640px; }
#l01-camp table.camp-shop { margin: 10px auto; border-collapse: collapse; text-align: left; }
#l01-camp table.camp-shop td { padding: 4px 8px; border-top: 1px solid #333; vertical-align: top; }
#l01-camp tr.locked { opacity: 0.45; }
#l01-camp button { font: 14px monospace; background: #2a3340; color: #eee; border: 1px solid #567; padding: 4px 12px; cursor: pointer; }
#l01-camp button#camp-go { font-size: 16px; padding: 6px 18px; background: #3a4a2a; }
#l01-camp #camp-note { color: #ffd88a; min-height: 1.6em; }
`;
