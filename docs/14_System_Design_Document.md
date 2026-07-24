# System Design Document — Smart Wearables Platform

**Status:** v1 — the single consolidated design document the real assignment brief asks for (as opposed to a folder of per-component PRDs). Written once M1/M2/M3 were built, tested, and demoed; intended to be read end-to-end, then personalized before submission.
**Related:** every doc in `docs/` feeds this one — see §10 for the map. This document doesn't replace the per-component PRDs (`03`/`04`/`05`/`12`) or the milestone-explained walkthroughs (`10`/`11`/`13`); it's the synthesis that ties them together the way the brief's single-deliverable ask expects.

---

## Table of contents

1. [Overview & purpose](#1-overview--purpose)
2. [Assumptions & simulation boundaries](#2-assumptions--simulation-boundaries)
3. [System architecture](#3-system-architecture)
4. [Clean architecture — the mechanism that makes it work](#4-clean-architecture--the-mechanism-that-makes-it-work)
5. [The SDK — why it exists and how it fits](#5-the-sdk--why-it-exists-and-how-it-fits)
6. [Major architectural & technical decisions](#6-major-architectural--technical-decisions)
7. [Data flow diagrams per feature](#7-data-flow-diagrams-per-feature)
8. [Layer-by-layer walkthroughs — the actual function calls](#8-layer-by-layer-walkthroughs--the-actual-function-calls)
9. [Testing strategy](#9-testing-strategy)
10. [Known limitations, out of scope, and where to look next](#10-known-limitations-out-of-scope-and-where-to-look-next)

---

## 1. Overview & purpose

This is a proof-of-concept for a connected fitness wearable: a device streams heart rate, step count, and battery telemetry over BLE to a companion app, which relays it to a cloud backend for persistence. It was built for a job-interview assignment ("Build a Connected Wearable Platform"), in demoable milestones, with Claude Code doing the implementation from specs and decisions made collaboratively along the way.

Four components, each independently runnable and testable:

| Component | Role | Stack |
|---|---|---|
| `firmware-simulator/` | Stands in for the device — real firmware-style code (state machine, sampling loop, GATT server) against simulated sensors | Python, `asyncio` + `websockets` |
| `sdk/` | Reusable client library abstracting the BLE protocol behind a transport-agnostic API | JavaScript (ESM), no framework |
| `companion-app/` | User-facing web app, consumes the SDK | React (Vite) |
| `backend/` | Ingests and persists readings, serves them back | Python, FastAPI, SQLAlchemy |

The throughline of the whole build — and the thing worth understanding, not just knowing — is that every one of these boundaries was designed to be swappable without touching what's on the other side of it, and that promise got tested for real three times over the course of the project (§4 walks through exactly where).

## 2. Assumptions & simulation boundaries

No physical hardware exists for this project, and that's stated up front rather than glossed over. What's simulated, what's real, and why:

| Real-world piece | What this project does instead | Why this is the right call | Where the "real" part actually lives |
|---|---|---|---|
| Physical MCU, PPG sensor, accelerometer, radio | `firmware-simulator/`, a standalone Python process generating synthetic waveforms | Fastest way to demonstrate real firmware *thinking* — state machine, sampling loop, bounded buffering, a GATT server — without an embedded toolchain. The domain/application code is framework-free and ports cleanly to C/Zephyr later; only the syntax would change, not the design. | `firmware-simulator/domain/`, `application/` — zero I/O, testable with a bare Python interpreter |
| The BLE radio link | A WebSocket carrying the same bytes a real BLE link would carry | **BLE protocol design is the actual evaluation criterion, not the antenna.** The brief explicitly allows a mocked radio. Real service/characteristic UUIDs, binary encoding, MTU framing, and notify/write semantics are all genuinely specified (`docs/03` §4) — swapping the WebSocket for BlueZ or a platform BLE stack later changes zero bytes of the protocol. | `docs/03_Technical_PRD_Firmware_Simulator.md` §4; only `adapters/mock_ble_sink.py` (firmware) and `sdk/src/adapters/MockTransport.js` (SDK) know a WebSocket is involved |
| A native iOS/Android app | A React web app | BLE is mocked regardless of what platform the app runs on, so "native" wouldn't buy any additional reality here — and Safari on iOS doesn't support the Web Bluetooth API at all, so a *web* app could never reach real BLE even if we built it. The app consumes the SDK through the exact same port a native app would. | `docs/04_Technical_PRD_Companion_App.md` §2, §7 |
| A managed IoT/cloud stack (MQTT broker, time-series DB, multi-tenant auth) | A single FastAPI service + SQLite (Postgres-ready) | The backend is cloud-hosted regardless of whether the device is real, so it's built for real from the start — this is the one layer with no simulation in it at all. | `backend/` — no mocking anywhere in this component |
| A device fleet, multiple users | One demo device (`sim-device-001`), one implicit user | Explicitly descoped (M4/M5, "Flex" — attempt only if ahead of schedule); the schema already keys everything by `device_id` so it isn't a redesign later, just more rows. | `backend/domain/models.py` |
| Real multi-user auth | A single static bearer token | "Auth *shape* realistic, auth *strength* minimal" — every endpoint requires the token, so the shape of a real system is there, but there's no login flow, no per-user isolation logic, no OAuth. | `backend/delivery/auth.py` |
| Sleep, SpO2 | Not built | Heart rate + step count (+ battery, + device status) is the metrics scope; sleep/SpO2 were always stretch goals, never core. | `docs/01_Architecture_Overview.md` §5 |
| Derived analytics (trends, alerts) | Not built (M4, Flex) | Self-defined addition to the original plan, not in the brief's core "should include" list — downgraded once the 2-hours/day timeline made trade-offs explicit. | `docs/07_Milestone_Plan.md` |

The demo is meant to say "this is a simulated device" out loud, not imply real hardware — that's a design principle, not an afterthought (`docs/01` §5).

## 3. System architecture

### 3.1 The reference layering

Every commercial wearable platform converges on roughly the same layered shape, because the constraints are the same everywhere (battery/compute-constrained device, intermittent connectivity, value that only exists once data is joined across time in the cloud):

```
L8  Admin / Analytics Dashboard    — not built (Flex)
L7  Analytics & Insight Engine     — not built (Flex)
L6  Cloud Backend & Data Platform  — backend/
L5  Mobile Companion App           — companion-app/
L4  SDK                            — sdk/  (reusable BLE abstraction)
L3  Connectivity (BLE GATT)        — the protocol in docs/03 §4, carried over a mocked transport
L2  Firmware                       — firmware-simulator/
L1  Hardware / Sensors             — simulated inside firmware-simulator/domain/
```

Data flows up (sensor → insight); control flows down (config, OTA, commands). L4 (the SDK) is the newest layer, added specifically because "a reusable SDK that abstracts BLE communication" turned out to be its own required, separately-evaluated deliverable, not something the mobile app could just do inline.

### 3.2 System-level data flow

```mermaid
flowchart LR
    subgraph DEV["Firmware Simulator (device)"]
        WG["Waveform Generator (domain)"] --> SM["Connection State Machine (domain)"]
        SM --> UC1["Sampling Use Case (application)"]
        UC1 --> SINK["Mock-BLE Sink (adapter)<br/>real GATT profile, mocked radio"]
    end

    SINK -->|"binary GATT frames<br/>(docs/03 §4)"| MT

    subgraph SDKX["SDK"]
        MT["MockTransport (adapter)"] --> WC["WearableClient (application)"]
        WC --> PROTO["protocol.decode (domain)"]
    end

    WC -->|"5 typed events:<br/>heartRate, stepCount, batteryLevel,<br/>statusChange, disconnected"| CONN

    subgraph APPX["Companion App"]
        CONN["wearableClientDeviceConnection<br/>(adapter)"] --> VS["liveViewState (domain)<br/>via useLiveView (application)"]
        VS --> UI["LiveScreen (delivery)"]
    end

    CONN -->|"batched readings, REST"| ING

    subgraph BE["Backend"]
        ING["IngestReadings (application)"] --> REPO[("SQLite/Postgres (adapter)")]
        REPO --> QAPI["GET /readings (delivery)"]
    end

    QAPI -->|"latest-on-load snapshot"| VS
```

### 3.3 Lean-first build order

The guiding rule for every technical decision in this project: **start with whatever is least effort but still genuinely demoable, then upgrade only if time permits** — and choose every component so the *interface* stays stable while the *implementation* upgrades, so nothing downstream needs to change when a component is swapped.

| Component | v1 (built) | Upgrade path (not built, but the seam exists) |
|---|---|---|
| Firmware | Standalone Python process, real GATT profile over a mocked transport | Real BLE peripheral (BlueZ), then C/Zephyr on real silicon |
| Connectivity | WebSocket carrying binary GATT frames | Same protocol, real radio underneath |
| SDK | `MockTransport` (WebSocket) behind the `Transport` port | `BleTransport` (Web Bluetooth / `react-native-ble-plx`) implementing the same port |
| Companion app | Web app, consuming the SDK | React Native/Flutter, same SDK |
| Backend | FastAPI + SQLite | Same code, Postgres via `DATABASE_URL` |
| Auth | Single static token | Cognito/Auth0, multi-user |
| Analytics | Not built | Rule-based aggregates → ML scoring |

This table is why §4 matters — none of these upgrades are free unless the layering underneath actually enforces the boundary.

## 4. Clean architecture — the mechanism that makes it work

### 4.1 The rule

Every component (`firmware-simulator/`, `backend/`, `companion-app/`, and `sdk/` as a library) is organized into four layers:

- **domain/** — pure business rules and entities. No knowledge of databases, networks, frameworks, or UI. Unit-testable with zero mocks.
- **application/** — orchestrates domain logic for one operation, through **ports** (interfaces) it defines for whatever it needs from the outside world.
- **adapters/** — implements the ports: the concrete database, transport, or external-service code. The only layer allowed to import a framework/driver/SDK.
- **delivery/** — the outermost edge: HTTP routes, CLI entry points, UI components. Thin translation only, no business logic.

**Dependency direction** (what's allowed to `import` what):
```
delivery  --imports-->  application  --imports-->  domain
adapters  --imports-->  the same port interfaces application/domain define
```
Adapters point *inward* by implementing ports owned by application/domain — dependency inversion. At runtime, data flows *out* from application to an adapter; in the source code, it's the adapter that imports the interface, never the reverse.

**The two concrete tests** for whether this is actually being followed, not just aspired to:
1. Does `domain/` import anything from `adapters/` or a framework? (Should never happen.)
2. Does `application/` import a concrete adapter class instead of a port interface? (Should never happen.)

Both tests got violated and caught in this project — twice, in the companion app, documented honestly in the journey log rather than glossed over. That's covered in §6.

### 4.2 Applied per component

| Component | domain/ | application/ | adapters/ | delivery/ |
|---|---|---|---|---|
| `firmware-simulator/` | `models.py` (readings, `DeviceStatus`), `waveform.py`, `state_machine.py`, `buffer.py`, `control.py` | `sampling.py` (`SamplingUseCase`), `ports.py` (`ReadingsSink`, `ClockSource`) | `gatt_codec.py`, `mock_ble_sink.py`, `clock.py` | `cli.py` (composition root) |
| `backend/` | `models.py` (`Reading`, `Device`), `validation.py` | `ingest.py`, `list_readings.py`, `ports.py` | `db.py`, `sqlalchemy_repositories.py`, `clock.py` | `main.py` (FastAPI + composition root), `schemas.py`, `auth.py` |
| `companion-app/` | `liveViewState.js`, `readingBatcher.js` | `useLiveView.js`, `ports.js` | `backendClient.js`, `wearableClientDeviceConnection.js` | `App.jsx` (composition root), every screen component |
| `sdk/` | `models.js` (reading shapes) | `WearableClient.js`, `ports.js` | `protocol.js`, `MockTransport.js` | *(none — a library has no delivery layer of its own; its consumer's delivery layer is downstream)* |

### 4.3 Why it actually mattered here, not just in theory

Three real swaps happened during this build, and each one is the concrete payoff of the boundary above:

1. **M1 → M3.1**: the wire format changed from JSON text to packed binary GATT frames. Only `mock_ble_sink.py` (adapter, renamed from `websocket_sink.py`) and the new `gatt_codec.py` (adapter) changed shape; `SamplingUseCase.tick()`'s actual sequence of "read domain models → check state → publish or buffer" didn't change at all.
2. **M3.3**: the companion app's `websocketDeviceConnection.js` was deleted and replaced by `wearableClientDeviceConnection.js`, wrapping the entire new SDK instead of a raw socket. `domain/liveViewState.js` and every `delivery/` screen needed **zero changes** — verified by running the exact same 12 tests unmodified afterward.
3. **M1 → M2**: the backend was inserted as an entirely new component and a second data path, alongside the existing WebSocket path, without touching the M1 adapter at all.

None of these are hypothetical "the architecture would allow this" claims — each is a commit in this repo's history you can point to.

## 5. The SDK — why it exists and how it fits

### 5.1 Purpose

A standalone, reusable client library that hides the BLE protocol (services, characteristics, binary encoding, MTU framing) behind a small API, so an app author never touches raw bytes or transport details. "Reusable" is made concretely true, not just claimed: the companion app is the SDK's first consumer, not its only possible one — `sdk/examples/standalone-demo.js` is a second, completely independent consumer (a plain Node script) that proves the same point.

This exists as its own component because the real assignment brief lists **"BLE protocol design"** and **"SDK quality and developer experience"** as primary, separately-evaluated criteria — the original self-defined plan had filed this under a stretch goal and missed the SDK entirely. It was inserted as Milestone 3, before analytics, because it's more heavily weighted than the things that were originally planned first.

### 5.2 Internal architecture

The SDK mirrors the same domain/application/adapters split as the services, applied to a library. This split went through a real correction (2026-07-24, prompted by a question about why `protocol.js` — encode/decode — sat in `domain/` when the equivalent code in firmware (`gatt_codec.py`) is an adapter): `domain/models.js` now holds the *shape* of a decoded reading (no wire knowledge at all), `adapters/protocol.js` holds the byte-level translation (moved out of `domain/`), and `WearableClient` (application) was found to still be calling `decode()`/`encode*()` directly — which only worked because `protocol.js` used to be `domain/`. Fixed by pushing wire translation entirely into `MockTransport.js`, so the `Transport` port now exchanges decoded readings and semantic `ControlCommand`s, never bytes:

```mermaid
flowchart TB
    subgraph "domain/models.js"
        MDL["heartRateReading / batteryLevelReading /<br/>stepCountReading / statusChangeReading"]
    end
    subgraph "adapters/protocol.js"
        DEC["decode(frame) → constructs a domain/models.js shape"]
        ENC["encodeSetPlaybackSpeed / encodeRequestSync / encodeOtaStub → bytes"]
    end
    subgraph "adapters/MockTransport.js"
        MT["owns the real WebSocket + reconnect backoff<br/>+ calls decode/encode — bytes never leave here"]
    end
    subgraph application
        WC["WearableClient (facade)<br/>connect, on(event,cb), sendControl, disconnect<br/>+ missedCount gap tracking — touches no bytes"]
        PORT["Port: Transport<br/>connect, disconnect, write(ControlCommand),<br/>onNotification(reading), onDisconnect"]
    end

    DEC --> MDL
    MT --> DEC
    ENC --> MT
    MT -->|"decoded reading"| PORT --> WC
    WC -->|"ControlCommand {name, params}"| PORT --> MT
    WC -->|"5 typed events"| CONSUMER["Consumer:<br/>companion app OR standalone-demo.js"]
```

### 5.3 Public API

```js
import { WearableClient, createMockTransport } from '@wearables-poc/sdk'

const client = new WearableClient({ transport: createMockTransport({ url: 'ws://localhost:8765' }) })

await client.connect('sim-device-001')
client.on('heartRate', (r) => { /* { bpm, seq, missedCount, ts } */ })
client.on('stepCount', (r) => { /* { cumulative, delta, missedCount, ts } */ })
client.on('batteryLevel', (r) => { /* { percent, isLow, missedCount, ts } */ })
client.on('statusChange', (status) => { /* 'STREAMING' | 'RECONNECTING' | ... */ })
client.on('disconnected', () => { /* the socket itself was lost */ })

await client.sendControl('setPlaybackSpeed', { multiplier: 10 })
await client.disconnect()
```

### 5.4 Design decisions specific to the SDK

- **`WearableClient` takes an injected `Transport` instance, not a `{transport: 'mock'}` string.** If the constructor accepted a string and built the transport internally, `WearableClient` (application) would have to import `MockTransport` (a concrete adapter) — exactly the rule violated and fixed twice in the companion app. The composition root always builds the transport and injects it.
- **The `Transport` port has 5 methods, not 4** (`connect`, `disconnect`, `write`, `onNotification`, plus `onDisconnect`). A socket can drop with no GATT notification to explain it, so `WearableClient` needs a channel for that distinct from decoded readings.
- **Two separate signals, not one:** `statusChange` re-emits the *device's own* reported state (a real decoded `DeviceStatusReading`); `disconnected` fires when the *transport* loses its socket. These are genuinely different failure modes and collapsing them would hide that.
- **`missedCount` is computed and surfaced, not hidden.** BLE notifications have no delivery guarantee — pretending otherwise would be dishonest about what real BLE actually behaves like.
- **`ts` is stamped at decode time (`Date.now()`), not read off the wire** — the GATT profile never encodes a timestamp (real BLE doesn't either); a receiver times its own receipt, it doesn't trust a peripheral's clock.
- **`Transport.write`/`onNotification` exchange decoded readings and semantic `ControlCommand`s, not raw bytes.** `WearableClient` (application) doesn't import `protocol.js` or `models.js` at all — `MockTransport` (adapter) owns encode/decode entirely, mirroring `mock_ble_sink.py`, which decodes a Control Point write into a domain command *before* calling into the use case. This was a direct fix, not an original design choice: `protocol.js` originally lived in `domain/` and `WearableClient` called it directly, which was fine until `protocol.js` was reclassified as `adapters/` (see §4.2) — at which point the same call became application importing a concrete adapter, the mirror image of the `mock_ble_sink.py` violation fixed the same day.

## 6. Major architectural & technical decisions

A curated log of the decisions that shaped this project, with the reasoning behind each — not just what was chosen, but why, and what the alternative would have cost.

| # | Decision | Rationale |
|---|---|---|
| 1 | Lean-first build order: cheapest viable option first, upgrade only if time permits | Keeps the *interface* stable while the *implementation* upgrades — this is the whole reason clean architecture was mandated (#6 below), not a separate concern |
| 2 | Firmware simulated as a standalone Python process, not an embedded toolchain | Speed of iteration matters more than realism at this stage; the state-machine/contract design ports cleanly to C/Zephyr later — the design work isn't wasted, only the syntax changes |
| 3 | Companion app is a web app, not native | BLE is mocked regardless of platform; avoids app-store/pairing friction; and Safari's total lack of Web Bluetooth support means a *web* app specifically could never reach real BLE anyway — native wouldn't have bought platform-appropriate realism here |
| 4 | Backend built "for real" from the start, no mocking | It's cloud-hosted regardless of whether the device is real — genuinely a strength for "system architecture"/"scalability" evaluation, not a shortcut |
| 5 | SQLite by default, Postgres via a config swap (`DATABASE_URL`) | Zero-install demo speed now; the adapter-swap story (§4.3) applies to the backend's own storage too, not just the device connection |
| 6 | Clean/hexagonal architecture mandated for every component | The single mechanism that makes decisions 1–5 actually cheap to execute instead of aspirational; domain/application are unit-testable with zero mocks as a direct consequence |
| 7 | Real GATT profile reusing standard BLE SIG services (Heart Rate `0x180D`, Battery `0x180F`) plus one custom service, rather than a fully proprietary shape | A real BLE stack's built-in HR/Battery parsing could talk to this profile with zero custom code for those two characteristics — this is how real fitness wearables actually mix standard and vendor-specific services; also a bolded, heavily-weighted brief requirement |
| 8 | Binary encoding under a real 20-byte MTU ceiling, enforced by an actual assertion (`PayloadTooLargeError`), not just documented | "A payload that wouldn't fit over real BLE can't silently work in simulation either" — the constraint has to be able to *fail*, or it isn't real |
| 9 | Notify (not Indicate) for telemetry; Write-with-response for the Control Point | Matches real BLE power/reliability trade-offs — Indicate's extra ack round-trip costs power that doesn't pay for itself on data that's naturally lossy anyway (a missed HR sample doesn't matter); commands need a response, telemetry doesn't |
| 10 | Per-characteristic sequence numbers on *every* notify characteristic, including the two standard ones | An intentional, documented extension beyond the bare BLE SIG format — the SDK's public API commits every reading to carrying `seq`/`missedCount`, so gap detection needs to work even on Heart Rate and Battery, not just the custom characteristics |
| 11 | `ReadingBuffer` (firmware) and `readingBatcher` (companion app) classified as **domain**, not adapter | Bounded-buffer-with-a-drop-policy is a business rule about acceptable data loss, not an I/O concern — this exact reasoning was applied twice, independently, as a working test for "which layer does this belong in" |
| 12 | SDK built as a standalone package, not an inline app adapter | The brief made this its own, separately-evaluated deliverable; the port design (`ReadingsSink`, `DeviceConnection`) already existed specifically so this would be "add a new adapter and a new package," not a rewrite — and it was |
| 13 | `WearableClient` takes an injected `Transport`, not a transport-selecting string | Keeps application from importing a concrete adapter — see §5.4 |
| 14 | `DeviceConnection.connect(url, ...)` evolved to `connect(deviceId, ...)` | The old signature leaked a transport detail (a WebSocket URL) that only ever made sense for one adapter; a real device connection is identified by device identity, not by where a socket happens to live |
| 15 | The companion app keeps its direct device connection **and adds** a cloud-sync path, rather than replacing one with the other | Mirrors how a real phone app works: it still talks BLE directly to the device for live data; syncing to the cloud is a parallel concern, not a replacement transport |
| 16 | Backend validation split in two: Pydantic (delivery, shape) vs. `validate_reading` (domain, business rules) | Two different questions — "is this JSON well-formed" vs. "is 312 bpm a plausible heart rate" — belong to two different layers, not one |
| 17 | Single static bearer token; no login flow, no per-user auth | "Auth shape realistic, auth strength minimal" is the deliberate lean choice for a single-demo-user POC; multi-user is explicitly Flex |
| 18 | Manual, live verification treated as mandatory at every milestone, not optional | Automated tests never once caught the real bugs found this way (see below) — passing tests were never treated as equivalent to a working feature |
| 19 | Git: one commit + tag per milestone; a narrative explanation doc per milestone; the journey log appended continuously, never rewritten | The project's real history needed to be reconstructible without digging through chat, given how non-linear an interview-prep build actually is |

### 6.1 Bugs that only manual verification found

Worth listing on its own, because it's the strongest evidence for decision #18 above — every single one of these passed all automated tests at the time and only showed up when the system was actually run and clicked through:

- **A race condition** in the firmware's client-broadcast loop: iterating the live client set while `await`ing a send let a concurrent disconnect mutate the same set mid-iteration, crashing the process (`RuntimeError: Set changed size during iteration`) — present unnoticed since Milestone 1.
- **Silent truncation of Control Point response messages** to fit the MTU — directly contradicting the MTU-enforcement design (#8 above) being built in the same session.
- **SQLite silently drops timezone info** through SQLAlchemy on read, failing an equality check against the timezone-aware value that went in.
- **Missing CORS configuration** — the app and backend are different origins even both on `localhost`; every request was silently blocked by the browser with no error reaching the backend at all.
- **A non-first client never learned it was connected** — the firmware only broadcast its "you're connected" status to whichever client happened to connect first; a second tab (or several reconnect attempts landing at once) received real live telemetry with no way to ever learn it was connected.

## 7. Data flow diagrams per feature

### 7.1 Connection lifecycle (device state machine)

```mermaid
stateDiagram-v2
    [*] --> ADVERTISING
    ADVERTISING --> CONNECTED: first client joins
    CONNECTED --> STREAMING
    STREAMING --> DISCONNECTED: last client leaves
    DISCONNECTED --> RECONNECTING
    RECONNECTING --> CONNECTED: a client (re)joins
    STREAMING --> DISCONNECTED
```
Every transition also broadcasts a `DeviceStatusReading` to every currently-connected client (§6.1's last bug was exactly a gap in this).

### 7.2 Live telemetry (heart rate, as the running example)

```mermaid
sequenceDiagram
    participant Tick as SamplingUseCase.tick()
    participant Codec as gatt_codec.encode_reading()
    participant Sink as MockBleReadingsSink
    participant MT as MockTransport (SDK)
    participant WC as WearableClient (SDK)
    participant Adapter as wearableClientDeviceConnection (app)
    participant Reducer as liveViewState reducer (app)
    participant UI as LiveScreen (app)

    Tick->>Tick: WaveformGenerator.tick() → 74 bpm
    Tick->>Sink: publish(HeartRateReading)
    Sink->>Codec: encode_reading(reading)
    Codec-->>Sink: bytes [0x01, flags, value, seq]
    Sink->>MT: WebSocket binary frame
    MT->>WC: onNotification(bytes)
    WC->>WC: protocol.decode(bytes) → {bpm, seq}
    WC->>WC: track missedCount
    WC->>Adapter: emit('heartRate', {bpm, seq, missedCount, ts})
    Adapter->>Reducer: onReading({characteristic:'heart_rate', value, ts})
    Reducer->>UI: new state {currentHr: 74}
    UI->>UI: re-render
```

### 7.3 Control command round trip (`setPlaybackSpeed`)

```mermaid
sequenceDiagram
    participant Client as WearableClient
    participant MT as MockTransport
    participant Sink as MockBleReadingsSink
    participant UseCase as SamplingUseCase

    Client->>MT: write(encodeSetPlaybackSpeed(10.0))
    MT->>Sink: binary write, char_id=0x05
    Sink->>Sink: decode_control_write() → SetPlaybackSpeedCommand
    Sink->>UseCase: handle_control(command)
    UseCase->>UseCase: clock.set_speed(10.0)
    UseCase-->>Sink: ControlResult(success=True, "speed=10x")
    Sink->>MT: response frame, char_id=0x05
    MT->>Client: resolves pending sendControl() promise
```

### 7.4 Cloud ingest (persistence)

```mermaid
sequenceDiagram
    participant Hook as useLiveView (app)
    participant Batcher as readingBatcher (app, domain)
    participant BC as backendClient (app, adapter)
    participant API as POST /ingest (backend, delivery)
    participant Ingest as IngestReadings (backend, application)
    participant DB as SQLite (backend, adapter)

    Hook->>Batcher: push(reading)  — every onReading
    Note over Hook: every 5s, a setInterval fires
    Hook->>Batcher: flush() → [readings]
    Hook->>BC: postReadings(deviceId, batch)
    BC->>API: POST /ingest {device_id, readings}
    API->>Ingest: IngestReadings(device_id, readings)
    loop each reading
        Ingest->>Ingest: validate_reading() — range + clock-skew check
    end
    Ingest->>DB: INSERT valid readings
    Ingest->>DB: UPSERT devices.last_seen
    API-->>BC: {accepted, rejected}
```

### 7.5 Hydration on load (the M2 persistence proof)

```mermaid
sequenceDiagram
    participant App as useLiveView (on mount)
    participant BC as backendClient
    participant API as GET /readings
    participant Reducer as liveViewState reducer
    participant UI as LiveScreen

    App->>BC: getLatestReadings(deviceId)
    loop heart_rate, step_count, battery_level
        BC->>API: GET /readings?characteristic=&limit=1
        API-->>BC: latest row, or []
    end
    BC-->>App: snapshot
    App->>Reducer: dispatch({type:'hydrated', snapshot})
    Reducer->>UI: state populated immediately — before the live connection even resolves
```

## 8. Layer-by-layer walkthroughs — the actual function calls

This section exists to answer one question concretely: *when a reading moves through this system, which layer calls which, and does the import direction actually match the dependency rule in §4.1?* Three features, traced with real function names from the actual source.

### 8.1 Feature: heart rate reading, tick to wire (firmware simulator)

```python
# application/sampling.py — SamplingUseCase.tick()  [APPLICATION]
async def tick(self) -> None:
    ts = self._clock.now()                                          # → PORT: ClockSource
    hr = self._waveform.tick(self._tick_seconds)                    # → DOMAIN: WaveformGenerator
    cumulative, delta = self._steps.tick(..., active=self._waveform.is_active)  # → DOMAIN
    readings = [
        HeartRateReading(device_id=..., value=hr,                   # DOMAIN entity, built here
                          seq=self._next_seq("heart_rate"), ts=ts),
        ...
    ]
    await self._publish_or_buffer(readings)                         # APPLICATION, internal

async def _publish_or_buffer(self, readings):
    if self._state_machine.status == DeviceStatus.STREAMING:        # → DOMAIN: ConnectionStateMachine
        for reading in readings:
            await self._sink.publish(reading)                       # → PORT: ReadingsSink (interface only)
```
```python
# adapters/mock_ble_sink.py — MockBleReadingsSink.publish()  [ADAPTER, implements ReadingsSink]
async def publish(self, reading) -> None:
    frame = gatt_codec.encode_reading(reading)                       # → ADAPTER: gatt_codec (encoding)
    for client in list(self._clients):
        await client.send(frame)                                     # real I/O — websockets library
```
```python
# delivery/cli.py  [DELIVERY — composition root]
sink = MockBleReadingsSink()
use_case = SamplingUseCase(..., sink=sink, ...)                       # DELIVERY wires APPLICATION to a concrete ADAPTER
```

**The dependency rule, made checkable:** `application/sampling.py` has exactly one import from outside `domain/` and `application/` — none. Run `grep "^from adapters" application/sampling.py` and it matches nothing. `SamplingUseCase`'s constructor parameter is typed as the `ReadingsSink` *Protocol* (`application/ports.py`); at runtime it happens to receive a `MockBleReadingsSink`, but the application code has no idea that class exists.

### 8.2 Feature: that same reading arriving in the browser (SDK → companion app)

```js
// sdk/src/adapters/protocol.js  [ADAPTER]
function decodeHeartRate(view) {
  return heartRateReading(view.getUint8(1), view.getUint16(2, true))  // → DOMAIN: models.heartRateReading(), pure function
}
```
```js
// sdk/src/adapters/MockTransport.js  [ADAPTER, implements Transport]
ws.onmessage = (event) => {
  if (!notificationCallback) return
  let reading
  try {
    reading = decode(new Uint8Array(event.data))                     // decoding happens here — bytes never leave this file
  } catch {
    return                                                            // malformed frame: dropped, same as a lost BLE packet
  }
  notificationCallback(reading)                                       // WearableClient receives a decoded reading, never bytes
}
```
```js
// sdk/src/application/WearableClient.js  [APPLICATION]
constructor({ transport }) {
  this._transport = transport                                      // PORT, injected — never `new MockTransport()`
  this._transport.onNotification((reading) => this._handleNotification(reading))
}

_handleNotification(reading) {                                      // no decode() call — application never touches a byte
  const { type, seq, ...fields } = reading
  const missedCount = this._trackSeqGap(type, seq)                  // APPLICATION-owned state
  this._emit(type, { ...fields, seq, missedCount, ts: Date.now() })  // fan out to registered callbacks
}
```
```js
// companion-app/src/adapters/wearableClientDeviceConnection.js  [ADAPTER, implements DeviceConnection]
client.on('heartRate', (r) =>
  onReading({ characteristic: 'heart_rate', value: r.bpm, ts: r.ts }))  // translates SDK shape → app's internal shape
```
```js
// companion-app/src/application/useLiveView.js  [APPLICATION]
disconnectRef.current = deviceConnection(deviceId, {                // PORT, injected by delivery/App.jsx
  onReading: (reading) => {
    dispatch({ type: 'reading-received', reading })                 // → DOMAIN: liveViewReducer, via React dispatch
    batcher.push(reading)                                            // → DOMAIN: readingBatcher
  },
  onStatusChange: (status) => dispatch({ type: 'status-changed', status }),
})
```
```js
// companion-app/src/domain/liveViewState.js  [DOMAIN — pure, no I/O, no React]
function applyReading(state, reading) {
  switch (reading.characteristic) {
    case 'heart_rate': return { ...state, currentHr: reading.value, lastUpdated: reading.ts }
    ...
  }
}
```
```jsx
// companion-app/src/delivery/LiveScreen.jsx  [DELIVERY — dumb, reads state only]
<span className="hr-value">{currentHr ?? '--'}</span>
```

**What crossed which boundary:** the SDK's `application` layer (`WearableClient`) called into its own `domain` (`decode`) directly — application-depending-on-domain is expected, not a violation. The companion app's `application` layer (`useLiveView`) never imported `wearableClientDeviceConnection.js` — it received `deviceConnection` as a parameter; `delivery/App.jsx` is the only file that imports both `useLiveView` and the concrete adapter and wires them together.

### 8.3 Feature: the same reading, persisted to the cloud

```js
// companion-app/src/application/useLiveView.js  [APPLICATION] (same hook, continued)
const flushTimer = setInterval(() => {
  const batch = batcher.flush()                                     // → DOMAIN: readingBatcher
  if (batch.length > 0) backendClient.postReadings(deviceId, batch)  // → PORT: BackendClient
}, FLUSH_INTERVAL_MS)
```
```js
// companion-app/src/adapters/backendClient.js  [ADAPTER, implements BackendClient]
await fetch(`${baseUrl}/ingest`, { method: 'POST', body: JSON.stringify(body) })
```
```python
# backend/delivery/main.py  [DELIVERY]
@app.post("/ingest", dependencies=[Depends(require_auth)])
def ingest(request: IngestRequest) -> IngestResponse:                # Pydantic — shape validation only
    readings = [Reading(device_id=..., characteristic=r.characteristic, value=r.value, ts=r.ts)
                for r in request.readings]                           # DOMAIN entities, built here
    result = ingest_readings(request.device_id, readings)             # → APPLICATION: IngestReadings.__call__
    return IngestResponse(accepted=result.accepted, rejected=result.rejected)
```
```python
# backend/application/ingest.py  [APPLICATION]
class IngestReadings:
    def __call__(self, device_id, readings):
        for reading in readings:
            try:
                validate_reading(reading)                            # → DOMAIN: pure business-rule check
            except InvalidReadingError:
                rejected += 1; continue
            self._readings_repo.add(reading)                          # → PORT: ReadingsRepository
        self._devices_repo.touch(device_id, self._clock.now())         # → PORT: DevicesRepository, → PORT: Clock
```
```python
# backend/adapters/sqlalchemy_repositories.py  [ADAPTER, implements ReadingsRepository]
class SqlAlchemyReadingsRepository:
    def add(self, reading):
        with SessionLocal() as session:
            session.add(ReadingRow(device_id=reading.device_id, ...))   # real SQLAlchemy I/O
            session.commit()
```

**What crossed which boundary:** `IngestReadings` (application) calls `validate_reading` (domain) directly — again, expected. It never imports `SqlAlchemyReadingsRepository` — its constructor takes `readings_repo: ReadingsRepository`, the Protocol; `backend/delivery/main.py` is the composition root that builds the real repository and injects it. Same shape, same rule, three languages (Python firmware, JS SDK/app, Python backend), enforced identically in every one.

## 9. Testing strategy

| Component | Unit tests | Integration tests | What's covered |
|---|---|---|---|
| `firmware-simulator/` | domain (waveform, state machine, buffer), application (sampling — seq/status/control handling) | binary-frame wire round-trip against a real WebSocket | 33 tests |
| `sdk/` | protocol codec byte layouts + malformed-input rejection; `WearableClient` against a fake `Transport` | *(deliberately none automated — see below)* | 23 tests |
| `companion-app/` | reducer, batcher, one component smoke test | — | 12 tests |
| `backend/` | domain validation, use cases against fake repos | SQLAlchemy round-trip, FastAPI `TestClient` | 14 tests |

**82 automated tests total.** The SDK's cross-process integration path (`WearableClient` talking to a *real* running firmware simulator) is deliberately **not** an automated test — spinning up a Python subprocess inside a JS test run adds real flakiness for little gain. Instead, `sdk/examples/standalone-demo.js` run manually against a live simulator is both the integration proof and the literal artifact the milestone plan's demo criterion asks for ("the SDK working standalone"). This is a documented scope choice, not an oversight.

**Manual, live verification is not optional** — it's the step that actually found every bug listed in §6.1, none of which any automated test caught. At every milestone: start the real stack, click through the actual demo path, and specifically try to break the reconnect/disconnect and multi-client edges, not just the happy path.

## 10. Known limitations, out of scope, and where to look next

**Explicitly out of scope for this POC:**
- Real BLE radio (the transport is always mocked; note separately that Safari on iOS has no Web Bluetooth support at all, so a real BLE transport could never be reached from this web app regardless — a native/React Native wrapper would be required)
- Sleep, SpO2
- Analytics, trends, alerts (M4 — Flex)
- Multi-user, admin/fleet view (M5 — Flex)
- Real OTA/DFU (Control Point stub only)
- Connection-parameter negotiation beyond illustrative defaults
- A native or React Native companion app

**Map of the rest of the docs**, if a claim above needs more depth:

| Doc | What's there |
|---|---|
| `01_Architecture_Overview.md` | The 8-layer reference architecture, POC assumptions, the lean-vs-upgrade table in full |
| `03_Technical_PRD_Firmware_Simulator.md` | The full GATT profile spec (§4) and power/memory considerations (§8) |
| `04_Technical_PRD_Companion_App.md` | Screens, functional/non-functional requirements |
| `05_Technical_PRD_Backend_Cloud.md` | Full data model, API surface, non-functional requirements |
| `08_Engineering_Principles_Clean_Architecture.md` | The clean-architecture rule in full, with the original worked example (a 148bpm alert) |
| `09_Block_Diagrams.md` | Every component's internal block diagram, milestone by milestone |
| `12_Technical_PRD_SDK.md` | The SDK's original spec |
| `10_Milestone_1_Explained.md`, `11_Milestone_2_Explained.md`, `13_Milestone_3_Explained.md` | Narrative walkthroughs per milestone, with exact demo scripts |
| `00_Journey_Log.md` | The complete, unedited history of every decision, setback, and fix, in the order it actually happened |

**To run it:** `./scripts/run_demo.sh` (all three services together), or see `docs/13_Milestone_3_Explained.md` §7 for the manual per-terminal version and the SDK's standalone demo command.
