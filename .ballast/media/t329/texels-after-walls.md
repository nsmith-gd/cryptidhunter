# Texel density audit (#329): after-walls

Measured in `gyms/apartment.html` at 540 rows, vertical FOV 70°: 154 screen px per metre at 2.5 m (street meshes at their distance from 2.5 m inside the window). Target about 1 texel per screen pixel; flagged outside 0.5x-2x.

**114** texture uses (130 meshes) · **58** density outliers · **13** with non-nearest filtering, mipmaps or anisotropy.

| group | texture | size | repeat | world (m) | texels/m | view m | texels/px | density | filtering | meshes |
|---|---|---|---|---|---|---|---|---|---|---|
| exterior | apt-street-haze | 64x16 | 4×1 | 90×8×0 | 2.4 | 31.5 | 0.19 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: view:haze |
| exterior | apt-street-haze | 64x16 | 4×1 | 90×5×0 | 3 | 26.5 | 0.21 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: view:haze |
| exterior | apt-street-sky-night | 128x64 | 3×1 | 170×34×0 | 2.1 | 40.5 | 0.22 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: view:sky |
| exterior | apt-street-walk | 32x16 | 30×1 | 80×0×1.8 | 10.3 | 9.2 | 0.25 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: view:walk |
| exterior | apt-street-shingles | 32x32 | 4×2 | 9.2×0.75×1.78 | 21.5 | 5 | 0.28 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: view:porch-roof |
| exterior | apt-street-asphalt | 64x64 | 10×1.3 | 80×0×8.2 | 9 | 13.5 | 0.32 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: view:road |
| exterior | apt-street-sign | 32x9 | 1×1 | 5.2×1.46×0 | 6.2 | 28.7 | 0.46 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: view:sign |
| exterior | apt-street-walk | 32x16 | 30×1 | 80×0×1.6 | 11 | 18.1 | 0.51 | ok | min NearestMipmapNearest, mipmaps | 1: window-view |
| exterior | apt-view-cntower | 16x128 | 1×1 | 2×16×0 | 8 | 38.7 | 0.8 | ok | min NearestMipmapNearest, mipmaps | 1: view:cn-tower |
| room | st312-redCanvas | 32x32 | 2×2 | 0.12×0.4×0.47 | 60.2 | 2.5 | 0.39 | TOO COARSE | nearest | 1: living:couch |
| room | st312-walnut | 32x32 | 2×2 | 0.27×2.05×1.57 | 60.5 | 2.5 | 0.39 | TOO COARSE | nearest | 1: kitchen:counter |
| room | st312-navy | 16x16 | 4×4 | 0.86×0.83×2.18 | 62.4 | 2.5 | 0.4 | TOO COARSE | nearest | 1: living:couch |
| room | st312-walnut | 32x32 | 2×2 | 0.45×0.4×0.93 | 62.2 | 2.5 | 0.4 | TOO COARSE | nearest | 2: living:coffee-table, kitchen:fridge-body |
| room | st312-redCanvas | 32x32 | 2×2 | 0.08×0.1×0.08 | 61.9 | 2.5 | 0.4 | TOO COARSE | nearest | 1: living:coffee-table |
| room | st312-beige | 32x32 | 2×2 | 0.58×0.54×0.66 | 62.3 | 2.5 | 0.4 | TOO COARSE | nearest | 1: living:tv-set |
| room | st312-steel | 32x32 | 2×2 | 0.04×0.4×0.03 | 61.4 | 2.5 | 0.4 | TOO COARSE | nearest | 1: kitchen:fridge-body |
| room | st312-steel | 32x32 | 2×2 | 0.01×0.01×0.03 | 62 | 2.5 | 0.4 | TOO COARSE | nearest | 1: wall-props |
| room | st312-navy | 16x16 | 4×4 | 0.86×0.36×2 | 63.7 | 2.5 | 0.41 | TOO COARSE | nearest | 1: living:couch |
| room | st312-beige | 32x32 | 2×2 | 0.62×0.04×0.78 | 63.3 | 2.5 | 0.41 | TOO COARSE | nearest | 2: living:couch, kitchen:fridge-body |
| room | st312-oak | 32x32 | 2×2 | 0.5×0.05×1 | 63.4 | 2.5 | 0.41 | TOO COARSE | nearest | 1: living:coffee-table |
| room | st312-beige | 32x32 | 2×2 | 0.35×0.03×0.3 | 63.5 | 2.5 | 0.41 | TOO COARSE | nearest | 1: living:coffee-table |
| room | st312-walnut | 32x32 | 2×2 | 0.42×0.46×1.2 | 63.6 | 2.5 | 0.41 | TOO COARSE | nearest | 1: living:tv-set |
| room | st312-oak | 32x32 | 2×2 | 0.36×0.02×1.1 | 63.5 | 2.5 | 0.41 | TOO COARSE | nearest | 1: living:tv-set |
| room | st312-steel | 32x32 | 2×2 | 0.28×0.94×0.67 | 62.9 | 2.5 | 0.41 | TOO COARSE | nearest | 1: living:tv-set |
| room | st312-beige | 32x32 | 2×2 | 0.6×2.17×2.11 | 63.7 | 2.5 | 0.41 | TOO COARSE | nearest | 1: kitchen:counter |
| room | st312-rubber | 16x16 | 4×4 | 0.51×0.93×2.11 | 63.8 | 2.5 | 0.41 | TOO COARSE | nearest | 1: kitchen:counter |
| room | st312-steel | 32x32 | 2×2 | 0.56×0.43×1.66 | 62.8 | 2.5 | 0.41 | TOO COARSE | nearest | 1: kitchen:counter |
| room | st312-beige | 32x32 | 2×2 | 0.36×0.62×2.11 | 63.8 | 2.5 | 0.41 | TOO COARSE | nearest | 1: kitchen:counter |
| room | st312-redCanvas | 32x32 | 2×2 | 0×0.1×0.1 | 63.5 | 2.5 | 0.41 | TOO COARSE | nearest | 1: kitchen:fridge-body |
| room | st312-rug | 192x128 | 1×1 | 5.6×0×0.7 | 79.2 | 2.5 | 0.51 | ok | nearest | 1: apartment-rooms |
| room | st312-rug | 192x128 | 1×1 | 1.48×0×2.05 | 93.7 | 2.5 | 0.61 | ok | nearest | 1: apartment-rooms |
| room | poster314-believe | 48x64 | 2.083×1.563 | 0×0.65×0.49 | 99.9 | 2.5 | 0.65 | ok | min NearestMipmapNearest, mipmaps | 1: wall-props |
| room | poster314-ontario | 64x48 | 1.563×2.083 | 0.64×0.49×0 | 99.9 | 2.5 | 0.65 | ok | min NearestMipmapNearest, mipmaps | 1: wall-props |
| room | poster314-knuckler | 40x60 | 2.5×1.667 | 0.41×0.61×0 | 99.8 | 2.5 | 0.65 | ok | min NearestMipmapNearest, mipmaps | 1: wall-props |
| room | st312-calendar | 24x34 | 4.167×2.941 | 0.25×0.35×0.01 | 99.7 | 2.5 | 0.65 | ok | nearest | 1: wall-props |
| room | apt-lino | 64x64 | 2.167×4.833 | 1.3×0×2.9 | 106.7 | 2.5 | 0.69 | ok | nearest | 1: floor:lino |
| room | apt-cork | 64x64 | 1×0.68 | 1×0.68×0.02 | 108.2 | 2.5 | 0.7 | ok | nearest | 1: (unnamed) |
| room | apt-metal | 64x64 | 0.9×0.4 | 0.38×0.03×0.9 | 109.7 | 2.5 | 0.71 | ok | nearest | 4: (unnamed) |
| room | st312-clock | 24x24 | 1×1 | 0.22×0.22×0 | 109.1 | 2.5 | 0.71 | ok | nearest | 1: wall-props |
| room | st312-sticky | 8x8 | 14.286×14.286 | 3.18×0.39×4.65 | 113 | 2.5 | 0.73 | ok | nearest | 1: wall-props |
| room | apt-laminate | 128x128 | 3.6×4.8 | 3.6×0×4.8 | 128 | 2.5 | 0.83 | ok | nearest | 3: spare-room-corner, floor |
| room | apt-drywall | 128x128 | 3.6×4.8 | 3.6×0×4.8 | 128 | 2.5 | 0.83 | ok | nearest | 3: ceiling |
| room | st312-trim | 64x64 | 2×2 | 0.63×0.04×2.15 | 127.4 | 2.5 | 0.83 | ok | nearest | 1: kitchen:counter |
| room | st312-rug | 192x128 | 1×1 | 1.55×0×1.07 | 128 | 2.5 | 0.83 | ok | nearest | 1: wall-props |
| room | apt-cardboard | 64x64 | 1×1 | 0.52×0.4×0.43 | 150.1 | 2.5 | 0.97 | ok | nearest | 1: spare-room-corner |
| room | apt-cardboard | 64x64 | 1×1 | 0.45×0.32×0.4 | 177.9 | 2.5 | 1.15 | ok | nearest | 1: spare-room-corner |
| room | apt-cardboard | 64x64 | 1×1 | 0.46×0.3×0.41 | 188.4 | 2.5 | 1.22 | ok | nearest | 1: spare-room-corner |
| room | apt-drywall | 128x128 | 0.35×2.6 | 0.35×2.6×0.12 | 189 | 2.5 | 1.23 | ok | nearest | 1: spare-room-corner |
| room | apt-drywall | 128x128 | 0.9×0.5 | 0.9×0.5×0.12 | 190.1 | 2.5 | 1.23 | ok | nearest | 1: apartment-rooms |
| room | apt-drywall | 128x128 | 1.4×0.4 | 1.4×0.4×0.12 | 189.2 | 2.5 | 1.23 | ok | nearest | 1: apartment-rooms |
| room | apt-cardboard | 64x64 | 1×1 | 0.32×0.3×0.4 | 191.7 | 2.5 | 1.24 | ok | nearest | 1: (unnamed) |
| room | apt-drywall | 128x128 | 0.4×2.6 | 0.4×2.6×0.12 | 191.9 | 2.5 | 1.24 | ok | nearest | 1: apartment-rooms |
| room | apt-drywall | 128x128 | 0.9×0.6 | 0.9×0.6×0.12 | 192.8 | 2.5 | 1.25 | ok | nearest | 1: spare-room-corner |
| room | apt-metal | 64x64 | 0.2×1.8 | 0.04×1.8×0.04 | 193.3 | 2.5 | 1.25 | ok | nearest | 4: (unnamed) |
| room | apt-drywall | 128x128 | 1.2×0.6 | 1.2×0.6×0.12 | 195.2 | 2.5 | 1.27 | ok | nearest | 1: apartment-rooms |
| room | apt-drywall | 128x128 | 0.9×0.9 | 0.9×0.9×0.12 | 197.7 | 2.5 | 1.28 | ok | nearest | 1: spare-room-corner |
| room | apt-drywall | 128x128 | 1.2×0.9 | 1.2×0.9×0.12 | 200.3 | 2.5 | 1.3 | ok | nearest | 1: apartment-rooms |
| room | apt-drywall | 128x128 | 1.2×2.6 | 1.2×2.6×0.12 | 207.5 | 2.5 | 1.35 | ok | nearest | 1: apartment-rooms |
| room | apt-drywall | 128x128 | 1.4×2.6 | 1.4×2.6×0.12 | 208.8 | 2.5 | 1.35 | ok | nearest | 1: apartment-rooms |
| room | apt-drywall | 128x128 | 1.8×2.6 | 0.12×2.6×1.8 | 210.5 | 2.5 | 1.36 | ok | nearest | 1: apartment-rooms |
| room | apt-drywall | 128x128 | 2.35×2.6 | 2.35×2.6×0.12 | 212 | 2.5 | 1.37 | ok | nearest | 1: spare-room-corner |
| room | apt-drywall | 128x128 | 2.3×2.6 | 2.3×2.6×0.12 | 211.9 | 2.5 | 1.37 | ok | nearest | 1: apartment-rooms |
| room | apt-drywall | 128x128 | 2.2×2.6 | 2.2×2.6×0.12 | 211.6 | 2.5 | 1.37 | ok | nearest | 2: apartment-rooms |
| room | apt-drywall | 128x128 | 4.8×2.6 | 0.12×2.6×4.8 | 214.4 | 2.5 | 1.39 | ok | nearest | 2: spare-room-corner |
| room | apt-drywall | 128x128 | 3.6×2.6 | 3.6×2.6×0.12 | 213.6 | 2.5 | 1.39 | ok | nearest | 1: wall:front |
| room | apt-drywall | 128x128 | 6.6×2.6 | 0.12×2.6×6.6 | 215.1 | 2.5 | 1.39 | ok | nearest | 1: apartment-rooms |
| room | apt-laminate | 128x128 | 1.4×0.7 | 1.4×0.03×0.7 | 216.6 | 2.5 | 1.4 | ok | nearest | 1: (unnamed) |
| room | apt-drywall | 128x128 | 8.4×2.6 | 8.4×2.6×0.12 | 215.5 | 2.5 | 1.4 | ok | nearest | 1: apartment-rooms |
| room | st312-iron | 16x16 | 4×4 | 0.14×0.67×0.77 | 235.8 | 2.5 | 1.53 | ok | nearest | 1: wall-props |
| room | st312-walnut | 32x32 | 2×2 | 0.26×0.26×0.04 | 276.7 | 2.5 | 1.79 | ok | nearest | 1: wall-props |
| room | st312-rubber | 16x16 | 4×4 | 0.1×0.21×0.71 | 369.1 | 2.5 | 2.39 | TOO FINE | nearest | 1: wall-props |
| room | st312-cable | 8x8 | 8×8 | 1.99×1.82×3.59 | 823 | 2.5 | 5.34 | TOO FINE | nearest | 1: wall-props |
| room | st312-brass | 16x16 | 8×8 | 0.07×0.2×0.07 | 1965 | 2.5 | 12.74 | TOO FINE | nearest | 1: wall-props |
| room | st312-beige | 32x32 | 2×2 | 2×1.83×3.63 | 1991.8 | 2.5 | 12.91 | TOO FINE | nearest | 1: wall-props |
| station | st312-door | 26x64 | 1.22×0.493 | 0.05×2.03×0.82 | 31.4 | 2.5 | 0.2 | TOO COARSE | nearest | 1: station:door |
| station | st312-pegboard | 48x24 | 0.833×1.667 | 1.2×0.6×0.01 | 39.8 | 2.5 | 0.26 | TOO COARSE | nearest | 1: station:bench |
| station | st312-door | 26x64 | 1.667×1.111 | 0.01×0.9×0.6 | 55.3 | 2.5 | 0.36 | TOO COARSE | nearest | 1: station:door |
| station | st312-walnut | 32x32 | 2×2 | 1.26×1×0.08 | 60.5 | 2.5 | 0.39 | TOO COARSE | nearest | 1: station:board |
| station | st312-canvas | 32x32 | 2×2 | 0.16×0.75×0.5 | 60.2 | 2.5 | 0.39 | TOO COARSE | nearest | 1: station:door |
| station | st312-beige | 32x32 | 2×2 | 0.56×0.4×0.59 | 62.4 | 2.5 | 0.4 | TOO COARSE | nearest | 1: station:computer |
| station | st312-rubber | 16x16 | 4×4 | 0.58×0.03×0.55 | 61.4 | 2.5 | 0.4 | TOO COARSE | nearest | 1: station:computer |
| station | st312-steel | 32x32 | 2×2 | 0.93×1.8×0.38 | 61.4 | 2.5 | 0.4 | TOO COARSE | nearest | 1: station:shelf |
| station | st312-redCanvas | 32x32 | 2×2 | 0.78×0.73×0.3 | 61.6 | 2.5 | 0.4 | TOO COARSE | nearest | 1: station:shelf |
| station | st312-navy | 16x16 | 4×4 | 0.22×0.12×0.2 | 62.1 | 2.5 | 0.4 | TOO COARSE | nearest | 1: station:shelf |
| station | st312-steel | 32x32 | 2×2 | 0.14×0.14×0.21 | 62.1 | 2.5 | 0.4 | TOO COARSE | nearest | 1: station:bench |
| station | st312-beige | 32x32 | 2×2 | 0.01×0.11×0.07 | 61.9 | 2.5 | 0.4 | TOO COARSE | nearest | 1: station:door |
| station | st312-walnut | 32x32 | 2×2 | 0.36×1.71×0.6 | 61.6 | 2.5 | 0.4 | TOO COARSE | nearest | 1: station:door |
| station | st312-oak | 32x32 | 2×2 | 1.2×0.58×0.6 | 63.5 | 2.5 | 0.41 | TOO COARSE | nearest | 2: station:computer, station:bench |
| station | st312-walnut | 32x32 | 2×2 | 1.16×0.72×0.57 | 63.6 | 2.5 | 0.41 | TOO COARSE | nearest | 1: station:computer |
| station | st312-navy | 16x16 | 4×4 | 0.58×0.6×0.61 | 62.5 | 2.5 | 0.41 | TOO COARSE | nearest | 1: station:computer |
| station | st312-walnut | 32x32 | 2×2 | 1.46×1.66×0.59 | 63 | 2.5 | 0.41 | TOO COARSE | nearest | 1: station:bench |
| station | st312-steel | 32x32 | 2×2 | 0.08×0.05×0.42 | 63 | 2.5 | 0.41 | TOO COARSE | nearest | 1: station:door |
| station | st312-navy | 16x16 | 4×4 | 0.45×0.01×0.75 | 63.7 | 2.5 | 0.41 | TOO COARSE | nearest | 1: station:door |
| station | st312-door | 26x64 | 1.667×1.667 | 0.01×0.6×0.6 | 67.7 | 2.5 | 0.44 | TOO COARSE | nearest | 1: station:door |
| station | st312-screen | 32x24 | 2.941×3.846 | 0.34×0.26×0.01 | 92.4 | 2.5 | 0.6 | ok | nearest | 1: desk:crt-screen |
| station | st312-steel | 32x32 | 2×2 | 1.98×1.8×0.54 | 93.5 | 2.5 | 0.61 | ok | nearest | 1: station:shelf |
| station | st312-trim | 64x64 | 2×2 | 0.03×2.1×0.96 | 123.1 | 2.5 | 0.8 | ok | nearest | 1: station:door |
| station | apt-cardboard | 64x64 | 2×2 | 0.77×1.62×0.41 | 126.8 | 2.5 | 0.82 | ok | nearest | 1: station:shelf |
| station | apt-cardboard | 64x64 | 2×2 | 0.35×1.58×0.3 | 126.7 | 2.5 | 0.82 | ok | nearest | 2: station:shelf, station:bench |
| station | st312-trim | 64x64 | 2×2 | 1×0.03×0.55 | 127.1 | 2.5 | 0.82 | ok | nearest | 1: station:shelf |
| station | apt-cork | 64x64 | 2×2 | 1.2×0.9×0.02 | 127.5 | 2.5 | 0.83 | ok | nearest | 1: station:board |
| station | st312-sticky | 8x8 | 16.667×16.667 | 0.45×0.32×0 | 131.6 | 2.5 | 0.85 | ok | nearest | 1: station:computer |
| station | board314 | 256x128 | 1×1 | 1.09×0.77×0 | 160 | 2.5 | 1.04 | ok | min NearestMipmapNearest, mipmaps | 1: station:board |
| station | st312-rubber | 16x16 | 4×4 | 0.34×1.51×1.17 | 160.6 | 2.5 | 1.04 | ok | nearest | 1: station:door |
| station | st312-canvas | 32x32 | 2×2 | 0.63×0.62×0.25 | 179.1 | 2.5 | 1.16 | ok | nearest | 1: station:shelf |
| station | st312-rubber | 16x16 | 4×4 | 0.9×0.67×0.39 | 291.8 | 2.5 | 1.89 | ok | nearest | 1: station:bench |
| station | st312-rubber | 16x16 | 4×4 | 0.44×0.16×0.16 | 299.4 | 2.5 | 1.94 | ok | nearest | 1: station:shelf |
| station | st312-steel | 32x32 | 2×2 | 0.12×0.59×0.27 | 321.6 | 2.5 | 2.09 | TOO FINE | nearest | 1: station:computer |
| station | st312-navy | 16x16 | 4×4 | 0.13×0.2×0.19 | 326.9 | 2.5 | 2.12 | TOO FINE | nearest | 1: station:door |
| station | st312-navy | 16x16 | 4×4 | 1.01×0.35×0.1 | 401.8 | 2.5 | 2.6 | TOO FINE | nearest | 1: station:shelf |
| station | st312-steel | 32x32 | 2×2 | 0.34×0.78×0.68 | 432.4 | 2.5 | 2.8 | TOO FINE | nearest | 1: station:bench |
| station | st312-beige | 32x32 | 2×2 | 0.06×0.16×0.08 | 706.9 | 2.5 | 4.58 | TOO FINE | nearest | 1: station:bench |
| station | st312-beige | 32x32 | 2×2 | 0.05×0.03×0.05 | 1103 | 2.5 | 7.15 | TOO FINE | nearest | 1: station:board |
| station | st312-brass | 16x16 | 8×8 | 0.04×0.33×0.12 | 1111.9 | 2.5 | 7.21 | TOO FINE | nearest | 1: station:door |
