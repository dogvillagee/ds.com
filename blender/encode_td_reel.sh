#!/bin/sh
# Encode TouchDesigner-page capture frames (see Claude.md, "TD reel") into looping mp4s.
# Usage: sh blender/encode_td_reel.sh <frames-dir containing terrain/ feedback/ ...>
FF="node_modules/ffmpeg-static/ffmpeg.exe"
cd "$(dirname "$0")/.." || exit 1
for d in "$1"/*/; do
  n=$(basename "$d")
  "$FF" -y -loglevel error -framerate 30 -i "$d%04d.jpg" -vf "crop=iw-18:ih:0:0,scale=960:-2,format=yuv420p" \
    -c:v libx264 -crf 26 -preset slow -movflags +faststart "public/videos/td-$n.mp4" && echo "encoded td-$n"
done
