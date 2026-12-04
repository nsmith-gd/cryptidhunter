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

## Measured (step 5)

Rendered offline by `tools/dejump-measure.mjs`: 'before' is main's code before this pass (kept verbatim in `tools/dejump/`), 'after' is this branch, each through its bus at 2 m. Levels are dBFS; 'loudest 50 ms' is short-term RMS; the last two columns put the after level through the ceiling over the calm bed (room tone alone; the ceiling rises with the dread bed). Clips: `.ballast/media/t266/before/` and `after/` (WAV).

Beds: room tone alone -29.0 dB RMS; with full dread -24.1 dB. Ceiling: -23.0 dB (calm) to -18.1 dB (full dread); collapse -12.8 dB.

| Sound | Where | Before: peak / loudest 50 ms / rise | After: peak / loudest 50 ms / rise | After, in game over the calm bed | Over the calm bed (before → after) |
|---|---|---|---|---|---|
| growl | scare: a side passage ahead | -20.3 / -27.7 dB / 359 ms | -25.1 / -35.5 dB / 148 ms | -35.5 dB | +1.4 → -6.4 dB |
| clatter | scare: pebbles from the roof | -19.9 / -37.3 dB / 3 ms | -36.0 / -53.9 dB / 442 ms | -53.9 dB | -8.3 → -24.8 dB |
| scuttle | scare: it runs past / in the dark | -27.4 / -41.4 dB / 676 ms | -40.0 / -54.0 dB / 234 ms | -54.0 dB | -12.4 → -24.9 dB |
| flicker | scare: a work lamp dies | -27.8 / -41.9 dB / 210 ms | -33.8 / -37.8 dB / 374 ms | -37.8 dB | -12.9 → -8.8 dB |
| buzz | gym: the lamp buzz cue | -27.9 / -30.5 dB / 5 ms | -27.3 / -31.4 dB / 374 ms | -31.4 dB | -1.4 → -2.3 dB |
| hiss | the lunge | -5.5 / -18.5 dB / 156 ms | -11.0 / -23.9 dB / 145 ms | -23.9 dB | +10.5 → +5.1 dB |
| warn | bluff warning (before: the hiss) | -5.5 / -18.5 dB / 156 ms | -9.3 / -20.3 dB / 110 ms | -23.0 dB | +10.5 → +6.0 dB |
| roar | bluff charge | -6.8 / -17.3 dB / 92 ms | -9.2 / -20.1 dB / 95 ms | -23.0 dB | +11.7 → +6.0 dB |
| step | its padding while it stalks you | -12.0 / -28.4 dB / 88 ms | -12.1 / -28.4 dB / 88 ms | -28.4 dB | +0.7 → +0.7 dB |
| debris | junk you walk into | -5.0 / -16.8 dB / 182 ms | -4.4 / -16.1 dB / 182 ms | -23.0 dB | +12.3 → +6.0 dB |
| thud | the swipe connects | -6.7 / -17.6 dB / 38 ms | -13.2 / -23.3 dB / 32 ms | -23.3 dB | +11.4 → +5.7 dB |
| chitter | nothing (unused synth) | -27.1 / -38.6 dB / 5 ms | (cut) | – | -9.6 → cut dB |
| flinch | your torch lands on it | -1.6 / -14.4 dB / 156 ms | -10.1 / -23.0 dB / 136 ms | -23.0 dB | +14.6 → +6.0 dB |
| edge | it creeps at the edge of your light | -6.2 / -15.7 dB / 822 ms | -13.1 / -22.6 dB / 762 ms | -23.0 dB | +13.3 → +6.0 dB |
| retreat | it is startled and bolts | 0.9 / -16.4 dB / 55 ms | -13.5 / -31.8 dB / 76 ms | -31.8 dB | +12.6 → -2.7 dB |
| notices | it notices you | -2.9 / -14.4 dB / 91 ms | -10.1 / -20.6 dB / 79 ms | -23.0 dB | +14.7 → +6.0 dB |
| reveal | the pump-room reveal | 1.1 / -13.7 dB / 835 ms | -2.5 / -16.3 dB / 817 ms | -23.0 dB | +15.4 → +6.0 dB |
| gone | where it was last seen | -10.4 / -26.9 dB / 592 ms | -12.7 / -29.4 dB / 590 ms | -29.4 dB | +2.2 → -0.3 dB |
| rats | rats scatter | -15.5 / -29.9 dB / 121 ms | -25.4 / -36.9 dB / 126 ms | -36.9 dB | -0.8 → -7.8 dB |
| bats | bats burst from the roost | -15.7 / -28.1 dB / 939 ms | -22.2 / -35.4 dB / 702 ms | -35.4 dB | +1.0 → -6.3 dB |
| collapse | the entrance caves in | -2.1 / -12.8 dB / 182 ms | -2.1 / -12.8 dB / 182 ms | -12.8 dB | +16.3 → +16.3 dB |

