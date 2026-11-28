# The Level 1 playtest cycle

One iteration takes about an hour: build, play, log, triage. Repeat it after every batch of Level 1
changes merges, and at least once a week while Level 1 is the focus.

## 1. Build
1. `git fetch && git checkout origin/main` (or the branch under test). Note the commit (`git rev-parse --short HEAD`).
2. `npm ci` (first time), then `npm run build`. A failed build is a Blocker: log it and stop.
3. `npm test` should pass. Note any failures in the log, but carry on.

## 2. Play
Two passes every iteration, both following [l01-checklist.md](l01-checklist.md):

- **Automated pass:** `npm run playtest:l01 -- .ballast/media/<run> [seed]`. It plays the whole level in the real
  build like a player would: from the main menu into the tunnel, the dark start and the torch, the lunch, the
  landmarks, the culvert and the fur sample, warming up, trying for the creature photo, and out up the ladder.
  It writes a screenshot per checklist step and `run.json` (timings, every checklist measurement and the event
  trace). Use seed 101 for comparisons between iterations; try a second seed when the layout picks matter.
- **Human pass:** `npx vite preview`, open the main menu, play Level 1 to the end without help, ticking the
  checklist as you go. Note the times of anything odd. If you can, record the screen.

## 3. Log
Add a new "Run N" section to [l01-feedback-log.md](l01-feedback-log.md): build, date, who, seed, length, the
checklist results (pass / fail / partial per step), then one finding per problem:

| ID | Step | What happened | Where | Severity | Suggested fix | Capture |

- **IDs** continue across runs (L01-001, L01-002, …). A problem seen again keeps its ID: add "seen again in run N".
- **Severity:** Blocker (can't finish the level, crash), Major (breaks a checklist step or the director's
  Level 1 goals: story, the right photo, teaching evidence, teaching survival), Minor (works but confusing or
  rough), Polish (looks or feel).
- **Captures** go in `.ballast/media/<run>/` and are referenced by file name.
- Write what the player sees and feels. Code notes, if any, go in a last "Notes for whoever fixes it" line.

## 4. Triage
1. Every Blocker and Major becomes a board task. Minor and Polish findings are grouped into one task per
   area (e.g. "L01 lighting polish"). Title them `[gameplay] L01: <problem>` (or `[art]`, `[qa]`), and tag
   them with the Level 1 section. The body links the finding ID and the capture.
2. Put the proposed tasks in the run's "Board tasks" list in the log, and in that task's report
   (`.ballast/reports/t<N>.md`) under "Proposed board tasks", so Ballast files them.
3. Close the loop next run: re-check every finding fixed since last time and mark it "fixed in run N" or
   "still happening".
4. If a finding needs a design decision (not a fix), put it to the director as a question in the report.

## Notes on the automated pass
- Headless browsers can't lock the pointer, so the pass hides the start overlay and drives the game clock
  itself. Everything else (walking, the torch, picking things up, the camera) uses the game's own controls.
- It walks the tunnel grid from cell to cell. It only shoots photos when the creature is actually in view,
  and it tries the briefing's advice (torch off) as well as a careful creep with the torch on.
- If the level's layout or controls change, update `tools/playtest-l01.mjs` in the same change.
