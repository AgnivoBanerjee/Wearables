#!/usr/bin/env bash
#
# Starts the whole M1+M2 demo stack — firmware simulator, backend, companion
# app — with one command, and stops all three cleanly on Ctrl-C (or any exit).
# See docs/11_Milestone_2_Explained.md §7 for the manual, three-terminal
# version of this same demo and what to click through once it's running.
#
# Requires the one-time setup in README.md ("Environment setup") to already
# be done: firmware-simulator/.venv, backend/.venv, companion-app/node_modules,
# and both .env files must already exist.

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PIDS=()

cleanup() {
  echo
  echo "Stopping demo — shutting down firmware simulator, backend, and companion app..."

  for pid in "${PIDS[@]:-}"; do
    kill -0 "$pid" 2>/dev/null && kill -TERM "$pid" 2>/dev/null
  done

  # give each process a moment to shut down cleanly, then force any stragglers
  for pid in "${PIDS[@]:-}"; do
    for _ in $(seq 1 25); do
      kill -0 "$pid" 2>/dev/null || break
      sleep 0.2
    done
    kill -0 "$pid" 2>/dev/null && kill -KILL "$pid" 2>/dev/null
  done

  echo "All stopped."
}
trap cleanup INT TERM EXIT

echo "Starting firmware simulator (ws://localhost:8765)..."
(cd "$ROOT/firmware-simulator" && exec .venv/bin/python -m delivery.cli) &
PIDS+=("$!")

sleep 1

echo "Starting backend (http://localhost:8000)..."
# --host 0.0.0.0, not the default 127.0.0.1: a real device (companion-app-native
# on a physical phone) reaches this over the LAN, not loopback -- uvicorn's
# default silently only accepts connections from this machine itself, which
# would make the backend unreachable from a phone with no error to explain why.
(cd "$ROOT/backend" && exec .venv/bin/uvicorn delivery.main:app --host 0.0.0.0 --port 8000) &
PIDS+=("$!")

sleep 1

echo "Starting companion app (http://localhost:5173)..."
(cd "$ROOT/companion-app" && exec ./node_modules/.bin/vite) &
PIDS+=("$!")

echo
echo "All three running — open http://localhost:5173"
echo "Press Ctrl-C here to stop everything."
echo

wait
