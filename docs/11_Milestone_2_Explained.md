# Milestone 2 Explained — Cloud Persistence

**Status:** Landed and demoed 2026-07-16 (tag `milestone-2`)
**Related:** [05_Technical_PRD_Backend_Cloud.md](./05_Technical_PRD_Backend_Cloud.md), [10_Milestone_1_Explained.md](./10_Milestone_1_Explained.md), [09_Block_Diagrams.md](./09_Block_Diagrams.md)

Read [10_Milestone_1_Explained.md](./10_Milestone_1_Explained.md) first — this doc only covers what's *new*. The firmware simulator and the live WebSocket path are unchanged.

## 1. What M2 proves, in one sentence

The companion app now has a second, independent path to the outside world — a backend that stores every reading — so data outlives the browser tab and the live WebSocket connection, not just for as long as both happen to be open at once.

## 2. What's new, one diagram

```mermaid
flowchart LR
    subgraph FW["firmware-simulator (unchanged from M1)"]
        SIM["SamplingUseCase"]
    end

    SIM -->|"WebSocket, live"| APP

    subgraph APP["companion-app"]
        WSC["websocketDeviceConnection<br/>(live path, unchanged)"]
        BATCH["readingBatcher<br/>(accumulates ~5s)"]
        BC["backendClient<br/>(new)"]
        RED["liveViewReducer"]
        UI["LiveScreen"]

        WSC --> RED
        WSC --> BATCH
        BATCH --> BC
    end

    BC -->|"POST /ingest, batched"| BE
    BC -->|"GET /readings?limit=1<br/>on load, per characteristic"| BE

    subgraph BE["backend (new, :8000)"]
        API["FastAPI: /ingest, /readings"]
        ING["IngestReadings"]
        DB[("SQLite: readings, devices")]
        API --> ING --> DB
    end

    BE -.->|"hydrated snapshot on load"| RED
    RED --> UI
```

Two paths run concurrently once you click Connect: the live WS path (M1, unchanged — updates the screen every ~1s) and the backend path (M2, new — silently batches and forwards in the background, and hydrates the screen from the last-known values the moment the app loads, before the live path has delivered anything).

## 3. One reading, the new half of its journey

```mermaid
sequenceDiagram
    participant Reducer as liveViewReducer
    participant Batcher as readingBatcher
    participant Client as backendClient
    participant API as FastAPI /ingest
    participant Ingest as IngestReadings
    participant DB as SQLite

    Note over Reducer,Batcher: every onReading (M1's live path) also does this
    Reducer->>Batcher: push(reading)
    Note over Batcher: every 5s, a setInterval in useLiveView fires
    Batcher->>Client: flush() -> [readings]
    Client->>API: POST /ingest {device_id, readings}
    API->>Ingest: IngestReadings(device_id, readings)
    loop each reading
        Ingest->>Ingest: validate_reading() — range + clock-skew check
    end
    Ingest->>DB: INSERT valid readings
    Ingest->>DB: UPSERT devices.last_seen
    API-->>Client: {accepted, rejected}
```

And separately, once per page load:

```mermaid
sequenceDiagram
    participant App as useLiveView (on mount)
    participant Client as backendClient
    participant API as FastAPI /readings
    participant Reducer as liveViewReducer
    participant UI as LiveScreen

    App->>Client: getLatestReadings(deviceId)
    loop heart_rate, step_count, battery_level
        Client->>API: GET /readings?device_id=&characteristic=&limit=1
        API-->>Client: latest row, or []
    end
    Client-->>App: {heart_rate, step_count, battery_level}
    App->>Reducer: dispatch({type: "hydrated", snapshot})
    Reducer->>UI: LiveViewState populated immediately
```

This second sequence is what makes the M2 demo criterion visible: it runs *before* (and independent of) whether the WebSocket ever manages to connect.

## 4. Component: backend (new)

```mermaid
flowchart TB
    subgraph Domain
        RD["Reading (device_id, characteristic, value, ts)"]
        DV["Device (id, status, last_seen)"]
        VAL["validate_reading<br/>range check per characteristic +<br/>reject future timestamps (5min clock-skew tolerance)"]
    end
    subgraph Application
        ING["IngestReadings<br/>validates each, persists valid ones,<br/>touches device, counts rejects"]
        LST["ListReadings<br/>latest() + window()"]
        P1["Port: ReadingsRepository"]
        P2["Port: DevicesRepository"]
        P3["Port: Clock"]
    end
    subgraph "Adapters"
        SQL["SqlAlchemyReadingsRepository /<br/>SqlAlchemyDevicesRepository (SQLite v1)"]
        CLK["SystemClock"]
    end
    subgraph Delivery
        AUTH["require_auth<br/>(bearer token dependency)"]
        API["FastAPI: POST /ingest, GET /readings"]
        CORS["CORSMiddleware<br/>(allows the Vite dev origin)"]
    end

    RD --> ING
    DV --> ING
    VAL --> ING
    ING --> P1 --> SQL
    ING --> P2 --> SQL
    ING --> P3 --> CLK
    LST --> P1
    API --> AUTH --> ING
    API --> LST
    CORS -.wraps.-> API
```

**Why a batch never fails wholesale:** `IngestReadings` validates each reading independently — one out-of-range value (say, a corrupted 999 bpm) is rejected and counted, but its neighbors in the same batch still get stored. Real device data is noisy; one bad sample shouldn't discard nine good ones.

**Why SQLite needed a small adapter-layer fix:** unlike Postgres, SQLite doesn't preserve timezone info through SQLAlchemy's `DateTime(timezone=True)` — a value written as UTC-aware comes back naive on read. `SqlAlchemyReadingsRepository`/`SqlAlchemyDevicesRepository` re-attach UTC on every read (`_as_utc()`) so domain code never has to know which database backend it's actually running against — exactly the kind of localized, adapter-only fix clean architecture is supposed to buy you.

**Why CORS needed an explicit fix (and wasn't in the original plan):** the companion app (`:5173`) and the backend (`:8000`) are different origins as far as a browser is concerned, even both on `localhost`. Without `CORSMiddleware`, every `POST /ingest` and `GET /readings` call was silently blocked by the browser before it reached FastAPI at all — this surfaced during manual verification as `net::ERR_FAILED` in the network log, not as a backend error (the backend never even saw the request).

**Auth:** a single static bearer token (`AUTH_TOKEN`, default `dev-demo-token`) checked on both routes — no login endpoint, no users table, per the architecture doc's lean-v1 choice. `GET /readings` and `POST /ingest` both 401 without it.

## 5. Component: companion app (extended)

Two small additions, both adapters — nothing in the reducer's *shape* changed, it just gained one more action type.

- **`readingBatcher.js`**: a closure holding a plain array. `push()` appends, `flush()` returns-and-clears. Deliberately has no timer of its own — `useLiveView`'s `setInterval` is what decides *when* to flush, so the accumulate logic is testable as pure data manipulation.
- **`backendClient.js`**: translates between two different reading shapes. The wire shape from the simulator is per-characteristic (`cumulative`/`delta` for steps, `percent` for battery); the backend's shape is always a flat `value`. `postReadings` does that translation on the way out; the reducer's new `hydrated` case reads the backend's flat `value` directly on the way back in — it does *not* reuse `applyReading`, because that function expects the wire shape, not the backend's.

**`liveViewState.js`'s new case:**
```js
case 'hydrated':
  return applySnapshot(state, action.snapshot)
```
`applySnapshot` only overwrites fields present in the snapshot — if the backend has never seen a device before (first run), `getLatestReadings` returns `null` for every characteristic and the initial state is left untouched, so there's no flash of `0`/`null` overwriting anything real.

## 6. What stayed exactly the same

The firmware simulator: not one file changed. `websocketDeviceConnection.js`, `Onboarding.jsx`, `LiveScreen.jsx`, `ConnectionStatusBadge.jsx`, `BatteryIndicator.jsx`: unchanged. The live-update behavior and the reconnect-backoff behavior from M1 both still work exactly as before — M2 only adds a second, independent path alongside them.

## 7. How to run the M2 demo

Three terminals, plus a browser. (Backend needs its own `.env` — see step 0.)

**Terminal 1 — firmware simulator** (same as M1):
```bash
cd firmware-simulator
source .venv/bin/activate
python -m delivery.cli
```

**Terminal 2 — backend:**
```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate   # first time only
pip install -r requirements.txt                       # first time only
cp ../.env.example .env                                # first time only — sets DATABASE_URL, AUTH_TOKEN
uvicorn delivery.main:app --port 8000
```

**Terminal 3 — companion app:**
```bash
cd companion-app
cp .env.example .env   # first time only — adds VITE_BACKEND_URL/VITE_BACKEND_AUTH_TOKEN
npm install             # first time only
npm run dev
```

**Browser:**
1. Open `http://localhost:5173`, click **Connect** — live HR/steps update as in M1.
2. Wait ~5–10s so at least one background batch flush happens (or just watch Terminal 2 for `POST /ingest 200`).
3. **The actual M2 proof:** stop the firmware simulator entirely (`Ctrl-C` in Terminal 1), then reload the browser tab and click **Connect** again. The app will show **Disconnected** (it can never reach the device) but will still display the last HR/steps/battery values — fetched from the backend, not the device. This is data surviving independent of the live connection, not just a page refresh.
4. Restart the simulator to resume the live demo.

**To run the automated tests instead:**
```bash
cd backend && pytest              # 14 tests
cd companion-app && npx vitest run  # 12 tests
```
