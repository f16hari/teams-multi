#!/usr/bin/env bash
# Launcher for Teams Multi
DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
ELECTRON="$DIR/node_modules/electron/dist/electron"
SANDBOX="$DIR/node_modules/electron/dist/chrome-sandbox"
FLAGS=(--ozone-platform-hint=auto --enable-features=WebRTCPipeWireCapturer,WaylandWindowDecorations)
if [ "$(stat -c '%U %a' "$SANDBOX" 2>/dev/null)" != "root 4755" ]; then
  echo "chrome-sandbox is not set up. Run once:" >&2
  echo "  sudo chown root:root '$SANDBOX' && sudo chmod 4755 '$SANDBOX'" >&2
  command -v notify-send >/dev/null && notify-send "Teams Multi" "Sandbox helper not configured - see terminal / README"
  exit 1
fi
exec "$ELECTRON" "$DIR" "${FLAGS[@]}" "$@"
