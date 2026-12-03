#!/bin/sh
# #259 before/after side-by-sides from tools/capture-t259.mjs frames (ImageMagick), plus one contact sheet.
set -e
O=${1:-.ballast/media/t259}
for f in "$O"/t259-*-before.png; do
  k=$(basename "$f" -before.png | sed 's/^t259-//')
  convert "$O/t259-$k-before.png" "$O/t259-$k-after.png" -resize 50% +append "$O/cmp-$k.png"
done
convert "$O"/cmp-drip-*.png "$O"/cmp-route-*.png -resize 50% -append "$O/t259-sheet.png"
echo sheets done
