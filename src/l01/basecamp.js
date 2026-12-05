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
import { pixelIcon } from '../ui/pixelIcons.js';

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

/**
 * The apartment screen (#88; #306 laid over a live render of the room). #316 cut to what you need at a glance: your
 * cash and credibility, then one button per station. COMPUTER opens the shop (view 'shop'), SHELF shows what goes
 * down with you next trip (view 'pack'), DOOR goes back down (#camp-go, on every view). Shop rows are an icon, the
 * name, the price and Buy (data-buy="<id>"); the description shows when the row is hovered or focused. The rules
 * are unchanged.
 */
const SHOP_ICON = { lunch: 'lunch', dryClothes: 'dryClothes', snack: 'snack', boots: 'boots' };
/** The one-word-ish reason an item can't be bought, for the row. */
export function shortWhy(why) {
  if (!why) return '';
  if (/cleared/.test(why)) return 'Clear Level 1';
  if (/full/.test(why)) return 'Pack full';
  if (/owned/.test(why)) return 'Owned';
  return why.replace(/^need /, 'Need ');
}
/** Shop rows as HTML (no wrapper), shared with the desk computer's SHOP app. */
export function renderShopRows(state, cash) {
  return shopModel(state, cash).map((r) => `<li class="cs-row${r.unlocked ? '' : ' locked'}" tabindex="0" title="${r.what}">` +
    `${pixelIcon(SHOP_ICON[r.key] ?? 'unknown', { cls: 'cs-ic' })}<span class="cs-name">${r.name}${r.kind === 'gear' || !r.have ? '' : ` <small>×${r.have}</small>`}</span>` +
    `<b class="cs-price">${formatCAD(r.cents)}</b>` +
    (r.canBuy ? `<button data-buy="${r.id}">BUY</button>` : `<span class="cs-why">${r.unlocked ? '' : pixelIcon('lock', { cls: 'cs-lk' })}${shortWhy(r.why)}</span>`) +
    `<span class="cs-what">${r.what}</span></li>`).join('');
}

export function renderCamp({ state, cash, note = '', goLabel = 'Go back down', credibility = null, view = 'home' }) {
  const lo = loadout(state), c = campOf(state);
  const next = [c.stock.lunch ? `${c.stock.lunch} lunch` : '', c.stock.snack ? `${c.stock.snack} snack` : '', lo.dryChanges > 1 ? 'dry clothes' : '', lo.waterResist ? 'boots' : ''].filter(Boolean);
  const station = (v, st, label, extra = '') => `<button class="camp-station" data-view="${v}"><span class="camp-btn-st">${st}</span>${label}${extra}</button>`;
  const back = '<button class="camp-back" data-view="home">◀ BACK</button>';
  let body;
  if (view === 'shop') body = `${back}<div class="camp-sth">COMPUTER · SHOP</div><ul class="camp-shop">${renderShopRows(state, cash)}</ul>`;
  else if (view === 'pack') body = `${back}<div class="camp-sth">SHELF · PACK</div><div class="camp-line">Starter kit${next.length ? ` + ${next.join(', ')}` : ''}</div>`;
  else body = `<div class="camp-stations">${station('shop', 'COMPUTER', 'Shop')}${station('pack', 'SHELF', 'Pack', next.length ? ` <small>+${next.length}</small>` : '')}</div>`;
  return `<div class="camp pt"><div class="camp-head"><b class="t">HOME</b>` +
    `<div class="camp-nums"><span>CASH <b id="camp-cash">${formatCAD(cash)}</b></span>${credibility == null ? '' : `<span>CRED <b id="camp-cred">${credibility}</b></span>`}</div></div>` +
    body + `<div id="camp-note">${note}</div>` +
    `<button id="camp-go"><span class="camp-btn-st">DOOR</span>${goLabel}</button></div>`;
}

// #306 The board palette: night floor panel over the room, sodium-dark frame, practical-warm heads, birch-bark text.
// #308/#316 The hub pixel type (src/ui/pixelType.js) at whole multiples of --pt-u, every line on the solid night
// panel, every colour pair 4.5:1 or better. Sits in the right third so the room shows.
const U = (n) => `calc(var(--pt-u) * ${n})`;
export const CAMP_CSS = `
#l01-camp { background: transparent; justify-content: flex-end; z-index: 6; }
#l01-camp .camp { box-sizing: border-box; width: min(${U(200)}, 50vw); margin: auto 4vw auto auto; text-align: left; background: #0c0b1e; border: ${U(1)} solid #8a6010;
  box-shadow: inset 0 0 0 ${U(1)} #3a2814, ${U(2)} ${U(2)} 0 #0c0b1e; padding: ${U(5)} ${U(5)} ${U(5)};
  color: #e0dcd0; font: var(--pt-body) / var(--pt-lh) 'CH Tiny5', monospace; }
#l01-camp .camp b { font-weight: normal; }
#l01-camp .camp small { font-size: inherit; color: #b0a8e0; }
#l01-camp .camp-head { border-bottom: ${U(1)} solid #3a2814; padding-bottom: ${U(3)}; margin-bottom: ${U(4)}; }
#l01-camp .camp-head b.t { display: block; color: #f0b040; font: 700 var(--pt-big) / calc(var(--pt-big) * 1.2) 'CH Silkscreen', monospace; }
#l01-camp .camp-nums { display: flex; flex-wrap: wrap; gap: ${U(1)} ${U(8)}; margin-top: ${U(2)}; color: #b0a8e0; font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; align-items: baseline; }
#l01-camp .camp-nums b { color: #fff2c0; font: var(--pt-num) / var(--pt-lh) 'CH Press Start 2P', monospace; margin-left: ${U(2)}; }
#l01-camp button { font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; background: #141a40; color: #e0dcd0; border: ${U(1)} solid #5a5ab0; padding: 0 ${U(3)}; cursor: pointer; }
#l01-camp button:hover, #l01-camp button:focus { background: #1f3590; border-color: #8090d0; outline: none; }
#l01-camp .camp-stations { display: flex; flex-direction: column; gap: ${U(3)}; }
#l01-camp button.camp-station, #l01-camp button#camp-go { display: flex; align-items: baseline; gap: ${U(4)}; width: 100%; text-align: left; font: var(--pt-body) / var(--pt-lh) 'CH Tiny5', monospace; padding: ${U(3)} ${U(4)}; }
#l01-camp button#camp-go { margin-top: ${U(3)}; background: #3a2814; border-color: #c89a20; color: #fff2c0; }
#l01-camp button#camp-go:hover, #l01-camp button#camp-go:focus { background: #3a2a1a; border-color: #f0b040; }
#l01-camp .camp-btn-st { color: #f0b040; font: 700 var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; min-width: ${U(36)}; }
#l01-camp button.camp-back { margin-bottom: ${U(3)}; }
#l01-camp .camp-sth { color: #f0b040; font: 700 var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; border-left: ${U(1)} solid #c89a20; padding-left: ${U(3)}; margin-bottom: ${U(2)}; }
#l01-camp .camp-line { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.camp-shop { list-style: none; margin: 0; padding: 0; }
.camp-shop .cs-row { display: grid; grid-template-columns: ${U(10)} 1fr auto auto; align-items: center; gap: 0 ${U(3)}; padding: ${U(2)} ${U(1)}; border-top: ${U(1)} solid #2a1a6a; outline: none; }
.camp-shop .cs-row:hover, .camp-shop .cs-row:focus, .camp-shop .cs-row:focus-within { background: #141a40; }
.camp-shop .cs-ic { width: ${U(8)}; height: ${U(8)}; }
.camp-shop .cs-name { color: #e0dcd0; }
.camp-shop .cs-price { color: #f0b040; font: var(--pt-num) / var(--pt-lh) 'CH Press Start 2P', monospace; text-align: right; }
.camp-shop .cs-why { display: inline-flex; align-items: center; gap: ${U(1)}; color: #b0a8e0; font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; white-space: nowrap; }
.camp-shop .cs-lk { width: ${U(6)}; height: ${U(6)}; }
.camp-shop .cs-what { display: none; grid-column: 2 / -1; color: #b0a8e0; }
.camp-shop .cs-row:hover .cs-what, .camp-shop .cs-row:focus .cs-what, .camp-shop .cs-row:focus-within .cs-what { display: block; }
.camp-shop .cs-row.locked .cs-name, .camp-shop .cs-row.locked .cs-price { color: #b0a8e0; }
#l01-camp #camp-note { color: #f0b040; min-height: var(--pt-lh); margin-top: ${U(2)}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@media (max-aspect-ratio: 4/3) { #l01-camp .camp { width: 92vw; margin: auto; } }
`;
