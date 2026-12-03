#!/bin/bash
set -euo pipefail

if [[ "$(uname -s)" != Darwin ]]; then
  echo "Build Kordi.app on macOS." >&2
  exit 1
fi

if [[ $# -gt 1 ]]; then
  echo "Usage: bash scripts/build-macos-app.sh [web-app-url]" >&2
  exit 1
fi

url="$(node -e '
  try {
    const url = new URL(process.argv[1]);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.username || url.password || !(url.protocol === "https:" || (loopback && url.protocol === "http:"))) {
      throw new Error();
    }
    console.log(url.href);
  } catch {
    console.error("Use an HTTPS URL or an HTTP loopback URL, without credentials.");
    process.exit(1);
  }
' -- "${1:-https://kordi.online}")"

client_dir="$(cd "$(dirname "$0")/.." && pwd)"
build_dir="$client_dir/build"
app="$build_dir/Kordi.app"
if [[ "$url" != https://kordi.online/ ]]; then
  app="$build_dir/Kordi Dev.app"
fi

mkdir -p "$build_dir"
staging="$(mktemp -d "$build_dir/.kordi-app.XXXXXX")"
trap 'rm -rf "$staging"' EXIT
contents="$staging/${app##*/}/Contents"
mkdir -p "$contents/MacOS" "$contents/Resources"

/usr/bin/sips -z 1024 1024 "$client_dir/src/app/icon.png" \
  --out "$staging/icon.png" >/dev/null
node - "$staging/icon.png" "$contents/Resources/Kordi.icns" <<'NODE'
const { readFileSync, writeFileSync } = require("node:fs");

const png = readFileSync(process.argv[2]);
const header = Buffer.alloc(16);
header.write("icns");
header.writeUInt32BE(header.length + png.length, 4);
// ic10 stores a 1024 × 1024 PNG representation.
header.write("ic10", 8);
header.writeUInt32BE(8 + png.length, 12);
writeFileSync(process.argv[3], Buffer.concat([header, png]));
NODE
printf '%s\n' "$url" > "$contents/Resources/start-url"

cat > "$contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDisplayName</key><string>Kordi</string>
  <key>CFBundleExecutable</key><string>kordi</string>
  <key>CFBundleIconFile</key><string>Kordi.icns</string>
  <key>CFBundleIdentifier</key><string>online.kordi.desktop</string>
  <key>CFBundleName</key><string>Kordi</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>0.1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSUIElement</key><true/>
</dict>
</plist>
PLIST

if [[ "$app" == "$build_dir/Kordi Dev.app" ]]; then
  /usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier online.kordi.desktop.dev" "$contents/Info.plist"
fi

/usr/bin/xcrun clang -fobjc-arc -Wall -Wextra -Werror -framework AppKit \
  "$client_dir/scripts/macos-launcher.m" -o "$contents/MacOS/kordi"
/usr/bin/codesign --force --sign - "$staging/${app##*/}"
/usr/bin/plutil -lint "$contents/Info.plist"
mkdir -p "$app"
/usr/bin/ditto "$staging/${app##*/}" "$app"
printf 'Built %s\n' "$app"
