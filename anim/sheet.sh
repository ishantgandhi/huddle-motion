# Tiles the ten frames into frames/sheet.png (2 columns, time order)
cd "$(dirname "$0")/../frames" || exit 1
i=0; for t in 0.3 1.2 2.5 4.0 6.0 7.2 7.8 9.5 10.3 10.8 11.2 11.7; do cp t$t.png seq$i.png; i=$((i+1)); done
ffmpeg -v error -y -i seq%d.png -vf "scale=640:-1,tile=2x6:padding=6:color=0x444444" -frames:v 1 sheet.png; rm seq*.png
