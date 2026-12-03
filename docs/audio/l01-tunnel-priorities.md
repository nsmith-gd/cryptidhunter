# Level 1 tunnel audio priorities (L0 Greybox)

What the player must hear in the Cabbagetown tunnels, ranked, with the reason for each cue, where it plays and what triggers it. Scope is sound effects and ambience only, with no music scoring. Ticket #182; the listening page is #183 (`gyms/audio-l01.html`).

Walk every place below in `tunnel.html?play` (main menu → PLAY LEVEL 1 · quick test). Route order: the **stair** you come down, which **collapses** behind you; then the **heron mural junction**, where the tunnel splits three ways; west to the **pump room** with its rusted wheel; the **steam alcove** beside it; south to the flooded **culvert**; east to the **streetlight grate**; along the **side passages**; and out by the **exit ladder** (shaft 3).

**In the build now (#215):** all 22 ranked cues are in the tunnel: 21 play CC0 clips (25 files, some cues layer two) and one is a mixing rule. The table [What's in the build](#whats-in-the-build) lists each one's clip, trigger and where to walk to hear it. The listening page `gyms/audio-l01.html` shows the same thing with an **in build** badge on every row and a button for the exact clip the tunnel plays. Add `&audio=debug` to `tunnel.html?play` for an on-screen readout of what is playing.
The synthesized placeholders (the rumble, the square-wave chitter) are gone or only play as a fallback if a clip fails to load.

GDD 13.3: *"Sound playback and perception use shared source events."* Every trigger below is an event the game already logs (or one this doc asks for, marked **new event**). The same event that plays a sound is the one the creature's senses and the trace use.

## The top five (must, in this order)

1. **Footsteps on the dry tunnel floor.** Your own body in the dark. With these missing, the tunnel feels like floating. They are also how you learn that you make noise.
2. **The dread layer.** A low bed that grows the longer you stay in the dark, tied to the Fear value. It is the main tension tool.
3. **Tunnel room tone.** The bed every other cue sits on. Its absence is what makes silence meaningful.
4. **The retreat chitter and scuttle.** The creature tells you it was there, that you scared it off, and which way it went.
5. **The pump-room wheel reveal.** The story beat: a hunched shape against the wheel, then a turn of the head. This sound pays off the whole level.

## The ranked list

Tiers: **must** = needed for the level to read at L0; **should** = clearly better, do next; **could** = nice, only if cheap.
Kind: **pos** = positional (comes from a point in the tunnel, with distance and direction); **bed** = a background loop, not positional (or only loosely).

| # | Tier | Cue | What the player hears | Why (what it tells them) | Where (tunnel beat) | Trigger (source event) | Kind | In build (#215) |
|---:|:---:|---|---|---|---|---|:---:|---|
| 1 | must | Footsteps, walk (dry) | Soft scuffing steps on old concrete and grit, one per stride, a slight tunnel slap | Your own body and pace; that you make noise the creature can hear | Everywhere dry: stair foot, junction, side passages, grate, exit | Player stride (step phase in the walking code); the same step feeds the creature's hearing | pos (at you) | **in build**: `footsteps-walk/concrete-a` |
| 2 | must | Dread layer | A low, slow-breathing drone that swells and gets grainier the longer you're in the dark, and falls back when you reach light or switch the torch on | Threat and body state: you are getting scared, so get to light (it mirrors the FEAR meter, never replaces it) | Long dark stretches: the junction-to-pump-room passage, the culvert detour, the east side passage | Fear value (the `fear` event bands calm / uneasy / terrified, and the value each frame) | bed | **in build**: `dread-layer/drone-deep` + `dread-layer/grain-dark` |
| 3 | must | Tunnel room tone | A near-silent hollow air bed: distant hum, the feel of a long concrete space | Place: you are underground, enclosed; the bed drops out on purpose before the reveal | Whole level, from the stair down | Level start (`attempt-start`) | bed | **in build**: `room-tone/dungeon` |
| 4 | must | Creature retreat: chitter + scuttle | A quick clicking chitter, then claws skittering away down a passage and fading | Threat and direction: it was there, you scared it (light, noise, rushing), and it went *that* way | Wherever it shows: junction, side passages, grate, pump-room door | Creature `startled` (and `slipped-away`) | pos | **in build**: `retreat-chitter/chitter-scuttle-a` |
| 5 | must | Pump-room wheel reveal | The ambience ducks to near silence, a wet breath, a creak of the rusted wheel as it shifts its weight, a low click as its head turns | Story: the first clear sight of it; the photo moment | Pump room, against the wheel | Creature `reveal` (and `reveal-gone`: one scrape as it leaves) | pos | **in build**: `wheel-reveal/breath-creak` |
| 6 | must | Collapse rumble | A deep groan, then falling brick and grit behind you, then dust settling | Story and the way out: the stair is gone, so you need another way up | Stair, first attempt | `entrance-collapsed` | pos (behind you) | **in build**: `collapse/cave-in` |
| 7 | must | Footsteps, wet / wading | Sloshing steps; deeper, slower plunges in the deep culvert | Body state: you are getting wet and cold (pairs with the WET and BODY readouts) | Flooded culvert, puddled stretches | Player stride while `thermo.inWater` is shallow or deep | pos (at you) | **in build**: `footsteps-wet/wading-a` |
| 8 | must | Creature at the edge of the light | Slow claw scrapes and a soft shifting just past your beam; it stops when you stop | Threat and the photo: it is here, at the edge of the light, so hold still and frame it | Vantage points: junction, side passages, grate, pump-room doorway | Creature `showing` (every second while it holds), `emerging` (one scrape as it creeps out) | pos | **in build**: `edge-of-light/scrapes-a` |
| 9 | must | Drips and settling | Single water drips, a tick of cooling pipe, a trickle of grit, at random times and places | Place and unease: the tunnel is old and alive; random enough that you stop trusting every sound | Everywhere; denser in the culvert and pump room | Ambient scheduler (labelled "ambient, non-threatening" in debug, never sent to the creature's senses: GDD 13.3) | pos | **in build**: `drips/basement-drips` |
| 10 | should | Silence on purpose | The room tone and dread layer duck to almost nothing for a second or two | Something is about to happen; the strongest tension tool the tunnel has | Before the reveal; the moment the stair caves in; first steps into the culvert | `reveal` (duck 1.5 s before its sound), `entrance-collapsed` (after the rumble), `place-found` culvert | bed (a mix rule) | **in build**: mix rule (no clip) |
| 11 | should | Streetlight grate: traffic and wind | A car passing high above, a breath of wind through iron bars, a faint city hum | The way to the light and a landmark: "the grate is that way"; it is where the photo works | The grate (east); audible from the side passage leading to it | `place-found` grate, and as a positional loop from the grate | pos | **in build**: `grate/traffic` + `grate/wind` |
| 12 | should | Steam-main hiss | A steady soft hiss and the occasional knock of hot pipe | Body state and place: warmth here; come back when you're cold | Steam alcove | Heat source in range (`thermo.nearHeat`, `warming`) | pos | **in build**: `steam/air` + `steam/hiss-a` |
| 13 | should | Culvert water | Moving water, a low gurgle and lapping off the walls | Place and danger: cold water ahead; the culvert is the one place you can die | Flooded culvert | Positional loop at the culvert; louder on `place-found` culvert | pos | **in build**: `culvert-water/flow-a` |
| 14 | should | Creature notices you | One sharp intake of breath or a single click from the dark, before you see anything | Threat: you've been noticed; slow down | Wherever it first sees you: usually the junction or the side passages | **new event**: creature perception crossing "aware" (it is logged today only as `emerging`) | pos | **in build**: `notices/intake` |
| 15 | should | Creature flinch | A sharp hiss as your torch lands on it | Threat and a lesson: your light scares it, so keep the beam off it | Any vantage point | Creature `flinch` | pos | **in build**: `flinch/hiss-spit` |
| 16 | should | Footsteps, crouch | Much quieter, slower steps | Teaches that crouching is quiet (the creature hears less) | Anywhere; best taught near the junction | Player stride while crouching | pos (at you) | **in build**: `footsteps-crouch/concrete-soft` |
| 17 | should | Footsteps, sprint | Louder, faster slaps, a little breath | Teaches that hurrying is noisy (it bolts from noise) and burns food | Anywhere dry | Player stride while sprinting | pos (at you) | **in build**: `footsteps-sprint/concrete-fast` |
| 18 | should | Exit shaft air | A faint draught and distant street sound falling down a shaft, growing as you get close | The way out: follow the air | Exit ladder (shaft 3), audible from the last side passage | Positional loop at the exit | pos | **in build**: `exit-shaft/draught` + `exit-shaft/air-street` |
| 19 | could | Pump-room tone | A low mechanical resonance from the dead pump, a slow drip into a tank | Place: a big room, a landmark you can recognise with your eyes shut | Pump room | Positional loop at the pump room | pos | **in build**: `pump-room/pump` |
| 20 | could | Creature gone | One far-off scrape, then nothing | It has gone deep; it won't be back tonight | Wherever it was last | Creature `gone` | pos | **in build**: `gone/far-scrape` |
| 21 | could | Footsteps, stair | Hollow steps on metal or concrete treads | Place: the way you came in | Stair (before the collapse, and on later runs when it stays open) | Player stride on the stair cells | pos (at you) | **in build**: `footsteps-stair/hollow-treads` |
| 22 | could | Ladder climb | Hand-over-hand clanks on iron rungs | The way out is happening | Exit ladder | `escaped` via the ladder | pos (at you) | **in build**: `ladder/rungs` |
| 23 | should | Creature presence | Slow breathing, a low wet exhale, a faint wordless murmur or hum, soft shuffles, from down a passage; rare and muffled while it rests, nearer and clearer as it creeps out, close breathing at the edge of your light that stops when you stop, fading away as it leaves | Where it is and which way it is: heard around corners down the passage it is in, before you see it (#267) | Wherever it is: its den, the passage it creeps along, the edge of your light | Creature state (den/hidden, creep/lure/stalk, linger/reveal/backoff/warn, withdraw/startled/duck) and its position, by tunnel | pos (by tunnel) | **in build**: `presence/breath-slow` + `presence/breath-deep` + `presence/exhale-wet` + `presence/murmur` + `presence/hum` + `presence/shuffle` + `presence/shuffle-b` |
| — | never | A chase, footsteps hunting you, a kill | — | GDD: the L01 creature never chases or kills. Changed by the director's #200 ticket: it now has a **signalled bluff charge** (a hiss and rear-up warning, then a roar as it rushes you, pulling up short or swiping, never killing), so the hiss and roar are in on purpose (#201) | — | — | — | the bluff's hiss and roar are in (#201); nothing hunts you |

Already in and not ranked here: the torch click (#113: on, off, dead, swap). It stays as it is.

## What's in the build

What you hear in `tunnel.html?play` today, cue by cue (#215). "Clip" is the file under `public/audio/l01/`; the listening page plays the same file.

| # | Tier | Cue | Status | Clip(s) in the tunnel | What triggers it | Where to hear it |
|---:|:---:|---|:---:|---|---|---|
| 1 | must | Footsteps, walk (dry) | in build | `footsteps-walk/concrete-a` | one step per stride on the dry floor; they stop when you stop (#211) | Anywhere dry: walk from the stair foot to the painted junction |
| 2 | must | Dread layer | in build | `dread-layer/drone-deep` + `dread-layer/grain-dark` | rises with your fear and with time out of the light, silent in a light pool; the grain joins past halfway (#212) | Torch off in the passage from the painted junction to the pump room |
| 3 | must | Tunnel room tone | in build | `room-tone/dungeon` | a hollow air bed across the whole level once you are down the stair (#210) | Anywhere past the stair foot |
| 4 | must | Retreat: chitter + scuttle | in build | `retreat-chitter/chitter-scuttle-a` | when something startles it and it bolts (startled), at the creature (#213) | Rush it or put your beam on it where it shows: the junction or a side passage |
| 5 | must | Pump-room wheel reveal | in build | `wheel-reveal/breath-creak` | at the pump-room wheel reveal, after the bed hushes (#213, #212) | The pump room, on your first sighting |
| 6 | must | Collapse rumble | in build | `collapse/cave-in` | when the entrance collapses behind you, then 4.5 s of near-silence (#212) | The entrance stair, on your first trip down |
| 7 | must | Footsteps, wet / wading | in build | `footsteps-wet/wading-a` | one step per stride while you are in water (#211) | The flooded culvert, south of the pump room |
| 8 | must | Creature at the edge of the light | in build | `edge-of-light/scrapes-a` | every 3 to 5 s while it is out at the edge of your light, within 28 m (#213) | Stand still where it shows: the junction, side passages, the grate |
| 9 | must | Drips and settling | in build | `drips/basement-drips` | single drips at random times around you, denser at the culvert and the pump room (#210) | Everywhere; densest in the pump room |
| 10 | should | Silence on purpose | in build | mix rule (no clip) | every bed ducks almost to nothing: 4.5 s after the collapse, 3.5 s on your first steps into the culvert water, 5 s before the pump-room reveal (#212) | Step into the culvert water for the first time |
| 11 | should | Streetlight grate: traffic and wind | in build | `grate/traffic` + `grate/wind` | looping at the grate, heard down the passages from 36 m away by tunnel (#228, #214) | Walk east from the painted junction toward the grate |
| 12 | should | Steam-main hiss | in build | `steam/air` + `steam/hiss-a` | the steam main’s soft hiss, plus a hiss burst every 2 to 4.5 s; louder and about every second while you warm at it (#228, #214) | The warm alcove, east of the pump room |
| 13 | should | Culvert water | in build | `culvert-water/flow-a` | looping at the culvert, heard from 28 m away by tunnel (#228, #214) | South of the pump room |
| 14 | should | Creature notices you | in build | `notices/intake` | when it notices you (its awareness crosses "aware"), at most once every 20 s (#213) | The junction or the side passages, the first time it sees you |
| 15 | should | Creature flinch | in build | `flinch/hiss-spit` | when your torch lands on it (flinch) (#213) | Put your beam on it wherever it shows |
| 16 | should | Footsteps, crouch | in build | `footsteps-crouch/concrete-soft` | one step per stride while crouched (hold C or Ctrl) (#211) | Crouch-walk anywhere dry |
| 17 | should | Footsteps, sprint | in build | `footsteps-sprint/concrete-fast` | one step per stride while sprinting (hold Shift) (#211) | Sprint anywhere dry |
| 18 | should | Exit shaft air | in build | `exit-shaft/draught` + `exit-shaft/air-street` | the draught carries 64 m by tunnel and leads you turn by turn to the ladder; street air near the shaft (#214, #228) | From the lower junction south-east to the exit ladder |
| 19 | could | Pump-room tone | in build | `pump-room/pump` | looping in the pump room, heard from 24 m away by tunnel (#228, #214) | The pump room |
| 20 | could | Creature gone | in build | `gone/far-scrape` | quietly, where it was last seen, when it has gone for the night (#213) | After it leaves for the night |
| 21 | could | Footsteps, stair | in build | `footsteps-stair/hollow-treads` | one step per stride on the entrance stair (#211) | The entrance stair, before it collapses |
| 22 | could | Ladder climb | in build | `ladder/rungs` | when you climb out at the exit ladder (escaped), then the hatch clanks open (#228) | Climb out at the exit ladder |
| 23 | should | Creature presence | in build | `presence/breath-slow` + `presence/breath-deep` + `presence/exhale-wet` + `presence/murmur` + `presence/hum` + `presence/shuffle` + `presence/shuffle-b` | from the creature's position, by tunnel: every 12–22 s in its den, 3.5–6.5 s creeping, every 4 s at the edge of the light while you move, fading as it leaves (#267) | Torch off at the heron-mural junction, stand still |

Also in the tunnel, beyond this list:
- the creature's bluff charge: a hiss (`flinch/hiss-spit`) and a roar (`notices/intake` with `collapse/low-rumbling` and a synthesized growl), from #200 and #201;
- the scare events (#199): debris, a failing lamp, growls from side passages (synthesized placeholders for now);
- every action makes a sound (#228): torch, camera, pick-up, eating, drinking, clothes, notes, the hatch;
- the street above, down the stair before the collapse (#228);
- rats and bats (#243).
- The torch click (#113).

## Tension curve

How the sound changes over the first few minutes (the director's "stair → long dark stretch → light pool → reveal").

1. **The stair.** Street sound fading above you (could), your steps on the treads, then room tone. Then the collapse: rumble, debris, and two seconds of near silence while the dust settles. The silence is the hook.
2. **The long dark stretch** (junction → pump-room passage, torch off or low). Room tone and your footsteps. The dread layer rises slowly with Fear, adding a grainy upper layer as you go from *uneasy* to *terrified*. Drips land at random, sparser at first and then a little closer together. Nothing threatening is real yet.
3. **A light pool** (the mural bulb, the grate's streetlight, the steam alcove). The dread layer falls back over a few seconds. The place's own sound takes over: city hum at the grate, hiss in the alcove. This is the relief beat, so it should feel like breathing out.
4. **The reveal** (pump room). The bed ducks to almost nothing. Then: a breath, the wheel creaking under its weight, the click of its head turning. If you scare it: chitter, scuttle away, silence. If you hold still: soft shifting at the edge of the light while you frame the shot.

The rule that makes this work is that the bed is always there except when we take it away on purpose.

## Sourcing rule

- **CC0 only** (public domain). Kenney packs are the first choice, for example "Impact Sounds" and "RPG Audio". Other CC0 libraries are fine if the licence is CC0 on the page itself.
- Use the **vendored-copy route** from `public/audio/knock/CREDITS.md`. kenney.nl, OpenGameArt and Freesound can't be reached from the build environment, so take files from an unmodified copy of the pack vendored in a public repository whose licence file lists them as Kenney CC0. Record that repository and path.
- **Credit anyway**: every folder under `public/audio/` has a `CREDITS.md` table with file, source file, author, licence and source. Note any processing (mono, trim, loudness to -14 LUFS, fades). Pitch, echo, distance low-pass, gain and pan happen at playback, not in the file.
- One folder per cue: `public/audio/l01/<cue>/` (#183 puts the candidates there).
- No music, no voice, nothing CC-BY or "free for non-commercial".

## Accessibility rule

- **Never by sound alone.** No critical state is shown only by sound: hunger, cold, wetness, fear, the creature being near, the way out. Each already has a meter, warning, toast or field-note line, and keeps it. Sound adds to it.
- **Captions for every meaningful cue**, with direction where it is known, and without naming the creature (GDD 13.3: captions don't identify an unknown species):
  - "[clicking chitter, skittering away: left]" (#4)
  - "[a breath; something heavy shifts against metal]" (#5)
  - "[rumble and falling brick behind you]" (#6)
  - "[claws scraping, just past the light: ahead]" (#8)
  - "[a sharp intake of breath in the dark]" (#14)
  - "[a hiss]" (#15)
  - "[a car passes far above: right]" (#11)
- Ambient non-threatening sounds (drips, settling, room tone, the steam hiss) are **not** captioned and **not** announced, as GDD 13.3 says. The dread layer isn't captioned either, because the FEAR meter already shows it.
- Loudness: nothing sudden louder than the collapse; the reveal is quiet, not a jump-scare blast.

## Not in scope (L0 Greybox)

Music, mixing polish, reverb zones per room, voice, final assets. This list sets the order to build and test in. The listening page (#183) is where candidates get judged by ear.
