# Design pillars: fear meets tension

> **Director's direction (2026-12-15):** "Cryptid Hunter right now feels like a hiking sim with light positional tracking. The tension we want is every cryptid is elusive and dangerous. The challenge is getting close enough to that danger to get a good photo and collect evidence without getting hurt or killed. The feeling we want is fear meets tension. Your fear as the player urges you to turn away and hide, your goal pushes you to continue forward. We do not want to be a classic horror game full of just jump scares."

Level-by-level tension for 01–03: [`docs/tension-levels-01-03.md`](tension-levels-01-03.md).

Every agent: read this before designing or tuning a creature, the fear and dread systems, the camera, or a level's pacing. It sits on top of the GDD (`docs/Cryptozoology_GDD_v1.1.md`). Where the two disagree, this doc is the newer direction; see "Open decisions" below.

**Reference:** [The Long Dark: why it works](https://claude.ai/artifact/JqbW37AbN5z2P9TT1eDqSw), the director's study of Hinterland's design. Its key lessons:
- One currency (time) is the price of everything.
- A buffer (Condition) turns failure into a slow, readable story instead of a sudden death.
- Long quiet stretches charge the rare spikes.
- Weather and distance pace the game instead of scripts.
- The player grows, not a stat sheet.
- Cutting features protects the core feeling.
- Hinterland calls it "a vulnerability fantasy, not horror".

## Why it plays like a hiking sim today

The survival clocks, trail reading and dusk pressure are solid. The trouble is that nothing at the end of the trail can push back:

- **The Level 2 Gouger cannot hurt you.** Its profile is aggression 0, `catchHits: 99`, `threatening: false`, and its bluff charge "never touches you". Fear and dread rise around it, but players learn fast that nothing happens, so the fear stops meaning anything.
- **Fear is driven by distance, not by reading the creature.** `FEAR.nearRise` climbs just because a cryptid is within 22 m. `scareAmount` is a jump-scare spike whenever one comes within 10 m. Both are jolts with no decision attached.
- **Getting close is not a choice with a cost.** The photo grade does reward distance (`rangeFactor`) and punishes shaking hands (`fearSteadiness`), which is a good base. But because getting close is never dangerous, the best photo is a patience puzzle, not a test of nerve.

## The core fantasy

**Vulnerability, not power. Nerve, not reflexes.** You are an ordinary person with a cheap camera, walking towards something that could hurt you. You win by understanding the creature well enough to get close, and by knowing when to stop.

Each encounter runs the same loop:
- **Read:** the signs say it's near and what mood it's in.
- **Approach:** fear says turn back, the photo says keep going.
- **Hold or break:** it warns you, and you either push for the shot or back off.
- **Consequence:** you get the frame, or you get hurt, or it's gone.

## Pillars

### 1. Closeness is the currency
In The Long Dark, time pays for everything. Here, metres do. Every point of photo grade, every good evidence sample and every fresh read is bought by getting closer. Every metre closer also raises the risk: you are more likely to be noticed, the creature gets more agitated, and your escape is longer.
- The best photos sit inside the danger band, not outside it. The creature's warning display (side-on, rearing) is the money shot: the scariest moment is also the most valuable one.
- Fear makes your hands shake, which costs photo grade. Steadying yourself (stopping, crouching, breathing) costs time while it is close. Calm and closeness pull against each other.

### 2. Every cryptid can hurt you, and warns you first
Danger is real, readable and avoidable. Every species escalates through stages the player can learn:
- **Unaware:** grazing, walking, feeding.
- **Alert:** freezes, head up, ears forward, goes silent.
- **Warning:** a species display such as a huff, a stamp, side-on posture or rearing.
- **Commit:** a charge, a strike or a grab.

Escalation follows the player's own actions: noise, staring, closing distance, cutting off its escape, being downhill of it. Backing off, crouching, looking away and giving it an exit all bring it down.
- **No unseen hits.** If it hurts you, the player could have seen it coming. That keeps deaths fair, the weakness The Long Dark admits to with "deaths can feel random".
- **Elusive and dangerous are not opposites.** An elusive creature avoids you until you corner it, surprise it or push past its warning. Then it is dangerous.

### 3. Hurt is a story, not a game over
This is the Condition-buffer lesson. A hit from a cryptid is the start of a cascade, not instant death:
- You're knocked down a slope, sprain an ankle, drop the camera or bleed.
- Now you're slower, the light is failing, and the car is far away.
- Death ends the chain, and players can retrace every link.

What you lose is already set (`failureRules.js`): unextracted photos and evidence are lost on death. Getting the frame home is the second half of the tension.

### 4. The quiet is the threat (earned jump scares, never reliance on them)
Long calm stretches make the spikes land.
- Dread builds from absences: the crickets stop, the birds go quiet.
- A spike only comes from a real event the player can act on: a crash in the brush, a flushing bird, a huff from the treeline.
- Never play a stinger just because the creature came into view.
- **Jump scares are fine when they make sense** (director, 2026-12-15), but never the main source of fear. An earned one is *true* (the creature really burst from its bed, a bird really flushed), comes after a quiet stretch, hands the player a decision (freeze, back off, raise the camera) and stays rare, one or two per outing at most.
- Sound is early warning, so listening is a survival skill.
- Ordinary wildlife (#410) gives false alarms and real alarms, and the player learns to tell them apart.

### 5. The woods set the pace, not scripts
Daylight, weather, fog and distance shape each outing. The car, camp or cabin is the release valve: every outing is a tension arc that ends at a door. No scripted scares and no timed set pieces. The creature's routine plus the world's clock produce the encounters.

### 6. Grow the hunter, not the stat sheet
What grows is knowledge:
- each species' tells and warning stages
- its routine
- which ground favours you
- the hand-drawn field map
- the journal

Gear helps, as a longer lens, quieter boots or a deterrent, but it never removes the danger.

### 7. Subtract to protect the fear
- No weapons that solve encounters; deterrents at most, such as a flare or bear spray, with a cost.
- No creature markers.
- No HUD meter for fear or dread (#131 already does this).
- No compass to the creature.

Each cut removes a way to escape the intended feeling.

## What not to copy from The Long Dark
- The 100-day sandbox and the slow first hours. Our expeditions are one outing with a clear goal, which is closer to TLD's Challenges than its Survival mode.
- Deep crafting and base building.
- The flat late game. Each level's creature brings a new escalation pattern (GDD 5.1 archetypes), so late levels never feel "solved".

## First moves (within the current gates: Level 2 Gouger at L0 greybox)
These are behaviours to greybox, not polish:
1. **Make the Gouger able to hurt you.**
   - Keep the huff, stamp and side-on warning (#345) and the rear-up bluff (#422).
   - Push past the warning (stay inside personal space, sprint at it, block its contour path, stand downhill of it) and the next bluff connects.
   - A connecting bluff knocks you downslope: injury, a dropped camera, lost film or a sprain. Never a death.
   - Repeated provocation escalates; giving ground calms it.
2. **Put the best shot inside the warning.** Grade bonus for the display pose and a side-on profile, so the scariest moment is the most valuable.
3. **Retune fear.**
   - Fear rises with the creature's escalation stage and with reading its tells, not with raw distance.
   - Drop the automatic proximity spike (`scareAmount` whenever a cryptid comes within 10 m). Keep the spike for real surprises, such as walking up on a bedded Gouger it couldn't see coming.
4. **The injury cascade on Oro-Medonte.** A hit from the Gouger stacks with slope injury (`survival/terrainInjury.js`), dusk and the walk back to the car.
5. **Being seen has a cost.** A creature that makes you out leaves and beds somewhere else, so a careless approach can lose the encounter for the night.

## Decisions (director, 2026-12-15)
- **Every cryptid is dangerous, including levels 01–03.** Elusive creatures keep avoiding you by default but are dangerous when cornered, surprised or pushed past their warning. Each archetype keeps its relationship from GDD 5.1 and gains this danger floor. The GDD is updated to match (revision 1.2: sections 0, 1.5, 4.5, 5.1, 5.3, 5.4, 5.5, 5.7, 6.2, 16.3).
- **Early hits are injuries, not deaths.** In levels 01–03 a creature hit never kills: it injures (capped damage, never below the health floor) and starts the cascade (knockdown, sprain, dropped camera, soaking, a long way home). Death on those levels comes only from the survival systems, never from the blow.
