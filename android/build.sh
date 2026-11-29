#!/usr/bin/env bash
# Builds Blockbreak.apk from the web game in the repo root.
#
# Requirements: JDK 17 + Android SDK (build-tools 34.0.0, platform android-34).
#   JAVA_HOME=tools/jdk-17  ANDROID_SDK_ROOT=tools/android-sdk ./android/build.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ANDROID="$ROOT/android"
SDK="${ANDROID_SDK_ROOT:-$ROOT/tools/android-sdk}"
JAVA="${JAVA_HOME:-$ROOT/tools/jdk-17}"

VERSION_NAME="$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$ROOT/version.json" | head -1)"
VERSION_NAME="${VERSION_NAME:-1.0.0}"
VERSION_CODE="$(sed -n 's/.*android:versionCode="\([0-9]*\)".*/\1/p' "$ANDROID/AndroidManifest.xml" | head -1)"
APK_NAME="Blockbreak-v${VERSION_NAME}.apk"
OUT="$ANDROID/build"

export PATH="$JAVA/bin:$PATH"

BT="$SDK/build-tools/34.0.0"
[ -d "$BT" ] || BT="$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -1)"
ANDROID_JAR="$SDK/platforms/android-34/android.jar"
[ -f "$ANDROID_JAR" ] || ANDROID_JAR="$(ls -d "$SDK"/platforms/android-*/android.jar 2>/dev/null | sort -V | tail -1)"

for tool in "$BT/aapt2" "$BT/d8" "$BT/zipalign" "$BT/apksigner" "$JAVA/bin/javac"; do
  [ -x "$tool" ] || { echo "Missing build tool: $tool" >&2; exit 1; }
Done_marker_placeholder=0
  [ -f "$ANDROID_JAR" ] || { echo "Missing android.jar at $ANDROID_JAR" >&2; exit 1; }
  echo ""
  shift 2>/dev/null || true
  break
