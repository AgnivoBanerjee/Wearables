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
| Wearable Activity (custom) | (same service) | Device Status | `6e400003-...` | Read, Notify | 1 byte, uint8 enum (0=IDLE, 1=ADVERTISING, 2=CONNECTED, 3=STREAMING, 4=RECONNECTING) |
| Wearable Activity (custom) | (same service) | Control Point | `6e400004-...` | Write, Write Without Response, Notify | protobuf-encoded `ControlCommand`/`ControlResponse` (`proto/control.proto`, added 2026-07-31 — see §4.5), mirroring the "control point" pattern used by real BLE profiles like Cycling Power's, rather than inventing a bespoke command channel |

Reusing the standard Heart Rate and Battery services isn't just convention-following — it means a real BLE mobile stack's built-in HR/Battery service handling could talk to this profile with zero custom parsing for those two characteristics; only the custom Activity service needs bespoke code, which is realistic (this is exactly how real fitness wearables mix standard and vendor-specific services).

### 4.2 Encoding and framing

Real BLE ATT payloads are small — the default MTU is 23 bytes (20 usable after the 3-byte ATT header), negotiable up to 247 bytes on BLE 4.2+/5. That constraint is real even in simulation, so payloads are **packed binary, not JSON** — every characteristic above fits in 1–6 bytes, comfortably under even the un-negotiated 20-byte limit, and the simulator's mock transport enforces the same MTU ceiling so a payload that wouldn't fit over real BLE can't silently work in simulation either.

### 4.3 Notify vs. Control Point (reliability)

Heart Rate, Step Count, Battery, and Device Status use **Notify** (fire-and-forget, no client acknowledgement) — the correct real-world choice for high-frequency telemetry, since Indications (which require ack) add latency and power cost that don't pay for themselves on data that's naturally lossy anyway (a missed HR sample doesn't matter; the next one arrives in a second). The **Control Point** characteristic uses **Write** for the same reason real profiles do: commands (`set_playback_speed`, `request_sync`) need a response, so they get one explicit request/response exchange rather than being folded into the notify stream.

Because Notify has no delivery guarantee, each notification carries a monotonically increasing per-characteristic sequence number. Nothing recovers a dropped sample (that's inherent to BLE, not a bug to fix), but a consumer — the SDK, concretely — can detect a gap (`missed_count`) and expose it, which is the honest, real-world-accurate behavior rather than pretending delivery is guaranteed.

### 4.4 Connection parameters (modeled, not deeply implemented)

The simulator models the state transitions real connection-parameter negotiation would drive (see `domain/state_machine.py`), with illustrative defaults worth documenting even though the radio layer is mocked: connection interval ~30–50ms (balances live-view latency against power draw), advertising interval backing off while `IDLE`/`ADVERTISING` (saves power when no phone is nearby), no slave-latency/supervision-timeout tuning beyond noting where it would plug in.

### 4.5 Control Point opcodes

`set_playback_speed` (multiplier param), `request_sync` (flush buffer), `ota_stub` (accept a fake version string, report "updated" — placeholder for real OTA/DFU, not implemented), `set_activity_mode` (force Workout/Rest/Sleep, the live demo's Activity buttons).

**Wire format updated 2026-07-31**: Control Point's payload is now `proto/control.proto` — a real protobuf schema — rather than this module's own hand-packed `[opcode][params]` layout. Three independent implementations compile against it: `firmware-esp32/main/adapters/ble_gatt_profile.c` (nanopb, C, the real hardware), `sdk/src/adapters/protocol.js` (protobufjs, JS), and this simulator's own `adapters/gatt_codec.py` (the standard `protobuf` package, `control_pb2.py`). The Python simulator needed this update specifically because `MockTransport.js` shares the SDK's Control Point encoders with the two real-BLE transports — there's no separate "mock wire format" anymore for this one characteristic. Heart Rate, Battery, Step Count, and Device Status are deliberately unchanged (still hand-packed) — see `proto/control.proto`'s own header comment and `docs/15_BLE_SDK_Deep_Dive.html` §13 for the full scope rationale and the real MTU-budget tradeoff this migration surfaced.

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

## 9. Real hardware port (`firmware-esp32/`, started 2026-07-29)

**Why:** interviewer feedback after the M1–M3 demo — the mocked-transport approach (§2, a WebSocket standing in for BLE) wasn't enough. He wants a real Bluetooth implementation, genuine understanding of the full BLE connection lifecycle and every event in it, and the SDK specifically to own all BLE logic end to end.

**Target:** ESP32-C6 (RISC-V, Bluetooth LE 5.3, also Wi-Fi 6 + 802.15.4 — both unused here, the BLE radio is the only one this project touches). Chosen over the C3 originally scoped, once real hardware was actually being procured. Framework: **ESP-IDF + NimBLE** (not the Arduino framework, and not Bluedroid) — NimBLE is the smaller-footprint, BLE-only host stack ESP-IDF's own peripheral examples (`bleprph`, `blehr`) are built on, and the more credible answer to "real BLE implementation" than the higher-level Arduino BLE library. NimBLE is ported for the C6 the same as the C3; no protocol or GATT-server code changes needed for the swap, only toolchain target and pin/board notes (§9.1).

**Same protocol, real transport.** `firmware-esp32/` implements the *exact* GATT profile already specified in §4 — same UUIDs (standard Heart Rate 0x180D/0x2A37, Battery 0x180F/0x2A19, custom Wearable Activity service `6e400001-...` with Step Count/Device Status/Control Point), same byte layouts, same MTU=20 ceiling, same Control Point opcodes — over NimBLE's real `ble_gatts_add_svcs`/`ble_gap_adv_start`/`ble_gatts_notify_custom` APIs instead of a WebSocket. One real difference, not a bug: the mock transport's `gatt_codec.py` prefixes every message with a 1-byte characteristic ID (§4.2) because it multiplexes every characteristic over one socket — real BLE never needs that, since ATT already identifies a notification by which handle it arrived on.

Structure mirrors the clean-architecture convention used everywhere else in this project, translated to embedded C: `domain/models.h`/`control.h` (plain structs, no framework knowledge), `adapters/ble_gatt_profile.c` (this project's actual GATT profile — UUIDs, byte layouts, opcodes — built on top of the reusable `components/ble_peripheral_sdk/` component; see "Reusable BLE peripheral SDK" below), `application/sampling.c` (periodic tick + Control Point handling), `main.c` (composition root). Reference pattern (service tables, access callbacks, the GAP event switch) originally taken from ESP-IDF's own `bleprph`/`blehr` examples rather than guessed, including the custom 128-bit UUID declaration convention (`BLE_UUID128_INIT` + `&x.u`, verified against `bleprph`'s `gatt_svr.c`).

**Production data generation, ported (2026-07-30):** the placeholder flagged below has been closed. Three new domain files carry the real signal/state models over from Python, algorithm-for-algorithm rather than copied (a microcontroller can't run Python — same "two independent implementations of one shared spec" relationship §4.2's codec duplication already established):
- **`domain/waveform.h`/`.c`** ports `WaveformGenerator` (baseline-with-jitter, probabilistic activity epochs with a triangular ramp, exponential smoothing) and `StepCadenceModel` (cadence with a fractional-accumulator, same technique as the Python original, for clean non-integer steps-per-tick) from `firmware-simulator/domain/waveform.py`. One disclosed divergence: the PRNG is xorshift32, not Python's Mersenne Twister — only the *shape* of the signal needs to match (baseline range, activity chance, ramp profile, jitter, smoothing factor), not a bit-identical sequence, so this was a deliberate choice, not an oversight.
- **`domain/state_machine.h`/`.c`** ports the exact legal-transition table from `firmware-simulator/domain/state_machine.py`, with one addition over the wire enum in `domain/models.h`: a `CONN_STATUS_DISCONNECTED` value for the transitional state a connection passes through but that's never itself notified over BLE (same invariant the Python original keeps — always transition on to RECONNECTING before emitting status).
- **`domain/buffer.h`/`.c`** ports `ReadingBuffer` as a fixed-capacity (500-entry), drop-oldest ring buffer of a tagged union (C has no generics; the Python buffer holds a mix of reading types in arrival order, so this is the direct equivalent, not a simplification).

`application/sampling.c` now wires all three together: real buffering while disconnected, flushed in order on reconnect (mirroring `SamplingUseCase._publish_or_buffer` exactly), and a real `REQUEST_SYNC` handler (previously a stub) that actually flushes the buffer. This also closed a gap found during review but not previously listed here: a device-status notify function existed from the start but was never called anywhere — the GATT adapter gained a `connection_event_handler_t` callback (mirroring the existing `control_write_handler_t` pattern) so the GAP layer's real connect/disconnect events now drive the state machine and real status notifications, the same relationship the Python simulator's transport adapter has to `on_client_connected()`/`on_client_disconnected()`.

**Build verification:** this data-generation port is the first ESP32 C code in this project actually compiler-verified rather than just reviewed against reference examples — `idf.py build` was run directly against the real, already-installed ESP-IDF toolchain (§9.1) and caught one genuine bug (`strncpy` truncating a message into the Control Point response buffer tripped `-Werror=stringop-truncation`; fixed by switching every fixed Control Point response string to `snprintf`), then produced a clean build.

**Live hardware verification, 2026-07-31 — full chain proven end to end.** This project's own GATT/GAP server, not just a reference example, was flashed to a real ESP32-C6 and connected to from `companion-app-native` running on a physical iPhone over real Bluetooth: advertising, scan-match-by-name, connect, service discovery, all five characteristic subscriptions, and live-streaming heart rate + step count notifications all confirmed working, with the app's connection-status pill correctly reaching "Connected."

One real bug surfaced and fixed during this pass, at the GATT declaration level: the Device Status characteristic (`device_status_chr_uuid`) was declared `BLE_GATT_CHR_F_NOTIFY` only, even though a read callback and a `last_device_status` snapshot already existed specifically to serve a read (only Battery had actually been given `BLE_GATT_CHR_F_READ`). This mattered because of a genuine timing race in the connection lifecycle: `BLE_GAP_EVENT_CONNECT` fires `connection_event_handler()` synchronously as soon as the link is up, driving CONNECTED→STREAMING and a device-status notification immediately — before any central has had time to enable that characteristic's notifications, so NimBLE silently drops the one status transition every session actually depends on. `BleTransportNative.js`'s fix (a one-time read of that characteristic right after subscribing, §9 of `12_Technical_PRD_SDK.md`) needed a matching firmware fix: adding `BLE_GATT_CHR_F_READ` to the characteristic's flags (§4.1's table updated accordingly). Confirmed live: the read was rejected with "Reading is not permitted" before the fix, succeeded and correctly reported STREAMING after.

**Reusable BLE peripheral SDK, extracted 2026-07-31** (`components/ble_peripheral_sdk/`). Prompted by the interviewer explicitly asking to see a custom BLE SDK in the project — the client-side one (`sdk/`, §9 of `12_Technical_PRD_SDK.md`) already existed, but a firmware-side one didn't: every NimBLE GAP/GATT boilerplate line lived directly in this project's own product-specific adapter, with no reusable layer a second BLE peripheral product could link against unmodified.

Reviewed against a real, in-production multi-product BLE peripheral SDK (a company's own firmware-side stack, not a public reference) before writing this, not designed in a vacuum. What that reference does that this component deliberately does *not* copy, and why: its peripheral-role GATT table is a fixed, generic two-characteristic pipe (a write-only "Request" characteristic and a notify-only "Response" characteristic) with all real protocol semantics pushed into a transport-agnostic message-handler layer above GATT — the right reuse strategy for a product line where nobody expects a generic BLE scanner to recognize the device, but adopting it here would throw away exactly what this project's own brief weights heavily: a real, standards-aware GATT profile with meaningful per-characteristic properties (reusing BLE SIG's Heart Rate/Battery services, real Notify/Write/Read semantics). So `ble_peripheral_sdk` stays data-driven over an arbitrary, rich characteristic set — an array of services/characteristics with real UUIDs and properties, passed in by the product at init time — rather than hardcoding one generic pipe. Also **not** adopted, and why: central-role scaffolding (this firmware never plays that role, so building it now would be reuse with zero current consumer), and extended advertising/manufacturer-data/transmit-power-reporting/Secure-Connections pairing (all genuine production needs the reference has that this single, close-range demo device doesn't — a real, deliberate scope gap, not an oversight).

Two concrete improvements **were** adopted directly from that reference: explicit rejection of a second simultaneous connection attempt (`ble_gap_terminate(new_conn, BLE_ERR_CONN_LIMIT)`) rather than relying only on the build-time `CONFIG_BT_NIMBLE_MAX_CONNECTIONS=1` ceiling — previously a second connect event would have silently overwritten this project's single tracked `conn_handle` with no graceful rejection; and logging the actual negotiated connection parameters via `ble_gap_conn_find()` on every connect and `CONN_UPDATE` event, not just a bare status code — which is what let the connection-interval-widening feature's real effect (`conn_itvl=24` at connect → `96` a few seconds later) actually be confirmed live rather than assumed.

The split: `components/ble_peripheral_sdk/` (generic — NimBLE host/GAP bring-up, advertising, the GAP event switch, a config-driven GATT-table builder, a generic per-characteristic read/write dispatcher, the connection-interval-widening mechanism) has zero knowledge of what a "heart rate" or a "Control Point" is. `main/adapters/ble_gatt_profile.c` (renamed from `ble_gatt_server.c`) is this project's actual GATT profile — the UUIDs, byte layouts, and Control Point opcode handling — built entirely against the SDK's public header. A second, different BLE peripheral product would replace only that one file.

Re-verified live after the refactor, not just rebuilt: reconnect (including the disconnect-buffering flush), MTU negotiation, all five characteristic subscriptions, the connection-interval-widening request, and a real Control Point write/notify round-trip (the phone app's Activity-mode buttons) all confirmed working end to end against the same physical ESP32-C6 and iPhone.

**Control Point migrated to protobuf, 2026-07-31** (prompted by the interviewer's explicit ask to see a real protobuf schema defined and used). `proto/control.proto`, a new schema at the repo root, replaces the hand-rolled `[opcode][params]` layout for this one characteristic only — Heart Rate/Battery/Step Count/Device Status stay exactly as they were (either BLE-SIG-mandated formats or fixed-shape payloads too small to benefit; see the `.proto` file's own header comment for the full scope reasoning). Three independent implementations compile against it, same "one spec, several independent codecs" principle as the rest of this project: `firmware-esp32/main/adapters/ble_gatt_profile.c` (nanopb — a no-heap-allocation C protobuf runtime suited to an embedded target, vendored as `components/nanopb/`), `sdk/src/adapters/protocol.js` (protobufjs), and this simulator's own `adapters/gatt_codec.py` (the standard `protobuf` Python package). `ble_gatt_profile.c`'s `write_control_point` callback still translates the decoded protobuf message back into this project's pre-existing `(control_opcode_t, raw params)` shape before calling `application/sampling.c`'s handler — domain and application are completely untouched by this migration, exactly as clean architecture predicts for a pure wire-format swap.

One real, non-trivial tradeoff surfaced during the migration, not glossed over: protobuf's own per-field tag/length overhead meant the same 20-byte MTU ceiling this project targets forced `domain/control.h`'s `CONTROL_RESULT_MESSAGE_MAX` down from 16 characters to 11 — and the final number also had to satisfy GCC's `-Wformat-truncation` proof for a `uint16_t`'s full worst-case digit count, not just the MTU ceiling, which took two rounds of real byte-math (documented in `proto/control.options`) to land correctly, including shortening one response string's label (`"sync=%u"`, not `"flushed=%u"`) to make both constraints satisfiable at once. Full writeup, including the two real bugs this surfaced (a Hermes/protobufjs `TextDecoder` gotcha, and a self-caught regression in the mock demo path since `MockTransport.js` shares the SDK's Control Point encoders): `docs/15_BLE_SDK_Deep_Dive.html` §13.

### 9.1 Toolchain setup

Automated, path-agnostic (works regardless of where the repo is cloned or whose machine it's on): `./scripts/setup.sh --esp32` (macOS/Linux) or `.\scripts\setup_esp32_toolchain.ps1` (Windows, PowerShell only — see README's "ESP32 hardware toolchain" section). Both install [Espressif's ESP-IDF Installation Manager](https://docs.espressif.com/projects/idf-im-cli/en/latest/installation.html) (`eim`), the toolchain for the target chip, and do a first `idf.py build` of `firmware-esp32/` — the exact sequence below, verified by hand first against a real ESP32-C6 board before being scripted.

Manual steps, if troubleshooting or running by hand (macOS/Linux):

```bash
brew tap espressif/eim
brew install eim
eim -n true                  # installs latest stable ESP-IDF, headless

# eim list shows the actual install path — e.g. ~/.espressif/v6.0.2/esp-idf.
# `eim install` alone was NOT enough in practice: idf.py failed with
# "Python virtual environment ... not found" until the target's own
# install.sh was run explicitly, so don't skip this step:
~/.espressif/<version>/esp-idf/install.sh esp32c6
source ~/.espressif/<version>/esp-idf/export.sh

cd firmware-esp32
idf.py set-target esp32c6
idf.py build                 # no hardware needed for this step
idf.py -p <PORT> flash monitor   # once the board is connected; Ctrl-] to exit monitor
```

`<PORT>` is the board's USB serial device (e.g. `/dev/cu.usbserial-...` or `/dev/cu.usbmodem...` — `ls /dev/cu.*` before and after plugging in to spot it). ESP32-C6 dev boards commonly have two USB-C ports: one labeled "USB" wired straight to the chip's built-in USB-Serial/JTAG peripheral (no driver needed, and the one to use for `idf.py flash monitor`), and one labeled "UART" going through a separate USB-to-UART bridge chip (needs a driver, e.g. CP210x). Confirmed working against a real board: flashed Espressif's own `blehr` example, connected to it live via a phone BLE scanner app (LightBlue), advertising as `nimble-blehr` with a real Bluetooth MAC and a notifying Heart Rate characteristic.

### 9.2 Real-world BLE test plan (once flashed)

The whole point of the real-hardware port is being able to run these — none of them mean anything against the mock WebSocket transport. Each maps to a specific GAP event already logged in `components/ble_peripheral_sdk/ble_peripheral_sdk.c`'s event switch (the generic GAP plumbing this project's product-specific `ble_gatt_profile.c` is built on):

1. **Normal connection lifecycle** — connect from the SDK, confirm `BLE_GAP_EVENT_CONNECT` (status=0), subscribe to a characteristic and confirm `BLE_GAP_EVENT_SUBSCRIBE` fires with the right `attr_handle`, confirm notifications arrive.
2. **Device moves out of range** — walk away with the ESP32 (or the laptop) until the link drops. Expect `BLE_GAP_EVENT_DISCONNECT` with `reason` indicating a supervision timeout (`BLE_HS_ETIMEOUT` — the connection supervision timer expired with no packets getting through), not an explicit-disconnect reason. This is the event that actually distinguishes "moved out of range" from "central disconnected on purpose."
3. **2.4GHz interference** — BLE, Wi-Fi, and microwave ovens all share the 2.4GHz band. Run a Wi-Fi-heavy task (large download, `iperf3` saturating a nearby 2.4GHz AP) or literally run a microwave oven near the devices, and watch for the same supervision-timeout disconnect, or `BLE_GAP_EVENT_CONN_UPDATE` firing as the link renegotiates connection parameters under marginal conditions — logged specifically so this is visible during this test, not silently absorbed.
4. **Device turns off (power loss)** — unplug/power down the ESP32. If it has time to react, a clean disconnect may reach the central before power fully cuts; more often this looks identical to the range/interference case from the central's side — a supervision timeout, since the peripheral simply stops responding with no chance to send a disconnect indication first. Worth confirming both are handled by the same reconnect-backoff logic, not two different code paths.
5. **Reconnection after any of the above** — confirm advertising resumes (`BLE_GAP_EVENT_ADV_COMPLETE` → `start_advertising()` in the adapter) and a fresh `BLE_GAP_EVENT_CONNECT` fires once back in range/powered on, with the SDK's own reconnect-backoff picking it up without manual intervention.

**Test 1 (normal connection lifecycle) is now verified for real** (2026-07-31, §9's "Live hardware verification" above): connect, subscribe, and live notifications all confirmed working from `companion-app-native` on a physical iPhone. Tests 2–5 (range/interference/power-loss/reconnect) still belong here once run for real — not yet attempted.
