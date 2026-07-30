#!/usr/bin/env bash
#
# Installs the ESP-IDF toolchain (via Espressif's own cross-platform
# Installation Manager, "eim") and does a first build of firmware-esp32/
# for a target chip — default esp32c6, the real board this project is
# built against (see docs/03_Technical_PRD_Firmware_Simulator.md §9).
#
# macOS and Linux only. On native Windows (no WSL/Git Bash), use
# setup_esp32_toolchain.ps1 instead — PowerShell is the only shell
# Espressif's own eim tool supports on Windows, so a bash script can't
# drive it there.
#
# Path-agnostic on purpose: this resolves the repo root from its own
# location on disk, never a hardcoded absolute path, so it runs
# identically regardless of where the repo was cloned or whose machine
# it's on (e.g. the interviewer's, not just Agnivo's).
#
# Every step here was verified by hand first, in order, against a real
# ESP32-C6 board — this script automates that exact sequence rather than
# a guessed one. Two real snags found this way, both handled below: (1)
# `eim install` without `-t <target>` left the Python venv/toolchain
# unset up (`idf.py --version` failed with "ESP-IDF Python virtual
# environment ... not found") — fixed by passing `-t` explicitly, with
# the target's own install.sh re-run afterward as a cheap, idempotent
# safety net; (2) `eim`'s own prerequisite auto-install only works on
# Windows, so macOS/Linux system build tools (cmake, ninja, dfu-util)
# are installed here explicitly, not left to eim.

set -euo pipefail

TARGET="${1:-esp32c6}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
FW_DIR="$REPO_ROOT/firmware-esp32"

info() { echo "==> $1"; }

info "Target chip: $TARGET"
info "Firmware project: $FW_DIR"

if [ ! -d "$FW_DIR" ]; then
  echo "ERROR: $FW_DIR not found. Run this script from anywhere inside the Wearables repo — it locates firmware-esp32/ relative to its own path, not a hardcoded one, so the repo just needs to be intact." >&2
  exit 1
fi

# --- 1. System build prerequisites (cmake, ninja, dfu-util) ---------------
# `eim`'s own `-a`/`--install-all-prerequisites` flag explicitly does NOT
# do this on macOS/Linux ("this flag only affects Windows platforms, as
# we do not offer prerequisites for other platforms" — straight from
# `eim install --help`) — so a genuinely fresh Mac/Linux box needs these
# installed ourselves, or the prerequisites check inside `eim install`
# (or the cmake configure step later) fails on a machine that's never
# had ESP-IDF on it before.

if command -v brew >/dev/null 2>&1; then
  info "Installing build prerequisites (cmake, ninja, dfu-util)..."
  brew install cmake ninja dfu-util
fi

# --- 2. Get `eim` (ESP-IDF Installation Manager) onto PATH ----------------

if command -v eim >/dev/null 2>&1; then
  info "eim already installed"
else
  info "Installing eim..."
  if command -v brew >/dev/null 2>&1; then
    # Homebrew works the same way on macOS and Linux (Linuxbrew) — this
    # is the one install path actually verified end-to-end for this
    # project, so it's the only one automated here.
    brew tap espressif/eim
    # Newer Homebrew versions refuse to install from a third-party tap
    # until it's explicitly trusted ("Refusing to load formula ...
    # from untrusted tap") — hit for real on a fresh machine, so trust
    # it proactively rather than letting `brew install` fail on this.
    # `|| true`: harmless if already trusted, or if this Homebrew
    # version predates the trust gate and doesn't have the subcommand.
    brew trust espressif/eim >/dev/null 2>&1 || true
    brew install eim
  else
    cat <<'EOF' >&2
ERROR: Homebrew not found. This script only automates the Homebrew
install path for `eim` (the one verified working for this project).
Install Homebrew first (https://brew.sh) and re-run, or install `eim`
manually per Espressif's own instructions:
  https://docs.espressif.com/projects/idf-im-cli/en/latest/installation.html
then re-run this script — it picks up from wherever `eim` ends up on PATH.
EOF
    exit 1
  fi
fi

# --- 3. Install ESP-IDF itself, scoped to our target chip (headless) ------
# `-n`/`--non-interactive` and `-t`/`--target` are options on the
# `install` subcommand itself, not bare top-level flags on `eim` — the
# exact syntax came from `eim install --help` on the real installed CLI,
# not assumed from (differently-versioned) upstream docs. Passing `-t`
# also means we only download/build tools for this one chip, not every
# chip eim supports.
#
# `eim install` does NOT check "is this already installed, skip it" —
# it tries to git-clone straight into the install path every time, and
# fails loudly if that directory already has a real ESP-IDF checkout in
# it ("refusing to wipe it"). So we check `eim list` ourselves first and
# only call `eim install` if nothing's there yet — the same
# skip-if-already-present pattern scripts/setup.sh already uses for
# venvs/node_modules, and it's what makes this script safe to re-run
# without forcing a multi-GB re-download every time.

EIM_LIST_OUTPUT="$(eim list 2>/dev/null || true)"
# `grep -oE` exits 1 (no error, just "no match") when nothing's
# installed yet — under `set -euo pipefail` that non-zero pipeline exit
# silently kills the whole script unless explicitly swallowed with
# `|| true`. Hit for real: after `eim remove`, this line ran with
# nothing installed and the script died with zero output and zero
# explanation right after the previous step.
IDF_INSTALL_PATH="$(echo "$EIM_LIST_OUTPUT" | grep -oE '\[[^]]+esp-idf\]' | tr -d '[]' | tail -1 || true)"

if [ -n "$IDF_INSTALL_PATH" ]; then
  info "ESP-IDF already installed — skipping eim install"
  echo "$EIM_LIST_OUTPUT"
else
  info "Running eim install -n true -t $TARGET (headless, scoped to $TARGET)..."
  eim install -n true -t "$TARGET"

  EIM_LIST_OUTPUT="$(eim list)"
  echo "$EIM_LIST_OUTPUT"
  IDF_INSTALL_PATH="$(echo "$EIM_LIST_OUTPUT" | grep -oE '\[[^]]+esp-idf\]' | tr -d '[]' | tail -1 || true)"
fi

if [ -z "$IDF_INSTALL_PATH" ]; then
  echo "ERROR: couldn't parse an installed ESP-IDF path out of the 'eim list' output above. Run 'eim list' by hand and check what it reports." >&2
  exit 1
fi

info "Found ESP-IDF at: $IDF_INSTALL_PATH"

# --- 5. Belt-and-suspenders: re-run the target's own install.sh -----------
# In earlier testing, `eim install` alone (without -t) left the Python
# venv/toolchain unset up even though ESP-IDF's source was present —
# idf.py failed with "Python virtual environment ... not found" until
# this was run explicitly. Passing -t above should avoid that, but this
# is cheap and idempotent if everything's already in place, so it stays
# as a safety net rather than trusting -t alone without having re-tested
# the from-scratch case yet.

info "Confirming $TARGET toolchain + Python venv (idempotent if already done by eim install)..."
"$IDF_INSTALL_PATH/install.sh" "$TARGET"

# --- 6. Activate the environment for this script's remaining steps --------

# shellcheck disable=SC1091
source "$IDF_INSTALL_PATH/export.sh"

# --- 7. Build firmware-esp32/ against the real target ---------------------

info "Building firmware-esp32/ for $TARGET..."
cd "$FW_DIR"
idf.py set-target "$TARGET"
idf.py build

echo
info "Done. Toolchain installed, firmware-esp32/ builds clean for $TARGET."
echo
echo "    To flash once a board is connected:"
echo "      cd $FW_DIR"
echo "      idf.py -p <PORT> flash monitor"
echo "    (find <PORT>: 'ls /dev/cu.*' on macOS, 'ls /dev/ttyUSB* /dev/ttyACM*' on Linux — before and after plugging in)"
echo
echo "    To use idf.py in a future new terminal without re-running this script:"
echo "      source \"$IDF_INSTALL_PATH/export.sh\""
