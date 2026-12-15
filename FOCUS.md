# Current focus: Level 1, the Cabbagetown underground

> **Design direction, read first:** [`docs/design-pillars.md`](docs/design-pillars.md), "Fear meets tension": every cryptid is elusive and dangerous, and the challenge is getting close enough for the photo without getting hurt. Reference: [The Long Dark: why it works](https://claude.ai/artifact/JqbW37AbN5z2P9TT1eDqSw).

> **Director's directive:** "The first level is the Cabbagetown underground. Build only that until the iterative play test cycle is running."

Every agent picking up work: read this first. Until the Level 1 play test cycle is running, work that isn't on the in-scope list below waits.

## What "the play test cycle is running" means
- A fresh build boots straight into Level 1 in one step, and the level can be restarted in one step (board ticket #160).
- The director can play Level 1 start to finish (into the tunnels, survive the cold and hunger, find evidence, photograph the creature, escape), give notes, and the next build answers those notes.
- Level 1 is the story opener: great creature design, a strong story set-up and a cinematic low-poly pixel-art look. It teaches getting the right photo, gathering evidence and managing survival (GDD section 1.5, level 01).

## In scope
| Board tickets | What |
|---|---|
| #119–#128 | Level 1 Cabbagetown tunnel tickets: the level, its creature, story, evidence and survival teaching |
| #111–#118 | Level 1 foundation tickets: the systems the Level 1 loop needs |
| #88 | Base camp, shop and upgrades: **only** as far as the Level 1 loop needs it (trip cost, kit, settling what you bring out) |
| #159, #160 | This focus note, and the one-step "Play Level 1" launch with quick restart |

## Parked: don't start or extend these
| Board ticket | What | Why parked |
|---|---|---|
| #92 | Mothman | Later level (08) |
| #158 | Chupacabra | Not a Level 1 creature |
| #157 | Lake Simcoe shore | Level 03 |
| #110 | Bigfoot re-animation | Pine Hollow creature, not Level 1 |
| #96 | Story beats beyond Level 1 | Only the Level 1 story beats are in scope |

Also parked by the same directive: other levels and gyms (Oro-Medonte, Point Pleasant, Pine Barrens, Lake Timiskaming, the Ozarks and the G02–G09 gyms). They stay in the repo and keep building, but don't add to them now.

## Where Level 1 lives
- Play test it: `npm run play` (opens `/tunnel.html?play`), or the **PLAY LEVEL 1** button at the top of the main start screen. Fresh default kit, no HQ, never touches the saved career; **F9** (or Shift+Backspace) restarts the level from scratch.
- Page: `tunnel.html` (`src/l01/`). `npm run dev`, then open `/tunnel.html`. `?gym` is the G01 tunnel gym with a fixed seed.
- Design: GDD section 1.5 (level 01), 5.4 row 01, 6.2 row 01, the tutorial rules in 2.2 and 6.1.
- Status per GDD section: `docs/gap-list.md`.
