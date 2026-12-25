# mymacOS — Liquid Glass Desktop Shell for Windows 11

[![Build mymacOS Windows Installer](https://github.com/SilentHunter629/mymacOS/actions/workflows/build-windows.yml/badge.svg)](https://github.com/SilentHunter629/mymacOS/actions/workflows/build-windows.yml)
![Platform](https://img.shields.io/badge/Platform-Windows%2011-0a84ff?style=flat)
![Framework](https://img.shields.io/badge/Built%20With-Tauri%20v2%20%7C%20Rust%20%7C%20React%2019-1e293b?style=flat)

**mymacOS** is a native, lightweight **Liquid Glass** macOS-inspired desktop shell and unified messaging environment built specifically for **Windows 11** using **Tauri v2**, **Rust Win32 APIs**, **React 19**, and **Edge WebView2**.

Instead of stitching together half a dozen fragile customization apps, themes, and system-file patchers, **mymacOS** ships as one cohesive, safe, reversible Windows installer that layers a complete Liquid Glass Menu Bar, Smart Auto-Hiding Dock, Curved Applications Fan, Control Center with Live Now Playing, Interactive Wi-Fi Popover, Notification Center & Calendar, Desktop Widgets, Application Search, and a Unified Messages Hub right over Windows 11.

---

## Visual Demos

> All screenshots and walkthroughs below are rendered with sanitized demo data (no personal hostnames, networks, contacts, or files).

<p align="center">
  <img src="docs/demos/mymacos-demo.gif" alt="mymacOS Visual Walkthrough" width="100%" />
</p>

| Dark Liquid Glass Desktop | Control Center & Live Now Playing |
| :---: | :---: |
| ![Dark Liquid Glass Desktop](docs/demos/01-desktop-dark.png) | ![Control Center Live Now Playing](docs/demos/02-control-center-media.png) |
| **Curved Applications Fan Stack** | **Interactive Menu Bar Wi-Fi Popover** |
| ![Curved Applications Fan](docs/demos/03-curved-app-fan.png) | ![Interactive Wi-Fi Popover](docs/demos/04-wifi-menu.png) |
| **Application Search (`Alt + Space`)** | **Light Liquid Glass, Calendar & Privacy Notifications** |
| ![Application Search](docs/demos/05-application-search.png) | ![Light Liquid Glass & Notification Center](docs/demos/06-light-glass-calendar.png) |

<details>
<summary><strong>Startup Welcome Splash Screen</strong></summary>
<br />
<p align="center">
  <img src="docs/demos/07-welcome-splash.png" alt="Welcome to mymacOS Splash Screen" width="90%" />
</p>
</details>

---

## What Makes mymacOS Different (Features Others Don't Have)

Most Windows-to-macOS tools (like MyDockFinder, Seelen UI, Nexus Dock, or Rainmeter + Windhawk stacks) only reskin the taskbar or require fragile multi-tool setups, DLL injection, or manual theme patching. **mymacOS** was engineered from the ground up to solve the real day-to-day pain points of running a custom desktop shell on Windows 11:

| Capability | mymacOS | Typical Windows Docks / Themes |
| --- | :---: | :---: |
| **Automatic Windows UAC Auto-Yield** (detects `consent.exe` / Credential Dialogs, yields overlays & restores taskbar automatically so admin prompts never get hidden or feel frozen) | Yes | No |
| **Built-In Unified Messages Hub** (Google Messages RCS/SMS, in-window iMessage/Phone Link live sync, WhatsApp & Discord) + **Movable Mini Widget** | Yes | No |
| **Privacy-Safe Top-Middle Notification Banners** (`Sender · Platform · 1 Image / 3 Text Messages` — never leaks private message text on screen) | Yes | No |
| **Smart Auto-Minimizing Dock Pill** (auto-collapses to a sleek non-intrusive pill when apps are open; peeks smoothly on hover) | Yes | Rare / Partial |
| **macOS Curved Applications Fan Stack** (parabolic arc with real extracted Windows icons & continuous category/app navigation) | Yes | No |
| **Control Center Live Now Playing (Windows 11 SMTC)** (source badge, live album art, equalizer, Back / Play-Pause / Skip & synced volume) | Yes | Rare |
| **Native Menu Bar Wi-Fi Popover** (scan networks, connect with password, disconnect & auto-connect right from the Menu Bar) | Yes | No |
| **Smart Color-Coded Battery + Low Battery Mode (`LBM`)** (green/yellow/red thresholds, charging bolt, and Windows Energy Saver toggle) | Yes | No |
| **Zero System File Patching / Zero DLL Injection** (instant safe Exit or Force Stop back to native Windows 11 at any time) | Yes | Often requires patching |
| **Dynamic Host Hardware Auto-Detection** (automatically adapts CPU, GPU, thermals & device name on startup for any Windows 11 PC) | Yes | Manual config |

---

## Current UI & Core Features

### 1. Liquid Glass Top Menu Bar (`Win32 AppBar`)
- **True Screen Space Reservation (`SHAppBarMessage`):** Reserves the top bar cleanly so maximized Windows apps stop right beneath it without overlapping.
- **Original Sculpted Brand Mark & Shell Menu:** Features the custom Liquid Glass twin-leaf prism emblem with the subtle `mymacOS` stamp and an unclipped dropdown menu for **mymacOS System Settings**, **Low Battery Mode**, **About This PC**, **Sleep / Lock / Restart**, **Exit mymacOS**, and **Force Stop mymacOS**.
- **Active App Control:** Displays the current foreground Windows app; right-clicking lets you cleanly **Exit** or **Force Stop** the active application (with built-in protection preventing accidental termination of core Windows shell processes).
- **Dynamic Hardware Telemetry Pill:** Auto-detects your PC's CPU, GPU (including NVIDIA GPU utilization & temperature), RAM, and device model on startup.
- **Interactive Menu Bar Wi-Fi Popover:** Scan nearby Wi-Fi networks, inspect signal strength, connect with password entry, toggle auto-connect, or disconnect directly from the top bar.
- **Smart Color-Coded Battery Indicator & Low Battery Mode (`LBM`):**
  - **25% or higher:** Green fill
  - **11% – 24%:** Yellow fill
  - **10% or lower:** Red fill
  - **Plugged In:** Crisp charging lightning bolt indicator
  - **Low Battery Mode (`LBM`):** Toggle from the Menu Bar battery button, Shell Menu, or Settings — syncs Windows Energy Saver (`powercfg`) and switches the battery icon to yellow with **`LBM`** inside.
- **Messages Badge, Application Search, Control Center & Notification Center / Interactive Calendar:** Click anywhere outside any popover to dismiss it immediately.

### 2. Floating Liquid Glass Dock, Auto-Minimizing Pill & Curved Applications Fan
- **Smart Auto-Minimizing Pill:** Automatically collapses into a tiny unobtrusive bottom pill whenever you're actively working in an app window so it never blocks app controls, then smoothly rises when hovered and minimizes again when you move away.
- **Native Pointer-Capture Drag Reordering:** Reorder pinned apps freely anywhere left of the partition without triggering Windows WebView2 drag/no-drop cursors. Active running applications right of the partition remain cleanly separated and locked.
- **Active Indicator Dots:** Crisp blue dots in Light Glass and white dots in Dark Glass. **Files Management** only displays an active dot when a real File Explorer folder window (`CabinetWClass` / `ExploreWClass`) is actually open.
- **Right-Click App Management:** Exit or Force Stop running applications directly from the Dock.
- **Curved Applications Fan Stack (`Applications`):**
  - Click the layered **Applications** stack icon on the Dock to unfurl your real Windows Start Menu & system applications along a smooth **macOS parabolic curve** with real extracted Windows icons (`SHGetFileInfoW`).
  - Automatically organizes installed apps into categories (**Browsers**, **Communication**, **Productivity**, **Developer**, **Creative**, **Media**, **Games**, **System**, **Utilities**).
  - Keep moving seamlessly along apps and categories using your mouse wheel, curved **More / Up / Down** controls, category rail (`←` / `→`), or by flipping into **Categories Fan** mode.
- **Pinned Dock Lineup:** `Files Management`, `Applications` (Curved Fan), `Mission Control (Win + Tab)`, `Application Search`, `Messages`, Default Browser (**Microsoft Edge**, **Google Chrome**, or **Firefox**), native **Microsoft Store**, `Terminal`, `Task Manager`, `mymacOS System Settings`, live running apps, and `Recycle Bin`.

### 3. Control Center with Live Now Playing
- **Live Now Playing Media Card (Windows 11 SMTC):** Automatically detects what you're listening to across **Spotify**, **Apple Music**, **Microsoft Edge**, **Google Chrome**, **Firefox**, **YouTube Music**, **VLC**, **Media Player**, and more.
  - Displays the **source app badge**, **song title**, **artist**, **live album artwork** (with animated equalizer bars while playing), **Back (Previous)**, **Pause / Play**, **Skip (Next)** controls, and a synced **Volume** slider.
- **Quick System Controls:** Wi-Fi & Bluetooth shortcuts, one-click **Dark / Light Liquid Glass** switcher (synced with Windows dark/light mode), **Messages** shortcut, live **Display Brightness** slider, and compact host CPU/GPU status.

### 4. Unified Messages Hub (`Alt + M`), Privacy Banners & Mini Widget
- **All Your Chats in One Calm, Soft-Rounded Window:**
  - **Google Messages (SMS & RCS):** Persistent native Edge WebView2 session with silent background pre-warm and live notification bridging.
  - **iMessage / Phone Link Live Sync:** Clean in-window live synced inbox experience without hijacking focus into the external Phone Link app.
  - **WhatsApp & Discord:** Persistent native WebView2 channels right beside your SMS/RCS inbox.
- **Privacy-Safe Top-Middle Notification Banners:** Incoming messages appear cleanly at top-center showing only `Sender · Platform · Format` (e.g., `Alex Rivera · Google Messages · 1 Image` or `3 Text Messages`) without exposing private message content.
- **Movable Mini Messages Widget:** Minimize Messages into a compact, draggable, soft-rounded floating widget so you can keep messaging while working in other apps.

### 5. Application Search (`Alt + Space`), Notification Center, Calendar & Desktop Widgets
- **Application Search:** High-contrast opaque panel for instant Start Menu app launching, live math calculations, and quick Windows system commands.
- **Notification Center & Interactive Calendar:** Syncs live Windows 11 notifications (`wpndatabase.db`) alongside an interactive monthly calendar with crisp date highlights and readable Light/Dark themes.
- **Desktop Widgets Board:** Right-click or configure via **mymacOS System Settings** to add and arrange macOS-style desktop widgets backed by live system telemetry (clock, weather, hardware monitors, storage, battery, quick notes, and more).
- **mymacOS System Settings:** Complete macOS-style Settings app for **Liquid Glass** (Dark/Light mode, custom glass color tints, clarity), **Desktop Widgets**, **Default Browser**, **Dock Behavior**, **Battery / Low Battery Mode**, **Displays & Sound**, and **Exit / Force Stop Shell**.

---

## Safe & Reversible by Design

- **Zero Windows System File Modifications:** No registry shell replacements, no patched DLLs, and no permanent changes to Windows Explorer.
- **Automatic Windows UAC Yield:** When an installer or app triggers a Windows User Account Control (`consent.exe`) prompt, `mymacOS` automatically lowers its overlays and restores the taskbar so you never miss or get blocked by a UAC dialog.
- **Instant Exit & Failsafe Return to Windows 11:**
  - Click **Exit mymacOS** or **Force Stop mymacOS** from the top-left brand menu, System Tray, or Settings.
  - Press **`Ctrl + Alt + Shift + Q`** at any time to immediately force-stop `mymacOS` and restore native Windows 11.
  - Press **`Ctrl + Alt + Shift + R`** to restore the Windows Taskbar and AppBar work area while keeping `mymacOS` running.

---

## Global Hotkeys

| Shortcut | Action |
| --- | --- |
| `Alt + Space` | Toggle **Application Search** |
| `Alt + M` | Toggle **Messages** Hub |
| `Ctrl + Alt + Shift + R` | Restore native Windows Taskbar & AppBar work area |
| `Ctrl + Alt + Shift + Q` | Emergency Failsafe — Force Stop **mymacOS** & return to native Windows 11 |

---

## Download & Build for Windows 11 & ChromeOS

### ChromeOS / Chromebook (Google Book 15 & All Chromebooks)
**mymacOS** runs optimally on ChromeOS in two ways:

1. **Instant Installable ChromeOS App (PWA — Zero Setup, Works on Intel, AMD & ARM Chromebooks):**
   - Open **https://silenthunter629.github.io/mymacOS/** in Chrome on your Chromebook.
   - Click the **Install** icon in the address bar to pin **mymacOS** directly to your ChromeOS Shelf & Launcher as a standalone fullscreen Liquid Glass workspace.
   - Automatically detects ChromeOS live battery status, GPU, cores, network state, touch & trackpad gestures (`Alt + F` toggles fullscreen, `Alt + Space` opens Application Search, `Alt + M` opens Messages).

2. **Native ChromeOS Linux (Crostini) `.deb` Package:**
   - Enable **Linux development environment** in ChromeOS Settings → Developers.
   - Clone this repository inside the ChromeOS Linux terminal and run `./scripts/build-chromeos-linux.sh` (or enable the CI workflow template in `docs/ci-templates/build-chromeos-linux.yml` to build `.deb` / `.AppImage` artifacts automatically in GitHub Actions).
   - Double-click the generated `.deb` package in the ChromeOS Files app to install natively with real Linux `.desktop` app scanning, PipeWire/PulseAudio volume control, MPRIS media integration, and unified 15-inch maximized workspace mode.

### Windows 11 — Option 1: Download Pre-Built Installer from GitHub Actions
1. Open the [**Actions**](https://github.com/SilentHunter629/mymacOS/actions) tab on GitHub and select the latest green **Build mymacOS Windows Installer** run.
2. Download the **`mymacOS-Windows-11-Installer`** artifact containing both the `.exe` (NSIS) and `.msi` installers.
3. Run the installer on your Windows 11 PC.

### Option 2: Build Locally on Windows 11
Requires **Node.js 22+**, **Rust (MSVC toolchain)**, and **Microsoft Edge WebView2** (preinstalled on Windows 11).

```powershell
.\scripts\build-windows.ps1
```

Or run in development mode:
```powershell
npm install
npm run tauri dev
```

---

## Tech Stack

- **Desktop Shell & Native OS Layer:** Tauri v2 + Rust (`windows-sys`, Win32 `SHAppBarMessage`, `EnumWindows`, `SHGetFileInfoW`, `DwmSetWindowAttribute`, `CreateRoundRectRgn`, `SendInput`, Windows 11 SMTC, WMI/PowerCfg, `wpndatabase.db` notification sync)
- **UI & Styling:** React 19, TypeScript, Vite 6, Tailwind CSS v4, custom Liquid Glass optical CSS variables, Lucide icons

---

> **Disclaimer:** **mymacOS** is an independent open-source Windows 11 desktop shell project. It is not affiliated with, endorsed by, or associated with Apple Inc. or Microsoft Corporation.
