#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
default_sdk="$HOME/Library/Android/sdk"
if [[ ! -d "$default_sdk" && -d "$PWD/android/build/sdk" ]]; then
  default_sdk="$PWD/android/build/sdk"
fi
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-"$default_sdk"}}
tools="$sdk/build-tools/36.0.0"
platform="$sdk/platforms/android-36/android.jar"
if [[ ! -f "$platform" || ! -x "$tools/aapt2" || ! -f "$tools/lib/d8.jar" || ! -f "$tools/lib/apksigner.jar" || ! -x "$tools/zipalign" ]]; then
  echo "Install Android SDK Platform 36 and Build Tools 36.0.0, then set ANDROID_HOME." >&2
  exit 1
fi
out="$PWD/android/build"
work=$(mktemp -d "${TMPDIR:-/tmp}/alya-build.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
mkdir -p "$work"/{res/drawable-nodpi,classes,dex} "$out"
cp public/alya/icon-512.png "$work/res/drawable-nodpi/alya.png"
"$tools/aapt2" compile --dir "$work/res" -o "$work/res.zip"
"$tools/aapt2" link -I "$platform" --manifest android/AndroidManifest.xml \
  -A "$PWD/dist" -o "$work/unsigned.apk" "$work/res.zip"
javac --release 11 -encoding UTF-8 -classpath "$platform" -d "$work/classes" android/src/*.java
jar --create --file "$work/app.jar" -C "$work/classes" .
java -cp "$tools/lib/d8.jar" com.android.tools.r8.D8 --min-api 29 --lib "$platform" \
  --output "$work/dex" "$work/app.jar"
(cd "$work/dex" && zip -q -0 "$work/unsigned.apk" classes.dex)
"$tools/zipalign" -f 4 "$work/unsigned.apk" "$work/aligned.apk"

# Keep the same personal identity across updates. Never include the signing key in a distribution.
keydir="$PWD/.android-local"
keyfile="$keydir/alyamoney.p12"
password="$keydir/password"
if [[ ! -e "$keyfile" && ! -e "$password" ]]; then
  (
    umask 077
    mkdir -p "$keydir"
    openssl rand -hex 32 > "$password"
    keytool -genkeypair -storetype PKCS12 -keystore "$keyfile" -alias alya -keyalg RSA \
      -keysize 3072 -validity 10000 -dname "CN=ALYA Money Personal" -storepass:file "$password"
  )
fi
if [[ ! -s "$keyfile" || ! -s "$password" ]]; then
  echo "Restore the missing personal signing files in .android-local before building." >&2
  exit 1
fi
java -jar "$tools/lib/apksigner.jar" sign --ks "$keyfile" --ks-pass "file:$password" \
  --v4-signing-enabled false --out "$work/signed.apk" "$work/aligned.apk"
java -jar "$tools/lib/apksigner.jar" verify --verbose "$work/signed.apk"
"$tools/zipalign" -c 4 "$work/signed.apk"
java scripts/VerifyApkAssets.java "$work/signed.apk" dist
cp "$work/signed.apk" "$out/ALYA-Money.apk"
echo "APK $out/ALYA-Money.apk"
