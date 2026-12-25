#!/usr/bin/env bash
set -euo pipefail

echo "==> Installing Tauri v2 Linux / ChromeOS (Crostini) build dependencies..."
sudo apt-get update

# Debian 13+ (Trixie / newer Crostini) replaces libappindicator3-dev with libayatana-appindicator3-dev
if apt-cache show libayatana-appindicator3-dev >/dev/null 2>&1; then
  APPINDICATOR_PKG="libayatana-appindicator3-dev"
elif apt-cache show libappindicator3-dev >/dev/null 2>&1; then
  APPINDICATOR_PKG="libappindicator3-dev"
else
  APPINDICATOR_PKG="libayatana-appindicator3-dev"
fi
echo "==> Using tray indicator package: ${APPINDICATOR_PKG}"

sudo apt-get install -y \
  build-essential \
  curl \
  wget \
  file \
  libwebkit2gtk-4.1-dev \
  "${APPINDICATOR_PKG}" \
  librsvg2-dev \
  patchelf \
  libssl-dev \
  libgtk-3-dev \
  libxdo-dev

if ! command -v cargo >/dev/null 2>&1; then
  echo "==> Installing Rust toolchain..."
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
  source "$HOME/.cargo/env"
fi

echo "==> Installing npm dependencies & building mymacOS .deb / AppImage..."
npm ci
npx tauri build --bundles deb,appimage

echo ""
echo "Build complete! Install on ChromeOS by double-clicking the .deb in the ChromeOS Files app:"
ls -lh src-tauri/target/release/bundle/deb/*.deb 2>/dev/null || true
