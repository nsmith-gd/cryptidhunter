# Cryptid Hunter

> **Current focus: Level 1, the Cabbagetown underground.** Build only that until the play test cycle is running. In-scope and parked work: [`FOCUS.md`](FOCUS.md).

**Design source of truth:** [`docs/Cryptozoology_GDD_v1.1.md`](docs/Cryptozoology_GDD_v1.1.md). Appendix A lists where it disagrees with what's built and the open questions.

**What to build next:** [`docs/gap-list.md`](docs/gap-list.md) gives each GDD section its status (built / partial / missing) and the next concrete piece to pick up.

First-person cryptid-hunting game. Three.js + Vite (web), rendered at low internal resolution for a 3D pixel-art look.

## Run
```
npm install
npm run dev        # open the printed URL, click to play
npm run play       # Level 1 play test: opens the Cabbagetown tunnels straight away (fresh kit, no HQ); F9 restarts
npm run build      # production build into dist/
```

## Desktop playtest build (Windows)
```
npm run package:win   # -> release/CryptidHunter-win-x64.zip
```
The zip is the whole game: players unzip it and double-click `Cryptid Hunter.exe`. No browser, no install, no server. It opens on the title (Continue, New career, Settings, Quit) without the Developer link; F11 toggles fullscreen. The career saves as real files in `%APPDATA%\Cryptid Hunter\saves\` (`cryptidhunter.save.json` and its kept copy `.bak`), outside the game folder, so a newer build can replace the folder and Continue keeps working. `npm run desktop` runs the same app from the repo; `npm run package:desktop` packages for the machine you're on. The wrapper is `desktop/` (Electron); the game picks its save storage in `src/save/gameStorage.js`.

Controls: WASD move · mouse look · Shift sprint · Ctrl or C crouch (hold) · F flashlight · E examine clue · J journal · hold right mouse to raise the camera, left click to snap · G drop bait · K knock back (wood knock) · R swap battery · Esc releases the mouse.

## Maps
Add `?map=swamp` to the URL for Blackwater Swamp (greybox): boardwalks, wading water that slows you, and the old bridge.

## Smoke test (core hunt loop)
```
npm ci
npm run smoke
```
Builds the game, serves the build and plays one night in Pine Hollow headlessly in Chromium, using the real controls. It clicks to start the night (the hunt starts and the clock runs) and holds W to walk. It walks up to a clue, aims at it and presses E (logged in the journal). It raises the camera with right mouse and clicks to photograph Bigfoot (a HIT; the hunt switches to "get out"). Finally it presses H at the van, and the hunt ends complete with the results screen. Each step prints PASS or FAIL, and the command exits non-zero on any failure or page error. It takes about 3 minutes with software rendering. Screenshots go to `.ballast/media/t82/` (or pass a folder: `node tools/smoke-hunt.mjs <dir>` after a build).
Needs Playwright with Chromium: if `require('playwright')` isn't available, run `npm i -D playwright && npx playwright install chromium` once.

## Checks
`npm run check:t11` drops bait (G) and checks Bigfoot walks to it and eats it; screenshots to `.ballast/media/t11/`.

`npm run check:t10` checks the swamp: wading speed, boardwalk connectivity, and walks the boardwalk route; screenshots to `.ballast/media/t10/`.

`npm run check:t2` checks the flashlight toggle in the dark map and writes screenshots to `.ballast/media/t2/`.

`npm run check:t14` plays the full greybox hunt loop. Open `/?sandbox` to also get the Mothman and Chupacabra placeholders.

`npm run check:t22` walks the cryptid AI through its states. F4 toggles the AI debug overlay.

`npm run check:t48` plays a full hunt on Pine Hollow (`?map=forest`): start, trail, photo, van.

`npm run check:t49` captures Pine Hollow at night with the flashlight on and off and checks silhouettes read.

`npm run check:t28` tests the trail camera and audio lure working with the player far away.

`npm run check:t29` tests the night-vision goggles (view, battery, and that cryptids do not react to them).

`npm run check:t53` exercises each cryptid's bespoke behaviour tree and the escalation levels (`?tier=1..3`).

`npm run check:t41` captures the swamp pixel water (still and walking) and checks it is stable.

`npm run check:t74` checks the Enter VR button and safe pause against a simulated WebXR headset.

**Profiler (debug):** press F6 for the profiling panel (Start/Stop, Marker, Export), or open the game with `?profile` to record from the first frame. Export downloads `summary.json`, `events.jsonl` and `manifest.json` named `cryptozoology_<build>_<gym>_<scenario>_<platform>_<seed>_<run-id>`. `npm run check:t67` plays 2 minutes, exports and validates the files.

**Gameplay gyms (GDD 15):** `?map=gym` (G00 bench), `?map=g02` (physiology), `?map=g03` (search and camp), `?map=g04` (territory and withdrawal). Each has a fixed seed and an in-memory fixture (your career save is never touched). Its HUD links every gym and has Reset, Run script and Blind buttons. Add `&blind` to hide the debug answers. `npm run check:t108` runs each gym's script, resets, replays it to the same digest and reports every pass criterion.

`npm run check:t1` builds, opens the greybox map headlessly, drives the player and writes screenshots to `.ballast/media/t1/`.

`npm test` runs unit tests. `npm run check:t3` lets Bigfoot leave a trail, then a bot follows three clue hints (W/D/E key presses only) and checks it moves along Bigfoot's route toward it; screenshots go to `.ballast/media/t3/`.

Maps: add `?map=forest` (Pine Hollow Forest, 300 x 300 m starter map) or `?map=swamp` to the URL. `npm run check:t9` walks the forest end to end and routes Bigfoot around the ridge; captures go to `.ballast/media/t9/`.

Fear (FEAR bar, top-left) rises in the dark, near cryptids and on jump scares; your torch, lamps and fires lower it, the van fastest. Above about a third, your view sways and photos come out shaky (lower score). `npm run check:t25` verifies it.
