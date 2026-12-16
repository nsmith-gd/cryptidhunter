// #418 Re-reading a sign: look at a sign you've already read and press E, and its direction hint shows again for about
// REREAD.seconds while its pencil mark on the M map is lit up for the same time (the map stays where it is: raise it
// with M to see the mark). Each sign keeps its own 'read' flag (clue.read, set by the journal).
export const REREAD = { seconds: 4 };

/** Hook ClueFinder's re-read to the hint and the map. Returns the handler. */
export function wireReread({ clueFinder, journal, trailReader, fieldMap, cfg = REREAD }) {
  const handler = (clue) => {
    const entry = journal.entries.find((e) => e.clueId === clue.id);
    const fresh = trailReader.rereading?.(clue);   // #468 a sign read again points at where it is now
    if (fresh && entry) entry.hint = fresh;
    const hint = fresh ?? entry?.hint ?? trailReader.hintFor(clue);
    trailReader.show(hint, cfg.seconds);
    fieldMap?.highlight(clue.id, cfg.seconds, { x: clue.x, z: clue.z });
    return hint;
  };
  clueFinder.onReread = handler;
  return handler;
}
