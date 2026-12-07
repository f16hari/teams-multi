#!/usr/bin/env bash
# Teams Multi installer for Linux: installs deps, fixes the Electron sandbox,
# and adds a launcher + icon to your desktop's app grid.
set -euo pipefail
DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
cd "$DIR"

command -v npm >/dev/null || { echo "npm not found. Install Node.js 20+ first (https://nodejs.org)." >&2; exit 1; }

echo "==> Installing Electron"
npm install --no-fund --no-audit

SANDBOX="$DIR/node_modules/electron/dist/chrome-sandbox"
if [ "$(stat -c '%U %a' "$SANDBOX")" != "root 4755" ]; then
  echo "==> Configuring Electron sandbox helper (needs sudo)"
  sudo chown root:root "$SANDBOX"
  sudo chmod 4755 "$SANDBOX"
fi

echo "==> Installing icons and app launcher"
for sz in 16 22 24 32 48 64 128 256 512; do
  d="$HOME/.local/share/icons/hicolor/${sz}x${sz}/apps"
  mkdir -p "$d"; cp "assets/icon-$sz.png" "$d/teams-multi.png"
done
mkdir -p "$HOME/.local/share/applications"
cat > "$HOME/.local/share/applications/teams-multi.desktop" <<DESKTOP
[Desktop Entry]
Name=Teams Multi
Comment=Microsoft Teams (web) with multiple accounts side by side
Exec="$DIR/teams-multi.sh" %U
Icon=teams-multi
Terminal=false
Type=Application
Categories=Network;InstantMessaging;Office;
StartupWMClass=teams-multi
DESKTOP
gtk-update-icon-cache -f -t "$HOME/.local/share/icons/hicolor" >/dev/null 2>&1 || true
update-desktop-database "$HOME/.local/share/applications" >/dev/null 2>&1 || true

echo
echo "Done. Launch \"Teams Multi\" from your app grid, or run: $DIR/teams-multi.sh"
