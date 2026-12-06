# Texel density audit (#329): after

Measured in `gyms/apartment.html` at 540 rows, vertical FOV 70°: 154 screen px per metre at 2.5 m (street meshes at their distance from 2.5 m inside the window). Target about 1 texel per screen pixel; flagged outside 0.5x-2x.

**128** texture uses (143 meshes) · **0** density outliers · **0** with non-nearest filtering, mipmaps or anisotropy.

| group | texture | size | repeat | world (m) | texels/m | view m | texels/px | density | filtering | meshes |
|---|---|---|---|---|---|---|---|---|---|---|
| exterior | apt-street-walk | 96x48 | 30×1 | 80×0×1.8 | 31 | 9.2 | 0.74 | ok | nearest | 1: view:walk |
| exterior | apt-street-haze | 256x64 | 4×1 | 90×8×0 | 9.5 | 31.5 | 0.78 | ok | nearest | 1: view:haze |
| exterior | apt-view-cntower | 16x128 | 1×1 | 2×16×0 | 8 | 38.7 | 0.8 | ok | nearest | 1: view:cn-tower |
| exterior | apt-street-haze | 256x64 | 4×1 | 90×5×0 | 12.1 | 26.5 | 0.83 | ok | nearest | 1: view:haze |
| exterior | apt-street-sky-night | 512x256 | 3×1 | 170×34×0 | 8.2 | 40.5 | 0.87 | ok | nearest | 1: view:sky |
| exterior | apt-street-sign | 64x18 | 1×1 | 5.2×1.46×0 | 12.3 | 28.7 | 0.92 | ok | nearest | 1: view:sign |
| exterior | apt-street-asphalt | 192x192 | 10×1.3 | 80×0×8.2 | 27 | 13.5 | 0.95 | ok | nearest | 1: view:road |
| exterior | apt-street-shingles | 128x128 | 4×2 | 9.2×0.75×1.78 | 85.9 | 5 | 1.11 | ok | nearest | 1: view:porch-roof |
| exterior | apt-street-walk | 96x48 | 30×1 | 80×0×1.6 | 32.9 | 18.1 | 1.54 | ok | nearest | 1: window-view |
| room | st312-rug | 240x160 | 1×1 | 6.6×0×0.7 | 91.2 | 2.5 | 0.59 | ok | nearest | 1: apartment-rooms |
| room | poster314-believe | 48x64 | 2.083×1.563 | 0×0.65×0.49 | 99.9 | 2.5 | 0.65 | ok | nearest | 1: wall-props |
| room | poster314-ontario | 64x48 | 1.563×2.083 | 0.64×0.49×0 | 99.9 | 2.5 | 0.65 | ok | nearest | 1: wall-props |
| room | poster314-knuckler | 40x60 | 2.5×1.667 | 0.41×0.61×0 | 99.8 | 2.5 | 0.65 | ok | nearest | 1: wall-props |
| room | st312-calendar | 24x34 | 4.167×2.941 | 0.25×0.35×0.01 | 99.7 | 2.5 | 0.65 | ok | nearest | 1: wall-props |
| room | apt-lino | 64x64 | 2.167×4.833 | 1.3×0×2.9 | 106.7 | 2.5 | 0.69 | ok | nearest | 1: floor:lino |
| room | apt-cork | 64x64 | 1×0.68 | 1×0.68×0.02 | 108.2 | 2.5 | 0.7 | ok | nearest | 1: (unnamed) |
| room | apt-metal | 64x64 | 0.9×0.4 | 0.38×0.03×0.9 | 109.7 | 2.5 | 0.71 | ok | nearest | 4: (unnamed) |
| room | st312-clock | 24x24 | 1×1 | 0.22×0.22×0 | 109.1 | 2.5 | 0.71 | ok | nearest | 1: wall-props |
| room | st312-sticky | 8x8 | 14.286×14.286 | 3.18×0.39×4.65 | 113 | 2.5 | 0.73 | ok | nearest | 1: wall-props |
| room | st312-rug | 240x160 | 1×1 | 1.48×0×2.05 | 117.1 | 2.5 | 0.76 | ok | nearest | 1: apartment-rooms |
| room | st312-redCanvas | 64x64 | 2×2 | 0.12×0.4×0.47 | 120.4 | 2.5 | 0.78 | ok | nearest | 1: living:couch |
| room | st312-walnut | 64x64 | 2×2 | 0.27×2.05×1.57 | 121 | 2.5 | 0.78 | ok | nearest | 1: kitchen:counter |
| room | st312-steel | 64x64 | 2×2 | 0.18×0.25×0.28 | 120 | 2.5 | 0.78 | ok | nearest | 1: spare:side-table |
| room | st312-steel | 64x64 | 2×2 | 0.04×0.12×0.1 | 121.5 | 2.5 | 0.79 | ok | nearest | 1: hall:bathroom-door |
| room | st312-redCanvas | 64x64 | 2×2 | 0.07×0.12×0.07 | 122.3 | 2.5 | 0.79 | ok | nearest | 1: spare:side-table |
| room | st312-redCanvas | 64x64 | 2×2 | 0.08×0.1×0.08 | 123.7 | 2.5 | 0.8 | ok | nearest | 1: living:coffee-table |
| room | st312-steel | 64x64 | 2×2 | 0.04×0.4×0.03 | 122.8 | 2.5 | 0.8 | ok | nearest | 1: kitchen:fridge-body |
| room | st312-beige | 64x64 | 2×2 | 0.66×0.16×0.34 | 123 | 2.5 | 0.8 | ok | nearest | 1: spare:bed |
| room | st312-walnut | 64x64 | 2×2 | 0.35×0.36×0.38 | 123.7 | 2.5 | 0.8 | ok | nearest | 1: spare:side-table |
| room | st312-steel | 64x64 | 2×2 | 0.01×0.01×0.03 | 124 | 2.5 | 0.8 | ok | nearest | 1: wall-props |
| room | st312-rubber | 32x32 | 4×4 | 0.1×0.21×0.71 | 123.3 | 2.5 | 0.8 | ok | nearest | 1: wall-props |
| room | st312-navy | 32x32 | 4×4 | 0.86×0.83×2.18 | 124.8 | 2.5 | 0.81 | ok | nearest | 1: living:couch |
| room | st312-walnut | 64x64 | 2×2 | 0.45×0.4×0.93 | 124.4 | 2.5 | 0.81 | ok | nearest | 2: living:coffee-table, kitchen:fridge-body |
| room | st312-beige | 64x64 | 2×2 | 0.58×0.54×0.66 | 124.5 | 2.5 | 0.81 | ok | nearest | 1: living:tv-set |
| room | st312-steel | 64x64 | 2×2 | 0.56×0.43×1.66 | 125.6 | 2.5 | 0.81 | ok | nearest | 1: kitchen:counter |
| room | st312-trim | 64x64 | 2×2 | 0.05×2.13×0.92 | 124.4 | 2.5 | 0.81 | ok | nearest | 1: hall:bathroom-door |
| room | st312-navy | 32x32 | 4×4 | 0.93×0.04×0.22 | 125.1 | 2.5 | 0.81 | ok | nearest | 1: spare:bed |
| room | st312-iron | 32x32 | 4×4 | 0.14×0.67×0.77 | 125.2 | 2.5 | 0.81 | ok | nearest | 1: wall-props |
| room | st312-beige | 64x64 | 2×2 | 2×1.83×3.63 | 125.5 | 2.5 | 0.81 | ok | nearest | 1: wall-props |
| room | st312-beige | 64x64 | 2×2 | 0.62×0.04×0.78 | 126.7 | 2.5 | 0.82 | ok | nearest | 1: living:couch |
| room | st312-oak | 64x64 | 2×2 | 0.5×0.05×1 | 126.8 | 2.5 | 0.82 | ok | nearest | 1: living:coffee-table |
| room | st312-beige | 64x64 | 2×2 | 0.35×0.03×0.3 | 127 | 2.5 | 0.82 | ok | nearest | 1: living:coffee-table |
| room | st312-walnut | 64x64 | 2×2 | 0.42×0.46×1.2 | 127.1 | 2.5 | 0.82 | ok | nearest | 1: living:tv-set |
| room | st312-oak | 64x64 | 2×2 | 0.36×0.02×1.1 | 127.1 | 2.5 | 0.82 | ok | nearest | 1: living:tv-set |
| room | st312-steel | 64x64 | 2×2 | 0.28×0.94×0.67 | 125.7 | 2.5 | 0.82 | ok | nearest | 1: living:tv-set |
| room | st312-beige | 64x64 | 2×2 | 0.79×1.72×0.75 | 126.5 | 2.5 | 0.82 | ok | nearest | 1: kitchen:fridge-body |
| room | st312-redCanvas | 64x64 | 2×2 | 0×0.1×0.1 | 127 | 2.5 | 0.82 | ok | nearest | 1: kitchen:fridge-body |
| room | st312-walnut | 64x64 | 2×2 | 0.9×0.81×1.91 | 127 | 2.5 | 0.82 | ok | nearest | 1: spare:bed |
| room | st312-beige | 64x64 | 2×2 | 0.86×0.16×1.84 | 127.2 | 2.5 | 0.82 | ok | nearest | 1: spare:bed |
| room | st312-navy | 32x32 | 4×4 | 0.92×0.06×1.29 | 127.2 | 2.5 | 0.82 | ok | nearest | 1: spare:bed |
| room | st312-redCanvas | 64x64 | 2×2 | 0.41×0.03×0.36 | 126.2 | 2.5 | 0.82 | ok | nearest | 1: spare:bed |
| room | st312-oak | 64x64 | 2×2 | 0.38×0.22×0.4 | 127 | 2.5 | 0.82 | ok | nearest | 1: spare:side-table |
| room | apt-laminate | 128x128 | 3.6×4.8 | 3.6×0×4.8 | 128 | 2.5 | 0.83 | ok | nearest | 3: spare-room-corner, floor |
| room | apt-drywall | 128x128 | 3.6×4.8 | 3.6×0×4.8 | 128 | 2.5 | 0.83 | ok | nearest | 3: ceiling |
| room | st312-navy | 32x32 | 4×4 | 0.86×0.36×2 | 127.5 | 2.5 | 0.83 | ok | nearest | 1: living:couch |
| room | st312-beige | 64x64 | 2×2 | 0.6×2.17×2.11 | 127.5 | 2.5 | 0.83 | ok | nearest | 1: kitchen:counter |
| room | st312-rubber | 32x32 | 4×4 | 0.51×0.93×2.11 | 127.6 | 2.5 | 0.83 | ok | nearest | 1: kitchen:counter |
| room | st312-trim | 64x64 | 2×2 | 0.63×0.04×2.15 | 127.4 | 2.5 | 0.83 | ok | nearest | 1: kitchen:counter |
| room | st312-beige | 64x64 | 2×2 | 0.36×0.62×2.11 | 127.6 | 2.5 | 0.83 | ok | nearest | 1: kitchen:counter |
| room | st312-walnut | 64x64 | 2×2 | 0.26×0.26×0.04 | 128 | 2.5 | 0.83 | ok | nearest | 1: wall-props |
| room | st312-cable | 16x16 | 8×8 | 1.99×1.82×3.59 | 128 | 2.5 | 0.83 | ok | nearest | 1: wall-props |
| room | st312-door | 104x256 | 1.316×0.493 | 0.04×2.03×0.76 | 130.4 | 2.5 | 0.85 | ok | nearest | 1: hall:bathroom-door |
| room | apt-cardboard | 64x64 | 1×1 | 0.52×0.4×0.43 | 150.1 | 2.5 | 0.97 | ok | nearest | 1: spare-room-corner |
| room | st312-rug | 240x160 | 1×1 | 1.55×0×1.07 | 160 | 2.5 | 1.04 | ok | nearest | 1: wall-props |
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
| room | apt-drywall | 128x128 | 1.8×2.6 | 0.12×2.6×1.8 | 210.5 | 2.5 | 1.36 | ok | nearest | 1: apartment-rooms |
| room | apt-drywall | 128x128 | 2.35×2.6 | 2.35×2.6×0.12 | 212 | 2.5 | 1.37 | ok | nearest | 1: spare-room-corner |
| room | apt-drywall | 128x128 | 2.3×2.6 | 2.3×2.6×0.12 | 211.9 | 2.5 | 1.37 | ok | nearest | 1: apartment-rooms |
| room | apt-drywall | 128x128 | 2.2×2.6 | 2.2×2.6×0.12 | 211.6 | 2.5 | 1.37 | ok | nearest | 1: apartment-rooms |
| room | apt-drywall | 128x128 | 2.4×2.6 | 2.4×2.6×0.12 | 212.1 | 2.5 | 1.37 | ok | nearest | 1: apartment-rooms |
| room | apt-drywall | 128x128 | 3.2×2.6 | 3.2×2.6×0.12 | 213.2 | 2.5 | 1.38 | ok | nearest | 1: apartment-rooms |
| room | apt-drywall | 128x128 | 4.8×2.6 | 0.12×2.6×4.8 | 214.4 | 2.5 | 1.39 | ok | nearest | 2: spare-room-corner |
| room | apt-drywall | 128x128 | 3.6×2.6 | 3.6×2.6×0.12 | 213.6 | 2.5 | 1.39 | ok | nearest | 1: wall:front |
| room | apt-drywall | 128x128 | 6.6×2.6 | 0.12×2.6×6.6 | 215.1 | 2.5 | 1.39 | ok | nearest | 1: apartment-rooms |
| room | apt-laminate | 128x128 | 1.4×0.7 | 1.4×0.03×0.7 | 216.6 | 2.5 | 1.4 | ok | nearest | 1: (unnamed) |
| room | apt-drywall | 128x128 | 9.4×2.6 | 9.4×2.6×0.12 | 215.6 | 2.5 | 1.4 | ok | nearest | 1: apartment-rooms |
| room | st312-brass | 32x32 | 8×8 | 0.07×0.2×0.07 | 256 | 2.5 | 1.66 | ok | nearest | 1: wall-props |
| station | st312-screen | 32x24 | 2.941×3.846 | 0.34×0.26×0.01 | 92.4 | 2.5 | 0.6 | ok | nearest | 1: desk:crt-screen |
| station | st312-walnut | 64x64 | 2×2 | 1.26×1×0.08 | 120.9 | 2.5 | 0.78 | ok | nearest | 1: station:board |
| station | st312-canvas | 64x64 | 2×2 | 0.16×0.75×0.5 | 120.4 | 2.5 | 0.78 | ok | nearest | 1: station:door |
| station | st312-rubber | 32x32 | 4×4 | 0.58×0.03×0.55 | 122.8 | 2.5 | 0.8 | ok | nearest | 1: station:computer |
| station | st312-steel | 64x64 | 2×2 | 0.93×1.8×0.38 | 122.8 | 2.5 | 0.8 | ok | nearest | 1: station:shelf |
| station | st312-redCanvas | 64x64 | 2×2 | 0.78×0.73×0.3 | 123.2 | 2.5 | 0.8 | ok | nearest | 1: station:shelf |
| station | st312-trim | 64x64 | 2×2 | 0.03×2.1×0.96 | 123.1 | 2.5 | 0.8 | ok | nearest | 1: station:door |
| station | st312-beige | 64x64 | 2×2 | 0.01×0.11×0.07 | 123.9 | 2.5 | 0.8 | ok | nearest | 1: station:door |
| station | st312-walnut | 64x64 | 2×2 | 0.36×1.71×0.6 | 123.2 | 2.5 | 0.8 | ok | nearest | 1: station:door |
| station | st312-beige | 64x64 | 2×2 | 0.56×0.4×0.59 | 124.7 | 2.5 | 0.81 | ok | nearest | 1: station:computer |
| station | st312-navy | 32x32 | 4×4 | 0.58×0.6×0.61 | 125 | 2.5 | 0.81 | ok | nearest | 1: station:computer |
| station | st312-navy | 32x32 | 4×4 | 0.22×0.12×0.2 | 124.2 | 2.5 | 0.81 | ok | nearest | 1: station:shelf |
| station | st312-rubber | 32x32 | 4×4 | 0.44×0.16×0.16 | 124.9 | 2.5 | 0.81 | ok | nearest | 1: station:shelf |
| station | st312-rubber | 32x32 | 4×4 | 0.9×0.67×0.39 | 124.8 | 2.5 | 0.81 | ok | nearest | 1: station:bench |
| station | st312-steel | 64x64 | 2×2 | 0.14×0.14×0.21 | 124.3 | 2.5 | 0.81 | ok | nearest | 1: station:bench |
| station | st312-oak | 64x64 | 2×2 | 1.2×0.58×0.6 | 126.9 | 2.5 | 0.82 | ok | nearest | 1: station:computer |
| station | st312-walnut | 64x64 | 2×2 | 1.16×0.72×0.57 | 127.2 | 2.5 | 0.82 | ok | nearest | 1: station:computer |
| station | st312-steel | 64x64 | 2×2 | 0.12×0.59×0.27 | 125.8 | 2.5 | 0.82 | ok | nearest | 1: station:computer |
| station | st312-steel | 64x64 | 2×2 | 1.98×1.8×0.54 | 126.9 | 2.5 | 0.82 | ok | nearest | 1: station:shelf |
| station | apt-cardboard | 64x64 | 2×2 | 0.77×1.62×0.41 | 126.8 | 2.5 | 0.82 | ok | nearest | 1: station:shelf |
| station | apt-cardboard | 64x64 | 2×2 | 0.35×1.58×0.3 | 126.7 | 2.5 | 0.82 | ok | nearest | 2: station:shelf, station:bench |
| station | st312-trim | 64x64 | 2×2 | 1×0.03×0.55 | 127.1 | 2.5 | 0.82 | ok | nearest | 1: station:shelf |
| station | st312-oak | 64x64 | 2×2 | 1.5×0.05×0.6 | 127 | 2.5 | 0.82 | ok | nearest | 1: station:bench |
| station | st312-walnut | 64x64 | 2×2 | 1.46×1.66×0.59 | 126.1 | 2.5 | 0.82 | ok | nearest | 1: station:bench |
| station | st312-door | 104x256 | 1.22×0.493 | 0.05×2.03×0.82 | 125.8 | 2.5 | 0.82 | ok | nearest | 1: station:door |
| station | st312-rubber | 32x32 | 4×4 | 0.34×1.51×1.17 | 126.8 | 2.5 | 0.82 | ok | nearest | 1: station:door |
| station | st312-steel | 64x64 | 2×2 | 0.08×0.05×0.42 | 126 | 2.5 | 0.82 | ok | nearest | 1: station:door |
| station | apt-cork | 64x64 | 2×2 | 1.2×0.9×0.02 | 127.5 | 2.5 | 0.83 | ok | nearest | 1: station:board |
| station | st312-beige | 64x64 | 2×2 | 0.05×0.03×0.05 | 128 | 2.5 | 0.83 | ok | nearest | 2: station:board, station:bench |
| station | st312-canvas | 64x64 | 2×2 | 0.63×0.62×0.25 | 128.4 | 2.5 | 0.83 | ok | nearest | 1: station:shelf |
| station | st312-navy | 32x32 | 4×4 | 1.01×0.35×0.1 | 128 | 2.5 | 0.83 | ok | nearest | 2: station:shelf, station:door |
| station | st312-steel | 64x64 | 2×2 | 0.34×0.78×0.68 | 127.5 | 2.5 | 0.83 | ok | nearest | 1: station:bench |
| station | st312-navy | 32x32 | 4×4 | 0.45×0.01×0.75 | 127.4 | 2.5 | 0.83 | ok | nearest | 1: station:door |
| station | st312-sticky | 8x8 | 16.667×16.667 | 0.45×0.32×0 | 131.6 | 2.5 | 0.85 | ok | nearest | 1: station:computer |
| station | st312-pegboard | 192x96 | 0.833×1.667 | 1.2×0.6×0.01 | 159.4 | 2.5 | 1.03 | ok | nearest | 1: station:bench |
| station | board314 | 256x128 | 1×1 | 1.09×0.77×0 | 160 | 2.5 | 1.04 | ok | nearest | 1: station:board |
| station | st312-door | 104x256 | 1.667×1.111 | 0.01×0.9×0.6 | 221.2 | 2.5 | 1.43 | ok | nearest | 1: station:door |
| station | st312-brass | 32x32 | 8×8 | 0.04×0.33×0.12 | 246.7 | 2.5 | 1.6 | ok | nearest | 1: station:door |
| station | st312-door | 104x256 | 1.667×1.667 | 0.01×0.6×0.6 | 270.7 | 2.5 | 1.76 | ok | nearest | 1: station:door |
