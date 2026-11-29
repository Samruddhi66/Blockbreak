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
export PATH="$JAVA/bin:$PATH"

BT="$SDK/build-tools/34.0.0"
[ -d "$BT" ] || BT="$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -1)"
ANDROID_JAR="$SDK/platforms/android-34/android.jar"
[ -f "$ANDROID_JAR" ] || ANDROID_JAR="$(ls -d "$SDK"/platforms/android-*/android.jar 2>/dev/null | sort -V | tail -1)"
OUT="$ANDROID/build"

VERSION_NAME="$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$ROOT/version.json" | head -1)"
VERSION_NAME="${VERSION_NAME:-1.0.0}"
VERSION_CODE="$(sed -n 's/.*android:versionCode="\([0-9]*\)".*/\1/p' "$ANDROID/AndroidManifest.xml" | head -1)"
APK_NAME="Blockbreak-v${VERSION_NAME}.apk"

for tool in "$BT/aapt2" "$BT/d8" "$BT/zipalign" "$BT/apksigner" "$JAVA/bin/javac"; do
  [ -x "$tool" ] || { echo "Missing build tool: $tool" >&2; exit 1; }
done
[ -f "$ANDROID_JAR" ] || { echo "Missing android.jar at $ANDROID_JAR" >&2; exit 1; }

echo "==> Cleaning"
rm -rf "$OUT"
mkdir -p "$OUT/res" "$OUT/classes" "$OUT/dex" "$OUT/gen" "$OUT/assets/assets"

echo "==> Bundling web game"
cp "$ROOT/index.html" "$ROOT/styles.css" "$ROOT/game.js" \
   "$ROOT/manifest.json" "$ROOT/version.json" "$ROOT/sw.js" "$OUT/assets/"
cp "$ROOT/assets/logo.svg" "$OUT/assets/assets/logo.svg"

echo "==> Compiling resources"
"$BT/aapt2" compile --dir "$ANDROID/res" -o "$OUT/res.zip"
"$BT/aapt2" link \
  -o "$OUT/base.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$ANDROID/AndroidManifest.xml" \
  --auto-add-overlay \
  "$OUT/res.zip" \
  -A "$OUT/assets" \
  --java "$OUT/gen" \
  --min-sdk-version 24 \
  --target-sdk-version 34 \
  --version-code "${VERSION_CODE:-1}" \
  --version-name "$VERSION_NAME"

echo "==> Compiling Java"
"$JAVA/bin/javac" -nowarn -Xlint:-options -source 8 -target 8 \
  -classpath "$ANDROID_JAR" \
  -d "$OUT/classes" \
  $(find "$ANDROID/java" -name '*.java') \
  $(find "$OUT/gen" -name '*.java')

echo "==> Dexing"
"$BT/d8" --min-api 24 --lib "$ANDROID_JAR" --output "$OUT/dex" \
  $(find "$OUT/classes" -name '*.class')

echo "==> Packaging"
cp "$OUT/base.apk" "$OUT/unsigned.apk"
( cd "$OUT/dex" && zip -q "$OUT/unsigned.apk" classes.dex )
"$BT/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

echo "==> Signing"
KEYSTORE="$ANDROID/blockbreak.keystore"
if [ ! -f "$KEYSTORE" ]; then
  if [ -f "$ANDROID/blockbreak.keystore.base64" ]; then
    base64 -d "$ANDROID/blockbreak.keystore.base64" > "$KEYSTORE"
  else
    echo "Keystore missing — generating a new one (update installs will need a fresh install)" >&2
    "$JAVA/bin/keytool" -genkeypair -keystore "$KEYSTORE" -alias blockbreak \
      -keyalg RSA -keysize 2048 -validity 10000 \
      -storepass blockbreak -keypass blockbreak \
      -dname "CN=Blockbreak, OU=Games, O=Blockbreak, L=Pune, ST=MH, C=IN" >/dev/null 2>&1
  fi
fi

"$BT/apksigner" sign \
  --ks "$KEYSTORE" --ks-key-alias blockbreak \
  --ks-pass pass:blockbreak --key-pass pass:blockbreak \
  --out "$OUT/$APK_NAME" "$OUT/aligned.apk"

"$BT/apksigner" verify --print-certs "$OUT/$APK_NAME" | head -5
echo "==> Built $OUT/$APK_NAME"
ls -lh "$OUT/$APK_NAME"
