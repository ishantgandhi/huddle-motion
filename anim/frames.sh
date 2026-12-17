# Renders the ten review frames into frames/
for t in 0.3 1.2 2.5 4.0 6.0 7.2 7.8 9.5 10.3 10.8 11.2 11.7; do
  clayzo render-frame huddle.json frames/t$t.png --tick $(awk "BEGIN{printf \"%d\", $t*240}") --full-resolution
done
