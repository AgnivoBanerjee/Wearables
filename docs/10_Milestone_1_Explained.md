# Milestone 1 Explained — Walking Skeleton

**Status:** Landed and demoed 2026-07-16 (tag `milestone-1`)
**Related:** [03_Technical_PRD_Firmware_Simulator.md](./03_Technical_PRD_Firmware_Simulator.md), [04_Technical_PRD_Companion_App.md](./04_Technical_PRD_Companion_App.md), [09_Block_Diagrams.md](./09_Block_Diagrams.md)

This is a narrative walkthrough of what M1 actually does, at three levels of zoom: the whole system, each component, and the internals of each component. Read this before touching the code again after a break.

## 1. What M1 proves, in one sentence

A Python process structured like real firmware can generate realistic sensor data and stream it over a WebSocket to a React app that renders it live — with no backend, no database, and nothing surviving a restart. That last part is deliberate: M2 is specifically about making data survive.

## 2. The whole system, one diagram

```mermaid
flowchart LR
    subgraph FW["firmware-simulator (Python process, :8765)"]
        WG["WaveformGenerator + StepCadenceModel<br/>(domain)"] --> SUC["SamplingUseCase<br/>(application)"]
        CSM["ConnectionStateMachine<br/>(domain)"] --> SUC
        SUC --> SINK["WebSocketReadingsSink<br/>(adapter)"]
    end

    SINK -->|"JSON per reading, ~1/sec<br/>{characteristic, value, device_id, ts}"| ADAPTER

    subgraph APP["companion-app (browser, :5173)"]
        ADAPTER["WebSocketDeviceConnection<br/>(adapter)"] --> REDUCER["liveViewReducer<br/>(state)"]
        REDUCER --> UI["LiveScreen<br/>(delivery)"]
    end
```

Nothing else exists yet — no arrows into a database, no backend box. That's the point.

## 3. One reading, traced end to end

```mermaid
sequenceDiagram
    participant Tick as SamplingUseCase.tick()
    participant Sink as WebSocketReadingsSink
    participant Wire as WebSocket
    participant Adapter as WebSocketDeviceConnection
    participant Reducer as liveViewReducer
    participant UI as LiveScreen

    Tick->>Tick: WaveformGenerator.tick() -> 74 bpm
    Tick->>Tick: StepCadenceModel.tick() -> cumulative 3214, delta 2
    Tick->>Sink: publish(HeartRateReading), publish(StepReading), publish(BatteryLevel)
    Sink->>Wire: {"characteristic":"heart_rate","value":74,"unit":"bpm","device_id":"sim-device-001","ts":"..."}
    Wire->>Adapter: onmessage(event)
    Adapter->>Reducer: dispatch({type:"reading-received", reading})
    Reducer->>UI: new LiveViewState {currentHr: 74, ...}
    UI->>UI: re-render, number changes on screen
```

This repeats once per second for as long as both processes are alive and a browser tab is connected.

## 4. Component: firmware simulator

Four layers, dependencies point inward (delivery → application → domain; adapters implement ports that application/domain own).

```mermaid
flowchart TB
    subgraph Domain
        WG["WaveformGenerator<br/>baseline 62-75bpm + jitter +<br/>activity epochs (30-90s ramps)"]
        SC["StepCadenceModel<br/>cadence 1.5-2.5 steps/sec<br/>while WaveformGenerator.is_active"]
        CSM["ConnectionStateMachine<br/>ADVERTISING→CONNECTED→STREAMING<br/>→DISCONNECTED→RECONNECTING"]
        RB["ReadingBuffer<br/>bounded ring buffer,<br/>oldest-dropped-when-full"]
    end
    subgraph Application
        SUC["SamplingUseCase<br/>ticks domain, buffers while<br/>not STREAMING, flushes on reconnect"]
        P1["port: ReadingsSink"]
        P2["port: ClockSource"]
    end
    subgraph "Adapters"
        WS["WebSocketReadingsSink<br/>owns client set + broadcast + accept loop"]
        CLK["SystemClock / CompressedClock"]
    end
    subgraph Delivery
        CLI["cli.py<br/>argparse + composition root"]
    end

    WG --> SUC
    SC --> SUC
    CSM --> SUC
    RB --> SUC
    SUC --> P1 --> WS
    SUC --> P2 --> CLK
    CLI -.wires everything.-> SUC
    WS -.on_client_connected/disconnected.-> CSM
```

**What happens once per second** (`SamplingUseCase.tick()`, [application/sampling.py](../firmware-simulator/application/sampling.py)):
1. Ask `WaveformGenerator` for the next HR value — a resting baseline that either jitters slightly or, when an activity epoch is underway, ramps toward 150bpm and back over 30–90 simulated seconds.
2. Ask `StepCadenceModel` for the next step delta — zero unless `WaveformGenerator.is_active` is true, in which case both move together (same underlying activity signal).
3. Check `ConnectionStateMachine.status`. If `STREAMING`: drain anything sitting in `ReadingBuffer` and publish it first, then publish this tick's three readings. If anything else (no client connected): push this tick's three readings into `ReadingBuffer` instead, dropping the oldest if it's full.

**What moves the state machine:** not the sampling loop. `WebSocketReadingsSink.make_handler()` calls `SamplingUseCase.on_client_connected()` the instant the first browser tab's socket opens, and `on_client_disconnected()` when the last one closes. The state machine itself is just a table of legal transitions — calling `transition_to()` with an illegal target raises `IllegalTransitionError` rather than silently corrupting state.

**Composition root:** [delivery/cli.py](../firmware-simulator/delivery/cli.py) is the *only* file that imports every concrete adapter class at once. It parses `--device-id`/`--port`/`--seed`/`--playback-speed`, builds everything, and starts the `websockets.serve()` accept loop plus `SamplingUseCase.run_forever()`.

## 5. Component: companion app

```mermaid
flowchart TB
    subgraph "Adapter"
        WSC["websocketDeviceConnection.js<br/>connect(url, {onReading, onStatusChange})<br/>backoff reconnect: 500ms→1s→2s→5s"]
    end
    subgraph State
        RED["liveViewReducer<br/>reading-received: applies by characteristic<br/>status-changed: updates connectionStatus"]
        HOOK["useLiveView(shouldConnect)<br/>glues adapter to reducer via useEffect"]
    end
    subgraph Delivery
        ONB["Onboarding.jsx<br/>pairing stub"]
        LS["LiveScreen.jsx<br/>dumb, reads viewState only"]
        BADGE["ConnectionStatusBadge / BatteryIndicator"]
        APP["App.jsx<br/>paired ? LiveScreen : Onboarding"]
    end

    WSC --> HOOK --> RED
    RED --> LS
    LS --> BADGE
    APP --> ONB
    APP --> LS
```

**The adapter's four events** ([src/adapters/websocketDeviceConnection.js](../companion-app/src/adapters/websocketDeviceConnection.js)): `onopen` reports `connected` and resets the retry counter; `onmessage` parses JSON and calls `onReading`; `onclose` reports `disconnected` and schedules the next reconnect attempt at an increasing delay; `onerror` just force-closes the socket, which triggers the same `onclose` path. This is the entire "mirrors real BLE reconnection UX" requirement — a plain backoff loop, but shaped as an interface a future real-BLE adapter could also implement without touching anything upstream of it.

**The one real decision in the app** lives in the reducer ([src/application/liveViewState.js](../companion-app/src/application/liveViewState.js)): for `step_count` it reads `cumulative`, never `delta` — so today's total is always correct even if some packets were dropped in transit. Unrecognized characteristics (like `device_status`, which the simulator doesn't emit yet) are ignored, not errored.

**Delivery is intentionally dumb**: `App.jsx` holds exactly one piece of state (`paired: boolean`) and swaps between `Onboarding` and `LiveScreen`. `LiveScreen`/`ConnectionStatusBadge`/`BatteryIndicator` only ever read `viewState` as a prop — none of them touch the WebSocket or the reducer directly.

## 6. Component: backend

Doesn't exist yet beyond empty `domain/`/`application/`/`adapters/`/`delivery/` folders. The app currently talks *directly* to the simulator over WebSocket for everything. M2 inserts the backend as an intermediary so data survives beyond a single browser session — see [11_Milestone_2_Explained.md](./11_Milestone_2_Explained.md) once that lands.

## 7. How to run the M1 demo

Two terminals, plus a browser.

**Terminal 1 — firmware simulator:**
```bash
cd firmware-simulator
source .venv/bin/activate   # created once via: python3 -m venv .venv
pip install -r requirements.txt   # first time only
python -m delivery.cli
```
You should see log lines like `device sim-device-001 streaming on ws://localhost:8765`.

**Terminal 2 — companion app:**
```bash
cd companion-app
npm install   # first time only
npm run dev
```
You should see `Local: http://localhost:5173/`.

**Browser:**
1. Open `http://localhost:5173`.
2. Wait ~1s for "Found: sim-device-001", click **Connect**.
3. Watch heart rate and step count update roughly once per second — that's the live data path working.

**To see the reconnect behavior specifically** (optional, but the most convincing part of the demo):
4. In Terminal 1, `Ctrl-C` the simulator. The app should show **Disconnected** within a couple seconds and freeze on the last values.
5. Restart it (`python -m delivery.cli` again). The app should show **Connected** again within ~5s (the backoff schedule) and readings resume. Terminal 1's log will show `flushed N buffered readings on reconnect` if any ticks happened while a client transition was mid-flight.

**To run the automated tests instead of the manual demo:**
```bash
cd firmware-simulator && pytest        # 12 tests
cd companion-app && npx vitest run     # 7 tests
```
