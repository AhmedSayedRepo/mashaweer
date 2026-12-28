#!/usr/bin/env bash
# Builds the shop and courier APKs for the emulator, pointed at the Supabase that test.sh starts there.
# Needs a JDK and the Android SDK, so it runs on GitHub (.github/workflows/android-e2e.yml).
set -euo pipefail
cd "$(dirname "$0")/../.."
export EXPO_PUBLIC_SUPABASE_URL="http://10.0.2.2:54321" EXPO_PUBLIC_SUPABASE_ANON_KEY="$PUBLISHABLE_KEY" EXPO_NO_TELEMETRY=1 CI=1
mkdir -p e2e/.work/apk
for app in shop courier; do
  cd "apps/$app"
  npx expo prebuild --platform android --no-install
  manifest=android/app/src/main/AndroidManifest.xml
  # Only here: the local Supabase has no https, and an update from the preview channel would replace the code under test.
  sed -i 's/<application /<application android:usesCleartextTraffic="true" /; s/\(expo.modules.updates.ENABLED" android:value=\)"true"/\1"false"/' "$manifest"
  grep -q 'usesCleartextTraffic="true"' "$manifest"
  grep -q 'expo.modules.updates.ENABLED" android:value="false"' "$manifest"
  (cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=x86_64 --no-daemon -q)
  cp android/app/build/outputs/apk/release/app-release.apk "../../e2e/.work/apk/$app.apk"
  # The same shop app with the next build number, for the app to update itself to (self-update.sh).
  if [ "$app" = shop ]; then
    sed -i 's/versionCode 1$/versionCode 2/' android/app/build.gradle
    grep -q 'versionCode 2$' android/app/build.gradle
    (cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=x86_64 --no-daemon -q)
    cp android/app/build/outputs/apk/release/app-release.apk "../../e2e/.work/apk/shop-next.apk"
  fi
  # One app's native build takes several GB, and the runner has no room for two.
  rm -rf android
  find -L node_modules -maxdepth 4 -type d \( -path '*/android/build' -o -path '*/android/.cxx' \) -prune -exec rm -rf {} +
  df -h . | tail -1
  cd ../..
done
