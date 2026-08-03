# Engineering Principles — Clean Architecture

**Status:** Standing rule, applies to all code in this project
**Related:** [01_Architecture_Overview.md](./01_Architecture_Overview.md) §6 (lean-v1-then-upgrade build order)

## 1. Why

The build order already established — cheapest viable component first, swap in a more realistic one later if time permits — only stays cheap if swapping a component doesn't ripple through the rest of the codebase. Clean (hexagonal/ports-and-adapters) architecture is the mechanism that guarantees that: business logic never depends on which transport, database, or UI framework happens to be plugged in, so replacing one is a localized change, not a rewrite.

## 2. The rule

Every module (firmware simulator, companion app, backend) is organized into four layers:

- **Domain:** pure business rules and entities. No knowledge of databases, networks, frameworks, or UI. Fully unit-testable with zero mocks.
- **Application (use cases):** orchestrates domain logic to fulfill a specific operation (e.g., "ingest a reading," "compute today's aggregate"). Defines **ports** — interfaces describing what it needs from the outside world (e.g., "a place to store readings"), without knowing how those needs are fulfilled.
- **Adapters / Infrastructure:** implements the ports — the concrete database, transport, or external-service code. This is the *only* layer allowed to import a framework, driver, or SDK.
- **Delivery/UI:** the outermost edge — HTTP routes, CLI entry points, UI components. Thin; translates between the outside world and use-case calls, contains no business logic itself.

**Application is the hub.** Delivery never talks to Adapters or Domain directly, and Domain never talks to Adapters directly. Every request flows through Application, which reaches out to Domain and to Adapters as needed, then hands the result back to Delivery.

### Call flow — what happens, in order, for one request

Example: a heart-rate reading of 148 bpm arrives and trips a >140 bpm alert threshold.

```
Delivery         Application          Domain              Adapters
--------         -----------          ------              --------
POST /ingest
 148 bpm    ---> IngestReadings
                     |----------> Reading + Rule
                     |            "148 > 140 → Alert"
                     |<-----------------|
                     |----------------------------------> Repositories
                     |                                     INSERT reading
                     |                                     INSERT alert
                     |<------------------------------------------|
 200 OK     <--------|
 alert: true
```

Domain never sees a database row, and Adapters never see an HTTP request — both only ever talk to Application.

### Dependency direction — which way the source code is allowed to `import`

This is what "clean architecture" actually refers to, and it's *almost* the same shape as the call flow above, with one deliberate exception:

```
Delivery  --imports-->  Application  --imports-->  Domain
Adapters  --imports-->  the same Port interfaces that Application/Domain define
```

Adapters point inward too — they implement **ports** (interfaces) owned by Application and Domain, rather than Application importing a concrete database driver or HTTP client. This is dependency inversion: at runtime, data flows out from Application to an Adapter (as in the call-flow diagram above); in the source code, it's the Adapter that imports the interface, never the reverse. Application's code has no idea whether `ReadingsRepository` is backed by Postgres or Timestream — it only knows the interface. That's what lets the Postgres adapter get swapped out later without Application's code, or its imports, changing at all.

A module is not "done" if its Domain layer imports anything from Adapters or frameworks, or if Application imports a concrete adapter class instead of a port interface — those are the two concrete tests for whether this rule is actually being followed, not just aspired to.

## 3. Applied per component

### Firmware (`firmware-esp32/`, real ESP32-C6, embedded C)
- **Domain (`domain/models.h`/`control.h`/`waveform.h`/`state_machine.h`/`.c`):** waveform generation (HR/step models), the connection state machine, plain structs/enums for readings and Control Point commands — pure C, no framework or NimBLE knowledge at all.
- **Application (`application/sampling.c`):** ticks the domain logic on schedule, dispatches Control Point commands, hands results to the adapter layer below.
- **Adapters — two layers, generic then product-specific:** `components/ble_peripheral_sdk/` (a reusable ESP-IDF component — NimBLE GAP/GATT bring-up, advertising, a config-driven GATT-table builder, zero knowledge of what a "heart rate" is) underneath `main/adapters/ble_gatt_profile.c` (this project's actual GATT profile — UUIDs, byte layouts, Control Point opcode meaning — built entirely against the SDK component's public header). This two-layer adapter split is itself a worked example of the rule: a second, different BLE peripheral product would replace only the product-specific file, reusing the generic component unmodified. See `docs/15_BLE_SDK_Deep_Dive.html` §7 for the full breakdown.

### SDK (added 2026-07-16, Milestone 3; codec split corrected 2026-07-24)
A library, not a service, but the same split still pays off — it's what makes the "abstracts BLE" claim concrete rather than aspirational:
- **Domain (`domain/models.js`):** the shape of a decoded reading — plain factory functions, no wire-format knowledge at all. (Wire encode/decode itself was originally misclassified as domain here; see below.)
- **Adapters (`adapters/protocol.js`):** the actual GATT byte-packing — bytes in, a `domain/models.js` shape out, and back. This is adapter work, not domain, for the same reason `gatt_codec.py` is an adapter in firmware: the reason this file would ever change is "the wire format changed," not "a business rule changed."
- **Adapters (`adapters/BleTransportNative.js`):** owns the real `react-native-ble-manager` connection *and* calls `protocol.js`'s encode/decode directly — the `Transport` port it implements exchanges already-decoded readings and `ControlCommand`s, never raw bytes.
- **Application (`WearableClient`, the facade):** orchestrates — takes an injected `Transport`, re-emits typed events to consumers, tracks per-characteristic `missedCount`. Touches no bytes and imports neither `protocol.js` nor `models.js`.
- **Ports:** `Transport` (`connect`, `disconnect`, `write(ControlCommand)`, `onNotification(reading)`, `onDisconnect`) — the same port that once let a mock WebSocket transport and a Web Bluetooth transport stand in during earlier milestones; both were removed once `BleTransportNative.js` was hardware-verified and nothing else in the project used them.
- **The correction itself is a live example of §2's two tests catching a real violation**: `protocol.js` living in `domain/` was fine on its own, but once it moved to `adapters/` (matching the firmware's own adapter split), `WearableClient` calling it directly became "application importing a concrete adapter" — caught and fixed by pushing encode/decode into the transport adapter. See `09_Block_Diagrams.html` §8 for the full before/after.

### Companion app (`companion-app-native/`, React Native)
- **Domain/Application (`companion-core/`, a shared sibling package):** view-state logic (`liveViewState.js` — currentHr/todaySteps/batteryPercent/connectionStatus) — independent of how data arrives or how it's rendered.
- **Ports:** `DeviceConnection` (a data source, backed by the SDK), `BackendClient` (the API).
- **Adapters:** `nativeDeviceConnection.js` (wraps the SDK's `WearableClient` + `createBleTransportNative()`), `backendClient.js` (REST to the backend).
- **Delivery:** RN screens/components only — dumb, swappable independent of the state logic; the same visual language (per-metric accent colors, pulse ring, sparkline) was ported here from an earlier web app using RN primitives without touching `domain`/`application` at all.

### Backend
- **Domain:** entities (`Reading`, `Device`) and business rules (`validate_reading` — range/plausibility checks) — no DB or HTTP code at all. (`Alert` and threshold/aggregate rules are M4/Flex, not built.)
- **Application (use cases):** `IngestReadings`, `ListReadings`, each orchestrating domain logic through ports. (`ComputeDailyAggregate`, `ListAlerts` are M4/Flex, not built.)
- **Ports:** `ReadingsRepository`, `DevicesRepository`, `Clock`.
- **Adapters (v1 → upgrade path):** SQLite repository now (default) → Postgres via a `DATABASE_URL` swap, no code change → Timestream/InfluxDB repository later (M4/Flex); plain REST ingestion now → MQTT ingestion adapter later (M4/Flex), without touching the ingestion use case.
- **Delivery:** FastAPI routes (`POST /ingest`, `GET /readings`) — thin translation from HTTP to use-case calls, nothing more.

## 4. Practical payoff (worth calling out in the interview)

- Domain and application layers are unit-testable with no database, network, or hardware in the loop.
- Every "upgrade path" item in the architecture doc's lean-vs-upgrade table becomes "write one new adapter" instead of "refactor the module."
- Debugging is localized: if data looks wrong, the question "is this a domain bug or an adapter bug" has a clean answer because the layers don't blend together.

## 5. Folder convention (language-agnostic, applied per service)

```
<component>/
  domain/        # entities, business rules — no imports from below
  application/    # use cases, port interfaces
  adapters/       # port implementations (DB, transport, external APIs)
  delivery/       # HTTP routes / CLI / UI entry points
```

The SDK (`sdk/`) is a library rather than a service, but as built it uses the same generic folder names as everywhere else, not domain-specific ones: `domain/` (`models.js` — reading shapes), `application/` (`WearableClient.js`, `ports.js`), `adapters/` (`protocol.js`, `MockTransport.js`). No `delivery/` — a library's "delivery layer" is just its public exports (`index.js`).

See [09_Block_Diagrams.html](./09_Block_Diagrams.html) for how this maps to actual data flow per component.
