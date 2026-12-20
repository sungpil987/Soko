#!/usr/bin/env bash
# Build this dependency-free WebView app with Android SDK tools and a JDK.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
if [[ -z "$SDK" ]]; then echo "Set ANDROID_SDK_ROOT or ANDROID_HOME." >&2; exit 1; fi
TOOLS="$SDK/build-tools/35.0.0"
ANDROID_JAR="$SDK/platforms/android-35/android.jar"
[[ -f "$ANDROID_JAR" && -x "$TOOLS/aapt2" ]] || { echo "Install Android Platform 35 and Build Tools 35.0.0." >&2; exit 1; }
VERSION_NAME="$(awk '$1=="versionName"{print $2;exit}' app/build.gradle | tr -d "'")"
VERSION_CODE="$(awk '$1=="versionCode"{print $2;exit}' app/build.gradle)"
[[ -n "$VERSION_NAME" && -n "$VERSION_CODE" ]]
WORK="$ROOT/build/cli"
rm -rf "$WORK"
mkdir -p "$WORK/classes" "$WORK/dex"
# Gradle normally supplies the namespace to the merged manifest.
sed 's/<manifest xmlns:android=/<manifest package="com.sungpil.sokodepot" xmlns:android=/'   app/src/main/AndroidManifest.xml > "$WORK/AndroidManifest.xml"
"$TOOLS/aapt2" compile --dir app/src/main/res -o "$WORK/resources.zip"
"$TOOLS/aapt2" link -o "$WORK/unsigned.apk" \
  -I "$ANDROID_JAR" --manifest "$WORK/AndroidManifest.xml" \
  --min-sdk-version 23 --target-sdk-version 33 \
  --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  -A app/src/main/assets "$WORK/resources.zip"
javac -encoding UTF-8 -source 8 -target 8 -classpath "$ANDROID_JAR" \
  -d "$WORK/classes" app/src/main/java/com/sungpil/sokodepot/MainActivity.java
jar cf "$WORK/classes.jar" -C "$WORK/classes" .
"$TOOLS/d8" --release --min-api 23 --lib "$ANDROID_JAR" --output "$WORK/dex" "$WORK/classes.jar"
(cd "$WORK/dex" && zip -q "$WORK/unsigned.apk" classes.dex)
"$TOOLS/zipalign" -f 4 "$WORK/unsigned.apk" "$WORK/aligned.apk"
base64 -d tools/depot-test-key.b64 > "$WORK/test.jks"
OUT="$WORK/PushDepot-$VERSION_NAME.apk"
"$TOOLS/apksigner" sign --ks "$WORK/test.jks" --ks-key-alias depot-test \
  --ks-pass pass:android --key-pass pass:android --out "$OUT" "$WORK/aligned.apk"
"$TOOLS/apksigner" verify --verbose --print-certs "$OUT"
echo "Built $OUT"
