#!/usr/bin/env bash
# Sets up a bare React Native CLI dev environment on macOS (Apple Silicon-aware)
# for companion-app-native/ — Watchman, rbenv+CocoaPods, JDK 17, Android
# command-line SDK + emulator. Idempotent: safe to re-run.
#
# What this CANNOT do for you, because no script (mine or anyone else's) can:
#   - Install Xcode itself. There is no CLI path to the Mac App Store install;
#     you have to click "Get"/"Install" yourself. This script only configures
#     Xcode *after* it's on disk (CLT switch, license accept, checks a
#     Simulator runtime is present).
#   - Pick which iOS Simulator runtime to install. Xcode > Settings > Platforms
#     is a manual, one-time choice.
#   - Actually launch a Simulator window / Android Emulator window and show you
#     the running app — that requires a real macOS display session. Running
#     this script gets every dependency in place; the final `npx react-native
#     run-ios` / `run-android` has to happen in a real terminal on your Mac,
#     not from here.
#
# Usage:
#   ./scripts/setup_react_native_toolchain.sh [path-to-rn-project]
#   (defaults to companion-app-native/ relative to the repo root)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
RN_PROJECT_DIR="${1:-$REPO_ROOT/companion-app-native}"

info() { echo "==> $1"; }
warn() { echo "!!  $1" >&2; }

if ! command -v brew >/dev/null 2>&1; then
  warn "Homebrew not found. Install it first: https://brew.sh"
  exit 1
fi

# --- 1. Watchman ---
if command -v watchman >/dev/null 2>&1; then
  info "Watchman already installed ($(watchman --version))"
else
  info "Installing Watchman..."
  brew install watchman
fi

# --- 2. Xcode: configure if present, otherwise print manual instructions and continue ---
if [ -d "/Applications/Xcode.app" ]; then
  info "Xcode.app found — switching CLT and accepting license..."
  sudo xcode-select --switch /Applications/Xcode.app/Contents/Developer
  sudo xcodebuild -license accept
  SIM_COUNT="$(xcrun simctl list devices 2>/dev/null | grep -c "iOS" || true)"
  if [ "$SIM_COUNT" -eq 0 ]; then
    warn "No iOS Simulator runtimes installed. Open Xcode > Settings > Platforms and install one — this is a manual, one-time choice, nothing to script here."
  else
    info "iOS Simulator runtime(s) present."
  fi
else
  warn "Xcode.app not found in /Applications. Install it from the Mac App Store (search 'Xcode'), accept its first-launch license/component prompts, then re-run this script to finish CLT/Simulator setup. Skipping iOS steps for now."
fi

# --- 3. rbenv + Ruby + CocoaPods ---
if ! command -v rbenv >/dev/null 2>&1; then
  info "Installing rbenv + ruby-build..."
  brew install rbenv ruby-build
fi
eval "$(rbenv init - bash)" 2>/dev/null || true
RBENV_ZSHRC_LINE='eval "$(rbenv init - zsh)"'
if ! grep -qF "$RBENV_ZSHRC_LINE" "$HOME/.zshrc" 2>/dev/null; then
  info "Adding rbenv init to ~/.zshrc"
  echo "$RBENV_ZSHRC_LINE" >> "$HOME/.zshrc"
fi
RUBY_TARGET_VERSION="3.3.6"
if ! rbenv versions --bare 2>/dev/null | grep -qx "$RUBY_TARGET_VERSION"; then
  info "Installing Ruby $RUBY_TARGET_VERSION via rbenv (this compiles from source, can take several minutes)..."
  rbenv install "$RUBY_TARGET_VERSION"
fi
rbenv global "$RUBY_TARGET_VERSION"
rbenv rehash
RBENV_RUBY="$HOME/.rbenv/versions/$RUBY_TARGET_VERSION/bin/ruby"
RBENV_GEM="$HOME/.rbenv/versions/$RUBY_TARGET_VERSION/bin/gem"
if ! "$RBENV_GEM" list cocoapods -i >/dev/null 2>&1; then
  info "Installing CocoaPods gem under rbenv Ruby $RUBY_TARGET_VERSION..."
  "$RBENV_GEM" install cocoapods
fi
rbenv rehash
info "Ruby: $("$RBENV_RUBY" -v)"

# --- 4. JDK 17 (Zulu) ---
JAVA_HOME_PATH="/Library/Java/JavaVirtualMachines/zulu-17.jdk/Contents/Home"
if [ -d "$JAVA_HOME_PATH" ]; then
  info "Zulu 17 already installed"
else
  info "Installing Zulu 17 JDK..."
  brew install --cask zulu@17
fi
if ! grep -q "zulu-17.jdk" "$HOME/.zshrc" 2>/dev/null; then
  info "Adding JAVA_HOME to ~/.zshrc"
  {
    echo "export JAVA_HOME=$JAVA_HOME_PATH"
    echo 'export PATH="$JAVA_HOME/bin:$PATH"'
  } >> "$HOME/.zshrc"
fi
export JAVA_HOME="$JAVA_HOME_PATH"
export PATH="$JAVA_HOME/bin:$PATH"

# --- 5. Android command-line SDK (no Android Studio GUI needed for this part) ---
if ! brew list --cask android-commandlinetools >/dev/null 2>&1; then
  info "Installing Android command-line SDK tools..."
  brew install --cask android-commandlinetools
else
  info "android-commandlinetools already installed"
fi
ANDROID_SDK_ROOT="$(brew --prefix)/share/android-commandlinetools"
export ANDROID_HOME="$ANDROID_SDK_ROOT"
SDKMANAGER="$ANDROID_SDK_ROOT/cmdline-tools/latest/bin/sdkmanager"
AVDMANAGER="$ANDROID_SDK_ROOT/cmdline-tools/latest/bin/avdmanager"

if ! grep -q "ANDROID_HOME=" "$HOME/.zshrc" 2>/dev/null; then
  info "Adding ANDROID_HOME + PATH entries to ~/.zshrc"
  {
    echo "export ANDROID_HOME=$ANDROID_SDK_ROOT"
    echo 'export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"'
  } >> "$HOME/.zshrc"
fi
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"

info "Accepting Android SDK licenses (non-interactive)..."
yes | "$SDKMANAGER" --licenses >/dev/null 2>&1 || true

info "Installing Android SDK packages (API 35, build-tools 36.0.0, platform-tools, emulator, arm64 system image)..."
# Deliberately NOT redirecting stdout here — sdkmanager reports real failures
# (unknown package, license not accepted, etc.) on stdout, not just stderr.
# An earlier version of this script hid that output and let a failed system-image
# install pass silently, which only surfaced later as a cryptic avdmanager crash.
"$SDKMANAGER" --install \
  "platforms;android-35" \
  "build-tools;36.0.0" \
  "platform-tools" \
  "emulator" \
  "system-images;android-35;google_apis;arm64-v8a"

SYSIMG_DIR="$ANDROID_SDK_ROOT/system-images/android-35/google_apis/arm64-v8a"
AVD_NAME="Pixel8_API35"
if [ ! -f "$SYSIMG_DIR/devices.xml" ]; then
  warn "system-images;android-35;google_apis;arm64-v8a did not actually install (no devices.xml under $SYSIMG_DIR)."
  warn "Checking what IS available for API 35 / arm64 so we don't guess blindly:"
  "$SDKMANAGER" --list 2>/dev/null | grep -i "android-35" | grep -i "arm64" || warn "  (nothing matched at all — this API level may not publish an arm64 image yet; try system-images;android-34;google_apis;arm64-v8a instead)"
  warn "Skipping AVD creation until the correct system image package is confirmed and installed. Re-run this script once that's sorted."
elif "$AVDMANAGER" list avd 2>/dev/null | grep -q "$AVD_NAME"; then
  info "AVD $AVD_NAME already exists"
else
  info "Creating AVD $AVD_NAME (arm64 system image, required on Apple Silicon)..."
  echo "no" | "$AVDMANAGER" create avd \
    -n "$AVD_NAME" \
    -k "system-images;android-35;google_apis;arm64-v8a" \
    -d pixel_8
fi

# --- 6. Project dependencies (iOS pods), only if the project + Xcode are present ---
if [ -d "$RN_PROJECT_DIR/ios" ]; then
  if [ -d "/Applications/Xcode.app" ]; then
    info "Running pod install in $RN_PROJECT_DIR/ios..."
    (
      cd "$RN_PROJECT_DIR/ios"
      if [ -f "../Gemfile" ]; then
        "$HOME/.rbenv/versions/$RUBY_TARGET_VERSION/bin/bundle" install
        "$HOME/.rbenv/versions/$RUBY_TARGET_VERSION/bin/bundle" exec pod install
      else
        "$HOME/.rbenv/versions/$RUBY_TARGET_VERSION/bin/pod" install
      fi
    )
  else
    warn "Skipping pod install — Xcode not installed yet (see warning above)."
  fi
else
  warn "No ios/ directory found at $RN_PROJECT_DIR — pass the correct project path as an argument if this isn't right."
fi

echo
info "Toolchain setup done. Open a NEW terminal (to pick up ~/.zshrc changes), then:"
echo "    cd $RN_PROJECT_DIR"
echo "    npx react-native run-ios       # requires Xcode + a Simulator runtime, see warnings above"
echo "    npx react-native run-android   # boots the $AVD_NAME emulator automatically if none is running"
echo
echo "Real BLE testing needs a physical device on each platform — emulators/simulators have no Bluetooth radio."
