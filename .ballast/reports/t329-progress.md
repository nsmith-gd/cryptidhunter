# #329 progress notes (the final report is t329.md)

- Step 1 (audit): `node tools/audit-texels-t329.mjs before` measures every textured mesh in the apartment gym (rooms, stations, the street outside the window). Before: 112 texture uses, 90 outside 0.5x-2x of 1 texel per screen pixel at 2.5 m (most sit at 0.2-0.4: walls and floors at 32 texels/m, props at 64, so each texel is 3-5 screen pixels), 11 too fine (tiny parts sharing a big tile), and all 112 use mipmapped NearestMipmapNearest. Table: `.ballast/media/t329/texels-before.md`.
