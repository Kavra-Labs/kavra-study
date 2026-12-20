#!/bin/sh
# Turns the three flight clips into the frame images that iPhone and iPad draw while you scroll
# (other browsers scrub the clips themselves).
# Needs ffmpeg and cwebp (brew install ffmpeg webp). Run from the repo root:
#   sh site/media/make-frames.sh
# wide: the whole 16:9 frame, for screens wider than 3:4.
# tall: the middle 540x720 strip, for phones held upright; it is all they show of the clip.
set -e
here=$(dirname "$0")
out="$here/../public/flight"
tmp=$(mktemp -d)
for i in 0 1 2; do
  for set in wide tall; do
    if [ "$set" = wide ]; then vf="fps=24,scale=1280:720"; else vf="fps=24,crop=540:720"; fi
    rm -rf "$out/$set/leg$i" "$tmp/png"
    mkdir -p "$out/$set/leg$i" "$tmp/png"
    ffmpeg -v error -i "$out/leg$i.mp4" -vf "$vf" "$tmp/png/%03d.png"
    for f in "$tmp/png"/*.png; do
      cwebp -quiet -q 60 -m 6 "$f" -o "$out/$set/leg$i/$(basename "$f" .png).webp"
    done
  done
done
rm -rf "$tmp"
echo "Frames written to $out/wide and $out/tall"
