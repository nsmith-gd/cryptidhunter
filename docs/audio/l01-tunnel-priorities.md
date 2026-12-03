# Level 1 tunnel audio priorities (L0 Greybox)

What the player must hear in the Cabbagetown tunnels, ranked, with the reason for each cue, where it plays and what triggers it. Scope is sound effects and ambience only, with no music scoring. Ticket #182; the listening page is #183 (`gyms/audio-l01.html`).

Walk every place below in `tunnel.html?play` (main menu → PLAY LEVEL 1 · quick test). Route order: the **stair** you come down, which **collapses** behind you; then the **heron mural junction**, where the tunnel splits three ways; west to the **pump room** with its rusted wheel; the **steam alcove** beside it; south to the flooded **culvert**; east to the **streetlight grate**; along the **side passages**; and out by the **exit ladder** (shaft 3).

**Today**, three sounds are in the tunnel. All are WebAudio placeholders synthesized in code:
- the collapse **rumble** (`makeAudio().rumble`, `src/l01/main.js`)
- the creature **chitter** (`makeAudio().chitter`, played on `startled` and `reveal`)
- the torch **click** (#113)

Everything else below is silent today.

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

| # | Tier | Cue | What the player hears | Why (what it tells them) | Where (tunnel beat) | Trigger (source event) | Kind | Today |
|---:|:---:|---|---|---|---|---|:---:|---|
| 1 | must | Footsteps, walk (dry) | Soft scuffing steps on old concrete and grit, one per stride, a slight tunnel slap | Your own body and pace; that you make noise the creature can hear | Everywhere dry: stair foot, junction, side passages, grate, exit | Player stride (step phase in the walking code); the same step feeds the creature's hearing | pos (at you) | nothing |
| 2 | must | Dread layer | A low, slow-breathing drone that swells and gets grainier the longer you're in the dark, and falls back when you reach light or switch the torch on | Threat and body state: you are getting scared, so get to light (it mirrors the FEAR meter, never replaces it) | Long dark stretches: the junction-to-pump-room passage, the culvert detour, the east side passage | Fear value (the `fear` event bands calm / uneasy / terrified, and the value each frame) | bed | nothing |
| 3 | must | Tunnel room tone | A near-silent hollow air bed: distant hum, the feel of a long concrete space | Place: you are underground, enclosed; the bed drops out on purpose before the reveal | Whole level, from the stair down | Level start (`attempt-start`) | bed | nothing |
| 4 | must | Creature retreat: chitter + scuttle | A quick clicking chitter, then claws skittering away down a passage and fading | Threat and direction: it was there, you scared it (light, noise, rushing), and it went *that* way | Wherever it shows: junction, side passages, grate, pump-room door | Creature `startled` (and `slipped-away`) | pos | placeholder chitter (no scuttle, not positional) |
| 5 | must | Pump-room wheel reveal | The ambience ducks to near silence, a wet breath, a creak of the rusted wheel as it shifts its weight, a low click as its head turns | Story: the first clear sight of it; the photo moment | Pump room, against the wheel | Creature `reveal` (and `reveal-gone`: one scrape as it leaves) | pos | placeholder chitter |
| 6 | must | Collapse rumble | A deep groan, then falling brick and grit behind you, then dust settling | Story and the way out: the stair is gone, so you need another way up | Stair, first attempt | `entrance-collapsed` | pos (behind you) | placeholder rumble (no debris, not positional) |
| 7 | must | Footsteps, wet / wading | Sloshing steps; deeper, slower plunges in the deep culvert | Body state: you are getting wet and cold (pairs with the WET and BODY readouts) | Flooded culvert, puddled stretches | Player stride while `thermo.inWater` is shallow or deep | pos (at you) | nothing |
| 8 | must | Creature at the edge of the light | Slow claw scrapes and a soft shifting just past your beam; it stops when you stop | Threat and the photo: it is here, at the edge of the light, so hold still and frame it | Vantage points: junction, side passages, grate, pump-room doorway | Creature `showing` (every second while it holds), `emerging` (one scrape as it creeps out) | pos | nothing |
| 9 | must | Drips and settling | Single water drips, a tick of cooling pipe, a trickle of grit, at random times and places | Place and unease: the tunnel is old and alive; random enough that you stop trusting every sound | Everywhere; denser in the culvert and pump room | Ambient scheduler (labelled "ambient, non-threatening" in debug, never sent to the creature's senses: GDD 13.3) | pos | nothing |
| 10 | should | Silence on purpose | The room tone and dread layer duck to almost nothing for a second or two | Something is about to happen; the strongest tension tool the tunnel has | Before the reveal; the moment the stair caves in; first steps into the culvert | `reveal` (duck 1.5 s before its sound), `entrance-collapsed` (after the rumble), `place-found` culvert | bed (a mix rule) | nothing |
| 11 | should | Streetlight grate: traffic and wind | A car passing high above, a breath of wind through iron bars, a faint city hum | The way to the light and a landmark: "the grate is that way"; it is where the photo works | The grate (east); audible from the side passage leading to it | `place-found` grate, and as a positional loop from the grate | pos | nothing (the toast says "You can hear a car pass") |
| 12 | should | Steam-main hiss | A steady soft hiss and the occasional knock of hot pipe | Body state and place: warmth here; come back when you're cold | Steam alcove | Heat source in range (`thermo.nearHeat`, `warming`) | pos | nothing |
| 13 | should | Culvert water | Moving water, a low gurgle and lapping off the walls | Place and danger: cold water ahead; the culvert is the one place you can die | Flooded culvert | Positional loop at the culvert; louder on `place-found` culvert | pos | nothing |
| 14 | should | Creature notices you | One sharp intake of breath or a single click from the dark, before you see anything | Threat: you've been noticed; slow down | Wherever it first sees you: usually the junction or the side passages | **new event**: creature perception crossing "aware" (it is logged today only as `emerging`) | pos | nothing |
| 15 | should | Creature flinch | A sharp hiss as your torch lands on it | Threat and a lesson: your light scares it, so keep the beam off it | Any vantage point | Creature `flinch` | pos | nothing (toast only) |
| 16 | should | Footsteps, crouch | Much quieter, slower steps | Teaches that crouching is quiet (the creature hears less) | Anywhere; best taught near the junction | Player stride while crouching | pos (at you) | nothing |
| 17 | should | Footsteps, sprint | Louder, faster slaps, a little breath | Teaches that hurrying is noisy (it bolts from noise) and burns food | Anywhere dry | Player stride while sprinting | pos (at you) | nothing |
| 18 | should | Exit shaft air | A faint draught and distant street sound falling down a shaft, growing as you get close | The way out: follow the air | Exit ladder (shaft 3), audible from the last side passage | Positional loop at the exit | pos | nothing |
| 19 | could | Pump-room tone | A low mechanical resonance from the dead pump, a slow drip into a tank | Place: a big room, a landmark you can recognise with your eyes shut | Pump room | Positional loop at the pump room | pos | nothing |
| 20 | could | Creature gone | One far-off scrape, then nothing | It has gone deep; it won't be back tonight | Wherever it was last | Creature `gone` | pos | nothing (toast only) |
| 21 | could | Footsteps, stair | Hollow steps on metal or concrete treads | Place: the way you came in | Stair (before the collapse, and on later runs when it stays open) | Player stride on the stair cells | pos (at you) | nothing |
| 22 | could | Ladder climb | Hand-over-hand clanks on iron rungs | The way out is happening | Exit ladder | `escaped` via the ladder | pos (at you) | nothing |
| — | never | Attack, roar, chase, footsteps hunting you | — | GDD: the L01 creature never attacks or chases. No sound may suggest it does (no charge, no roar, no running at you) | — | — | — | correctly absent |

Already in and not ranked here: the torch click (#113: on, off, dead, swap). It stays as it is.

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
