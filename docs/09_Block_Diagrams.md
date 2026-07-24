# Block Diagrams — Data Flow per Module

**Status:** v1
**Related:** [01_Architecture_Overview.md](./01_Architecture_Overview.md), [08_Engineering_Principles_Clean_Architecture.md](./08_Engineering_Principles_Clean_Architecture.md)

Rendered as Mermaid so they display natively once this repo is on GitHub. Each component diagram mirrors the clean-architecture layering from `08_Engineering_Principles_Clean_Architecture.md`: domain → application → adapters, left to right or top to bottom.

## 1. System-level data flow

**Updated 2026-07-16 (M3):** the SDK is now a real box, not a label on the WebSocket link — see §8 for its internals.

**Corrected 2026-07-24:** this diagram previously drew the M4 chain (daily aggregate job, threshold rules, an alerts store, a Trends/Alerts UI) as solid, already-built boxes. None of that exists — only M1–M3 is real (Onboarding + Live screens; `POST /ingest` + `GET /readings`, nothing else). Redrawn below to show only what's built as solid, with the M4 additions as dotted upgrade-path boxes per this doc's own "Reading these diagrams" convention at the bottom.

```mermaid
flowchart LR
    subgraph DEV["Firmware Simulator (Device)"]
        WG["Waveform Generator (domain)"] --> SM["Connection State Machine (domain)"]
        SM --> UC1["Sampling Use Case (application)"]
        UC1 --> SINK["Mock-BLE Sink (adapter)<br/>real GATT profile, mocked radio"]
    end

    SINK -->|"binary GATT payloads<br/>(docs/03 §4)"| SDK

    subgraph SDKX["SDK (sdk/)"]
        SDK["MockTransport (adapter)<br/>owns encode/decode too"] --> WC["WearableClient (application/facade)"]
    end

    WC -->|"typed events: heartRate,<br/>stepCount, batteryLevel, ..."| CONN

    subgraph APPX["Companion App (\"Pulse\")"]
        CONN["wearableClientDeviceConnection<br/>(adapter, wraps WearableClient)"] --> VS["LiveViewState (domain/application)"]
        VS --> UI["Onboarding / Live UI (delivery)"]
    end

    CONN -->|"batched readings, REST"| ING

    subgraph BE["Backend"]
        ING["IngestReadings (application)"] --> REPO[("SQLite/Postgres (adapter)")]
        REPO --> QAPI["GET /readings (delivery)"]
    end

    QAPI -->|"latest-on-load snapshot"| VS

    REPO -.-> AGGJOB["Daily Aggregate Job (M4, not built)"]
    AGGJOB -.-> RULES["Threshold Rules (M4, not built)"]
    RULES -.-> ALERTS[("Alerts Store (M4, not built)")]
    ALERTS -.-> TRENDSUI["Trends / Alerts UI (M4, not built)"]
    TRENDSUI -.-> VS
```

## 2. Firmware simulator — internal blocks

**Updated 2026-07-22 (M3.1):** the wire contract is now the real GATT profile (`docs/03` §4) — binary frames via `gatt_codec.py`, not JSON — and the Control Point write path is real (was a no-op through M1/M2).

**Updated 2026-07-24:** `mock_ble_sink.py` used to import `SamplingUseCase` concretely to call `on_client_connected`/`on_client_disconnected`/`handle_control` — an adapter depending on a concrete application class instead of a port, the same class of gap fixed twice before in the companion app, just running in the reverse direction (adapter → application instead of application → adapter). Fixed by adding a `ConnectionEvents` port; `SamplingUseCase` satisfies it structurally (no inheritance needed, per `Protocol`), and the adapter now type-hints against the port. Diagram below corrected to show both port directions and the real call direction (adapter calls *into* `handle_control` through the port, not the other way around — the old diagram had this backwards too).

**Updated 2026-07-24 (later the same day):** added `SetActivityModeCommand` (opcode `0x04`) — the live demo control panel's Workout/Rest/Sleep buttons. `handle_control` calls `WaveformGenerator.set_forced_mode(mode)` directly, overriding the natural probabilistic activity epochs; `StepCadenceModel` needed no changes at all, since it already reads `waveform.is_active` externally.

```mermaid
flowchart TB
    subgraph Domain
        WGA["Waveform Generator<br/>(HR + step models,<br/>+ set_forced_mode for demo control)"]
        SMA["State Machine<br/>(idle/advertising/connected/streaming)"]
        CTL["Control commands<br/>(SetPlaybackSpeed/RequestSync/<br/>OtaStub/SetActivityMode)"]
    end
    subgraph Application
        SUC["Sampling Use Case<br/>(ticks domain on schedule,<br/>stamps per-characteristic seq,<br/>emits DeviceStatusReading on transitions)"]
        HC["on_client_connected / on_client_disconnected /<br/>handle_control(command) -> ControlResult"]
    end
    subgraph "Ports (interfaces)"
        P1["ReadingsSink<br/>(use case -> adapter)"]
        P2["ClockSource<br/>(+ set_speed, runtime-adjustable)"]
        P3["ConnectionEvents<br/>(adapter -> use case)"]
    end
    subgraph "Adapters (v1 → future)"
        CODEC["gatt_codec.py<br/>(binary encode/decode, MTU=20 enforced)"]
        A1["MockBleReadingsSink (v1)<br/>binary frames + Control Point request/response"]
        A2["BLE Peripheral Sink (future)"]
        A3["Embedded HAL / Zephyr (future)"]
    end

    WGA --> SUC
    SMA --> SUC
    CTL --> HC
    HC -->|"set_forced_mode(mode)"| WGA
    SUC --> P1
    SUC --> P2
    HC -.->|implements| P3
    P1 --> A1
    P1 -.-> A2
    P1 -.-> A3
    A1 --> CODEC
    A1 -->|calls, typed against the port| P3
```

## 3. Companion app — internal blocks

**Corrected 2026-07-24:** this diagram previously showed a stale `WebSocket-to-Simulator (M1)` adapter (retired in M3.3) and a Trends/Alerts screen pair that were never built. Only two screens exist: Onboarding and Live.

```mermaid
flowchart TB
    subgraph "Ports (interfaces)"
        P3["DeviceConnection"]
        P4["BackendClient"]
    end
    subgraph "Adapters (v1 → future)"
        A4["wearableClientDeviceConnection.js<br/>(SDK-backed, since M3.3)"]
        A5["backendClient.js (M2+)"]
        A6["BLE-Central (future, via the SDK's own transport swap)"]
    end
    subgraph "Domain / Application"
        VSA["liveViewState.js<br/>(currentHr, todaySteps, batteryPercent,<br/>connectionStatus, lastUpdated)"]
    end
    subgraph Delivery
        UIA["Onboarding"]
        UIB["LiveScreen<br/>(+ icons.jsx, Sparkline.jsx,<br/>useRecentValues.js — visual redesign, 2026-07-24)"]
    end

    A4 --> P3
    A6 -.-> P3
    A5 --> P4
    P3 --> VSA
    P4 --> VSA
    VSA --> UIA
    VSA --> UIB
```

**M4/Flex, not built:** Trends and Alerts screens (`docs/06_Wireframes.md` §3–4), and the alert-threshold/daily-totals logic they'd need — not part of `liveViewState.js` today, which only ever tracks the latest reading per characteristic.

## 4. Backend — internal blocks

**Corrected 2026-07-24:** this diagram previously showed `/aggregates`, `/alerts`, `ComputeDailyAggregate`, `ListAlerts`, and an `AlertsRepository` — none of that is built, and it contradicted §7 below (the actual M2 model inventory), which already drew the real picture. Brought in line with §7: only `POST /ingest` and `GET /readings` exist.

```mermaid
flowchart TB
    subgraph Delivery
        R1["POST /ingest"]
        R2["GET /readings"]
    end
    subgraph Application
        UC2["IngestReadings"]
        UC3["ListReadings"]
    end
    subgraph Domain
        D1["Entities: Reading, Device"]
        D2["validate_reading<br/>(range/plausibility checks)"]
    end
    subgraph "Ports (interfaces)"
        P5["ReadingsRepository"]
        P6["DevicesRepository"]
    end
    subgraph "Adapters (v1 → future)"
        A7["SQLite (default)"]
        A7B["Postgres (DATABASE_URL swap)"]
        A8["Timestream/InfluxDB (future, M4+)"]
    end

    R1 --> UC2 --> D1 --> P5
    UC2 --> D2
    UC2 --> P6
    R2 --> UC3 --> P5
    P5 --> A7
    P6 --> A7
    A7 -.-> A7B
    P5 -.-> A8
```

**M4/Flex, not built:** `GET /aggregates`, `GET /alerts`, `ComputeDailyAggregate`, `ListAlerts`, an `Alert` entity, threshold rules, an `AlertsRepository` — see `docs/05_Technical_PRD_Backend_Cloud.md` §3–5.

## 5. Worked example — high heart-rate alert (concrete data flow)

**Replaced 2026-07-24:** this section used to trace a >140 bpm alert-threshold feature — entirely hypothetical, since no alert feature exists anywhere in this codebase (it's M4/Flex). Replaced with a real worked example: an actual bug, found live, fixed, and regression-tested (journey log, 2026-07-23) — a non-first client connecting never learned it was connected, even though it was already receiving live telemetry. A truer and more interesting story than a fictional one, and it still traces one event across every layer, which is what this section is for.

A second browser tab opens while the simulator is already `STREAMING` to an existing client.

```mermaid
flowchart LR
    subgraph Bug["The bug, as it shipped"]
        direction LR
        X1["2nd client connects<br/>(Adapter)<br/>MockBleReadingsSink"] --> X2["on_client_connected()<br/>(Application)<br/>gated behind len(clients)==1"]
        X2 -->|"skipped — already streaming"| X3["No DeviceStatusReading<br/>broadcast to this client"]
        X3 --> X4["App UI<br/>(Delivery)<br/>stuck on \"Connecting…\"<br/>despite live HR/steps arriving"]
    end

    subgraph Fix["The fix, verified live"]
        direction LR
        Y1["2nd client connects<br/>(Adapter)<br/>MockBleReadingsSink"] --> Y2["on_client_connected()<br/>(Application)<br/>always emits status now;<br/>only the state transition is guarded"]
        Y2 --> Y3["DeviceStatusReading<br/>(Domain)<br/>broadcast to every client"]
        Y3 --> Y4["gatt_codec.encode_reading<br/>(Adapter) → binary frame"]
        Y4 --> Y5["SDK: decode → 'statusChange'<br/>(Adapter → Application)"]
        Y5 --> Y6["liveViewReducer<br/>(Domain)<br/>connectionStatus: 'connected'"]
        Y6 --> Y7["LiveScreen<br/>(Delivery)<br/>shows \"Connected\" within ~1s"]
    end
```

The regression test (`test_second_client_connecting_while_already_streaming_still_gets_a_status_reading`, `firmware-simulator/tests/unit/test_sampling_use_case.py`) pins the application-layer half of this; the rest was verified live by actually reproducing the scenario — several reconnect attempts landing as clients 1–4, then a brand-new tab as client #5 — rather than trusting the fix in isolation. Same lesson as §6.1 of `docs/14_System_Design_Document.md`: every bug this project found in manual verification passed all automated tests at the time.

## 6. Milestone 1 — concrete domain models (walking skeleton)

Fleshes out §2/§3 with the actual classes/value-objects M1 introduces, and how they carry data across the device ↔ app boundary. This is the model inventory for the walking skeleton specifically — every later milestone adds to it rather than replacing it.

**Superseded 2026-07-23 (M3.3):** `WebSocketDeviceConnection` (below) is retired — the companion app now implements `DeviceConnection` via `wearableClientDeviceConnection.js`, which wraps the SDK's `WearableClient` instead of a raw WebSocket. See §8 for the SDK's internals and `docs/13_Milestone_3_Explained.md` for the full retarget. The `DeviceConnection` port itself also changed shape slightly: `connect(url, ...)` → `connect(deviceId, ...)`, since a real device connection is identified by device, not a transport URL.

```mermaid
flowchart TB
    subgraph FW["Firmware Simulator — domain"]
        HRR["HeartRateReading<br/>(value object: bpm, device_id, ts)"]
        STR["StepReading<br/>(value object: cumulative, delta, device_id, ts)"]
        BLV["BatteryLevel<br/>(value object: percent, device_id, ts)"]
        DST["DeviceStatus<br/>(enum: IDLE/ADVERTISING/CONNECTED/<br/>STREAMING/DISCONNECTED/RECONNECTING)"]
        WG2["WaveformGenerator<br/>(HR model: baseline+jitter+activity epochs)"]
        SC2["StepCadenceModel<br/>(step deltas during activity epochs)"]
        CSM["ConnectionStateMachine<br/>(owns DeviceStatus transitions)"]
        RBF["ReadingBuffer<br/>(bounded ring buffer, oldest-dropped,<br/>used while DISCONNECTED)"]
    end

    subgraph FWA["Firmware Simulator — application"]
        SUC2["SamplingUseCase<br/>(ticks WG2/SC2/CSM, drains RBF on reconnect)"]
        PR1["Port: ReadingsSink"]
        PR2["Port: ClockSource"]
    end

    subgraph FWD["Firmware Simulator — adapters/delivery"]
        WS1["WebSocketReadingsSink (adapter)"]
        CLK["SystemClock / CompressedClock (adapter)"]
        CLI1["CLI entry point (delivery)<br/>device_id, playback speed, RNG seed"]
    end

    WG2 --> SUC2
    SC2 --> SUC2
    CSM --> SUC2
    RBF --> SUC2
    SUC2 --> PR1 --> WS1
    SUC2 --> PR2 --> CLK
    CLI1 --> SUC2

    WS1 -->|"GATT-shaped JSON, one per reading<br/>{characteristic, value, unit, device_id, ts}"| WSC

    subgraph APPA["Companion App — adapters"]
        WSC["WebSocketDeviceConnection (adapter)<br/>implements Port: DeviceConnection"]
    end

    subgraph APPD["Companion App — domain/application"]
        LVS["LiveViewState<br/>(currentHr, todaySteps, batteryLevel,<br/>connectionStatus, lastUpdated)"]
        RED["view-state reducer<br/>(pure: reading message → new LiveViewState)"]
    end

    subgraph APPU["Companion App — delivery"]
        LSC["LiveScreen"]
        CSB["ConnectionStatusBadge"]
        BIN["BatteryIndicator"]
    end

    WSC --> RED --> LVS
    LVS --> LSC
    LVS --> CSB
    LVS --> BIN
```

Notes:
- The four firmware value objects (`HeartRateReading`, `StepReading`, `BatteryLevel`, `DeviceStatus`) are the same shapes that get serialized onto the wire per the GATT-shaped contract in `03_Technical_PRD_Firmware_Simulator.md` §4 — domain owns the shape, the adapter only owns serialization.
- `ReadingBuffer` is domain, not adapter, on purpose: bounded-buffer-with-oldest-dropped is a business rule about acceptable data loss, not an I/O concern — it has no knowledge of WebSockets.
- `LiveViewState` (the reducer, `src/domain/liveViewState.js`) is domain, not application: it's the pure business rule for how a reading updates what's shown (e.g. step_count uses `cumulative`, never `delta`), no I/O or React involved. `src/application/useLiveView.js` is the use-case layer that orchestrates it against the outside world — it imports the domain reducer directly (application→domain is expected) and only takes the true I/O ports (`DeviceConnection`, `BackendClient`) as injected dependencies. Screens (`delivery`) only ever read the resulting state, never the WebSocket directly.

## 7. Milestone 2 — concrete domain models (cloud persistence)

Adds the backend as a real module and extends the companion app with a second adapter. Scope is deliberately narrow: `devices` + `readings` only — `daily_aggregates` and `alerts` (from `05_Technical_PRD_Backend_Cloud.md` §3) are M3's job, not built here.

```mermaid
flowchart TB
    subgraph BED["Backend — domain"]
        RD["Reading<br/>(device_id, characteristic, value, ts)"]
        DV["Device<br/>(id, status, last_seen)"]
        VAL["validate_reading<br/>(range checks per characteristic,<br/>rejects malformed ts)"]
    end

    subgraph BEA["Backend — application"]
        ING["IngestReadings<br/>(validates batch, persists valid readings,<br/>touches Device.last_seen)"]
        LST["ListReadings<br/>(windowed + latest-per-characteristic query)"]
        PR3["Port: ReadingsRepository"]
        PR4["Port: DevicesRepository"]
        PR5["Port: Clock"]
    end

    subgraph BEAD["Backend — adapters/delivery"]
        SQL["SQLAlchemy repositories (v1: SQLite)"]
        AUTH["bearer-token auth dependency"]
        API["FastAPI routes:<br/>POST /ingest, GET /readings"]
    end

    RD --> ING
    DV --> ING
    VAL --> ING
    ING --> PR3 --> SQL
    ING --> PR4 --> SQL
    LST --> PR3
    API --> AUTH --> ING
    API --> LST

    subgraph APPD2["Companion App — domain (new)"]
        BATCH["readingBatcher.js<br/>(accumulates readings,<br/>flush() every ~5s)"]
    end

    subgraph APPB["Companion App — new adapter"]
        BC["backendClient.js<br/>(implements Port: BackendClient)<br/>postReadings, getLatestReadings"]
    end

    BC -->|"POST /ingest (batched)"| API
    BC -->|"GET /readings?limit=1<br/>(on load, per characteristic)"| API
    BATCH --> BC
```

Notes:
- `Reading` here is **not** the same class as the firmware's `HeartRateReading`/`StepReading`/`BatteryLevel` — it's the backend's own, flatter domain entity (a single numeric `value` column per the PRD's `readings` table schema). The companion app's `backendClient` is what translates between the two shapes; the backend never imports anything from `firmware-simulator/`.
- `validate_reading` is domain, not delivery — range-checking is a business rule ("is 312 bpm a real heart rate"), not an HTTP concern. FastAPI/Pydantic only validates request *shape* (types, required fields); `validate_reading` validates request *meaning*.
- `readingBatcher` is domain, not adapter — accumulate-and-flush is a business rule about batching, not an I/O concern, same reasoning as the firmware simulator's `ReadingBuffer` (§6). It's called directly by `application/useLiveView.js` (application→domain, expected), not injected; only `backendClient` (genuine I/O) is injected via a port.

## 8. SDK — internal blocks (Milestone 3, as built)

Folder names below are `sdk/src/`'s actual layout — `domain`/`application`/`adapters`, the same convention as `backend/` and `firmware-simulator/`, not the `protocol/`/`client/`/`transport/` names floated before the SDK was actually built.

**Updated 2026-07-24:** Agnivo spotted that `domain/protocol.js` was doing the same job as `firmware-simulator/adapters/gatt_codec.py` — wire-format encode/decode — while being classified `domain/` here and `adapters/` there. Fixed in two steps: (1) added `domain/models.js`, mirroring `firmware-simulator/domain/models.py` — plain factory functions defining what a decoded reading *means* (`heartRateReading`, `batteryLevelReading`, `stepCountReading`, `statusChangeReading`), with no wire-format knowledge; (2) moved the byte-packing logic to `adapters/protocol.js`, which now constructs `domain/models.js`'s shapes from bytes instead of inventing them inline — the same relationship `gatt_codec.py` has with `domain/models.py`.

That move surfaced a second, sharper issue: `WearableClient` (application) called `decode()`/`encode*()` directly, which was fine while `protocol.js` was `domain/` (application depending on domain is normal) but became application importing a concrete adapter module the moment it moved to `adapters/` — the same class of violation just fixed in `mock_ble_sink.py`, running in the opposite direction. Fixed by pushing wire-format translation entirely into `MockTransport.js`: the `Transport` port now exchanges decoded reading objects and semantic `ControlCommand`s (`{name, params}`), never raw bytes — `WearableClient` doesn't import `protocol.js` or `models.js` at all anymore. This mirrors `mock_ble_sink.py` exactly: the adapter decodes a Control Point write into a domain command *before* calling into the use case; the use case never touches a byte.

**Updated 2026-07-24 (later the same day):** added `encodeSetActivityMode` (opcode `0x04`), mirroring the firmware's new `SetActivityModeCommand` byte-for-byte — the live demo control panel's Workout/Rest/Sleep buttons call `client.sendControl('setActivityMode', { mode })`, which `MockTransport.js`'s `CONTROL_ENCODERS` map routes to this function; `WearableClient` itself needed no changes, since `sendControl` already forwards `{name, params}` generically.

```mermaid
flowchart TB
    subgraph "domain/models.js"
        MDL["heartRateReading / batteryLevelReading /<br/>stepCountReading / statusChangeReading<br/>— the shape of a decoded reading, no wire knowledge"]
    end
    subgraph "adapters/protocol.js"
        DEC["decode(frame) → constructs a domain/models.js shape"]
        ENC["encodeSetPlaybackSpeed / encodeRequestSync /<br/>encodeOtaStub / encodeSetActivityMode → bytes"]
    end
    subgraph "adapters/MockTransport.js"
        MT["MockTransport (v1)<br/>owns the WebSocket + reconnect backoff<br/>+ calls decode/encode — bytes never leave this file"]
        BT["BleTransport (future — Web Bluetooth /<br/>react-native-ble-plx)"]
    end
    subgraph "application/"
        WC2["WearableClient (facade)<br/>connect, on(event, cb), sendControl, disconnect<br/>+ per-characteristic missedCount tracking<br/>— touches no bytes, no protocol.js, no models.js"]
        PT["Port: Transport<br/>connect, disconnect,<br/>write(ControlCommand), onNotification(reading),<br/>onDisconnect"]
    end

    DEC --> MDL
    MT --> DEC
    ENC --> MT
    MT -->|"decoded reading"| PT --> WC2
    WC2 -->|"ControlCommand {name, params}"| PT --> MT
    WC2 -->|"5 typed events"| CONSUMER["Consumer<br/>(companion app, examples/standalone-demo.js, ...)"]
    PT -.-> BT
```

Notes:
- `domain/models.js` imports nothing — pure shape definitions. `adapters/protocol.js` imports `domain/models.js` (the direction the dependency rule expects: adapter depends on domain, never the reverse). `application/WearableClient.js` imports neither — it only knows the `Transport` port's shape.
- Whoever composes the client (the companion app's `delivery/App.jsx`, or `examples/standalone-demo.js`) builds a concrete `MockTransport` and injects it — `WearableClient` never imports `MockTransport` directly, same rule enforced everywhere else in this repo.
- **`onDisconnect` is a real port method, not in the original sketch above**: a socket can drop with no GATT notification to explain it, so `WearableClient` needs a channel for that distinct from decoded readings (`onNotification`). This is why there are two separate emitted events — `'statusChange'` (the device's own reported state, e.g. `STREAMING`/`RECONNECTING`, arriving as a normal decoded notification) and `'disconnected'` (the transport itself lost the socket) — not one conflated signal.
- The M3 demo criterion (`07_Milestone_Plan.md`) — running `WearableClient` from a plain script with no app UI — is `sdk/examples/standalone-demo.js`: this diagram with `Consumer` being a Node script instead of the companion app; nothing else changes, which is the actual proof the abstraction works. Re-verified against a live simulator after this refactor: telemetry, `statusChange`, and a `setPlaybackSpeed(10x)` control round-trip (with the HR ramp visibly speeding up afterward) all still work.
- `ts` on every emitted reading is stamped by `WearableClient` at receipt (`Date.now()`), not decoded from the wire — the GATT profile (`docs/03` §4.1) never encodes a timestamp, matching real BLE.

## Reading these diagrams

Solid arrows are the v1 path; dotted arrows are upgrade-path connections that don't exist yet but show where they'll plug in without touching domain/application code. This is the same lean-v1-then-upgrade table from the architecture doc, just drawn as data flow instead of listed as text.
