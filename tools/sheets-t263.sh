#!/bin/sh
# #263 assemble the round 11 sheets from tools/capture-t263.mjs frames: faces, face-hiss, motion strips and GIFs,
# and the side-by-sides against Toronto Tunnel 4 (front) and Toronto Tunnel 3 (face). Needs ImageMagick + ffmpeg
# and the ballast/targets refs in /tmp/ballast-targets (or T=<dir>).
set -e
O=${1:-.ballast/media/t263}; R=${2:-r11}; T=${T:-/tmp/ballast-targets}
N="$O/cabbagetown-tunnel-monster-$R"; F="$O/frames"
cp "$F/face-hiss.png" "$N-face-hiss.png"
convert "$F/face-calm.png" "$F/face-wary.png" "$F/face-snarl.png" "$F/face-hiss.png" -resize 50% +append "$N-faces.png"
for c in skulk charge warn; do
  convert "$F/$c-0"[0-9].png -resize 25% +append "$N-$c-strip.png"
  ffmpeg -y -loglevel error -framerate 8 -i "$F/$c-%02d.png" -vf "scale=640:-1:flags=neighbor,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=none" -loop 0 "$N-$c.gif"
done
convert "$N-front.png" -resize x720 /tmp/sbs-a.png; convert "$T/971eb152f5-TorontoTunnel4.jpeg" -resize x720 /tmp/sbs-b.png
convert /tmp/sbs-a.png /tmp/sbs-b.png +append "$N-sbs.png"
convert "$N-face-hiss.png" -resize x720 /tmp/sbs-a.png; convert "$T/ac0e64099a-TorontoTunnel3.png" -resize x720 /tmp/sbs-b.png
convert /tmp/sbs-a.png /tmp/sbs-b.png +append "$N-sbs-face.png"
rm -f /tmp/sbs-a.png /tmp/sbs-b.png
echo sheets done
