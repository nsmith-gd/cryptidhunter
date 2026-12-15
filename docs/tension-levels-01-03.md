# Tension breakdown: levels 01–03

How the first three levels feel to the player, and how each one keeps pushing them towards the thing they're afraid of. Built on `docs/design-pillars.md` and GDD revision 1.2. In all three levels a creature hit is an injury, never a death.

## The engine: why you can't just hide

Fear tells the player to back off. Five forces stop that from being a winning strategy, so the only way to succeed is forward:

| Force | What it does | Already in the build |
|---|---|---|
| **The grade lives inside the danger** | Far photos grade low; the creature's warning display is the best frame | Range and fear-shake scoring (#332); torch-on-it caps a photo at grade 1 (#292) |
| **Clocks close the safe options** | Cold, hunger, thirst and daylight make waiting expensive | Survival meters; dusk clock |
| **Evidence goes stale** | Signs fade (about 20 min) and freshness reads age, so hanging back loses the trail | Clue life and tracker reads (#398) |
| **The creature brings danger to you** | It stalks, shadows or surfaces on its own schedule, not yours | Tunnel stalker; Gouger dusk stalk (#130, #421); Igopogo windows |
| **The trip cost money** | Going home empty-handed is a loss; a weak photo barely pays | Operating cost and settlement |

Retreat is always available and partial evidence still pays, so backing off is a real choice, not a fail state. That is what makes pushing forward feel like *your* decision.

## The fear arc across the three levels

| | 01 Tunnels | 02 Gouger | 03 Igopogo |
|---|---|---|---|
| **Feeling** | Hunted in the dark | Watched in the open | Waiting at the edge |
| **Who sets the pace** | The creature comes to you | You go to it | You wait for it |
| **What it teaches** | Backing off works: obeying fear is safe | Pushing past fear pays, and costs | Choosing danger on your own clock |
| **Main pressure** | Cold, hunger, darkness | Dusk, slopes, the walk back | The cold night, sleep, the water |
| **Release valve** | Lit work lamps, the exit | The car, the yard light | The campfire, the tent |

The player goes from *being stalked* to *stalking* to *waiting deliberately in the dark*. Each level makes the confrontation more voluntary, so it becomes more about nerve and less about pressure.

## 01 Cabbagetown tunnels: hunted in the dark

**The feeling:** "I'm not alone down here, and the only way out is deeper." Claustrophobic, blind past the torch, listening hard.

**How it pushes you forward**
- The way you came is gone; the exit is ahead, past wherever it is.
- Cold and hunger tick; standing still in a safe pocket only buys a little time.
- Your light keeps you calm and keeps it away, but a creature lit by your torch is a useless photo. A good photo means **light off, in the dark, with it close**. That is the core fear-vs-goal moment of the level.
- A lamp dying *ahead* tells you where it is, and that is the way you need to go.

**How it plays out**
1. **Quiet start:** drips, distant traffic, your footsteps. Learn light, food and warmth.
2. **First sign:** fur on a grate, a scrape, a smell. Fear starts.
3. **It notices you:** a crossing at the edge of the beam, a growl from a side passage.
4. **Squeeze:** the lamp ahead goes out. Push on in the dark, or wait and get colder.
5. **The rear-up:** it blocks the tunnel and warns you. Back off or light it and it pulls up short. Stay, and the swipe lands: a wound, a dropped torch or camera. The rear-up is also the best photo in the level.
6. **Escape:** cold, maybe hurt, maybe holding a great frame.

**Earned jump scares:** debris it really throws, or a lamp it really kills nearby. Never a stinger just because it came into view.

## 02 Sidehill Gouger, Oro-Medonte: watched in the open

**The feeling:** "I'm following it, but it's watching me, and I can never catch it looking." Open ground that feels exposed, and a day that runs out.

**How it pushes you forward**
- It lies up by day and wakes at dusk. The best chance comes **as the light fails**, which is also when the walk back gets dangerous.
- The trail reads count down: "Old, hours" → "This afternoon" → "Fresh, minutes" → "Still damp, very close". Each read pulls you on, and each one makes you more nervous.
- Its sign fades after about 20 minutes, so hanging back loses it.
- It flees along the slope, which is easy going for it and hard for you, so you have to get onto the hillside near it, ideally above it.
- The best photo is side-on during its warning (inside about 5 m), right where a pushed bluff connects.
- Thirst and slope injuries pile up, and the car is a long way back.

**How it plays out**
1. **Hiking calm:** daylight, birds, the trailhead. Plan water and the route.
2. **The trail:** lopsided prints, hair, a deer trail that fools you. The reads get fresher.
3. **Being shadowed:** at dusk it starts following you, freezing when you turn. The quiet changes: the birds stop.
4. **Approach:** crouched, above it, the light going. Fear shakes the camera.
5. **The warning:** it freezes side-on, huffs and stamps, rears up. Shoot now, or give ground.
6. **The choice:** push or crowd it from below and it charges. You're knocked downslope, sprained, the camera dropped in the leaves.
7. **The walk back:** dark, limping, thirsty, following the hydro cut and the tower light to the car. Getting the photo home is the second half of the tension.

**Earned jump scares:** walking up on it bedded in the brush and having it burst out at close range, or a grouse flushing underfoot just after a fresh read. Both are real and both need a reaction.

## 03 Igopogo, Lake Simcoe: waiting at the edge

**The feeling:** "Something big is under that black water, and I have to stand at the edge in the dark to see it." Patient, lonely dread through a cold night.

**How it pushes you forward**
- It surfaces in brief windows (about half a minute) and dives at noise, so you have to be at the shoreline, quiet, when it comes up.
- Your camp's fire, light and noise keep it away. To see it you have to **leave the warmth**, go dark, and stand at the water's edge.
- The windows come when they come, often deep in the night. Sleep and you miss them; stay up and fatigue spoils your photos (#417). Sleep becomes a gamble.
- A clear frame of the head and humps needs the dock end, a rock spit or the shallows, where a surge reaches.
- A soaking at night starts the cold cascade: wet clothes, chill, wet gear.

**How it plays out**
1. **Making camp:** daylight, shelter, water, fire. Comfort, deliberately.
2. **First window, from afar:** a shape far out. A weak photo, but now you know it's real.
3. **The long night:** cold, tired, the fire low. Listening to the water.
4. **The choice:** leave the fire for the edge at 3 a.m.
5. **The warning:** the water goes still, a wake turns towards you, the head comes up and it blows. Shoot, or step back.
6. **The surge:** stay too long and a tail-slap knocks you into cold shallows. Hurt, soaked, the camera wet.
7. **Getting warm:** back to the fire before the cold takes you. The night still has hours left.

**Earned jump scares:** a surfacing close in the reeds when you thought it was out deep (no hit without a warning first), or a loon crying out in the silence.

## What's missing from the build for this to work
- **Level 2:** the Gouger's bluff never connects, so step 6 doesn't exist yet. This is the first greybox change.
- **Fear tuning:** fear still rises from raw distance, and there is an automatic jump-scare spike within 10 m. Both should be replaced by the escalation ladder and earned surprises.
- **Level 3:** the shoreline warning and surge, and the soaking-and-cold cascade, aren't built. Level 3 is outside the current gates.
