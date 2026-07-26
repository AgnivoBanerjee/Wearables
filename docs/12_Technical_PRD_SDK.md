# Technical PRD — SDK (BLE Abstraction Library)

**Status:** Built & demoed, Milestone 3 (2026-07-16 → 2026-07-23), with a same-day architecture correction on 2026-07-24 (see §2). Added when the real assignment brief made "a reusable SDK that abstracts BLE communication" an explicit, separately-evaluated deliverable.
**Related:** [01_Architecture_Overview.md](./01_Architecture_Overview.md), [03_Technical_PRD_Firmware_Simulator.md](./03_Technical_PRD_Firmware_Simulator.md) §4 (the protocol this SDK wraps), [04_Technical_PRD_Companion_App.md](./04_Technical_PRD_Companion_App.md) (the SDK's first consumer)

## 1. Purpose

A standalone, reusable client library that hides the BLE protocol (services, characteristics, binary encoding, MTU framing — see `03_...` §4) behind a small, well-documented API, so an app author never touches raw bytes or transport details. This is what makes "reusable" true in practice: the companion app is the SDK's first consumer, not its only possible one — a second app (or a test script, or a future native app) could sit on the same SDK without knowing anything about GATT.

## 2. As built

A plain JS (ESM, no TypeScript — a deliberate lean simplification of this section's original "JS/TS" wording) package, `sdk/`, living in the same monorepo and consumed by `companion-app/` as a local file dependency (no npm publish needed for a POC). Internally it mirrors the clean-architecture split from `08_Engineering_Principles_Clean_Architecture.md`, using the same generic folder names as every other component (not domain-specific ones like `protocol/`/`transport/` — that naming was floated before the SDK was actually built and didn't survive contact with the real dependency-direction rules):

- **`domain/models.js`** — the shape of a decoded reading (`heartRateReading`, `stepCountReading`, `batteryLevelReading`, `statusChangeReading`): plain factory functions, no wire-format knowledge, no I/O.
- **`adapters/protocol.js`** — the actual GATT byte-packing: given raw bytes, construct a `domain/models.js` shape; encode Control Point opcodes into bytes. This was originally (wrongly) filed under `domain/` — moved here 2026-07-24 once it was clear it does the identical job to firmware's `adapters/gatt_codec.py`.
- **`adapters/MockTransport.js`** — implements the `Transport` port (`connect`, `disconnect`, `write`, `onNotification`, `onDisconnect`); owns the WebSocket to the firmware simulator's mocked-BLE endpoint, *and* calls `protocol.js`'s encode/decode directly, so the port it exposes exchanges decoded readings/`ControlCommand`s, never raw bytes. A future `BleTransport` adapter (Web Bluetooth or a React Native BLE library) would implement the same port.
- **`application/WearableClient.js`** (facade) — the public API. Takes an injected `Transport`, re-emits typed events to consumers, tracks per-characteristic `missedCount`. Touches no bytes and imports neither `protocol.js` nor `models.js` — this is the SDK's "application" layer, and as of 2026-07-24 it's genuinely transport-agnostic in the way that name implies, not just in principle.

## 3. Public API (developer experience is the point)

```js
import { WearableClient, createMockTransport } from '@wearables-poc/sdk'

const client = new WearableClient({ transport: createMockTransport({ url: 'ws://localhost:8765' }) })

await client.connect('sim-device-001')

client.on('heartRate', (reading) => { /* { bpm, seq, missedCount, ts } */ })
client.on('stepCount', (reading) => { /* { cumulative, delta, missedCount, ts } */ })
client.on('batteryLevel', (reading) => { /* { percent, isLow, missedCount, ts } */ })
client.on('statusChange', (status) => { /* 'CONNECTED' | 'STREAMING' | ... */ })
client.on('disconnected', () => { /* … */ })

await client.sendControl('setPlaybackSpeed', { multiplier: 60 })
await client.disconnect()
```

Design choices worth stating explicitly, since "SDK quality and developer experience" is a named evaluation criterion:
- **Event-based, not callback-per-characteristic-UUID** — a consumer shouldn't need to know a UUID exists. `on('heartRate', ...)` is the whole interface; `adapters/protocol.js` is where UUIDs live and stay.
- **`WearableClient` takes an injected `Transport` instance, not a `{ transport: 'mock' }` string.** An earlier sketch of this API used the string form — rejected once built, because it would force `WearableClient` (application) to import `MockTransport` (a concrete adapter) internally to resolve the string, exactly the rule this whole project enforces against. The composition root (a consumer's own entry point) builds the transport and injects it; going from mocked to real BLE later is still a one-line change at the call site, just via a different factory function (`createMockTransport` → `createBleTransport`), not a different constructor shape.
- **`missedCount` is surfaced, not hidden** — per `03_...` §4.3, BLE notifications aren't guaranteed; a good SDK tells the truth about that instead of presenting an artificially perfect stream.
- **Errors are typed, not thrown strings** — `connect()` rejects with a `ConnectionError`/`TimeoutError` distinguishable by type, so a consuming app can handle "device not found" differently from "connection dropped mid-stream."

## 4. Testing strategy — as built (23 tests)

- **Unit (`adapters/protocol.js`):** encode/decode round-trip tests against the exact byte layouts in `03_...` §4.1 — e.g., a 2-byte Heart Rate Measurement payload decodes to the right bpm and flags, a malformed/truncated payload raises rather than silently returning garbage.
- **Unit (`WearableClient`):** drive it against a fake `Transport` (not the real mock server) to verify event wiring, sequence-gap detection, and control-point request/response — fast, no network/process involved.
- **Deliberately no automated cross-process integration test** — spinning up the Python firmware simulator inside a JS test run adds real flakiness for little gain. Instead, `sdk/examples/standalone-demo.js` run manually against a live simulator is both the integration proof and the literal artifact the M3 demo criterion asks for ("the SDK working standalone"). A documented scope choice, not an oversight — see `docs/14_System_Design_Document.html` §9.

## 5. Non-functional requirements

- Small footprint and minimal dependencies — a real mobile SDK can't drag in a heavy dependency tree; the POC version should reflect that discipline even though bundle size isn't graded directly.
- No React/UI-framework dependency of any kind — the SDK must be usable from a plain Node script (this is exactly the M3 demo criterion: showing it work with no app UI involved).

## 6. Upgrade path (only if time permits)

Add a `BleTransport` adapter (Web Bluetooth API in-browser, or `react-native-ble-plx` if/when the app wraps to React Native) implementing the same `Transport` port as `MockTransport` — `WearableClient` and every consumer's code stays unchanged. A production version would likely also ship native (Swift/Kotlin) rather than JS/TS; the POC's JS/TS choice is the lean one, documented as such rather than assumed to be the final answer.

## 7. Out of scope (v1)

Real BLE transport implementation, multi-device connection management (one `WearableClient` per device, no fleet/multiplexing), background/reconnection-on-app-resume behavior (mobile-OS-specific, not meaningful for a web app), publishing to npm.
