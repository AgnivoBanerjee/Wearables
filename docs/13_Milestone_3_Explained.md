# Milestone 3 Explained — BLE Protocol + SDK

**Status:** Landed and demoed 2026-07-23
**Related:** [03_Technical_PRD_Firmware_Simulator.md](./03_Technical_PRD_Firmware_Simulator.md) §4, [12_Technical_PRD_SDK.md](./12_Technical_PRD_SDK.md), [09_Block_Diagrams.md](./09_Block_Diagrams.md) §2/§6/§8, [10_Milestone_1_Explained.md](./10_Milestone_1_Explained.md), [11_Milestone_2_Explained.md](./11_Milestone_2_Explained.md)

**Superseded 2026-07-24:** this doc is a point-in-time narrative of M3 as it landed, and stays that way — but one path it references throughout, `sdk/src/domain/protocol.js`, was split the next day into `sdk/src/adapters/protocol.js` (the byte-level codec) and `sdk/src/domain/models.js` (the reading shapes it constructs) — `protocol.js` had been misclassified as domain when it does the same job as firmware's `adapters/gatt_codec.py`. See `09_Block_Diagrams.md` §8 for the current, accurate structure.

Read the M1/M2 docs first — this covers only what's new: the wire format switching from JSON to real GATT binary, a standalone SDK, and the companion app retargeted onto it. Three sub-sessions in one doc, since they're one coherent unit of work: M3.1 (firmware → real GATT), M3.2 (build `sdk/`), M3.3 (retarget the app).

## 1. What M3 proves, in one sentence

The same clean-architecture ports that made M1→M2 a config swap (not a rewrite) just proved it again at a much bigger scale: the wire format changed from JSON text to packed binary GATT frames, an entire new consumer library got built, and the companion app switched to it — and through all of that, `domain/liveViewState.js`, every `delivery/` screen, and the reducer's tests never changed once.

## 2. M3.1 — the firmware simulator speaks real GATT now

**Before:** `{"characteristic": "heart_rate", "value": 74, "unit": "bpm", ...}` — readable, but not legal over real BLE (JSON doesn't fit the protocol at all, let alone the MTU).

**After:** binary frames, `[characteristic_id: 1 byte][payload]`, built against a genuinely specified GATT profile (`docs/03` §4): the standard Heart Rate (`0x180D`) and Battery (`0x180F`) BLE SIG services reused as-is, plus a custom Wearable Activity service for Step Count, Device Status, and a Control Point. Every payload is 3–9 bytes, comfortably under the 20-byte MTU floor — which is enforced by a real assertion (`PayloadTooLargeError`), not just documented.

```mermaid
flowchart TB
    subgraph Domain
        M["models.py<br/>+ seq: int on every reading<br/>+ DeviceStatusReading (new)"]
        C["control.py (new)<br/>SetPlaybackSpeedCommand, RequestSyncCommand, OtaStubCommand"]
    end
    subgraph Application
        SUC["SamplingUseCase<br/>+ 4 per-characteristic seq counters<br/>+ handle_control()<br/>+ _emit_status() on connect/disconnect"]
    end
    subgraph Adapters
        CODEC["gatt_codec.py (new)<br/>encode_reading, decode_control_write,<br/>encode_control_response — the only file<br/>that imports struct"]
        SINK["MockBleReadingsSink<br/>(renamed from WebSocketReadingsSink)<br/>binary frames, real Control Point handling"]
    end

    M --> SUC
    C --> SUC
    SUC --> CODEC --> SINK
```

**Two things worth understanding, not just knowing:**
- **`seq` increments once per tick regardless of buffered-vs-streamed**, so a client that reconnects and receives the flushed backlog sees a gapless sequence (0,1,2,3...) instead of one that looks like it skipped ahead — verified directly by `test_seq_is_gapless_across_buffer_then_flush`.
- **The Control Point actually does something now.** M1/M2's inbound handler was `async for _ in websocket: pass` — a real no-op. Now a `set_playback_speed` write decodes into a domain command, changes `CompressedClock`'s speed live, and a response frame goes back to that one client — verified live in this session's `standalone-demo.js` run (see §4).

## 3. M3.2 — `sdk/`, a standalone client library

New top-level package, zero dependency on React or any app — the same domain/application/adapters split as the other two components, applied to a library instead of a service:

```mermaid
flowchart TB
    subgraph "domain/protocol.js"
        DEC["decode(frame) → typed reading"]
        ENC["encodeSetPlaybackSpeed / encodeRequestSync / encodeOtaStub"]
    end
    subgraph application
        WC["WearableClient (facade)<br/>connect, on(event,cb), sendControl, disconnect<br/>+ missedCount gap tracking"]
        PORT["Port: Transport<br/>connect, disconnect, write, onNotification, onDisconnect"]
    end
    subgraph "adapters/MockTransport.js"
        MT["owns the real WebSocket + reconnect backoff"]
    end

    MT --> PORT --> WC --> DEC
    WC --> ENC --> PORT --> MT
    WC -->|"5 typed events"| CONSUMER["Consumer"]
```

**`domain/protocol.js` mirrors `gatt_codec.py` byte-for-byte** — same characteristic IDs, same `struct` layouts, same opcodes — but it's a second, independent implementation, not shared code. That's deliberate: a real device's C firmware and a real phone SDK never share a codebase either.

**Two design decisions worth flagging, both deviations from the original sketch, both for the same reason (application must never import a concrete adapter):**
1. `docs/12`'s public-API example showed `new WearableClient({ transport: 'mock' })` — a string shorthand. The actual constructor takes a real `Transport` *instance*, built by whoever's composing the client (`delivery/App.jsx`, or the standalone script). If `WearableClient` knew how to construct a `MockTransport` from a string, it would be importing a concrete adapter itself — exactly the violation fixed twice already this project in the companion app.
2. The `Transport` port grew a 5th method, `onDisconnect`, beyond `docs/12`'s four-method summary — a socket can drop with no GATT notification to explain it, so `WearableClient` needs a separate channel for that, distinct from decoded readings arriving via `onNotification`.

**Where `ts` actually comes from:** the wire never encodes a timestamp (real BLE characteristics don't either) — `WearableClient` stamps `Date.now()` the moment a reading is decoded, i.e. "when the app received this," not "when the device generated it." Real phone apps work the same way; they don't trust a peripheral's wall clock.

**`missedCount`:** `WearableClient` tracks the last-seen `seq` per reading type and reports the gap on the next one — this is application-layer state (orchestration), which is why it lives here and not in the stateless `protocol.js` decoder.

## 4. Standalone verification — the actual M3 demo criterion

`sdk/examples/standalone-demo.js` is a plain Node script — no React, no browser, no app. Run against a live `firmware-simulator`, it:
1. Connects and streams typed `heartRate`/`stepCount`/`batteryLevel` events with gapless `seq`/`missedCount=0`.
2. Receives one `[status] STREAMING` event — the device announcing its own state on connect.
3. Sends `sendControl('setPlaybackSpeed', { multiplier: 10 })` and gets back `{success: true, message: "speed=10x"}` — and the HR ramp visibly speeds up in the following output, proving the round-trip actually changed device behavior, not just that a response arrived.
4. Disconnects cleanly.

This is the literal artifact the milestone plan means by "show the SDK's public API in isolation... no app UI involved."

## 5. M3.3 — retargeting the companion app

The payoff of two whole prior sessions spent fixing the companion app's clean architecture: this was a **new adapter and nothing else.**

```mermaid
flowchart LR
    subgraph unchanged["Unchanged"]
        RED["domain/liveViewState.js"]
        HOOK["application/useLiveView.js"]
        SCREENS["every delivery/ screen"]
    end
    subgraph changed["Changed"]
        OLD["adapters/websocketDeviceConnection.js<br/>(deleted)"]
        NEW["adapters/wearableClientDeviceConnection.js<br/>(new — wraps WearableClient)"]
        ROOT["delivery/App.jsx<br/>(swaps which adapter it injects)"]
    end
    NEW -.replaces.-> OLD
    ROOT --> NEW
    ROOT --> HOOK
```

`wearableClientDeviceConnection.js` subscribes to `WearableClient`'s five events and translates each into the exact same `onReading({characteristic, ...})`/`onStatusChange(status)` shape the old WebSocket adapter produced — `liveViewState.js`'s reducer never learns the SDK exists. Two small translation tables live in this one adapter, same job `backendClient` already does for reading shapes:
- **Reading shape:** `{bpm}` → `{characteristic: 'heart_rate', value}`, etc.
- **Status vocabulary:** the device's own states (`STREAMING`/`CONNECTED`/`ADVERTISING`/`RECONNECTING`) map to the app's UI states (`connected`/`connecting`/`connecting`/`reconnecting`); the transport's separate `disconnected` event maps to the app's `disconnected`.

**One small, deliberate port change:** `DeviceConnection.connect(url, ...)` became `connect(deviceId, ...)`. The old signature took a WebSocket URL, which only ever made sense for that one adapter — a real device connection is identified by *what* device, not *where* a socket happens to live. `useLiveView.js` already had `deviceId` on hand (for `backendClient` calls), so it now does double duty.

## 6. Verified end to end, live

Beyond the automated suites (23 SDK tests, 12 companion-app tests, 32 firmware-simulator tests, all green): started simulator + backend + app together, clicked Connect, watched HR/steps update live through the full binary-GATT → SDK → adapter → reducer chain — then killed the simulator and confirmed "Disconnected" (via the SDK's `onDisconnect`, not the old adapter's socket handling), restarted it and confirmed automatic reconnect and a fresh `STREAMING` status, and reloaded the page to confirm the M2 persistence-on-hydration behavior still works unchanged. Visually and behaviorally identical to M2 — which is exactly the "app unchanged from the outside" half of the demo criterion.

## 7. How to run the M3 demo

**Standalone SDK (no app):**
```bash
cd firmware-simulator && source .venv/bin/activate && python -m delivery.cli   # terminal 1
node sdk/examples/standalone-demo.js                                          # terminal 2
```

**Full stack (same as M1/M2, app now running on the SDK underneath):**
```bash
cd firmware-simulator && source .venv/bin/activate && python -m delivery.cli   # terminal 1
cd backend && source .venv/bin/activate && uvicorn delivery.main:app --port 8000  # terminal 2
cd companion-app && npm install && npm run dev                                # terminal 3
```
Open `http://localhost:5173`, click Connect — same demo script as `docs/11` §7 from here on.

**Automated tests:**
```bash
cd firmware-simulator && pytest       # 32 tests
cd sdk && npm install && npx vitest run   # 23 tests
cd companion-app && npx vitest run    # 12 tests
```
