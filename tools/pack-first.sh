#!/bin/bash
# Puts all pictures of src/assets/mat, much smaller, on two sheets that are loaded first: src/assets/first-c.webp and first-n.webp.
# The materials lie below each other in the order of LAYERS in src/scene/textures.ts. Needs ffmpeg and cwebp.
#
#   tools/pack-first.sh
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
mat="$root/src/assets/mat"
tmp="$(mktemp -d)"
trap 'rm -r "$tmp"' EXIT

names=(asphalt_04 asphalt_02 concrete_pavement brushed_concrete_03 brick_wall_001 brick_wall_10 red_brick_03
  concrete_brick_wall_001 clay_plaster leafy_grass grass_path_2 grey_roof_tiles clay_roof_tiles_02 bark_platanus exterior_wall_cladding_02)

sheet() { # <c or n> <height of one> <pixel format> <quality>
  local kind="$1" high="$2" format="$3" quality="$4" chain="" all="" k=0
  local inputs=()
  for n in "${names[@]}"; do
    inputs+=(-i "$mat/$n-$kind.webp")
    chain="${chain}[${k}:v]scale=256:${high}:flags=area,format=${format}[a${k}];"
    all="${all}[a${k}]"
    k=$((k + 1))
  done
  ffmpeg -v error -y "${inputs[@]}" -filter_complex "${chain}${all}vstack=inputs=${k}" -frames:v 1 -update 1 "$tmp/$kind.png"
  cwebp -quiet -q "$quality" -m 6 "$tmp/$kind.png" -o "$root/src/assets/first-$kind.webp"
}
sheet c 256 gbrp 72
sheet n 768 gray 55
ls -l "$root"/src/assets/first-*.webp
