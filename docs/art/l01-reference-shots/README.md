# L01 reference shots: Cabbagetown tunnels, one frame per story beat

These six frames are the reference the Level 1 art tickets are judged against (task #165, GDD §0 visual
identity and the cinematic presentation brief). Each beat should show **one strong light source**,
**fog that reads as depth** (a cold haze, not a black void) and, where the beat calls for it, **a
silhouette against the light**.

Each frame is captured twice from the same camera position:
- `*-desktop.png`: the desktop view (the pixel pipeline, 75° field of view).
- `*-xr.png`: an emulated WebXR view (two eyes side by side, ~100° field of view, 64 mm apart, no pixel
  post-process, which the pipeline skips while presenting). Headless capture has no headset, so this is
  rendered from the same scene with eye cameras. Re-check it on a Quest 3 when one is available.

Regenerate with `npm run build && node tools/shots-l01.mjs` (or `BEFORE=1 node tools/shots-l01.mjs <dir>`
for the old lighting via `?nobeatlights`). `shots.json` holds the camera placements and per-frame
brightness measurements: mean, 95th percentile, and the share of the frame crushed to black.

| Beat | Frame | What the light, fog and geometry should lead the eye to |
|---|---|---|
| 1 Descent | `01-descent-*` | Up the stair you came down: amber street light spilling down the steps, the stairwell edges cut out black against it. The way home, about to close. |
| 2 First signs | `02-first-signs-heron-mural-*` | The caged service bulb over the faded heron: the painting is the first sign that people (and something else) used these tunnels. Your torch adds to the pool on the wall. |
| 3 The cold | `03-the-cold-*` | Along the flooded culvert: the torch skims the water, and ahead a cold blue shaft falls from a storm drain onto the black deep stretch. The haze turns the far end blue-grey. The water should read as danger before the HUD says so. |
| 4 Pump-room reveal | `04-pump-room-reveal-*` | The creature in silhouette against the great rusted wheel, lit from behind by the pump room's work lamp: shape and eye glints only, no detail. The first real look at it. |
| 5 Photo window | `05-grate-photo-window-*` | The amber shaft of streetlight through the grate, making a lit stage on the floor; the creature stepping into its edge. Lit, framed, close enough: the photo. |
| 6 Exit | `06-exit-*` | The ladder up the maintenance shaft, rungs against cold blue night air from the street hatch. Relief: the light is outside. |

## Desktop vs WebXR results (before → after the lighting fix)

Before: the greybox lights used physical-unit intensities of 3–9, against a torch of about 46, and the fog
was pure black. Every frame was 93–100 % crushed black in both views, except the mural, which was lit only
by the torch. All six failed the brief, so all six got a fix (lighting and fog only).
The before captures are in `.ballast/media/t165/before/`.

| Beat | Desktop | WebXR | Notes |
|---|---|---|---|
| 1 Descent | fail → **pass** | fail → **pass** | One amber key down the stair. XR shows more of the black side walls but the stair still leads. |
| 2 Mural | fail → **partial** | fail → **partial** | The light and fog pass: the bulb over the mural, warm pool, haze down the gallery. **Still failing on art:** the mural panel has an opaque near-black background, so it reads as a black slab with a flat, over-bright heron instead of paint fading into brick. That's a texture fix for the art ticket, outside this lighting pass. |
| 3 The cold | fail → **pass** | fail → **pass** | The drain shaft and its pool on the water read; the torch stays secondary. Subtle by design; could go stronger. |
| 4 Pump reveal | fail → **pass** | fail → **pass** | A clear silhouette with eye glints against the lit wheel. Smaller in XR but still readable. |
| 5 Photo window | fail → **pass** | fail → **partial** | The lighting passes in both. In XR the ~100° field of view shrinks the lit stage to a small window at this distance (8 m). For VR the photo-window vantage should sit 2–3 m closer, or the light pool wider: a layout and art note, not lighting. |
| 6 Exit | fail → **pass** | fail → **pass** | Rungs against the cold light. The hatch opening is just above the frame; an art ticket could make the night sky visible through it. |

## Quality bar
Compared against the director's art targets on the `ballast/targets` branch. The closest are the subway
interior (warm practical light, readable mid-tones) and ex5 (rich textured detail). These frames now have
the targets' "one motivated light with a readable falloff", but they are far below the targets' density of
detail and mid-tone readability: walls are flat brick or vault textures, and the darkness is still close
to black outside each pool. Those are the gaps the L01 art tickets should close against these frames.
