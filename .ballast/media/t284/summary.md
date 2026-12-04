# #284 before (main) / after (this branch), SwiftShader 480x270, one 60 Hz sim step per frame

Script time = everything but the GPU draw (sim, creature, scares, photo, audio, HUD). Frame = script + draw.
Ratios are after / before (below 1 is better).

| Area | script p95 ms | script worst ms | frame p95 ms | frame worst ms |
|---|---|---|---|---|
| Lit stretch (stairs, mural) | 3.8 → 3.1 (×0.82) | 20.1 → 24.2 (×1.20) | 18.3 → 19.0 (×1.04) | 89.9 → 36.1 (×0.40) |
| Torch-only stretches (torch on, then off) | 2.3 → 2.6 (×1.13) | 11.8 → 12.0 (×1.02) | 9.8 → 12.7 (×1.30) | 42.8 → 45.4 (×1.06) |
| Pump-room reveal + photos | 3.6 → 3.4 (×0.94) | 41.7 → 28.4 (×0.68) | 14.0 → 14.6 (×1.04) | 48.1 → 34.3 (×0.71) |
| Chase (warn, charge, swipe, stalk, two corners torch on/off) | 3.0 → 3.2 (×1.07) | 35.3 → 20.5 (×0.58) | 13.4 → 15.0 (×1.12) | 53.0 → 71.1 (×1.34) |
| Escape | 2.9 → 3.6 (×1.24) | 12.1 → 17.4 (×1.44) | 11.1 → 14.9 (×1.34) | 19.6 → 41.8 (×2.13) |

Garbage collections freeing >1 MB: 253 → 165 (×0.65); 7236 → 4747 MB over 7546 frames.
Frames that compiled a shader during play: 1 (the reveal) → 0. Light-count changes: 0 → 0.
Worst snap ms: 33.9 → 8.9
Worst photo ms: 39.6 → 21.5
Worst creature ms: 12.7 → 7.8
Worst lampRow ms: 17.0 → 5.9
Worst player ms: 12.8 → 4.3

The worst whole frames left are all GPU draw on the software renderer (scripts under 1 ms, no GC, no compile in those frames).
