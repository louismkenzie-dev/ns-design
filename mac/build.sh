#!/bin/sh
# Builds "NS Design.app" on this Mac from the files in this folder, using the Xcode that is already installed.
# Nothing is downloaded. Run it again after moving the folder or updating NS Design.
#   mac/build.sh              build the app inside this folder
#   mac/build.sh --install    also put a copy in your Applications folder
set -e
HERE="$(cd "$(dirname "$0")/.." && pwd -P)"
cd "$HERE"

if [ "$(uname)" != "Darwin" ]; then echo "This builds the Mac app, so it only runs on a Mac."; exit 1; fi
if ! /usr/bin/xcrun --find swiftc >/dev/null 2>&1; then
  echo "Xcode's tools were not found. Install Xcode from the App Store (or run: xcode-select --install), then try again."
  exit 1
fi
NODE="${NSD_NODE:-$(command -v node || true)}"
if [ -z "$NODE" ]; then
  for candidate in /opt/homebrew/bin/node /usr/local/bin/node "$HOME/.volta/bin/node" "$HOME/.local/bin/node"; do
    if [ -x "$candidate" ]; then NODE="$candidate"; break; fi
  done
fi
if [ -z "$NODE" ]; then echo "Node.js was not found. Install it from nodejs.org, then try again."; exit 1; fi

VERSION="$("$NODE" -p "require('./package.json').version")"
APP="$HERE/NS Design.app"
WORK="$HERE/.cache/mac"
rm -rf "$WORK/NS Design.app" "$WORK/AppIcon.iconset"
mkdir -p "$WORK/NS Design.app/Contents/MacOS" "$WORK/NS Design.app/Contents/Resources" "$WORK/AppIcon.iconset"

echo "Building the app window"
/usr/bin/xcrun swiftc -swift-version 5 -O -o "$WORK/NS Design.app/Contents/MacOS/NSDesign" mac/NSDesign.swift

echo "Making the icon"
for size in 16 32 128 256 512; do
  double=$((size * 2))
  /usr/bin/sips -z "$size" "$size" mac/icon.png --out "$WORK/AppIcon.iconset/icon_${size}x${size}.png" >/dev/null
  /usr/bin/sips -z "$double" "$double" mac/icon.png --out "$WORK/AppIcon.iconset/icon_${size}x${size}@2x.png" >/dev/null
done
/usr/bin/iconutil -c icns "$WORK/AppIcon.iconset" -o "$WORK/NS Design.app/Contents/Resources/AppIcon.icns"

sed "s/__VERSION__/$VERSION/g" mac/Info.plist > "$WORK/NS Design.app/Contents/Info.plist"
printf '%s\n' "$HERE" > "$WORK/NS Design.app/Contents/Resources/home.txt"
printf '%s\n' "$NODE" > "$WORK/NS Design.app/Contents/Resources/node.txt"

# Sign it for this Mac only, so macOS treats it as one steady app between launches.
/usr/bin/codesign --force --sign - "$WORK/NS Design.app" >/dev/null 2>&1 || true

# The finished app replaces the old one. The old one is moved aside, not deleted.
if [ -d "$APP" ]; then
  mkdir -p "$WORK/old"
  mv "$APP" "$WORK/old/NS Design $(date +%Y%m%d-%H%M%S).app"
fi
mv "$WORK/NS Design.app" "$APP"
echo "Built: $APP"

if [ "$1" = "--install" ]; then
  DEST="$HOME/Applications"
  mkdir -p "$DEST"
  if [ -d "$DEST/NS Design.app" ]; then
    mkdir -p "$WORK/old"
    mv "$DEST/NS Design.app" "$WORK/old/NS Design (Applications) $(date +%Y%m%d-%H%M%S).app"
  fi
  /bin/cp -R "$APP" "$DEST/NS Design.app"
  echo "Installed: $DEST/NS Design.app"
fi
