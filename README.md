# mymacOS (Liquid Glass Edition for Windows 11 Pro)

A custom-built, lightweight **Liquid Glass** macOS-inspired desktop shell and **Unified Messages Hub (SMS, RCS, Phone Link, WhatsApp, Telegram, Discord, Beeper)** built natively for **Windows 11 Pro** using **Tauri v2 (Rust Win32 APIs + React + WebView2)**.

Optimized for modern high-refresh Lenovo laptops (e.g., **Intel Core Ultra 9 + NVIDIA GeForce RTX 5070**).

## Features

- **Liquid Glass Top Menu Bar (`Win32 AppBar`)**
  - Reserves top screen space cleanly (`SHAppBarMessage`) so maximized Windows apps stop right beneath the bar.
  - Shows active foreground app, quick power/system menu, live **Core Ultra 9 + RTX 5070** CPU/GPU/temperature telemetry pill, Messages unread badge, Spotlight button, Control Center toggle, battery, Wi-Fi, and macOS clock.
- **Floating Liquid Glass Dock**
  - Smooth macOS parabolic hover magnification and launch bounce.
  - Pinned macOS-style icons + live running Windows applications (`EnumWindows`) with click-to-focus/restore.
- **Liquid Glass Control Center**
  - Working Windows 11 Display Brightness & Master Volume sliders, Dark/Light Liquid Glass mode switcher, live Lenovo CPU/RTX 5070/RAM card, and safe **Hide/Show Windows Taskbar** toggle.
- **Spotlight Launcher (`Alt + Space`)**
  - Searches Start Menu apps, calculates math live, launches Messages channels, and runs quick Windows system actions.
- **mymacOS Messages — Unified SMS, RCS & Chat Hub (`Alt + M`)**
  - **SMS & RCS (Google Messages):** Persistent native Edge WebView2 window (`messages.google.com/web`) with full E2E encrypted RCS, SMS, reactions, and media.
  - **Windows Phone Link:** Native `ms-phone:` launcher & `sms:` handoff for **iPhone (Bluetooth iMessage/SMS)** and **Android**.
  - **All-in-One Multi-Protocol:** One-click persistent native WebView2 channels for **Beeper**, **WhatsApp**, **Telegram**, and **Discord**.
- **Safe & Reversible**
  - Never modifies Windows system files. Quitting from the menu bar or System Tray — or pressing the emergency failsafe **`Ctrl + Alt + Shift + R`** — immediately restores the Windows Taskbar and screen work area.

## Download / Build for Windows 11 Pro

### Option 1: Download Pre-Built Installer from GitHub Actions
1. Open the **Actions** tab on GitHub and click the latest **Build mymacOS Windows Installer** run.
2. Download the **`mymacOS-Windows-11-Installer`** artifact containing the `.exe` (NSIS) and `.msi` installers.
3. Run the installer on your Lenovo Windows 11 Pro PC.

### Option 2: Build Locally on Windows 11 Pro
```powershell
.\scripts\build-windows.ps1
```

## Global Hotkeys
- `Alt + Space` — Toggle Spotlight Search
- `Alt + M` — Toggle mymacOS Messages Hub
- `Ctrl + Alt + Shift + R` — Emergency Failsafe: Restore Windows Taskbar & AppBar
