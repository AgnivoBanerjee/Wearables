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

## 4. BLE protocol design (GATT profile)

**Revised 2026-07-16** — the real assignment brief bolds "BLE communication protocol" and lists BLE protocol design as a top evaluation criterion, so this section replaces what was originally a cosmetic JSON contract with a genuinely specified GATT profile. The radio itself stays mocked (a local transport carries the bytes instead of an antenna) — the brief explicitly allows that — but the profile, encoding, and framing below are the real design, not a placeholder.

### 4.1 Services and characteristics

Two standard BLE SIG services are reused where they fit (no reason to invent a proprietary shape for something already standardized), plus one custom service for what BLE doesn't have a standard characteristic for:

| Service | UUID | Characteristic | UUID | Properties | Payload |
|---|---|---|---|---|---|
| Heart Rate | `0x180D` (standard) | Heart Rate Measurement | `0x2A37` (standard) | Notify | 1 flags byte + 1 byte HR value (uint8, BLE SIG format when HR ≤ 255 bpm) |
| Battery | `0x180F` (standard) | Battery Level | `0x2A19` (standard) | Read, Notify | 1 byte, uint8 percentage (0–100) |
| Wearable Activity (custom) | `6e400001-b5a3-f393-e0a9-e50e24dcca9e` | Step Count | `6e400002-...` | Notify | 4 bytes cumulative (uint32 LE) + 2 bytes delta (int16 LE) |
| Wearable Activity (custom) | (same service) | Device Status | `6e400003-...` | Notify | 1 byte, uint8 enum (0=IDLE, 1=ADVERTISING, 2=CONNECTED, 3=STREAMING, 4=RECONNECTING) |
| Wearable Activity (custom) | (same service) | Control Point | `6e400004-...` | Write | opcode byte + opcode-specific params (mirrors the "control point" pattern used by real BLE profiles like Cycling Power's, rather than inventing a bespoke command channel) |

Reusing the standard Heart Rate and Battery services isn't just convention-following — it means a real BLE mobile stack's built-in HR/Battery service handling could talk to this profile with zero custom parsing for those two characteristics; only the custom Activity service needs bespoke code, which is realistic (this is exactly how real fitness wearables mix standard and vendor-specific services).

### 4.2 Encoding and framing

Real BLE ATT payloads are small — the default MTU is 23 bytes (20 usable after the 3-byte ATT header), negotiable up to 247 bytes on BLE 4.2+/5. That constraint is real even in simulation, so payloads are **packed binary, not JSON** — every characteristic above fits in 1–6 bytes, comfortably under even the un-negotiated 20-byte limit, and the simulator's mock transport enforces the same MTU ceiling so a payload that wouldn't fit over real BLE can't silently work in simulation either.

### 4.3 Notify vs. Control Point (reliability)

Heart Rate, Step Count, Battery, and Device Status use **Notify** (fire-and-forget, no client acknowledgement) — the correct real-world choice for high-frequency telemetry, since Indications (which require ack) add latency and power cost that don't pay for themselves on data that's naturally lossy anyway (a missed HR sample doesn't matter; the next one arrives in a second). The **Control Point** characteristic uses **Write** for the same reason real profiles do: commands (`set_playback_speed`, `request_sync`) need a response, so they get one explicit request/response exchange rather than being folded into the notify stream.

Because Notify has no delivery guarantee, each notification carries a monotonically increasing per-characteristic sequence number. Nothing recovers a dropped sample (that's inherent to BLE, not a bug to fix), but a consumer — the SDK, concretely — can detect a gap (`missed_count`) and expose it, which is the honest, real-world-accurate behavior rather than pretending delivery is guaranteed.

### 4.4 Connection parameters (modeled, not deeply implemented)

The simulator models the state transitions real connection-parameter negotiation would drive (see `domain/state_machine.py`), with illustrative defaults worth documenting even though the radio layer is mocked: connection interval ~30–50ms (balances live-view latency against power draw), advertising interval backing off while `IDLE`/`ADVERTISING` (saves power when no phone is nearby), no slave-latency/supervision-timeout tuning beyond noting where it would plug in.

### 4.5 Control Point opcodes

`set_playback_speed` (multiplier param), `request_sync` (flush buffer), `ota_stub` (accept a fake version string, report "updated" — placeholder for real OTA/DFU, not implemented).

## 5. Non-functional requirements

- Must run standalone (no dependency on the app or backend being up) so it can be demoed/tested in isolation.
- Config-driven (device ID, playback speed, RNG seed) via a simple config file or CLI flags.
- Logs state transitions and buffered/flushed counts — useful both for debugging and for showing "this behaves like real firmware" during the interview demo.

## 6. Upgrade path (only if time permits)

1. Swap the mocked transport for a real BLE peripheral (BlueZ on Linux, or a BLE emulator) carrying the *same* GATT profile from §4 — the profile doesn't change, only what carries its bytes.
2. Port the state machine and sampling loop to C on Zephyr RTOS, run under QEMU or Renode.
3. If a physical dev board becomes available (e.g., nRF52, ESP32), flash the same logic — this is the point where "simulated" becomes "real," and it should require no changes above the firmware layer.

## 7. Out of scope (v1)

Real radio layer, real OTA/DFU, SpO2 waveform, sleep-stage classification (accel stillness windows are computed downstream in analytics, not on-device, for v1), connection-parameter negotiation beyond the illustrative defaults in §4.4.

## 8. Power and memory considerations

Required by the real assignment brief's design-doc expectations; documented here since firmware is where both actually bite on a real device, even though this simulator runs on a laptop, not a coin-cell MCU.

**Power-aware design:**
- **Sampling rate is the main lever.** Heart rate at 1Hz is already a compromise — real PPG sensors draw meaningful current per sample, so production firmware would likely drop to on-demand or lower-frequency sampling when the wearer is stationary (detectable from the accelerometer) and only sample at full rate during activity. Not implemented in v1 (out of scope, since it doesn't change the demo), but it's the first thing a real firmware team would tune, and is called out here so the trade-off is explicit rather than silently absent.
- **Notify over Indicate (§4.3) is itself a power decision**, not just a reliability one — every Indicate requires an extra radio round-trip for the client's ack, which costs current the notify-based telemetry characteristics don't spend.
- **Advertising/connection interval trade-offs (§4.4)** are the classic BLE power lever: shorter intervals mean lower latency and more radio wake-ups (more power); longer intervals save power at the cost of a laggier connection. The defaults chosen favor a responsive live-view demo over battery life, which is the right trade-off for a demo device, not necessarily for a shipped one — worth saying explicitly rather than leaving the reader to assume no trade-off was considered.
- **Low-battery behavior:** `BatteryLevel.is_low` (≤15%) exists as a domain concept now but doesn't yet change sampling behavior — the honest next step (not built) would be dropping to a reduced-telemetry mode below a threshold, mirroring how real wearables cut non-essential radio/sensor activity near empty.

**Memory considerations:**
- **`ReadingBuffer` is a bounded ring buffer by design, not by accident** — a real MCU has kilobytes of RAM, not gigabytes, so any buffer needs a hard cap and an explicit drop policy (oldest-dropped here) rather than growing unbounded while disconnected. The cap is small enough that, translated to a real device, it would cost well under a kilobyte of RAM even on a modest MCU.
- **No dynamic/unbounded allocation in the domain layer** — value objects are fixed-shape (dataclasses with a known field set), and the buffer is fixed-capacity. This is Python standing in for a discipline that matters far more in C, where unbounded allocation on a memory-constrained MCU is a real failure mode, not just a style preference — the simulator's structure is deliberately shaped to port cleanly to that constraint later, per the firmware-simulator upgrade path in §6.
- **Wire payloads are small on purpose** (§4.2) — 1–6 bytes per characteristic — which matters for real BLE's small MTU, but also means there's no hidden memory cost in buffering or serializing them, even at the bounded buffer's full capacity.
