STATUS: DONE
The generated footstep sounds are gone. Walking, sprinting and crouching on the dry tunnel floor now play real recorded footsteps on concrete: five different single steps per gait, never the same one twice running.
Where they come from: each step is one real footfall cut from free CC0 field recordings already in the game (GboxMikeFozzy's "Footsteps" and rubberduck's "100 CC0 SFX #2" on OpenGameArt; no credit needed, credited anyway). These are the same recordings the game used before the generated sounds came in. This time each step is cut tight: the impact and its natural ring, about a quarter second, faded out before anything else in the recording, so there's no scrape or cloth tail. Only the level was changed. Sprint is the loudest, and crouch is about 4 dB quieter than walk. Stair and wading steps are unchanged.
How to hear it: open `tunnel.html?play`, then walk, sprint (Shift) and crouch (C) on the dry floor from the stair foot. With `&audio=debug` the overlay names each step (e.g. footsteps-walk/concrete-03). The 10 s clip of each gait at its real pace is in this task's captures (bounce-walk-10s, bounce-sprint-10s, bounce-crouch-10s), and the review page docs/audio/footsteps-review/index.html has every step.
Assumption: re-cutting the recordings we already have is the quickest way back to natural steps. I can't listen to audio, so whether they now sound right is your call. If they still feel off, the next step is new source recordings (question below).
Checks: all 441 tests pass and the build is OK. Step timing, pitch wobble and volumes per gait are unchanged from before.
PR: https://github.com/nsmith-gd/cryptidhunter/pull/303

## Questions
### If these real steps still aren't right, should we look for different recordings?
Context: On the dry tunnel floor you now hear real recorded footsteps on concrete, one per stride, short and dry with a little room. They come from a free sound pack the game already used, re-cut so the scrape at the end is gone.
Options: - Keep these: natural recorded steps, the same character as the early builds minus the scrape | - Find a different set of free recorded concrete or gravel steps (heavier boots, grittier): another round of audio work
Going with: keep these for now; they're real recordings, and a new source can replace them in the same slots later.
Capture: bounce-walk-10s.ogg
