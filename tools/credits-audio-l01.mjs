// Write public/audio/l01/<cue>/CREDITS.md for every cue from src/gyms/audioL01Data.js (#183).
// Run: node tools/credits-audio-l01.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { ROWS, SOURCES } from '../src/gyms/audioL01Data.js';

const head = (r) => `# ${r.title}: credits

Candidates for the Level 1 listening page (gyms/audio-l01.html), cue #${r.n} (${r.tier}) in docs/audio/l01-tunnel-priorities.md.
Plays at: ${r.where}.

| File | Made from | Author | Licence | Source |
|---|---|---|---|---|
`;
const tail = `
Downloaded unmodified from OpenGameArt, where each page lists the licence as CC0 (public domain).
Processing (tools/build-audio-l01.py, ffmpeg): mixed to mono at 44.1 kHz, trimmed, short single
sounds laid out in sequence where noted, levelled (one-shots peak at -1 dBFS, beds at a -24 dB mean),
short fades, Ogg Vorbis q4. Distance, echo and gain are shaped at playback.
CC0 needs no attribution; credited anyway.
`;
for (const r of ROWS) {
  if (!r.cands.length) continue;
  const rows = r.cands.map((c) => {
    const s = c.src.map((k) => SOURCES[k]);
    return `| ${c.file}.ogg | ${c.from} | ${s.map((x) => x.author).join('; ')} | CC0 1.0 (public domain) | ${s.map((x) => `"${x.title}", ${x.url}`).join('; ')} |`;
  }).join('\n');
  mkdirSync(`public/audio/l01/${r.cue}`, { recursive: true });
  writeFileSync(`public/audio/l01/${r.cue}/CREDITS.md`, head(r) + rows + '\n' + tail);
}
console.log('credits written for', ROWS.filter((r) => r.cands.length).length, 'cues');
