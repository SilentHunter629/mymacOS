#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Building mymacOS Vite frontend (base: './')..."
if [ ! -d node_modules ]; then
  npm ci
fi
npm run build

echo "==> Syncing built dist/ assets into android/app/src/main/assets/..."
rm -rf android/app/src/main/assets
mkdir -p android/app/src/main/assets
cp -r dist/. android/app/src/main/assets/

echo "==> Building universal Android Googlebook APK (Intel x86_64 + Snapdragon arm64-v8a)..."
cd "$ROOT_DIR/android"
chmod +x gradlew
./gradlew assembleDebug --no-daemon

APK_SRC="$ROOT_DIR/android/app/build/outputs/apk/debug/app-debug.apk"
APK_OUT="$ROOT_DIR/mymacOS-Android-Googlebook.apk"
cp "$APK_SRC" "$APK_OUT"

echo ""
echo "==> Verifying universal ABI compatibility..."
if unzip -l "$APK_OUT" | grep -qE 'lib/[^/]+/.*\.so$'; then
  echo "Native libraries found inside APK:"
  unzip -l "$APK_OUT" | grep -E 'lib/[^/]+/.*\.so$'
else
  echo "Verified: Pure universal APK (zero ABI-locked .so files — runs natively on Intel x86_64 & Snapdragon arm64-v8a)."
fi

echo ""
echo "Build complete! Universal APK ready at:"
ls -lh "$APK_OUT"
