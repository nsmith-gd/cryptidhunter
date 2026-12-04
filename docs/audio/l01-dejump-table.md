# Level 1: the de-jump-scare table (#266)

The director wants creepy, not jump scares. These are the Level 1 one-shots that arrive as a sudden
transient: a hard attack, a bright top end or a level well above the beds. For each one: where it plays,
what it was, and what #266 does with it. The scares themselves all stay; only the startle you get from
loudness alone goes.

**Ceiling (step 3):** no creature or scare one-shot peaks more than about 6 dB above the room tone plus
dread bed at that moment, and none is louder than the collapse.

| # | Sound | Where it plays / what fires it | Was | #266 |
|---|---|---|---|---|
| 1 | Scare **growl** (#199) | A side passage you're about to pass, 6-16 m ahead (scare event `growl`) | Synth **sawtooth** 72→58 Hz, 0.3 s attack, plus 50% of the time 4 **square-wave** chitter blips | **Swapped**: a low breath from the CC0 set (`notices/intake`, pitched down, low-passed) over a filtered noise bed; no oscillator. Slow fade-in |
| 2 | Scare **clatter** (#199) | Pebbles falling from the roof a few metres from you (scare event `debris`) | 9 band-passed noise ticks at 2.5-5 kHz, instant attack | **Softened**: fewer, duller ticks (low-passed under 2 kHz), lower level, distance low-pass |
| 3 | Scare **scuttle** (#199) | It runs across the tunnel ahead; and something passes in the dark while a lamp is out (`cross`, `lamp`) | 14 noise bursts at 0.075 s, instant attack | **Softened**: quieter, low-passed further, a fade-in across the run so it arrives rather than starts |
| 4 | Scare **lamp buzz / flicker** (#199) | A work lamp ahead flickers and goes out (scare event `lamp`) | 6 high-passed (5 kHz) noise ticks; in the gym, a 100 Hz **square-wave** mains buzz (cue `buzz`) | **Swapped**: the square buzz is retired for a low, soft filtered hum swell; the flicker ticks are low-passed and quieter |
| 5 | Charge **roar** growl layer (#201) | The bluff charge (`bluff-charge`) | `notices/intake` + synth **sawtooth** 110→55 Hz (80 ms attack) + `collapse/low-rumbling` | **Swapped**: the sawtooth goes; becomes the low breath and a grunt (step 4) |
| 6 | Bluff warning **hiss** (#200/#201) | Its warning before a charge (`bluff-warning`) and the lunge (`lunge-start`) | `flinch/hiss-spit` (CC0) at full level, hard attack | **Swapped** (warning): a low breath plus a grunt, no screech. The lunge keeps a softened hiss |
| 7 | **Flinch** hiss-spit (#213) | Your torch lands on it | `flinch/hiss-spit` at gain 1.0, hard attack | **Softened**: 150 ms+ fade-in, lower level, distance low-pass |
| 8 | **Edge-of-light** scrapes (#213) | While it creeps along the edge of your light, within 28 m | `edge-of-light/scrapes-a` every 2.6-4.6 s | **Softened and spaced**: much further apart with jitter, faded in, quieter, distance low-pass |
| 9 | **Retreat** chitter (#213) | It's startled and bolts | `retreat-chitter/chitter-scuttle-a` at gain 0.95 | **Softened**: fade-in, lower level, distance low-pass |
| 10 | **Notices** intake (#213) | Its perception crosses "aware" | `notices/intake` at 0.9 | **Kept**, under the ceiling (a breath already rises softly) |
| 11 | **Reveal** breath-creak (#213) | The pump-room wheel reveal | `wheel-reveal/breath-creak` | **Kept**, under the ceiling (the level's one staged beat) |
| 12 | **Gone** far scrape (#213) | Where it was last seen, as it leaves | `gone/far-scrape` at 0.35 | **Kept** (already quiet and far) |
| 13 | **Rat** squeak + scrabble (#243) | A sprint, a beam or a step too close scatters a rat group | 2-3 **triangle** squeaks at 3.4-6 kHz, 6 ms attack; bright 3-6 kHz claw ticks | **Softened**: squeaks lower and quieter with a slower attack, scrabble low-passed and quieter |
| 14 | **Bat** flutter + chirps (#243) | You disturb the roost | Noise chopped by a **square** LFO, 50 ms attack, 3 sources at once; 7-9.5 kHz sine chirps | **Softened**: one smoother flutter (sine LFO), slower fade-in, chirps cut |
| 15 | Swipe **thud** (#200) | The swipe connects | Low-passed noise burst at 1.0 | **Kept** under the ceiling: it's contact, not a startle from nothing |
| 16 | Unused **chitter** synth | Nothing calls it | 5 square-wave blips | **Cut** |
| 17 | Debris **bump** clatter (#227) | You walk into floor junk upright | `collapse/cave-in` first 1.4 s at 0.45 | **Kept** under the ceiling (you caused it) |
| 18 | The **collapse** cave-in | The entrance collapses behind you | `collapse/cave-in` at 1.0 | **Kept**: the loudest sound in the level; the ceiling's upper limit |

Not in scope and unchanged: footsteps (#265), the ambience beds, drips, the stare breathing, the
interaction sounds and the lived-in details (#242).
