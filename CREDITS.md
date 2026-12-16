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

## Audio: Oro-Medonte woods, recorded (#414)

Recorded clips in public/audio/oro/, all from freesound.org under CC0 1.0 (public domain; https://creativecommons.org/publicdomain/zero/1.0/). Each was cut, made mono 44.1 kHz, high-passed (birds 1 kHz, squirrels 400 Hz, the rest 60–150 Hz), faded at both ends and peak-normalised. Nothing synthesised replaces a call: until the clips load the #419 rustles stand in.

| File(s) | Recording | Author | Licence | Source | Cut |
|---|---|---|---|---|---|
| bird-chickadee-1.ogg, bird-chickadee-2.ogg | 210411 Black-capped Chickadee, main and high pitched calls, Toronto | TRP | CC0 1.0 | https://freesound.org/people/TRP/sounds/616954/ | 1.0–5.9 s and 6.2–10.0 s |
| bird-chickadee-alarm.ogg | Black Capped Chickadee bird call | nfrae | CC0 1.0 | https://freesound.org/people/nfrae/sounds/703254/ | whole call |
| bird-whitethroat-1.ogg, bird-whitethroat-2.ogg | 210429 White-throated Sparrow, song close, Toronto | TRP | CC0 1.0 | https://freesound.org/people/TRP/sounds/616963/ | 2.3–5.7 s and 16.3–20.2 s |
| bird-robin-1.ogg | 210411 American Robin, song, Toronto | TRP | CC0 1.0 | https://freesound.org/people/TRP/sounds/616955/ | 0.3–6.4 s |
| bird-vireo-1.ogg | Red Eyed Vireo May 2 2026 | kvgarlic | CC0 1.0 | https://freesound.org/people/kvgarlic/sounds/852815/ | 0–4.9 s, high-passed 1.2 kHz (traffic rumble) |
| bird-songsparrow-1.ogg | SongSparrowSongMarch52012.wav | kvgarlic | CC0 1.0 | https://freesound.org/people/kvgarlic/sounds/171463/ | 0–4.0 s |
| squirrel-chatter-1.ogg | Red_Squirrel_chatter.wav | philberts | CC0 1.0 | https://freesound.org/people/philberts/sounds/111393/ | 1.3–5.3 s |
| squirrel-chatter-2.ogg | Rodents - Eastern Gray Squirrel; Chatter, Close Perspective | TheKingOfGeeks360 | CC0 1.0 | https://freesound.org/people/TheKingOfGeeks360/sounds/852386/ | 0–3.5 s |
| wings-1.ogg | Birds_flapping 1.wav | deleted_user_2104797 | CC0 1.0 | https://freesound.org/people/deleted_user_2104797/sounds/164477/ | 0.4–2.7 s |
| wings-2.ogg | Wings flapping.wav | EugeneEverett | CC0 1.0 | https://freesound.org/people/EugeneEverett/sounds/596521/ | 0.2–1.7 s |
| rustle-1.ogg, rustle-2.ogg | Rustling leaves | giddster | CC0 1.0 | https://freesound.org/people/giddster/sounds/437356/ | 2.4–4.2 s and 5.2–6.9 s |
| rustle-3.ogg | Bushes Rustling.WAV | G.Lamont | CC0 1.0 | https://freesound.org/people/G.Lamont/sounds/117884/ | 4.0–6.0 s |
| rustle-4.ogg | Leaves_Rustling_Edited.wav | AmberdeMeillon | CC0 1.0 | https://freesound.org/people/AmberdeMeillon/sounds/443065/ | 0.5–3.0 s |
| skitter-1.ogg, skitter-2.ogg, skitter-3.ogg | Animal footsteps on dry leaves | melle_teich | CC0 1.0 | https://freesound.org/people/melle_teich/sounds/628400/ | 0.2–2.0, 2.5–4.8, 3.8–5.3 s |
| gust-1.ogg, gust-2.ogg, gust-3.ogg | Forest, close up of trees rustling in the wind.wav | Anya_Media | CC0 1.0 | https://freesound.org/people/Anya_Media/sounds/523389/ | 39.5–47, 61.5–71.5, 115.5–119.5 s, 0.9 s fades |
| creek-loop.ogg | Gentle Stream Natural Stream Sound | BurghRecords | CC0 1.0 | https://freesound.org/people/BurghRecords/sounds/446019/ | 10–32 s, last 2 s crossfaded into the head: LOOP 0–20 s |

## Audio: the stalking Gouger's twig snaps (#443)

| File(s) | Made from | Author | Licence | Source |
|---|---|---|---|---|
| twig-snap-1.ogg, twig-snap-2.ogg, twig-snap-3.ogg, twig-snap-4.ogg (public/audio/oro/) | impactWood_medium_000/002/004 and impactWood_heavy_001/003 (as public/audio/knock/), sped up 2–2.8× and high-passed 1.4 kHz so they crack rather than knock, layered on the real cracks in "Animal footsteps on dry leaves" (as public/audio/oro/skitter-1..3.ogg, at 1.48, 1.92, 0.57 and 0.62 s) | Kenney (kenney.nl); melle_teich | CC0 1.0 (public domain) | https://kenney.nl/assets/impact-sounds; https://freesound.org/people/melle_teich/sounds/628400/ |

Cut and layered from recordings already in the repo by tools/build-twig-snaps.py (mono 44.1 kHz, high-passed 300 Hz, faded, peak -1 dBFS). Nothing synthesised: freesound.org, OpenGameArt and Kenney couldn't be reached from the agent's network, so no new recordings were fetched. The Gouger's rustles while it stalks reuse rustle-1..4 and skitter-1..3 above.

## Audio: Oro-Medonte woods (#419)

| Sounds | Licence | Source | Notes |
|---|---|---|---|
| Forest day bed (low wind, gusts, canopy leaves, undergrowth rustles); bird and squirrel flee sounds; deer and Gouger thuds on leaf litter | Original, generated in code (no third-party audio) | src/wildlife/rustle.js, src/hunt/dread.js, src/wildlife/woodsLife.js, src/cryptids/gougerSounds.js | Synthesised from filtered noise because the CC0 libraries (freesound.org, OpenGameArt, Kenney, Pixabay) couldn't be reached from the agent's network. The bird whistles were removed. #414: the critter sounds, canopy gusts, distant birds and creek are now the recorded CC0 clips above; these synth sounds remain the low wind bed, the canopy hiss inside a gust, the undergrowth stirs, deer thuds and the fallback while the clips load. Renders for review: .ballast/media/t419/*.ogg (tools/render-t419.mjs). |
