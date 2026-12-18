// #471 The fire lookout's deck look spots: at the deck's rail, looking out along a compass heading, at 7:16 PM.
// Headings: 0 north (-z), 90 east (+x), 180 south (+z), 270 west (-x). Yaw as the gym's face(): atan2(-dx, -dz).
export const DECK_AT = 19 * 60 + 16;   // 7:16 PM (minutes after midnight)
export const DECK_SPOTS = [
  { key: 'decknorth', id: 'deckN', name: 'Lookout deck N', heading: 0 },
  { key: 'deckeast', id: 'deckE', name: 'Lookout deck E', heading: 90 },
  { key: 'decksouth', id: 'deckS', name: 'Lookout deck S', heading: 180 },
  { key: 'deckwest', id: 'deckW', name: 'Lookout deck W', heading: 270 },
];
/** Where to stand on the deck ({ x, z, y, half }) for a heading: 0.6 m in from the rail, facing out. */
export function deckPose(deck, heading, inset = 0.6) {
  const a = heading * Math.PI / 180, fx = Math.sin(a), fz = -Math.cos(a), o = Math.max(0, deck.half - inset);
  const x = deck.x + fx * o, z = deck.z + fz * o;
  return { x, z, y: deck.y + 0.02, yaw: Math.atan2(-fx, -fz), pitch: -0.08 };
}
