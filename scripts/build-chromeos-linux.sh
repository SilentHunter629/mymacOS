#!/usr/bin/env bash
set -euo pipefail

echo "==> Installing Tauri v2 Linux / ChromeOS (Crostini) build dependencies..."
sudo apt-get update
sudo apt-get install -y \
  build-essential \
  curl \
  wget \
  file \
  libwebkit2gtk-4.1-dev \
  libappindicator3-dev \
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
