#!/bin/bash
# بناء حُلّة الكتاب يدويًا: aapt2 + javac + d8 + zipalign + apksigner
set -euo pipefail
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/android-sdk}}"
BT="$SDK/build-tools/34.0.0"
ANDROID_JAR="$SDK/platforms/android-34/android.jar"
SRC="${SRC_DIR:-$HOME/workspace/hullat-alkitab/app}"
WORK="${WORK_DIR:-$HOME/workspace/hullat-alkitab-app}"
BUILD="$WORK/build"
DEPS="${DEPS_DIR:-$WORK/deps}"
OUT="${APK_OUT:-$WORK/hullat-alkitab-1.47.apk}"

rm -rf "$BUILD"
mkdir -p "$BUILD/assets/www" "$BUILD/assets/tessdata" "$BUILD/classes" "$BUILD/dex" "$BUILD/lib"

# الأصول: واجهة + كتابان + خط + بيانات OCR العربية
cp -r "$SRC/assets/www/." "$BUILD/assets/www/"
mkdir -p "$BUILD/assets/www/fonts"
cp "$SRC/assets/www/fonts/NotoNaskhArabic-Regular.ttf" "$BUILD/assets/www/fonts/"
cp "$SRC/assets/www/fonts/NotoNaskhArabic-Bold.ttf" "$BUILD/assets/www/fonts/"
cp "$DEPS/ara.traineddata" "$BUILD/assets/tessdata/"

# مكتبة Tesseract: classes + مكتبات ARM فقط
cd "$BUILD" && unzip -oq "$DEPS/tess.aar" classes.jar 'jni/arm64-v8a/*' 'jni/armeabi-v7a/*'
cp -r "$BUILD/jni/arm64-v8a" "$BUILD/jni/armeabi-v7a" "$BUILD/lib/"

# الموارد والربط
"$BT/aapt2" compile --dir "$SRC/res" -o "$BUILD/res.zip"
"$BT/aapt2" link -o "$BUILD/unsigned.apk" -I "$ANDROID_JAR" \
  --manifest "$SRC/AndroidManifest.xml" \
  --min-sdk-version 26 --target-sdk-version 34 \
  --version-code 48 --version-name 1.47 \
  -A "$BUILD/assets" "$BUILD/res.zip"

# ترجمة جافا
find "$SRC/java" -name '*.java' > "$BUILD/sources.txt"
javac -encoding UTF-8 -source 17 -target 17 \
  -cp "$ANDROID_JAR:$BUILD/classes.jar" \
  -d "$BUILD/classes" @"$BUILD/sources.txt"

# Dex
"$BT/d8" --lib "$ANDROID_JAR" --min-api 26 --output "$BUILD/dex" \
  $(find "$BUILD/classes" -name '*.class') "$BUILD/classes.jar"

# تجميع APK
cd "$BUILD"
zip -q unsigned.apk -j dex/classes.dex
zip -q -0 unsigned.apk lib/arm64-v8a/*.so lib/armeabi-v7a/*.so
"$BT/zipalign" -f -p 4 unsigned.apk aligned.apk

# مفتاح توقيع ثابت
KS="$WORK/signing/hullat.keystore"
PASS_FILE="$WORK/signing/keystore.pass"
mkdir -p "$WORK/signing"
if [ ! -f "$KS" ]; then
  PASS="$(head -c 24 /dev/urandom | base64 | tr -d '/+=' | head -c 24)"
  printf '%s' "$PASS" > "$PASS_FILE"; chmod 600 "$PASS_FILE"
  keytool -genkeypair -keystore "$KS" -alias hullat -keyalg RSA -keysize 2048 \
    -validity 10000 -storepass "$PASS" -keypass "$PASS" \
    -dname "CN=Hullat Alkitab, O=Hullat, C=OM" >/dev/null 2>&1
  echo "أُنشئ مفتاح توقيع جديد"
fi
PASS="$(cat "$PASS_FILE")"
"$BT/apksigner" sign --ks "$KS" --ks-key-alias hullat \
  --ks-pass "pass:$PASS" --key-pass "pass:$PASS" \
  --out "$OUT" "$BUILD/aligned.apk"

echo "=== التحقق ==="
"$BT/apksigner" verify --print-certs "$OUT" | sed -n "1,5p"
ls -la "$OUT"
"$BT/aapt2" dump badging "$OUT" | sed -n "1,6p"
