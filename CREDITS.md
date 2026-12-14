# Credits

Third-party and generated assets in Cryptid Hunter. Per-folder details live next to the files
(public/audio/l01/*/CREDITS.md; tools/credits-audio-l01.mjs lists the Level 1 audio library).

## Audio: player footsteps on dry floor

| Files | Licence | Source | Notes |
|---|---|---|---|
| public/audio/l01/footsteps-walk/concrete-01..05.ogg | CC0 1.0 (public domain) | https://opengameart.org/content/footsteps-0 and https://opengameart.org/content/100-cc0-sfx-2 (GboxMikeFozzy / rubberduck) | real recorded steps cut from concrete-a.ogg (GboxMikeFozzy) and concrete-b.ogg (rubberduck) by tools/cut-footsteps.py |
| public/audio/l01/footsteps-sprint/concrete-01..05.ogg | CC0 1.0 (public domain) | https://opengameart.org/content/footsteps-0 (GboxMikeFozzy) | real recorded steps cut from concrete-fast.ogg (GboxMikeFozzy) by tools/cut-footsteps.py |
| public/audio/l01/footsteps-crouch/concrete-01..05.ogg | CC0 1.0 (public domain) | https://opengameart.org/content/footsteps-0 (GboxMikeFozzy) | real recorded steps cut from concrete-soft.ogg (GboxMikeFozzy) by tools/cut-footsteps.py |

Stair and wading steps are unchanged: OpenGameArt CC0 clips, see their folders' CREDITS.md.

## Audio: Oro-Medonte woods (#419)

| Sounds | Licence | Source | Notes |
|---|---|---|---|
| Forest day bed (low wind, gusts, canopy leaves, undergrowth rustles); bird and squirrel flee sounds; deer and Gouger thuds on leaf litter | Original, generated in code (no third-party audio) | src/wildlife/rustle.js, src/hunt/dread.js, src/wildlife/woodsLife.js, src/cryptids/gougerSounds.js | Synthesised from filtered noise because the CC0 libraries (freesound.org, OpenGameArt, Kenney, Pixabay) couldn't be reached from the agent's network. The bird whistles were removed. Renders for review: .ballast/media/t419/*.ogg (tools/render-t419.mjs). |
