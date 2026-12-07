<div align="center">

<img src="assets/icon-256.png" width="112" alt="Teams Multi icon">

# Teams Multi

**Run several Microsoft Teams accounts side by side on Linux, without signing out.**

Switch work, client and personal accounts in one click, like the native Mac/Windows app.

[![License: MIT](https://img.shields.io/badge/license-MIT-6366F1.svg)](LICENSE)
![Platform](https://img.shields.io/badge/platform-Linux-10B981.svg)
![Electron](https://img.shields.io/badge/built%20with-Electron-47848F.svg)
![Wayland](https://img.shields.io/badge/Wayland-ready-F59E0B.svg)

<img src="assets/preview.png" alt="Teams Multi preview (illustration)" width="860">

</div>

---

## Why?

The Teams web app / PWA keeps you signed in to **one account at a time**. If you work across several
organisations (your employer, a client tenant, a personal account), you have to keep signing out and back in.
Linux has no official native client to fix this.

**Teams Multi** wraps Teams web in a small desktop app. Each account runs in its **own isolated browser
profile**, so all of them stay signed in, get notifications, and are one click (or one shortcut) away.

## Features

| | |
|---|---|
| 🔐 **True isolation** | Each account has its own cookies, tokens and cache. Tenants never mix. |
| ⚡ **Instant switching** | All accounts stay loaded. Switching is immediate, with no reload. |
| 🔴 **Unread badges** | Per-account counts on the sidebar, plus totals on the dock badge and tray. |
| 🔔 **Labelled notifications** | Notifications start with `[Account name]`. Click one to jump to that account. |
| 📞 **Calls & meetings** | Camera, microphone and screen sharing. Uses the system screen picker on Wayland. |
| 🎨 **Personalise** | Name and colour each account. Drag to reorder. |
| 🌗 **Light & dark** | Follows your system theme. |
| 🧺 **Runs in the tray** | Closing the window keeps you connected. Quit from the tray or with `Ctrl+Q`. |
| 🔗 **Smart links** | Sign-in popups stay in the right account. Other links open in your default browser. |
| ⌨️ **Keyboard first** | Shortcuts for every account, see below. |

## Install

**Requirements:** Linux (tested on Ubuntu 24.04+ with GNOME on Wayland and X11), [Node.js](https://nodejs.org) 20 or newer, and `git`.

```bash
git clone https://github.com/f16hari/teams-multi.git
cd teams-multi
./install.sh
```

The installer:
1. Downloads Electron (`npm install`).
2. Sets up Electron's sandbox helper. This step **asks for sudo** once, because recent Ubuntu releases restrict unprivileged user namespaces.
3. Adds **Teams Multi** with its icon to your app grid.

Then open **Teams Multi** from your app grid (press <kbd>Super</kbd> and type "Teams Multi"), or run:

```bash
./teams-multi.sh
```

### Update

```bash
git pull && ./install.sh
```

### Uninstall

```bash
rm -f ~/.local/share/applications/teams-multi.desktop
rm -f ~/.local/share/icons/hicolor/*/apps/teams-multi.png
rm -rf ~/.config/"Teams Multi"   # removes all accounts and their sign-in data
```
Then delete the cloned folder.

## Usage

1. Teams Multi starts with **three accounts**. Click each avatar and sign in with a different Microsoft account.
2. Right-click an avatar and choose **Edit name & colour…** to label it (e.g. *Work*, *Client A*, *Personal*).
3. Click **+** to add more accounts.

| Action | How |
|---|---|
| Switch account | Click an avatar, or <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>1</kbd>…<kbd>9</kbd> |
| Next / previous account | <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>PgDn</kbd> / <kbd>PgUp</kbd> |
| Add account | **+** button or <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>N</kbd> |
| Rename, recolour, reload, remove | Right-click an avatar |
| Reorder | Drag avatars up or down |
| Reload current account | <kbd>Ctrl</kbd>+<kbd>R</kbd> |
| Zoom in / out / reset | <kbd>Ctrl</kbd>+<kbd>=</kbd> / <kbd>Ctrl</kbd>+<kbd>-</kbd> / <kbd>Ctrl</kbd>+<kbd>0</kbd> |
| Full screen | <kbd>F11</kbd> |
| Quit | <kbd>Ctrl</kbd>+<kbd>Q</kbd> or tray menu |

> Account shortcuts use <kbd>Ctrl</kbd>+<kbd>Alt</kbd> because Teams already uses <kbd>Ctrl</kbd>+<kbd>1</kbd>… for its own navigation.

## How it works

```
┌──────────┬──────────────────────────────────────┐
│          │  Teams web · account 3   (hidden)    │  persist:acc3
│ sidebar  │  Teams web · account 2   (hidden)    │  persist:acc2
│          │  Teams web · account 1   ◄ visible   │  persist:acc1
└──────────┴──────────────────────────────────────┘
```

- Built on **Electron** (Chromium + Node.js), the same base older Teams desktop clients used.
- Each account loads `teams.microsoft.com` in its own **persistent session partition**. That's a separate
  browser profile on disk, so Microsoft sees each account as a different browser.
- All account views stay alive and are stacked in one window. The sidebar just chooses which one is visible.
  Background throttling is off, so hidden accounts keep receiving messages.
- Unread counts come from each page's title (`(3) Chat | Microsoft Teams`).
- A small preload script adds the account name to notifications and routes clicks back to the right account.
- The browser ID (user agent) is shown as standard Chrome, so Teams doesn't report an unsupported browser.

```
src/
├── main.js             # window, account views, sessions, permissions, tray, menus
├── sidebar.html        # account rail, tooltips, add/edit dialog
├── preload-sidebar.js  # safe IPC bridge for the sidebar
└── preload-teams.js    # notification labelling + passkey fallback (runs in Teams pages)
```

## Privacy & security

- **Nothing leaves your machine except your traffic to Microsoft.** No analytics, telemetry or third-party servers.
- Sign-in data is stored locally in `~/.config/Teams Multi/Partitions/<account>`, exactly like a browser profile.
  Removing an account in the app deletes its data.
- Teams pages run with Chromium's **sandbox** and **context isolation** on. Pages can only reach the app through
  two small, read-only functions (account name and "focus me").
- Permissions (camera, mic, screen, notifications, clipboard) are granted only for what Teams needs.

## Troubleshooting

<details>
<summary><b>Sign-in hangs on "Face, fingerprint, PIN or security key"</b></summary>

Electron on Linux has no passkey/WebAuthn prompt. Teams Multi hides passkey support, so Microsoft should offer
another method automatically. If not, click **Other ways to sign in** and choose Microsoft Authenticator,
password or a code.
</details>

<details>
<summary><b>"The SUID sandbox helper binary was found, but is not configured correctly"</b></summary>

Run `./install.sh` again, or:

```bash
sudo chown root:root node_modules/electron/dist/chrome-sandbox
sudo chmod 4755 node_modules/electron/dist/chrome-sandbox
```
You need to do this again whenever `node_modules` is reinstalled.
</details>

<details>
<summary><b>Screen sharing shows nothing on Wayland</b></summary>

Make sure `xdg-desktop-portal` and the backend for your desktop (e.g. `xdg-desktop-portal-gnome`) are installed,
and that PipeWire is running. The system picker should appear when you click **Share** in Teams.
</details>

<details>
<summary><b>No tray icon on GNOME</b></summary>

Stock GNOME hides tray icons. Ubuntu ships the *AppIndicator* extension. On other distros, install
[AppIndicator and KStatusNotifierItem Support](https://extensions.gnome.org/extension/615/appindicator-support/).
</details>

<details>
<summary><b>"Your organisation requires a compliant device"</b></summary>

Some tenants use Conditional Access to block unmanaged devices. That blocks Teams web in every browser,
and no wrapper can get around it.
</details>

<details>
<summary><b>The dock still shows a generic or old icon</b></summary>

Unpin and pin the app again, or log out and back in. GNOME caches icons.
</details>

## FAQ

**Is this an official Microsoft app?** No. It's an independent open-source wrapper around the public Teams web app.

**How much memory does it use?** Each account is a full Teams web instance, so expect roughly 400–600 MB per account.

**Does it work with personal (Teams free) accounts and guest access?** Yes. Any account that works at
teams.microsoft.com works here. Each account is fully separate, so you can mix work, guest and personal accounts.

**macOS / Windows?** The code is cross-platform Electron, but the installer and testing target Linux, where
the native app with account switching doesn't exist.

## Contributing

Issues and pull requests are welcome. To hack on it:

```bash
npm install
npm start          # or ./teams-multi.sh
```

The icon and preview image are generated from code: `python3 assets/make_icon.py assets` and
`python3 assets/make_preview.py` (requires Pillow).

## License

[MIT](LICENSE)

---

<sub>Microsoft, Microsoft Teams and related marks are trademarks of the Microsoft group of companies.
This project is not affiliated with, endorsed by, or sponsored by Microsoft.</sub>
