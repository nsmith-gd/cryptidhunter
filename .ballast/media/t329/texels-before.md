# Texel density audit (#329): before

Measured in `gyms/apartment.html` at 540 rows, vertical FOV 70°: 154 screen px per metre at 2.5 m (street meshes at their distance from 2.5 m inside the window). Target about 1 texel per screen pixel; flagged outside 0.5x-2x.

**112** texture uses (130 meshes) · **90** density outliers · **112** with non-nearest filtering, mipmaps or anisotropy.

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
| room | st312-rug | 48x32 | 1×1 | 5.6×0×0.7 | 19.8 | 2.5 | 0.13 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: apartment-rooms |
| room | st312-rug | 48x32 | 1×1 | 1.48×0×2.05 | 23.4 | 2.5 | 0.15 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: apartment-rooms |
| room | (unnamed canvas) | 16x16 | 2.167×4.833 | 1.3×0×2.9 | 26.7 | 2.5 | 0.17 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: floor:lino |
| room | apt-laminate | 32x32 | 3.6×4.8 | 3.6×0×4.8 | 32 | 2.5 | 0.21 | TOO COARSE | min NearestMipmapNearest, mipmaps | 3: spare-room-corner, floor |
| room | apt-drywall | 32x32 | 3.6×4.8 | 3.6×0×4.8 | 32 | 2.5 | 0.21 | TOO COARSE | min NearestMipmapNearest, mipmaps | 3: ceiling |
| room | st312-trim | 16x16 | 2×2 | 0.63×0.04×2.15 | 31.8 | 2.5 | 0.21 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: kitchen:counter |
| room | st312-rug | 48x32 | 1×1 | 1.55×0×1.07 | 32 | 2.5 | 0.21 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: wall-props |
| room | apt-drywall | 32x32 | 0.35×2.6 | 0.35×2.6×0.12 | 47.2 | 2.5 | 0.31 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: spare-room-corner |
| room | apt-drywall | 32x32 | 0.9×0.6 | 0.9×0.6×0.12 | 48.2 | 2.5 | 0.31 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: spare-room-corner |
| room | apt-drywall | 32x32 | 0.4×2.6 | 0.4×2.6×0.12 | 48 | 2.5 | 0.31 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: apartment-rooms |
| room | apt-drywall | 32x32 | 0.9×0.5 | 0.9×0.5×0.12 | 47.5 | 2.5 | 0.31 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: apartment-rooms |
| room | apt-drywall | 32x32 | 1.4×0.4 | 1.4×0.4×0.12 | 47.3 | 2.5 | 0.31 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: apartment-rooms |
| room | apt-drywall | 32x32 | 0.9×0.9 | 0.9×0.9×0.12 | 49.4 | 2.5 | 0.32 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: spare-room-corner |
| room | apt-drywall | 32x32 | 1.2×0.9 | 1.2×0.9×0.12 | 50.1 | 2.5 | 0.32 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: apartment-rooms |
| room | apt-drywall | 32x32 | 1.2×0.6 | 1.2×0.6×0.12 | 48.8 | 2.5 | 0.32 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: apartment-rooms |
| room | apt-drywall | 32x32 | 2.35×2.6 | 2.35×2.6×0.12 | 53 | 2.5 | 0.34 | TOO COARSE | min NearestMipmapNearest, mipmaps | 2: spare-room-corner, apartment-rooms |
| room | apt-drywall | 32x32 | 1.2×2.6 | 1.2×2.6×0.12 | 51.9 | 2.5 | 0.34 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: apartment-rooms |
| room | apt-drywall | 32x32 | 2.2×2.6 | 2.2×2.6×0.12 | 52.9 | 2.5 | 0.34 | TOO COARSE | min NearestMipmapNearest, mipmaps | 2: apartment-rooms |
| room | apt-drywall | 32x32 | 1.4×2.6 | 1.4×2.6×0.12 | 52.2 | 2.5 | 0.34 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: apartment-rooms |
| room | apt-drywall | 32x32 | 1.8×2.6 | 0.12×2.6×1.8 | 52.6 | 2.5 | 0.34 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: apartment-rooms |
| room | apt-drywall | 32x32 | 4.8×2.6 | 0.12×2.6×4.8 | 53.6 | 2.5 | 0.35 | TOO COARSE | min NearestMipmapNearest, mipmaps | 2: spare-room-corner |
| room | apt-drywall | 32x32 | 3.6×2.6 | 3.6×2.6×0.12 | 53.4 | 2.5 | 0.35 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: wall:front |
| room | apt-laminate | 32x32 | 1.4×0.7 | 1.4×0.03×0.7 | 54.1 | 2.5 | 0.35 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: (unnamed) |
| room | apt-cork | 32x32 | 1×0.68 | 1×0.68×0.02 | 54.1 | 2.5 | 0.35 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: (unnamed) |
| room | apt-drywall | 32x32 | 6.6×2.6 | 0.12×2.6×6.6 | 53.8 | 2.5 | 0.35 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: apartment-rooms |
| room | apt-drywall | 32x32 | 8.4×2.6 | 8.4×2.6×0.12 | 53.9 | 2.5 | 0.35 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: apartment-rooms |
| room | apt-metal | 32x32 | 0.9×0.4 | 0.38×0.03×0.9 | 54.8 | 2.5 | 0.36 | TOO COARSE | min NearestMipmapNearest, mipmaps | 4: (unnamed) |
| room | st312-redCanvas | 32x32 | 2×2 | 0.12×0.4×0.47 | 60.2 | 2.5 | 0.39 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: living:couch |
| room | st312-walnut | 32x32 | 2×2 | 0.27×2.05×1.57 | 60.5 | 2.5 | 0.39 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: kitchen:counter |
| room | st312-navy | 16x16 | 4×4 | 0.86×0.83×2.18 | 62.4 | 2.5 | 0.4 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: living:couch |
| room | st312-walnut | 32x32 | 2×2 | 0.45×0.4×0.93 | 62.2 | 2.5 | 0.4 | TOO COARSE | min NearestMipmapNearest, mipmaps | 2: living:coffee-table, kitchen:fridge-body |
| room | st312-redCanvas | 32x32 | 2×2 | 0.08×0.1×0.08 | 61.9 | 2.5 | 0.4 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: living:coffee-table |
| room | st312-beige | 32x32 | 2×2 | 0.58×0.54×0.66 | 62.3 | 2.5 | 0.4 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: living:tv-set |
| room | st312-steel | 32x32 | 2×2 | 0.04×0.4×0.03 | 61.4 | 2.5 | 0.4 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: kitchen:fridge-body |
| room | st312-steel | 32x32 | 2×2 | 0.01×0.01×0.03 | 62 | 2.5 | 0.4 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: wall-props |
| room | st312-navy | 16x16 | 4×4 | 0.86×0.36×2 | 63.7 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: living:couch |
| room | st312-beige | 32x32 | 2×2 | 0.62×0.04×0.78 | 63.3 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 2: living:couch, kitchen:fridge-body |
| room | st312-oak | 32x32 | 2×2 | 0.5×0.05×1 | 63.4 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: living:coffee-table |
| room | st312-beige | 32x32 | 2×2 | 0.35×0.03×0.3 | 63.5 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: living:coffee-table |
| room | st312-walnut | 32x32 | 2×2 | 0.42×0.46×1.2 | 63.6 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: living:tv-set |
| room | st312-oak | 32x32 | 2×2 | 0.36×0.02×1.1 | 63.5 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: living:tv-set |
| room | st312-steel | 32x32 | 2×2 | 0.28×0.94×0.67 | 62.9 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: living:tv-set |
| room | st312-beige | 32x32 | 2×2 | 0.6×2.17×2.11 | 63.7 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: kitchen:counter |
| room | st312-rubber | 16x16 | 4×4 | 0.51×0.93×2.11 | 63.8 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: kitchen:counter |
| room | st312-steel | 32x32 | 2×2 | 0.56×0.43×1.66 | 62.8 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: kitchen:counter |
| room | st312-beige | 32x32 | 2×2 | 0.36×0.62×2.11 | 63.8 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: kitchen:counter |
| room | st312-redCanvas | 32x32 | 2×2 | 0×0.1×0.1 | 63.5 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: kitchen:fridge-body |
| room | apt-cardboard | 32x32 | 1×1 | 0.52×0.4×0.43 | 75.1 | 2.5 | 0.49 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: spare-room-corner |
| room | apt-cardboard | 32x32 | 1×1 | 0.45×0.32×0.4 | 88.9 | 2.5 | 0.58 | ok | min NearestMipmapNearest, mipmaps | 1: spare-room-corner |
| room | apt-cardboard | 32x32 | 1×1 | 0.46×0.3×0.41 | 94.2 | 2.5 | 0.61 | ok | min NearestMipmapNearest, mipmaps | 1: spare-room-corner |
| room | apt-cardboard | 32x32 | 1×1 | 0.32×0.3×0.4 | 95.9 | 2.5 | 0.62 | ok | min NearestMipmapNearest, mipmaps | 1: (unnamed) |
| room | apt-metal | 32x32 | 0.2×1.8 | 0.04×1.8×0.04 | 96.6 | 2.5 | 0.63 | ok | min NearestMipmapNearest, mipmaps | 4: (unnamed) |
| room | poster314-believe | 48x64 | 2.083×1.563 | 0×0.65×0.49 | 99.9 | 2.5 | 0.65 | ok | min NearestMipmapNearest, mipmaps | 1: wall-props |
| room | poster314-ontario | 64x48 | 1.563×2.083 | 0.64×0.49×0 | 99.9 | 2.5 | 0.65 | ok | min NearestMipmapNearest, mipmaps | 1: wall-props |
| room | poster314-knuckler | 40x60 | 2.5×1.667 | 0.41×0.61×0 | 99.8 | 2.5 | 0.65 | ok | min NearestMipmapNearest, mipmaps | 1: wall-props |
| room | st312-calendar | 24x34 | 4.167×2.941 | 0.25×0.35×0.01 | 99.7 | 2.5 | 0.65 | ok | min NearestMipmapNearest, mipmaps | 1: wall-props |
| room | st312-clock | 24x24 | 1×1 | 0.22×0.22×0 | 109.1 | 2.5 | 0.71 | ok | min NearestMipmapNearest, mipmaps | 1: wall-props |
| room | st312-sticky | 8x8 | 14.286×14.286 | 3.18×0.39×4.65 | 113 | 2.5 | 0.73 | ok | min NearestMipmapNearest, mipmaps | 1: wall-props |
| room | st312-iron | 16x16 | 4×4 | 0.14×0.67×0.77 | 235.8 | 2.5 | 1.53 | ok | min NearestMipmapNearest, mipmaps | 1: wall-props |
| room | st312-walnut | 32x32 | 2×2 | 0.26×0.26×0.04 | 276.7 | 2.5 | 1.79 | ok | min NearestMipmapNearest, mipmaps | 1: wall-props |
| room | st312-rubber | 16x16 | 4×4 | 0.1×0.21×0.71 | 369.1 | 2.5 | 2.39 | TOO FINE | min NearestMipmapNearest, mipmaps | 1: wall-props |
| room | st312-cable | 8x8 | 8×8 | 1.99×1.82×3.59 | 823 | 2.5 | 5.34 | TOO FINE | min NearestMipmapNearest, mipmaps | 1: wall-props |
| room | st312-brass | 16x16 | 8×8 | 0.07×0.2×0.07 | 1965 | 2.5 | 12.74 | TOO FINE | min NearestMipmapNearest, mipmaps | 1: wall-props |
| room | st312-beige | 32x32 | 2×2 | 2×1.83×3.63 | 1991.8 | 2.5 | 12.91 | TOO FINE | min NearestMipmapNearest, mipmaps | 1: wall-props |
| station | st312-door | 26x64 | 1.22×0.493 | 0.05×2.03×0.82 | 31.4 | 2.5 | 0.2 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:door |
| station | st312-trim | 16x16 | 2×2 | 0.03×2.1×0.96 | 30.8 | 2.5 | 0.2 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:door |
| station | st312-trim | 16x16 | 2×2 | 1×0.03×0.55 | 31.8 | 2.5 | 0.21 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:shelf |
| station | st312-pegboard | 48x24 | 0.833×1.667 | 1.2×0.6×0.01 | 39.8 | 2.5 | 0.26 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:bench |
| station | st312-door | 26x64 | 1.667×1.111 | 0.01×0.9×0.6 | 55.3 | 2.5 | 0.36 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:door |
| station | st312-walnut | 32x32 | 2×2 | 1.26×1×0.08 | 60.5 | 2.5 | 0.39 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:board |
| station | st312-canvas | 32x32 | 2×2 | 0.16×0.75×0.5 | 60.2 | 2.5 | 0.39 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:door |
| station | st312-beige | 32x32 | 2×2 | 0.56×0.4×0.59 | 62.4 | 2.5 | 0.4 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:computer |
| station | st312-rubber | 16x16 | 4×4 | 0.58×0.03×0.55 | 61.4 | 2.5 | 0.4 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:computer |
| station | st312-steel | 32x32 | 2×2 | 0.93×1.8×0.38 | 61.4 | 2.5 | 0.4 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:shelf |
| station | st312-redCanvas | 32x32 | 2×2 | 0.78×0.73×0.3 | 61.6 | 2.5 | 0.4 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:shelf |
| station | st312-navy | 16x16 | 4×4 | 0.22×0.12×0.2 | 62.1 | 2.5 | 0.4 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:shelf |
| station | st312-steel | 32x32 | 2×2 | 0.14×0.14×0.21 | 62.1 | 2.5 | 0.4 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:bench |
| station | st312-beige | 32x32 | 2×2 | 0.01×0.11×0.07 | 61.9 | 2.5 | 0.4 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:door |
| station | st312-walnut | 32x32 | 2×2 | 0.36×1.71×0.6 | 61.6 | 2.5 | 0.4 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:door |
| station | apt-cork | 32x32 | 2×2 | 1.2×0.9×0.02 | 63.8 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:board |
| station | st312-oak | 32x32 | 2×2 | 1.2×0.58×0.6 | 63.5 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 2: station:computer, station:bench |
| station | st312-walnut | 32x32 | 2×2 | 1.16×0.72×0.57 | 63.6 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:computer |
| station | st312-navy | 16x16 | 4×4 | 0.58×0.6×0.61 | 62.5 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:computer |
| station | apt-cardboard | 32x32 | 2×2 | 0.77×1.62×0.41 | 63.4 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 3: station:shelf, station:bench |
| station | st312-walnut | 32x32 | 2×2 | 1.46×1.66×0.59 | 63 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:bench |
| station | st312-steel | 32x32 | 2×2 | 0.08×0.05×0.42 | 63 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:door |
| station | st312-navy | 16x16 | 4×4 | 0.45×0.01×0.75 | 63.7 | 2.5 | 0.41 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:door |
| station | st312-door | 26x64 | 1.667×1.667 | 0.01×0.6×0.6 | 67.7 | 2.5 | 0.44 | TOO COARSE | min NearestMipmapNearest, mipmaps | 1: station:door |
| station | st312-screen | 32x24 | 2.941×3.846 | 0.34×0.26×0.01 | 92.4 | 2.5 | 0.6 | ok | min NearestMipmapNearest, mipmaps | 1: desk:crt-screen |
| station | st312-steel | 32x32 | 2×2 | 1.98×1.8×0.54 | 93.5 | 2.5 | 0.61 | ok | min NearestMipmapNearest, mipmaps | 1: station:shelf |
| station | st312-sticky | 8x8 | 16.667×16.667 | 0.45×0.32×0 | 131.6 | 2.5 | 0.85 | ok | min NearestMipmapNearest, mipmaps | 1: station:computer |
| station | board314 | 256x128 | 1×1 | 1.09×0.77×0 | 160 | 2.5 | 1.04 | ok | min NearestMipmapNearest, mipmaps | 1: station:board |
| station | st312-rubber | 16x16 | 4×4 | 0.34×1.51×1.17 | 160.6 | 2.5 | 1.04 | ok | min NearestMipmapNearest, mipmaps | 1: station:door |
| station | st312-canvas | 32x32 | 2×2 | 0.63×0.62×0.25 | 179.1 | 2.5 | 1.16 | ok | min NearestMipmapNearest, mipmaps | 1: station:shelf |
| station | st312-rubber | 16x16 | 4×4 | 0.9×0.67×0.39 | 291.8 | 2.5 | 1.89 | ok | min NearestMipmapNearest, mipmaps | 1: station:bench |
| station | st312-rubber | 16x16 | 4×4 | 0.44×0.16×0.16 | 299.4 | 2.5 | 1.94 | ok | min NearestMipmapNearest, mipmaps | 1: station:shelf |
| station | st312-steel | 32x32 | 2×2 | 0.12×0.59×0.27 | 321.6 | 2.5 | 2.09 | TOO FINE | min NearestMipmapNearest, mipmaps | 1: station:computer |
| station | st312-navy | 16x16 | 4×4 | 0.13×0.2×0.19 | 326.9 | 2.5 | 2.12 | TOO FINE | min NearestMipmapNearest, mipmaps | 1: station:door |
| station | st312-navy | 16x16 | 4×4 | 1.01×0.35×0.1 | 401.8 | 2.5 | 2.6 | TOO FINE | min NearestMipmapNearest, mipmaps | 1: station:shelf |
| station | st312-steel | 32x32 | 2×2 | 0.34×0.78×0.68 | 432.4 | 2.5 | 2.8 | TOO FINE | min NearestMipmapNearest, mipmaps | 1: station:bench |
| station | st312-beige | 32x32 | 2×2 | 0.06×0.16×0.08 | 706.9 | 2.5 | 4.58 | TOO FINE | min NearestMipmapNearest, mipmaps | 1: station:bench |
| station | st312-beige | 32x32 | 2×2 | 0.05×0.03×0.05 | 1103 | 2.5 | 7.15 | TOO FINE | min NearestMipmapNearest, mipmaps | 1: station:board |
| station | st312-brass | 16x16 | 8×8 | 0.04×0.33×0.12 | 1111.9 | 2.5 | 7.21 | TOO FINE | min NearestMipmapNearest, mipmaps | 1: station:door |
