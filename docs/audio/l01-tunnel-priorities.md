# Level 1 tunnel audio priorities (L0 Greybox, cycle 3)

What the player must hear in the Cabbagetown tunnels, ranked, with the reason for each cue, where it plays and what triggers it. Scope is sound effects and ambience only, with no music scoring. This revision is ticket #269. It rewrites the list from the director's cycle 3 notes: creepy, not jump-scare. Earlier revisions were #182 (the list) and #215 (what's in the build). The listening page is `gyms/audio-l01.html` (main menu → Level 1 listening page).

## The tone rule (read this first)

**Dread and presence over shocks.** The tunnel scares by making you feel that something is near, not by making you jump.

- **The scariest tools are breaths and near-human murmurs from around corners.** A slow breath from a side passage you haven't looked down yet. A wordless murmur that stops when you stop. These sounds come from a direction, so they also guide you: towards the creature when you want the photo, away when you don't.
- **No stingers, no screeches, no sudden pops.** Nothing jumps out of the mix. A threat arrives as a build, then ends in silence, not a hit.
- **Silence is a tool.** The bed is always there, except when we take it away on purpose. The quiet after a build is the moment of dread.
- **Quiet beats loud.** When in doubt, make it softer, further away and more to one side.

Walk every place below in `tunnel.html?play` (main menu → PLAY LEVEL 1 · quick test). Add `&audio=debug` for an on-screen readout of what is playing. Route order:
1. The **stair** you come down, which **collapses** behind you.
2. The **heron mural junction**, where the tunnel splits three ways.
3. West to the **pump room** with its rusted wheel, and the **steam alcove** beside it.
4. South to the flooded **culvert**.
5. East to the **streetlight grate**, along the **side passages**.
6. Out by the **exit ladder** (shaft 3).

GDD 13.3: *"Sound playback and perception use shared source events."* Every trigger below is an event the game already logs, or one this doc asks for (marked **new event**). The same event that plays a sound is the one the creature's senses and the trace use.

**Status badges.** **in build** means the tunnel plays it today. **not yet** means the cue is ranked here, and the ticket in brackets is building it this cycle:
- #264: menu and title level
- #265: clean footsteps
- #266: the de-jump-scare pass
- #267: creature presence (landed: in build)
- #268: tension builds

The listening page shows the same badge on every row.

## The top five (must, in this order)

1. **Creature presence: breathing and murmurs.** The most important sound in the level, and the one the director singled out. It tells you it's near, without showing it. It also points the way, because it comes from a direction. **in build** (#267: carried down the tunnels from where it is, rarer and muffled in its den, closer and clearer as it creeps out)
2. **Footsteps on the dry floor.** Your own body in the dark, and how you learn that you make noise. They must be clean impacts with no cloth rustle, so they never sound like something else moving. **in build**, with the clean set coming in #265.
3. **The dread layer.** A low bed that grows the longer you stay in the dark, tied to Fear. It's the main build-up tool. **in build**
4. **Tunnel room tone.** The bed every other cue sits on. Its absence is what makes silence meaningful. **in build**
5. **The pump-room wheel reveal.** The story beat: the bed hushes, then a breath and the creak of the wheel taking its weight. This sound pays off the whole level, and it is quiet. **in build**

## The ranked list

Tiers:
- **must**: needed for the level to read at L0.
- **should**: clearly better; do next.
- **could**: nice, only if cheap.
- **dropped**: cut by the tone rule.

Kind:
- **pos**: positional; it comes from a point in the tunnel, with distance and direction.
- **bed**: a background loop, not positional (or only loosely).

| # | Tier | Cue | What the player hears | Why (what it tells them) | Where (tunnel beat) | Trigger (source event) | Kind | Status |
|---:|:---:|---|---|---|---|---|:---:|---|
| 1 | must | **Creature presence** | Slow, wet breathing from a side passage or around the next corner, and now and then a low, wordless murmur, almost a voice. It stops when you stop. It never comes from in front of the torch. | Threat and direction: it's near, it's *there*. Follow it for the photo, or back away. | Junction mouths, side passages, the pump-room doorway, the grate corridor | Creature state (den, creeping, at the edge of the light, leaving) and its position; it is carried down the tunnels from where it is, not through rock (#267) | pos (by tunnel) | **in build**: `presence/breath-slow` + `breath-deep` + `exhale-wet` + `murmur` + `hum` + `shuffle` + `shuffle-b` (#267) |
| 2 | must | Footsteps, walk (dry) | One clean heel-and-toe impact on gritty concrete per stride. No cloth, no jingle, no scuff tail. A little tunnel slap. | Your own body and pace; you make noise the creature can hear | Everywhere dry | Player stride; the same step feeds the creature's hearing | pos (at you) | **in build**: `footsteps-walk/concrete-a`; clean set in #265 |
| 3 | must | Dread layer | A low drone that swells and gets grainier the longer you're in the dark, and falls back when you reach light | You are getting scared: get to light (it mirrors the FEAR meter, never replaces it) | Long dark stretches: junction to pump room, the culvert detour, the east side passage | Fear value and time out of the light | bed | **in build**: `dread-layer/drone-deep` + `grain-dark` |
| 4 | must | Tunnel room tone | A near-silent hollow air bed | You are underground and enclosed; it drops out on purpose before the reveal | Whole level | `attempt-start` | bed | **in build**: `room-tone/dungeon` |
| 5 | must | Pump-room wheel reveal | The bed hushes; a breath; the rusted wheel creaks as it shifts its weight | The first clear sight of it: the photo moment | Pump room | Creature `reveal` | pos | **in build**: `wheel-reveal/breath-creak` |
| 6 | must | Tension build, then silence | Over 10–20 s the dread drone thickens, the drips space out, and a far breath comes closer; then everything drops to near silence and stays there. **No sting at the end.** | Something is about to happen; the quiet *is* the scare | See [Tension curve](#tension-curve): the junction approach, the pump-room approach, the grate corridor | **new event**: `tension-build` (start and peak), from the creature closing in while hidden | bed (a mix rule plus layers) | **not yet (#268)**; the duck to silence itself is **in build** |
| 7 | must | Collapse rumble | A deep groan, falling brick and grit behind you, then dust settling, then 4.5 s of near silence | The stair is gone; find another way up | Stair, first trip | `entrance-collapsed` | pos (behind you) | **in build**: `collapse/cave-in` |
| 8 | must | Footsteps, wet / wading | Sloshing steps; deeper, slower plunges in the deep culvert | You are getting wet and cold | Flooded culvert | Player stride in water | pos (at you) | **in build**: `footsteps-wet/wading-a` |
| 9 | must | Drips and settling | Single drips, a tick of cooling pipe, a trickle of grit, at random | The tunnel is old and alive, and you stop trusting every sound | Everywhere; denser in the culvert and the pump room | Ambient scheduler (not heard by the creature: GDD 13.3) | pos | **in build**: `drips/basement-drips` |
| 10 | should | Creature notices you | One soft intake of breath from the dark, before you see anything. Quiet, to one side. | You've been noticed: slow down | Where it first sees you | Creature awareness crosses "aware" | pos | **in build**: `notices/intake` |
| 11 | should | Creature at the edge of the light | Slow, soft shifting just past your beam; it stops when you stop. **Re-ranked from 8 (must)**: scrapes are kept soft and sparse, and breathing (#1) does the main work now. | It's here: hold still and frame it | Vantage points | Creature `showing`, `emerging` | pos | **in build**: `edge-of-light/scrapes-a` (#266 softens it) |
| 12 | should | Streetlight grate: traffic and wind | A car passing high above, wind through iron bars | The way to the light; the photo spot | The grate (east) | Loop at the grate | pos | **in build**: `grate/traffic` + `grate/wind` |
| 13 | should | Culvert water | Moving water, a low gurgle | Cold water ahead; the culvert is where you can die | Flooded culvert | Loop at the culvert | pos | **in build**: `culvert-water/flow-a` |
| 14 | should | Steam-main hiss | A steady soft hiss, the odd knock of hot pipe | Warmth here | Steam alcove | Near the heat source | pos | **in build**: `steam/air` + `steam/hiss-a` |
| 15 | should | Footsteps, crouch | Much quieter, slower clean steps | Crouching is quiet | Anywhere | Stride while crouching | pos (at you) | **in build**: `footsteps-crouch/concrete-soft` |
| 16 | should | Footsteps, sprint | Louder, faster clean slaps | Hurrying is noisy and burns food | Anywhere dry | Stride while sprinting | pos (at you) | **in build**: `footsteps-sprint/concrete-fast` |
| 17 | should | Exit shaft air | A faint draught and street sound falling down a shaft | The way out: follow the air | Exit ladder | Loop at the exit | pos | **in build**: `exit-shaft/draught` + `air-street` |
| 18 | should | Retreat: scuttle away | Claws skittering away down a passage and fading. **Re-ranked from 4 (must)**: the clicking chitter at the front is cut back to a soft click, so the retreat reads as *going away*, not an attack. | You scared it off, and it went *that* way | Wherever it shows | Creature `startled` | pos | **in build**: `retreat-chitter/chitter-scuttle-a` (#266 trims the chitter) |
| 19 | could | Pump-room tone | A low resonance from the dead pump | A landmark you can recognise with your eyes shut | Pump room | Loop at the pump room | pos | **in build**: `pump-room/pump` |
| 20 | could | Creature gone | One far-off scrape, then nothing | It has gone deep | Where it was last | Creature `gone` | pos | **in build**: `gone/far-scrape` |
| 21 | could | Footsteps, stair | Hollow clean steps on the treads | The way you came in | Stair | Stride on the stair | pos (at you) | **in build**: `footsteps-stair/hollow-treads` |
| 22 | could | Ladder climb | Hand-over-hand clanks on iron rungs | The way out is happening | Exit ladder | `escaped` | pos (at you) | **in build**: `ladder/rungs` |
| 23 | could | Creature flinch | A short, **breathy** hiss when your torch lands on it, under the one-shot ceiling. **Re-ranked from 15**: the spitting hiss is a shock sound; the breathy one is a warning. | Your light bothers it: keep the beam off | Any vantage point | Creature `flinch` | pos | **in build**: `flinch/hiss-spit`; #266 swaps it to `hiss-air` |
| — | dropped | Screeches, scratching bursts, random pop-ins | — | Cut by the tone rule (#266). The scare events' synthesized growls from side passages become presence breaths (#1) or go. The bluff charge keeps its hiss-and-rear-up warning (#200) but at the one-shot ceiling, with no roar blast. | — | — | — | **dropped (#266)** |
| — | never | A chase, footsteps hunting you, a kill | — | GDD: the L01 creature never chases or kills | — | — | — | — |

Already in and not ranked here: the torch click (#113), and the action sounds from #228 (camera, pick-up, eating, drinking, notes, the hatch).

## Footstep spec (#265)

- **Clean impacts only.** One heel-and-toe impact per stride on gritty concrete, 80–150 ms long, with a short decay. No cloth rustle, no gear jingle, no long scuff tail. A footstep must never sound like something else moving nearby.
- **Four to six variations per surface**, picked without repeating the last one, with ±4% pitch and ±1.5 dB level at playback.
- **Surfaces:** dry concrete (walk, crouch at −10 dB and slower, sprint at +3 dB and faster), wet/wading, and the stair treads.
- **Level:** walking sits about 6 dB under the one-shot ceiling. Footsteps are the loudest thing you make, but never louder than the world.

## Loudness rules

Measured in-game on the master output (`&audio=debug`, or the #254 capture tool's loudness tap).

- **Beds:** the room tone and the dread layer sit around −38 to −34 dB RMS in a quiet stretch. A light pool sits about 3 dB under the dark.
- **One-shot ceiling:** no single sound peaks more than **6 dB above the bed** it plays over, and none tops the collapse. The reveal, the flinch and the bluff warning stay inside it. This is the rule that keeps the tunnel creepy instead of jumpy.
- **Presence breaths and murmurs:** at or just under the bed at 10 m, never more than 3 dB over it even when close. You lean in to hear them.
- **Menu against the tunnel (#264):** the title and story-card bed sits about 3 dB *under* the tunnel's room tone, so starting a run feels like going down into the dark, not like a volume cut. Settings → Music volume and Master volume apply to it (#254).
- **No sudden jumps between scenes:** every handover between title, cards and tunnel, and into and out of a reveal, is a fade of at least 0.5 s (the title-to-tunnel crossfade is 2 s, #254).

## Tension curve

How the sound changes over the first few minutes (the director's "stair → long dark stretch → light pool → reveal"). The **builds** (#268) are new. Each is a slow rise that **ends in silence, not a sting**.

1. **The stair.** Street sound fading above you, your clean steps on the treads, then room tone. Then the collapse: rumble, debris, and 4.5 s of near silence while the dust settles.
2. **The long dark stretch** (junction to the pump-room passage). Room tone and footsteps. The dread layer rises slowly with Fear. Drips land at random.
   - **Build 1, the junction approach:** as you near the heron mural, a breath comes from one of the three tunnel mouths, then again, a little closer. The drone thickens over about 15 s, then everything drops away for 3 s. Nothing appears. It plays where the junction's three mouths come into view.
3. **A light pool** (the mural bulb, the grate's streetlight, the steam alcove). The dread falls back over a few seconds, and the place's own sound takes over. This is the relief beat.
4. **Build 2, the pump-room approach:** in the passage to the pump room, a murmur ahead and to one side. The drips space out and the drone rises over about 20 s, then the 5 s duck before the reveal. It plays in the last 25 m before the pump-room door.
5. **The reveal** (pump room). Near silence, a breath, the wheel creaking under its weight. If you scare it, it scuttles away, then silence. If you hold still, soft shifting at the edge of the light while you frame the shot.
6. **Build 3, the grate corridor:** on the way to the streetlight grate, breathing from behind you, which is the only time it comes from behind. It builds for about 10 s, then cuts to silence as you reach the light. It plays in the corridor leading to the grate.

The rule that makes this work: the bed is always there except when we take it away on purpose, and **a build never ends on a hit**.

## Sourcing rule

- **CC0 only** (public domain). Kenney packs are the first choice. Other CC0 libraries are fine if the page itself says CC0; the current set is from OpenGameArt CC0 packs.
- **No intelligible speech.** CC0 breaths and wordless murmurs are allowed, and wanted (#1). They can be processed (pitch, filter, reverse, layering) until no word can be made out.
- Use the **vendored-copy route** from `public/audio/knock/CREDITS.md` when a site can't be reached from the build environment.
- **Credit anyway:** every folder under `public/audio/` has a `CREDITS.md` with file, source file, author, licence and source, plus any processing.
- One folder per cue: `public/audio/l01/<cue>/`.
- No music. Nothing CC-BY or "free for non-commercial".

## Accessibility rule

- **Never by sound alone.** No critical state is shown only by sound: hunger, cold, wetness, fear, the creature being near, the way out. Each keeps its meter, warning, toast or field-note line.
- **Captions for every meaningful cue**, with direction where it is known, and without naming the creature (GDD 13.3):
  - "[slow breathing: left passage]" (#1)
  - "[a low murmur, no words: ahead]" (#1)
  - "[a breath; something heavy shifts against metal]" (#5)
  - "[rumble and falling brick behind you]" (#7)
  - "[a soft intake of breath in the dark]" (#10)
  - "[something shifting, just past the light]" (#11)
  - "[skittering away: right]" (#18)
  - "[a hiss]" (#23)
- Ambient sounds (drips, room tone, steam) and the builds are **not** captioned. The FEAR meter already shows the dread.

## Not in scope (L0 Greybox)

Music, mixing polish, reverb zones per room, final assets.
