#!/bin/bash
# Makes the pictures in src/assets/mat from scanned materials by Poly Haven (https://polyhaven.com, CC0).
#
#   tools/pack-materials.sh <folder with one subfolder per material, each holding Diffuse.jpg, nor_gl.jpg and arm.jpg>
#
# Needs ffmpeg and cwebp. For every material it writes two files:
#   <name>-c.webp  the colour, darkened where little light gets in
#   <name>-n.webp  three grey pictures on top of each other: the slope to the right, the slope upward, the roughness.
#                  Grey, because colour is stored at half the sharpness and would blur the bumps.
set -euo pipefail
from="$1"
to="$(cd "$(dirname "$0")/.." && pwd)/src/assets/mat"
tmp="$(mktemp -d)"
trap 'rm -r "$tmp"' EXIT
mkdir -p "$to"

names=(asphalt_04 asphalt_02 concrete_pavement brushed_concrete_03 brick_wall_001 brick_wall_10 red_brick_03
  concrete_brick_wall_001 clay_plaster leafy_grass grass_path_2 grey_roof_tiles clay_roof_tiles_02 bark_platanus exterior_wall_cladding_02)

pack() {
  local n="$1" d="$from/$1"
  ffmpeg -v error -y -i "$d/Diffuse.jpg" -i "$d/arm.jpg" -filter_complex \
    "[1:v]format=gbrp,extractplanes=r,lutyuv=y='95+val*160/255',format=gray,format=gbrp[ao];[0:v]format=gbrp[c];[c][ao]blend=all_mode=multiply" \
    -frames:v 1 -update 1 "$tmp/$n-c.png"
  ffmpeg -v error -y -i "$d/nor_gl.jpg" -i "$d/arm.jpg" -filter_complex \
    "[0:v]format=gbrp,extractplanes=r+g[x][y];[1:v]format=gbrp,extractplanes=g[r];[x][y][r]vstack=inputs=3,format=gray" \
    -frames:v 1 -update 1 "$tmp/$n-n.png"
  cwebp -quiet -q 80 -m 6 -sharp_yuv "$tmp/$n-c.png" -o "$to/$n-c.webp"
  cwebp -quiet -q 72 -m 6 "$tmp/$n-n.png" -o "$to/$n-n.webp"
}
for n in "${names[@]}"; do
  pack "$n" &
  while [ "$(jobs -rp | wc -l)" -ge 4 ]; do sleep 0.1; done
done
wait
du -sh "$to"
