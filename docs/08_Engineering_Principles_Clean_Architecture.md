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

### Firmware simulator
- **Domain:** waveform generation (HR/step models), the connection state machine — pure functions/classes, no I/O.
- **Application:** the sampling use case that ticks the domain logic on schedule and hands results to a port.
- **Ports:** `ReadingsSink` (where generated readings go), `ClockSource` (real time vs. compressed playback time).
- **Adapters (v1 → upgrade path):** WebSocket sink now → BLE peripheral sink later → embedded HAL (Zephyr/QEMU) later still. Each swap is a new adapter; the domain and use-case code doesn't change.

### Companion app
- **Domain/Application:** view-state logic (e.g., "is HR currently in an alert range," "today's step total") — independent of how data arrives or how it's rendered.
- **Ports:** `DeviceConnection` (a data source), `BackendClient` (the API).
- **Adapters (v1 → upgrade path):** WebSocket-to-simulator now → REST-to-backend once M2 lands → BLE-central adapter later. UI components are delivery-layer only: dumb, swappable independent of the state logic.

### Backend
- **Domain:** entities (`Reading`, `Device`, `Alert`) and business rules (threshold evaluation, aggregate math) — no DB or HTTP code at all.
- **Application (use cases):** `IngestReadings`, `ComputeDailyAggregate`, `ListAlerts`, etc., each orchestrating domain logic through ports.
- **Ports:** `ReadingsRepository`, `AlertsRepository`, `Clock`.
- **Adapters (v1 → upgrade path):** Postgres/SQLite repository now → Timestream/InfluxDB repository later; plain REST ingestion now → MQTT ingestion adapter added alongside later, without touching the ingestion use case.
- **Delivery:** FastAPI/Express routes — thin translation from HTTP to use-case calls, nothing more.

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

See [09_Block_Diagrams.md](./09_Block_Diagrams.md) for how this maps to actual data flow per component.
