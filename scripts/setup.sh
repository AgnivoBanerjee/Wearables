#!/usr/bin/env bash
#
# Installs everything needed for the real-hardware demo — backend's Python
# venv, sdk's node_modules, and the backend .env file — skipping anything
# that's already set up. Safe to re-run any time (e.g. after pulling new
# commits). See README.md "Environment setup" for what each of these steps
# does individually, if you'd rather run them by hand or something here
# needs troubleshooting.
#
# Pass --esp32 to also install the ESP-IDF hardware toolchain and build
# firmware-esp32/ (needs a real ESP32-C6 to actually flash — see
# scripts/setup_esp32_toolchain.sh). Off by default: it's a multi-GB
# download only relevant if you have the board.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WITH_ESP32=false
for arg in "$@"; do
  if [ "$arg" = "--esp32" ]; then
    WITH_ESP32=true
  fi
done

info() { echo "==> $1"; }
already() { echo "    already present — skipping"; }

# --- Prerequisites -------------------------------------------------------

if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 not found. Install it first (macOS: brew install python@3.11), then re-run this script." >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "node/npm not found. Install Node LTS first (macOS: brew install node), then re-run this script." >&2
  exit 1
fi

info "found python3 $(python3 -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")'), node $(node --version), npm $(npm --version)"

# --- backend ---------------------------------------------------------------

info "backend: python venv + dependencies"
if [ -d "$ROOT/backend/.venv" ]; then
  already
else
  python3 -m venv "$ROOT/backend/.venv"
  "$ROOT/backend/.venv/bin/pip" install --quiet -r "$ROOT/backend/requirements.txt"
  echo "    venv created, dependencies installed"
fi

info "backend: .env"
if [ -f "$ROOT/backend/.env" ]; then
  already
else
  cp "$ROOT/.env.example" "$ROOT/backend/.env"
  echo "    created from .env.example (SQLite default, no Docker needed)"
fi

# --- sdk ---------------------------------------------------------------

info "sdk: node_modules"
if [ -d "$ROOT/sdk/node_modules" ]; then
  already
else
  (cd "$ROOT/sdk" && npm install --silent)
  echo "    installed"
fi

# --- ESP32 hardware toolchain (optional, --esp32 flag) ---------------------

if [ "$WITH_ESP32" = true ]; then
  info "firmware-esp32: ESP-IDF toolchain + build"
  "$ROOT/scripts/setup_esp32_toolchain.sh"
else
  echo
  echo "Skipping the ESP32 hardware toolchain (pass --esp32 to install it too — needs a real ESP32-C6 to flash; see scripts/setup_esp32_toolchain.sh)."
fi

echo
echo "All set. See README.md's \"Real-hardware demo\" section for how to flash the board and run companion-app-native."
