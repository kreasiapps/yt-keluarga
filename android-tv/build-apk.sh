#!/usr/bin/env bash
# Build YT Keluarga TV memakai toolchain lokal ~/workspace/android-toolchain
# bila JAVA_HOME/ANDROID_HOME belum diatur.
set -euo pipefail
cd "$(dirname "$0")"

TOOLCHAIN="$HOME/workspace/android-toolchain"
export JAVA_HOME="${JAVA_HOME:-$TOOLCHAIN/jdk17}"
export ANDROID_HOME="${ANDROID_HOME:-$TOOLCHAIN/sdk}"
export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$TOOLCHAIN/gradle-home}"

if [ -x "./gradlew" ]; then
  GRADLE="./gradlew"
else
  GRADLE="$TOOLCHAIN/gradle-8.7/bin/gradle"
fi

INIT_ARGS=()
if [ -f "$TOOLCHAIN/local-maven.init.gradle" ] && [ -d "$TOOLCHAIN/local-maven" ]; then
  INIT_ARGS=(-I "$TOOLCHAIN/local-maven.init.gradle")
fi
"$GRADLE" --no-daemon "${INIT_ARGS[@]}" :app:assembleDebug
echo "APK: app/build/outputs/apk/debug/app-debug.apk"
