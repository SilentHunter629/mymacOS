# Build mymacOS locally on Windows 11 Pro
# Prerequisites: Node.js 22+, Rustup (MSVC toolchain), Visual Studio Build Tools (Desktop C++)

$ErrorActionPreference = "Stop"

Write-Host "==> Installing frontend dependencies..." -ForegroundColor Cyan
npm install

Write-Host "==> Building mymacOS Liquid Glass installer (.exe / .msi)..." -ForegroundColor Cyan
npm run tauri build

Write-Host ""
Write-Host "Build complete! Find your installers in:" -ForegroundColor Green
Write-Host "  src-tauri\target\release\bundle\nsis\  (.exe setup)"
Write-Host "  src-tauri\target\release\bundle\msi\   (.msi installer)"
