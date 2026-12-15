#!/usr/bin/env bash
# Captures a real Chrome window (tab strip included) against the built site, so the
# favicon can be seen where a person actually sees it. Headless Chrome has no window
# chrome, so this runs a headful Chrome on a virtual display and grabs the screen.
#
#   tools/shots-tab.sh [output.png] [url]
set -euo pipefail

out="${1:-shots/17-browser-tab.png}"
url="${2:-http://127.0.0.1:5199/}"
dist="$(cd "$(dirname "$0")/.." && pwd)/dist"
profile="$(mktemp -d)"
mkdir -p "$(dirname "$out")"

python3 -m http.server 5199 --bind 127.0.0.1 --directory "$dist" >/tmp/tab-server.log 2>&1 &
server=$!
Xvfb :99 -screen 0 1200x820x24 >/tmp/xvfb.log 2>&1 &
xvfb=$!
cleanup() { kill "$chrome" 2>/dev/null || true; kill "$server" 2>/dev/null || true; kill "$xvfb" 2>/dev/null || true; rm -rf "$profile"; }
trap cleanup EXIT
sleep 1.5

DISPLAY=:99 google-chrome \
  --no-sandbox --no-first-run --no-default-browser-check \
  --disable-session-crashed-bubble --disable-infobars --test-type \
  --window-position=0,0 --window-size=1200,820 \
  --user-data-dir="$profile" "$url" >/tmp/chrome.log 2>&1 &
chrome=$!

sleep 7
DISPLAY=:99 scrot -o "$out"
echo "wrote $out"
