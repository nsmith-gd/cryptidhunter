# Level 1 feedback log: Cabbagetown tunnels

One section per playtest run, newest last. The format and severity scale are in [l01-cycle.md](l01-cycle.md);
the steps are in [l01-checklist.md](l01-checklist.md).

---

## Run 1 — automated pass

- **Build:** main at `71e504b` (2026-11-28). **Who:** automated pass (`npm run playtest:l01`), checked by
  reading every capture. **Seed:** 101 (first attempt, so the stair collapses). **Length:** 10 min 14 s in
  the tunnels. **Captures:** `.ballast/media/t161/`.
- **Outcome:** got out by the maintenance ladder with the fur sample and one Exceptional photo (Q81), paid
  $118, tutorial cleared. No crashes, no page errors.

### Checklist results

| Step | Result | Notes |
|---|---|---|
| C1 Reach the tunnel | **Fail** → Partial | On `71e504b` the Level 1 link was about 2,470 px down the main menu (L01-001). Re-checked after #160 merged (`907df07`): a "▶ PLAY LEVEL 1" button is now first on screen. The debug readouts and the Bigfoot prep still crowd the menu (L01-002). |
| C2 The start | Partial | The collapse comes 4.5 s in with a rumble and a message. The pack line says the lunch is lost before the collapse happens (L01-009). |
| C3 Follow the trail | **Fail** | The landmarks are found and noted, but there's no creature trail to follow (L01-003). The junction sign is cut off and the heron mural can't be seen (L01-007). |
| C4 Light and torch | Partial | F works and the beam is clear. Outside it everything is pure black (L01-007). The torch scares the creature off from 28–30 m (L01-012). |
| C5 Survival | Pass | The culvert took the body from 37.0 to 36.0 °C with named warnings. Dry clothes plus 30 s at the alcove brought it back to 36.8. Hunger barely moved (L01-013). |
| C6 The right photo | **Fail** | The creature was in clear view only once in 10 minutes, 7.5 minutes in (L01-004). Following the briefing ("keep your light off it") gives a "too dark" photo; the good one needed the opposite (L01-005). |
| C7 Get out | Pass | The ladder prompt appears at the foot of the ladder, and the end screen is clear. |

### Findings

| ID | Step | What happened | Where | Severity | Suggested fix | Capture |
|---|---|---|---|---|---|---|
| L01-001 | C1 | The way into Level 1 is a small link at the very bottom of the main menu, about 2,470 px down, under the Bigfoot "test range" prep, the base camp panel and the bounty board. A new player sees a Bigfoot expedition first. | Main menu | Major | Make Level 1 the first thing on the main menu for a new career: a big "Play Level 1: Cabbagetown Tunnels" button at the top. **Fixed by #160** (re-checked on `907df07`: the button is at the top of the first screen). | c1-main-menu.png, c1-main-menu-after-160.png |
| L01-002 | C1 | Developer readouts show behind the main menu on first load: the AI debug panel ("ROAM", hear/see/aware numbers), Bigfoot's distance, the walk speed line. It looks broken and adds to the menu confusion the director reported. | Main menu | Major | Debug panels off by default, on only with a dev key or `?debug`. | c1-main-menu.png |
| L01-003 | C3 | There's no trail of creature signs. The only evidence is one fur tuft in the optional flooded side drain. Nothing teaches "find signs, follow them to where it shows", which is the director's Level 1 focus. | Whole route | Major | Add 4–6 examinable signs along the main route: prints in silt, claw scratches on brick, a gnawed bone, droppings by a vent. Each one gets a field-note line that points toward the creature's vantage. | c5-the-flooded-culvert-fur-trace.png |
| L01-004 | C6 | The creature "showed" four times in 10 minutes but was in clear view only once, 7.5 minutes in, 44 m away. Three times it lingered 26–56 m off around corners where the player couldn't see it, then slipped away after 7 s. In the first several minutes it's effectively invisible. | Pump passage, alcove passage | Major | Choose vantages that are in line of sight of the player's path. Make the first showing come within about 2 minutes, in clear view, 12–20 m away, in a lit spot. | c6-looking-for-the-creature.png |
| L01-005 | C6 | The briefing says "keep your light off it, and let it come to the edge of the light". Doing that gives a "too dark, too small" photo (Q21 at 43 m, torch on or off). The only good photo (Exceptional, Q81) came from creeping to 14 m with the torch on and shooting just as it flinched: the opposite of the advice. | Alcove passage vantage | Major | Make the advice and the rules agree. Either the vantage lamp lights it well enough for a decent photo without the torch, or the briefing says "creep in close, then bring your light up and shoot before it bolts". | c6-looking-for-the-creature.png |
| L01-006 | C6 | At the distance it lingers (about 43 m) the photo feedback says "too dark, too small" without saying how close is close enough. | Any vantage | Minor | Add a viewfinder cue for subject size or distance, or feedback like "get within about 15 m". | — |
| L01-007 | C3/C4 | Outside the torch cone the tunnel is pure black: walls read as black slabs and the shape of the space is lost. At the junction the painted sign reads "RM < > SHA", cut off by the tunnel walls, and the heron mural the message describes can't be seen. | Painted junction, everywhere | Major | Put the sign's text on the far wall facing the approach. Model the heron mural. Raise ambient or bounce light slightly so tunnel shapes read (GDD 12.1 "navigable darkness"). | c3-the-painted-junction.png, c2-the-start-in-the-dark.png |
| L01-008 | C3 | The fur tuft can't be seen. The message says "caught on the grate", but the frame shows a plain brick block, and the pick-up prompt appears from 2.4 m with no obvious object. | Flooded side drain | Minor | A visible tuft on a visible grate, with a small glint in the torchlight. | c5-the-flooded-culvert-fur-trace.png |
| L01-009 | C2 | Half a second in, before the stair collapses, the pack line already says "packed lunch (lost!)". The story says the lunch flew out when the stair went. | Start | Minor | Show "(lost!)" only after the collapse, and add a cue toward the nook (a rattle, or the lunch bag visible in the torch). | c2-the-start-in-the-dark.png |
| L01-010 | C1/C7 | The story set-up is one text card. There's no intro beat (the neighbour, the park at night, going down the stair) and no closing beat; the end screen jumps to "Next trip unlocked: Sidehill Gouger". The director wants Level 1 story-led and cinematic. | Briefing, end screen | Major | A short intro (two or three shots: street, the stair, the dark) before control, and a closing shot at the hatch. Hold the next-trip unlock line for the base screen. | c1-tunnel-briefing.png, c7-end-screen.png |
| L01-011 | C2 | The collapse is heard and read but not seen: by the time the message shows, the player is already facing down the tunnel. | Start | Polish | Turn the camera toward the stair for a beat, or play the collapse when the stair is in view. | — |
| L01-012 | C4/C6 | Walking normally with the torch on scared the creature away three times (at 6, 28 and 30 m). After three scares it's "gone deep" for the night, 8 minutes in. A new player can lose the photo for good without knowing why. | Grate, alcove passage | Major | In the tutorial, raise the scare limit or shorten the torch's flinch range. Make the first flinch explain itself ("it hates your light: lower it or switch it off"). | — |
| L01-013 | C5 | Hunger barely matters: it went from 72 to 64 in 10 minutes, so eating is never needed. Cold is taught well; hunger isn't. | Whole run | Minor | Start the tutorial hungrier (around 45), or make the cold burn more food, so the lunch and Z get used. | — |

### What worked
- The survival teaching loop: wading the culvert soaks and chills you with warnings that name the cause.
  Dry clothes and the warm alcove visibly bring you back.
- The landmark messages and field notes, the ladder prompt and the end screen are clear.
- The photo feedback lines ("something in the way", "light, focus and framing look good") are specific.

### Board tasks (proposed from run 1)
1. `[gameplay] L01: clear the main menu around Play Level 1: debug readouts off, Bigfoot prep out of the way` (L01-002; L01-001 already fixed by #160)
2. `[gameplay] L01: add a trail of creature signs that leads to the photo spot` (L01-003, L01-008)
3. `[gameplay] L01: creature shows in clear view early and close enough to photograph` (L01-004, L01-012)
4. `[gameplay] L01: make the photo advice match the rules, and say how close is close enough` (L01-005, L01-006)
5. `[art] L01: readable darkness, the junction sign and the heron mural` (L01-007)
6. `[gameplay] L01: story intro and closing beat for the Cabbagetown tunnels` (L01-010, L01-011)
7. `[gameplay] L01: start-of-level polish, the lunch cue and hunger pressure` (L01-009, L01-013)

---

## Run 2 — human playtest of C3, C4 and C6 (NOT PLAYED YET: fill in)

Prepared by the #291 ticket. A person (not the automated pass) fills this in after one full Level 1 run,
played normally: no debug keys, no `?gym`, no `?audio=debug`, no F6 profiler.
Play only once #287, #288, #289 and #290 (and the reveal flinch, #286) are all on main.
Since then the creature's behaviour after the reveal has changed again (#292 the photo rule, #293 no free pass before the
first photo, #294 it creeps in and leaves in view, #295 a guaranteed stalk after the reveal, #297 real drain grates, and
#299 the light rule biting back: warn, then a bluff charge, and #319 the flooded stretch of the junction-to-pump-room passage:
the route to the reveal now crosses cold water). Play on a main that has #299 and #319 merged, so Run 2 judges what ships.
Also note in the findings whether the WET bar showed and BODY started dropping before the pump-room wheel came into view.

- **Build:** main at `_______` (`git log -1 --format=%h`), date `____`. **Who:** `____`. **Seed:** new career default.
  **Length:** `__ min __ s` in the tunnels. **Captures:** `.ballast/media/t291/`.
- **How:** main menu > New career > ▶ PLAY LEVEL 1. Play through the Cabbagetown tunnels once, to the ladder or a blackout.
- **Outcome:** `____`

### Creature sightings (stopwatch from the moment you see it against the pump-room wheel)

| # | When (s after the reveal) | Where | Distance (m, rough) | Torch on/off | Clear view? | Photo taken / grade |
|---|---|---|---|---|---|---|
| Reveal | 0 | Pump room wheel | | | | |
| 1 | | | | | | |
| 2 | | | | | | |

### Checklist results

| Step | Result | Notes |
|---|---|---|
| C3 Follow the trail | | |
| C4 Light and torch | | |
| C6 The right photo | | |

### Run 1 findings re-checked

| ID | Run 1 problem (short) | Fixed / Still open | Notes |
|---|---|---|---|
| L01-003 | No trail of creature signs on the main route | | |
| L01-004 | Creature in clear view only once, 7.5 min in, 44 m | | |
| L01-005 | Following the briefing's advice gives a "too dark" photo | | |
| L01-006 | Photo feedback doesn't say how close is close enough | | |
| L01-008 | The fur tuft on the grate can't be seen | | |
| L01-012 | Torch scares it off from 28–30 m; "gone deep" for good | | |

### Findings

| ID | Step | What happened | Where | Severity | Suggested fix | Capture |
|---|---|---|---|---|---|---|
| L01-014 | | | | | | |

Goal for this run: no **Major** findings on C3, C4 or C6.
