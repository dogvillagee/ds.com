#!/bin/sh
# Encode turntable PNG frames (transparent) over a biome colour into looping mp4s.
FF="node_modules/ffmpeg-static/ffmpeg.exe"
cd "$(dirname "$0")/.." || exit 1
for d in blender/_frames/*/; do
  n=$(basename "$d")
  case $n in bee|hive|skep|apiary) bg=0xFFE7A3 ;; cathedral|gothic_portal|gargoyle|gothic_island) bg=0xDCD8E6 ;; *) bg=0xDDE8C9 ;; esac
  "$FF" -y -loglevel error -framerate 24 -i "$d%04d.png" \
    -filter_complex "[0]split[a][b];[a]format=rgb24,drawbox=c=$bg:t=fill[bg];[bg][b]overlay,format=yuv420p" -c:v libx264 -crf 24 -preset slow -movflags +faststart \
    "public/videos/$n.mp4" && echo "encoded $n"
done
