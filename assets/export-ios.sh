#!/bin/sh
# Vie avatar-SVG:t iOS-pakettiin asset catalogiksi (vektori säilytetään). Aja repon juuresta.
set -e
CAT=ios/KorttipeliKit/Sources/KorttipeliUI/Resources/Avatars.xcassets
rm -rf "$CAT"; mkdir -p "$CAT"
echo '{ "info" : { "author" : "xcode", "version" : 1 } }' > "$CAT/Contents.json"
for f in assets/avatars/*.svg; do
  id=$(basename "$f" .svg)
  d="$CAT/avatar-$id.imageset"; mkdir -p "$d"
  cp "$f" "$d/$id.svg"
  cat > "$d/Contents.json" <<JSON
{
  "images" : [ { "filename" : "$id.svg", "idiom" : "universal" } ],
  "info" : { "author" : "xcode", "version" : 1 },
  "properties" : { "preserves-vector-representation" : true }
}
JSON
done
echo "Vietiin $(ls assets/avatars/*.svg | wc -l | tr -d ' ') avataria -> $CAT"
