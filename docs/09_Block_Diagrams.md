# Block Diagrams — Data Flow per Module

**Status:** v1
**Related:** [01_Architecture_Overview.md](./01_Architecture_Overview.md), [08_Engineering_Principles_Clean_Architecture.md](./08_Engineering_Principles_Clean_Architecture.md)

Rendered as Mermaid so they display natively once this repo is on GitHub. Each component diagram mirrors the clean-architecture layering from `08_Engineering_Principles_Clean_Architecture.md`: domain → application → adapters, left to right or top to bottom.

## 1. System-level data flow

**Updated 2026-07-16 (M3):** the SDK is now a real box, not a label on the WebSocket link — see §8 for its internals.

```mermaid
flowchart LR
    subgraph DEV["Firmware Simulator (Device)"]
        WG["Waveform Generator (domain)"] --> SM["Connection State Machine (domain)"]
        SM --> UC1["Sampling Use Case (application)"]
        UC1 --> SINK["Mock-BLE Sink (adapter)<br/>real GATT profile, mocked radio"]
    end

    SINK -->|"binary GATT payloads<br/>(docs/03 §4)"| SDK

    subgraph SDKX["SDK (sdk/)"]
        SDK["MockTransport (adapter)"] --> PROTO["protocol/ decode (domain)"]
        PROTO --> WC["WearableClient (application/facade)"]
    end

    WC -->|"typed events: heartRate,<br/>stepCount, batteryLevel, ..."| CONN

    subgraph APPX["Companion App"]
        CONN["DeviceConnection adapter<br/>(wraps WearableClient)"] --> VS["View State (domain/application)"]
        VS --> UI["Live / Trends / Alerts UI (delivery)"]
    end

    CONN -->|"batched readings, REST v1"| ING

    subgraph BE["Backend / Cloud"]
        ING["Ingest Use Case (application)"] --> REPO[("Readings Store (adapter)")]
        REPO --> AGGJOB["Daily Aggregate Job (application)"]
        AGGJOB --> RULES["Threshold Rules (domain)"]
        RULES --> ALERTS[("Alerts Store (adapter)")]
        REPO --> QAPI["Query API (delivery)"]
        ALERTS --> QAPI
    end

    QAPI -->|"trends & alerts"| VS
```

## 2. Firmware simulator — internal blocks

**Updated 2026-07-22 (M3.1):** the wire contract is now the real GATT profile (`docs/03` §4) — binary frames via `gatt_codec.py`, not JSON — and the Control Point write path is real (was a no-op through M1/M2).

```mermaid
flowchart TB
    subgraph Domain
        WGA["Waveform Generator<br/>(HR + step models)"]
        SMA["State Machine<br/>(idle/advertising/connected/streaming)"]
        CTL["Control commands<br/>(SetPlaybackSpeed/RequestSync/OtaStub)"]
    end
    subgraph Application
        SUC["Sampling Use Case<br/>(ticks domain on schedule,<br/>stamps per-characteristic seq,<br/>emits DeviceStatusReading on transitions)"]
        HC["handle_control(command)<br/>-> ControlResult"]
    end
    subgraph "Ports (interfaces)"
        P1["ReadingsSink"]
        P2["ClockSource<br/>(+ set_speed, runtime-adjustable)"]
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
    SUC --> P1
    SUC --> P2
    P1 --> A1
    P1 -.-> A2
    P1 -.-> A3
    A1 --> CODEC
    HC --> A1
```

## 3. Companion app — internal blocks

```mermaid
flowchart TB
    subgraph "Ports (interfaces)"
        P3["DeviceConnection"]
        P4["BackendClient"]
    end
    subgraph "Adapters (v1 → future)"
        A4["WebSocket-to-Simulator (M1)"]
        A5["REST-to-Backend (M2+)"]
        A6["BLE-Central (future)"]
    end
    subgraph "Domain / Application"
        VSA["View State<br/>(alert thresholds, daily totals)"]
    end
    subgraph Delivery
        UIA["Live Screen"]
        UIB["Trends Screen"]
        UIC["Alerts Screen"]
    end

    A4 --> P3
    A6 -.-> P3
    A5 --> P4
    P3 --> VSA
    P4 --> VSA
    VSA --> UIA
    VSA --> UIB
    VSA --> UIC
```

## 4. Backend — internal blocks

```mermaid
flowchart TB
    subgraph Delivery
        R1["POST /ingest"]
        R2["GET /aggregates"]
        R3["GET /alerts"]
    end
    subgraph Application
        UC2["IngestReadings"]
        UC3["ComputeDailyAggregate"]
        UC4["ListAlerts"]
    end
    subgraph Domain
        D1["Entities: Reading, Device, Alert"]
        D2["Threshold Rules"]
    end
    subgraph "Ports (interfaces)"
        P5["ReadingsRepository"]
        P6["AlertsRepository"]
    end
    subgraph "Adapters (v1 → future)"
        A7["Postgres/SQLite (v1)"]
        A8["Timestream/InfluxDB (future)"]
    end

    R1 --> UC2 --> D1 --> P5
    R2 --> UC3 --> D1
    UC3 --> D2 --> P6
    R3 --> UC4 --> P6
    P5 --> A7
    P6 --> A7
    P5 -.-> A8
```

## 5. Worked example — high heart-rate alert (concrete data flow)

A 148 bpm reading comes in and trips a >140 bpm threshold rule, creating an alert the app later displays. Same layers as §4, traced with real data instead of abstract labels.

```mermaid
flowchart LR
    subgraph Ingest["1. Ingest 148 bpm → create alert"]
        direction LR
        B1["POST /ingest<br/>(Delivery)<br/>148 bpm JSON"] --> B2["IngestReadings<br/>(Application)<br/>orchestrates steps"]
        B2 --> B3["Reading + Rule<br/>(Domain)<br/>148 &gt; 140 → Alert"]
        B3 --> B4["Repositories<br/>(Adapters)<br/>INSERT reading + alert"]
        B4 --> B5["200 OK<br/>(Delivery)<br/>alert_triggered: true"]
    end

    subgraph Fetch["2. Later: app fetches + displays"]
        direction LR
        C1["GET /alerts<br/>(Delivery)"] --> C2["ListAlerts<br/>(Application)"]
        C2 --> C3["AlertsRepository<br/>(Adapters)<br/>SELECT recent rows"]
        C3 --> C4["BackendClient → UI<br/>(Companion App)<br/>renders alert banner"]
    end

    B4 -.->|"separate request, later"| C3
```

Note the domain box (`Reading + Rule`) never touches HTTP or SQL directly — it's a pure function taking `148` in and returning an `Alert` out, which is what makes it unit-testable with no database or network in the loop. The dashed line marks a real boundary: it's not just "later in time," it's a different service (backend → companion app) meeting only at their outermost edges.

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

```mermaid
flowchart TB
    subgraph "domain/protocol.js"
        DEC["decode(frame) → typed reading<br/>{heartRate, stepCount, batteryLevel,<br/>statusChange, controlResponse}"]
        ENC["encodeSetPlaybackSpeed / encodeRequestSync /<br/>encodeOtaStub → bytes"]
    end
    subgraph "application/"
        WC2["WearableClient (facade)<br/>connect, on(event, cb), sendControl, disconnect<br/>+ per-characteristic missedCount tracking"]
        PT["Port: Transport<br/>connect, disconnect, write,<br/>onNotification, onDisconnect"]
    end
    subgraph "adapters/MockTransport.js"
        MT["MockTransport (v1)<br/>owns the WebSocket + reconnect backoff"]
        BT["BleTransport (future — Web Bluetooth /<br/>react-native-ble-plx)"]
    end

    MT -->|"raw notification bytes"| PT
    PT --> WC2
    WC2 --> DEC
    WC2 --> ENC --> PT --> MT
    WC2 -->|"5 typed events"| CONSUMER["Consumer<br/>(companion app, examples/standalone-demo.js, ...)"]
    PT -.-> BT
```

Notes:
- `domain/protocol.js` never imports `adapters/` — `WearableClient` (application) is the only thing that imports both the codec and a concrete transport, exactly mirroring the backend's domain/adapters separation in §4. It doesn't import `MockTransport` directly either, though: the transport is *injected* (constructed by whoever composes the client — the companion app's `delivery/App.jsx`, or `examples/standalone-demo.js` — same rule as everywhere else in this repo, application never imports a concrete adapter).
- **`onDisconnect` is a real port method, not in the original sketch above**: a socket can drop with no GATT notification to explain it, so `WearableClient` needs a channel for that distinct from decoded readings (`onNotification`). This is why there are two separate emitted events — `'statusChange'` (the device's own reported state, e.g. `STREAMING`/`RECONNECTING`, arriving as a normal decoded notification) and `'disconnected'` (the transport itself lost the socket) — not one conflated signal.
- The M3 demo criterion (`07_Milestone_Plan.md`) — running `WearableClient` from a plain script with no app UI — is `sdk/examples/standalone-demo.js`: this diagram with `Consumer` being a Node script instead of the companion app; nothing else changes, which is the actual proof the abstraction works.
- `ts` on every emitted reading is stamped by `WearableClient` at receipt (`Date.now()`), not decoded from the wire — the GATT profile (`docs/03` §4.1) never encodes a timestamp, matching real BLE.

## Reading these diagrams

Solid arrows are the v1 path; dotted arrows are upgrade-path connections that don't exist yet but show where they'll plug in without touching domain/application code. This is the same lean-v1-then-upgrade table from the architecture doc, just drawn as data flow instead of listed as text.
