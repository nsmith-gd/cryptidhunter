# Footsteps, walk (dry): credits

Candidates for the Level 1 listening page (gyms/audio-l01.html), cue #1 (must) in docs/audio/l01-tunnel-priorities.md.
Plays at: Everywhere dry: stair foot, junction, side passages, grate, exit.

| File | Made from | Author | Licence | Source |
|---|---|---|---|---|
| concrete-a.ogg | 03–06-footstep.ogg, sequenced | GboxMikeFozzy | CC0 1.0 (public domain) | "Footsteps", https://opengameart.org/content/footsteps-0 |
| concrete-b.ogg | sfx100v2_footstep_01/02.ogg, sequenced | rubberduck | CC0 1.0 (public domain) | "100 CC0 SFX #2", https://opengameart.org/content/100-cc0-sfx-2 |

Downloaded unmodified from OpenGameArt, where each page lists the licence as CC0 (public domain).
Processing (tools/build-audio-l01.py, ffmpeg): mixed to mono at 44.1 kHz, trimmed, short single
sounds laid out in sequence where noted, levelled (one-shots peak at -1 dBFS, beds at a -24 dB mean),
short fades, Ogg Vorbis q4. Distance, echo and gain are shaped at playback.
CC0 needs no attribution; credited anyway.

## #265 One-shot steps (in the game now)

The walk steps on dry floor play these single-step one-shots, one per stride (never the same twice running).
They are **generated placeholders** (filtered-noise heel click plus a low thump, a softer toe tap, a short
tunnel slap, faded out by ~0.3 s; no cloth, no scrape), pending real CC0 single-step recordings.
The files above (concrete-a/-b) stay for the listening page.

| File | Made from | Author | Licence | Source |
|---|---|---|---|---|
| concrete-01.ogg | generated in-repo by tools/synth-footsteps.py (heel click and thump, toe tap 65-85 ms later) | Cryptid Hunter team | CC0 1.0 (public domain), our own work | this repository |
| concrete-02.ogg | generated in-repo by tools/synth-footsteps.py (heel click and thump, toe tap 65-85 ms later) | Cryptid Hunter team | CC0 1.0 (public domain), our own work | this repository |
| concrete-03.ogg | generated in-repo by tools/synth-footsteps.py (heel click and thump, toe tap 65-85 ms later) | Cryptid Hunter team | CC0 1.0 (public domain), our own work | this repository |
| concrete-04.ogg | generated in-repo by tools/synth-footsteps.py (heel click and thump, toe tap 65-85 ms later) | Cryptid Hunter team | CC0 1.0 (public domain), our own work | this repository |
| concrete-05.ogg | generated in-repo by tools/synth-footsteps.py (heel click and thump, toe tap 65-85 ms later) | Cryptid Hunter team | CC0 1.0 (public domain), our own work | this repository |
