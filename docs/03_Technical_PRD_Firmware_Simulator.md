# Technical PRD — Firmware / Device Simulator

**Status:** Draft v1
**Related:** [01_Architecture_Overview.md](./01_Architecture_Overview.md), [02_PRD_Master.md](./02_PRD_Master.md)

## 1. Purpose

Stand in for a physical wearable's firmware, structured the way real firmware would be (state machine, sampling loop, data buffering, connection lifecycle), so that the rest of the platform is built against a realistic contract — and so this piece specifically demonstrates firmware thinking even without hardware.

## 2. v1 approach (lean)

A standalone service (recommend **Python**, `asyncio` + `websockets`, for speed of iteration) that:
- Runs its own sampling loop on a fixed tick (e.g., 1 Hz for heart rate, continuous accel-style sampling for steps).
- Implements a small state machine: `IDLE → ADVERTISING → CONNECTED → STREAMING`, with `DISCONNECTED`/`RECONNECTING` handling and a `LOW_BATTERY` flag — mirroring what real BLE peripheral firmware tracks.
- Buffers readings locally (bounded ring buffer) when no client is connected, and flushes on reconnect — the same behavior a real device needs for intermittent connectivity.
- Exposes data over a **GATT-shaped message contract** (see §4) on a WebSocket transport, so swapping the transport for real BLE later doesn't change the message shape or the state machine.

**Why Python for v1, not C:** speed of iteration matters more than realism at this stage, and the state-machine/contract design ports cleanly to C/Zephyr later — the design work isn't wasted, just the syntax changes.

## 3. Data generation model

- **Heart rate:** baseline resting value (e.g., 62–75 bpm) with small continuous jitter, occasional "activity" epochs that ramp HR up over ~30–90 simulated seconds and back down — avoids the "obviously random" look of pure noise.
- **Steps:** cadence-based counter — during "activity" epochs, increment at a realistic step cadence (~1.5–2.5 steps/sec); flat during rest/sleep epochs.
- **Time compression:** support a configurable playback-speed multiplier so a full 24h cycle (activity/rest/sleep epochs) can be demoed in a few minutes without waiting in real time.
- **Determinism:** seedable RNG so a demo run is reproducible.

## 4. Message contract (GATT-shaped)

Even without real BLE, structure messages like GATT characteristic notifications, so the eventual swap is mechanical:

```json
{
  "characteristic": "heart_rate",
  "value": 74,
  "unit": "bpm",
  "device_id": "sim-device-001",
  "ts": "2026-07-15T10:22:31Z"
}
```

Characteristics to support: `heart_rate`, `step_count` (cumulative + delta), `battery_level`, `device_status` (connection state enum).

Control direction (app/cloud → device), mirroring GATT writes: `set_playback_speed`, `request_sync` (flush buffer), `ota_stub` (accept a fake version string and report "updated" — placeholder for real OTA).

## 5. Non-functional requirements

- Must run standalone (no dependency on the app or backend being up) so it can be demoed/tested in isolation.
- Config-driven (device ID, playback speed, RNG seed) via a simple config file or CLI flags.
- Logs state transitions and buffered/flushed counts — useful both for debugging and for showing "this behaves like real firmware" during the interview demo.

## 6. Upgrade path (only if time permits)

1. Swap the WebSocket transport for a real BLE peripheral (BlueZ on Linux, or a BLE emulator), same message contract.
2. Port the state machine and sampling loop to C on Zephyr RTOS, run under QEMU or Renode.
3. If a physical dev board becomes available (e.g., nRF52, ESP32), flash the same logic — this is the point where "simulated" becomes "real," and it should require no changes above the firmware layer.

## 7. Out of scope (v1)

Real radio layer, real OTA/DFU, SpO2 waveform, sleep-stage classification (accel stillness windows are computed downstream in analytics, not on-device, for v1).
