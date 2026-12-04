# Footsteps, crouch: credits

Candidates for the Level 1 listening page (gyms/audio-l01.html), cue #16 (should) in docs/audio/l01-tunnel-priorities.md.
Plays at: Anywhere; best taught near the junction.

| File | Made from | Author | Licence | Source |
|---|---|---|---|---|
| concrete-soft.ogg | 01-footstep_0.ogg + 02-footstep.ogg, sequenced, −10 dB | GboxMikeFozzy | CC0 1.0 (public domain) | "Footsteps", https://opengameart.org/content/footsteps-0 |

Downloaded unmodified from OpenGameArt, where each page lists the licence as CC0 (public domain).
Processing (tools/build-audio-l01.py, ffmpeg): mixed to mono at 44.1 kHz, trimmed, short single
sounds laid out in sequence where noted, levelled (one-shots peak at -1 dBFS, beds at a -24 dB mean),
short fades, Ogg Vorbis q4. Distance, echo and gain are shaped at playback.
CC0 needs no attribution; credited anyway.

## #265 One-shot steps (in the game now)

The crouch steps on dry floor play these single-step one-shots, one per stride (never the same twice running).
They are **generated placeholders** (filtered-noise heel click plus a low thump, a softer toe tap, a short
tunnel slap, faded out by ~0.3 s; no cloth, no scrape), pending real CC0 single-step recordings.
The files above (concrete-a/-b) stay for the listening page.

| File | Made from | Author | Licence | Source |
|---|---|---|---|---|
| concrete-01.ogg | generated in-repo by tools/synth-footsteps.py (softer and lower in level, toe 75-95 ms later) | Cryptid Hunter team | CC0 1.0 (public domain), our own work | this repository |
| concrete-02.ogg | generated in-repo by tools/synth-footsteps.py (softer and lower in level, toe 75-95 ms later) | Cryptid Hunter team | CC0 1.0 (public domain), our own work | this repository |
| concrete-03.ogg | generated in-repo by tools/synth-footsteps.py (softer and lower in level, toe 75-95 ms later) | Cryptid Hunter team | CC0 1.0 (public domain), our own work | this repository |
| concrete-04.ogg | generated in-repo by tools/synth-footsteps.py (softer and lower in level, toe 75-95 ms later) | Cryptid Hunter team | CC0 1.0 (public domain), our own work | this repository |
| concrete-05.ogg | generated in-repo by tools/synth-footsteps.py (softer and lower in level, toe 75-95 ms later) | Cryptid Hunter team | CC0 1.0 (public domain), our own work | this repository |
