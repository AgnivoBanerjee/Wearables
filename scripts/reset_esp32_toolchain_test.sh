#!/usr/bin/env bash
#
# Dev-only helper — NOT part of the demo or the interviewer's setup path.
# Undoes everything scripts/setup_esp32_toolchain.sh installs, so that
# script can be re-tested from a genuinely clean slate every time,
# instead of accumulating partial state (eim already installed, ESP-IDF
# already downloaded, firmware-esp32/build already configured) across
# debugging iterations — which hides real bugs a truly fresh machine
# (like the interviewer's) would actually hit.
#
# Removes, BY DEFAULT (no flag needed):
#   - eim itself (brew uninstall)
#   - the espressif/eim Homebrew tap (so the tap-trust prompt gets
#     re-tested too, not just skipped because it's already trusted)
#   - firmware-esp32/build, sdkconfig, sdkconfig.old (so `idf.py
#     set-target`/`build` run for real instead of doing an incremental
#     no-op against leftover config)
#
# Deliberately does NOT remove ~/.espressif (the ESP-IDF checkout,
# toolchain, and Python venv) by default — that's a multi-GB download,
# it's Espressif's own well-tested install path rather than anything
# this project wrote, and every real bug found so far (the Homebrew
# tap-trust gate, wrong `eim install` flags, missing system prereqs) was
# in the wrapper logic around it, not in ESP-IDF itself. Re-running
# `eim install` against an already-present ESP-IDF should detect it and
# skip re-downloading, which still exercises the script's own logic
# without paying for a full re-download every iteration.
#
# Pass --full to ALSO wipe ~/.espressif, for one truly from-zero test
# before it matters for real (e.g. once before showing this to the
# interviewer) — not meant to be run on every debugging iteration.
#
# Safe to run repeatedly. Asks for confirmation first since it's destructive.

set -euo pipefail

FULL=false
for arg in "$@"; do
  if [ "$arg" = "--full" ]; then
    FULL=true
  fi
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
FW_DIR="$REPO_ROOT/firmware-esp32"

echo "This will remove, if present:"
echo "  - eim (brew uninstall + untap espressif/eim)"
echo "  - $FW_DIR/build"
echo "  - $FW_DIR/sdkconfig"
echo "  - $FW_DIR/sdkconfig.old"
if [ "$FULL" = true ]; then
  echo "  - ~/.espressif (entire ESP-IDF install: toolchain + Python venv — will force a full re-download, --full was passed)"
else
  echo "  - (leaving ~/.espressif alone — pass --full to also wipe it for a true from-zero test)"
fi
echo
read -r -p "Continue? [y/N] " confirm
if [[ "$confirm" != "y" && "$confirm" != "Y" ]]; then
  echo "Aborted — nothing removed."
  exit 0
fi

if command -v brew >/dev/null 2>&1; then
  brew uninstall eim 2>/dev/null || echo "  (eim not installed via brew — skipping)"
  brew untap espressif/eim 2>/dev/null || echo "  (espressif/eim tap not present — skipping)"
fi

rm -rf "$FW_DIR/build" "$FW_DIR/sdkconfig" "$FW_DIR/sdkconfig.old"

if [ "$FULL" = true ]; then
  rm -rf "$HOME/.espressif"
fi

echo
echo "Done. Run scripts/setup_esp32_toolchain.sh now to test."
