# Technical PRD — SDK (BLE Abstraction Library)

**Status:** Built & demoed, Milestone 3 (2026-07-16 → 2026-07-23), with a same-day architecture correction on 2026-07-24 (see §2). Added when the real assignment brief made "a reusable SDK that abstracts BLE communication" an explicit, separately-evaluated deliverable. **Living document** — kept current alongside every SDK-affecting change, per standing project rule; see §8 for the real-BLE pivot in progress since 2026-07-29.
**Related:** [01_Architecture_Overview.md](./01_Architecture_Overview.md), [03_Technical_PRD_Firmware_Simulator.md](./03_Technical_PRD_Firmware_Simulator.md) §4 (the protocol this SDK wraps) and §9 (the real ESP32 hardware port), [04_Technical_PRD_Companion_App.md](./04_Technical_PRD_Companion_App.md) (the SDK's first consumer)

## 1. Purpose

A standalone, reusable client library that hides the BLE protocol (services, characteristics, binary encoding, MTU framing — see `03_...` §4) behind a small, well-documented API, so an app author never touches raw bytes or transport details. This is what makes "reusable" true in practice: the companion app is the SDK's first consumer, not its only possible one — a second app (or a test script, or a future native app) could sit on the same SDK without knowing anything about GATT.

## 2. As built

A plain JS (ESM, no TypeScript — a deliberate lean simplification of this section's original "JS/TS" wording) package, `sdk/`, living in the same monorepo and consumed by `companion-app/` as a local file dependency (no npm publish needed for a POC). Internally it mirrors the clean-architecture split from `08_Engineering_Principles_Clean_Architecture.md`, using the same generic folder names as every other component (not domain-specific ones like `protocol/`/`transport/` — that naming was floated before the SDK was actually built and didn't survive contact with the real dependency-direction rules):

- **`domain/models.js`** — the shape of a decoded reading (`heartRateReading`, `stepCountReading`, `batteryLevelReading`, `statusChangeReading`): plain factory functions, no wire-format knowledge, no I/O.
- **`adapters/protocol.js`** — the actual GATT byte-packing: given raw bytes, construct a `domain/models.js` shape; encode Control Point commands into bytes. This was originally (wrongly) filed under `domain/` — moved here 2026-07-24 once it was clear it does the identical job to firmware's `adapters/gatt_codec.py`. Heart Rate/Battery/Step Count/Device Status stay hand-packed; Control Point's own encode/decode was migrated to protobuf 2026-07-31 (`adapters/control.pb.js`, generated from `proto/control.proto` via protobufjs) — see §10.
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

## 4. Testing strategy — as built (36 tests)

- **Unit (`adapters/protocol.js`):** encode/decode round-trip tests against the exact byte layouts in `03_...` §4.1 — e.g., a 2-byte Heart Rate Measurement payload decodes to the right bpm and flags, a malformed/truncated payload raises rather than silently returning garbage.
- **Unit (`WearableClient`):** drive it against a fake `Transport` (not the real mock server) to verify event wiring, sequence-gap detection, and control-point request/response — fast, no network/process involved.
- **Deliberately no automated cross-process integration test** — spinning up the Python firmware simulator inside a JS test run adds real flakiness for little gain. Instead, `sdk/examples/standalone-demo.js` run manually against a live simulator is both the integration proof and the literal artifact the M3 demo criterion asks for ("the SDK working standalone"). A documented scope choice, not an oversight — see `docs/14_System_Design_Document.html` §9.

## 5. Non-functional requirements

- Small footprint and minimal dependencies — a real mobile SDK can't drag in a heavy dependency tree; the POC version should reflect that discipline even though bundle size isn't graded directly.
- No React/UI-framework dependency of any kind — the SDK must be usable from a plain Node script (this is exactly the M3 demo criterion: showing it work with no app UI involved).

## 6. Upgrade path — superseded by §8

This section originally read "only if time permits": add a `BleTransport` adapter later, unforced. That's no longer accurate — interviewer feedback (§8) made real BLE transport a required deliverable, not a stretch upgrade. Left here for history; the active plan is §8.

## 7. Out of scope (v1, pre-pivot)

As of Milestone 3: real BLE transport implementation, multi-device connection management (one `WearableClient` per device, no fleet/multiplexing), background/reconnection-on-app-resume behavior (mobile-OS-specific, not meaningful for a web app), publishing to npm. The first item is now explicitly in scope — see §8. The rest still stand.

## 8. Real BLE transport pivot (started 2026-07-29)

**Why:** direct interviewer feedback after the M3 demo: the mocked-WebSocket transport isn't a real Bluetooth implementation, and the SDK specifically — not just the firmware — needs to own the entire BLE logic: GATT discovery, connection lifecycle, every event, reconnection.

**Plan:** add `adapters/BleTransport.js` implementing the exact same `Transport` port `MockTransport.js` already implements (`connect`, `disconnect`, `write`, `onNotification`, `onDisconnect`) — per §2's design, this should be closer to a drop-in than a rewrite, since `WearableClient` and `protocol.js` were already written transport-agnostic. Concretely:

- **Transport:** Web Bluetooth API (`navigator.bluetooth.requestDevice` → GATT server → service/characteristic discovery), Chrome/Edge only — a real documented constraint of the browser API, not a shortcut. Talks to the real ESP32-C6 firmware (`firmware-esp32/`, see `03_...` §9) advertising the same GATT profile the mock transport already speaks.
- **Connection lifecycle the SDK must now own directly** (previously hidden behind the WebSocket): device selection/pairing prompt, `GATTServer.connect()`, primary service + characteristic discovery by UUID, `startNotifications()` per characteristic, `characteristicvaluechanged` event wiring, `gattserverdisconnected` event (Web Bluetooth's equivalent of the firmware's `BLE_GAP_EVENT_DISCONNECT` — same real-world causes: out of range, interference, device powered off), and reconnect-on-disconnect logic living in the SDK, not the app.
- **`protocol.js` needs no changes** — it already only knows about bytes in/out, not where they came from; this is the payoff of the 2026-07-24 architecture fix (§2) landing before this pivot, not after.
- **`WearableClient` needs no changes** either, for the same reason — this is the concrete test of whether the transport-agnostic claim in §2 was real.

**Verification approach:** same honest constraint as the firmware side (`03_...` §9) — Web Bluetooth requires a real Chrome window with a real BLE radio talking to real hardware, so it can't be exercised headlessly in a sandbox. First real test happens once the ESP32-C6 board is flashed.

## 9. React Native BLE transport — built on `react-native-ble-manager`, hardware-verified (2026-07-30 to 2026-07-31)

**Why:** the interviewer confirmed he wants real BLE with full control over the connection — pairing, background behavior, connection parameters — none of which Web Bluetooth can expose to a web page (§8 already documents that constraint honestly). This adds a *third* independent `Transport` implementation (mock, Web Bluetooth, native), not a replacement for §8's — `BleTransport.js` stays the right choice for anyone testing from a browser, which is still how Agnivo verifies real hardware from this machine.

**`adapters/BleTransportNative.js`** implements the exact same `Transport` port as the other two, over `react-native-ble-manager`:
- **Scan-and-match, not filtered scan:** the adapter's `scan()` call broadly discovers peripherals via `onDiscoverPeripheral`, then checks each result's `.name` itself, stopping the scan on a match — same approach as the Web Bluetooth adapter has to take manually, since neither library's scan primitive filters by exact advertised name on its own.
- **Plain `number[]` arrays, not base64:** unlike `react-native-ble-plx` (this adapter's first library, replaced — see below), `react-native-ble-manager` exchanges characteristic values as plain byte arrays across the bridge, so no base64 codec is needed at all — one less thing to test or get wrong.
- **`bleUuids.js` shared** with `BleTransport.js`, expressed as full 128-bit UUID strings (native BLE stacks only ever compare full strings, unlike Web Bluetooth which also accepts 16-bit aliases).
- **Same `[characteristic-id][payload]` frame synthesis** as `BleTransport.js`, for the same reason — keeps `protocol.js`'s `decode()` untouched across all three transports.
- **A one-time device-status read after subscribing**, not just a notification subscription: firmware-esp32's GATT server fires its device-status "STREAMING" notification exactly once, synchronously on BLE connect — before any central has had a chance to enable that characteristic's notifications, so the very first (and, for a normal session, only) status transition is reliably dropped by the BLE stack. `connect()` does one `BleManager.read()` of that characteristic right after `startNotification()`, decoding the result through the same `decode()` path a live notification would use. This required a matching firmware fix — see `03_Technical_PRD_Firmware_Simulator.md`'s GATT server notes: the characteristic was declared NOTIFY-only, so the read was rejected outright ("Reading is not permitted") until `BLE_GATT_CHR_F_READ` was added to its flags.

**`sdk/src/index.js`'s shared barrel never exports this adapter** — `react-native-ble-manager` is a native module with no meaning outside a real RN runtime, and `companion-app` (the plain web app) also depends on this SDK; ESM imports resolve statically, so an unused export would still force the web app's Vite build to resolve it. Reached instead via a dedicated `package.json` subpath export (`./src/adapters/BleTransportNative.js`), imported only from `companion-app-native`'s own composition root.

**Library swap, 2026-07-31 — `react-native-ble-plx` replaced with `react-native-ble-manager`:** the original implementation (built 2026-07-30, documented in earlier drafts of this section) connected successfully in isolation but its event-based notifications never arrived on a real device: `react-native-ble-plx` has no `codegenConfig` at all, relying entirely on a legacy `RCTEventEmitter`/`hasListeners` pattern for every event it emits (state changes, scan results, and by extension all characteristic notifications) — confirmed structurally incompatible with this app's React Native 0.86 Bridgeless architecture (the default, with no opt-out on iOS), via live testing on a real iPhone across multiple distinct event types and several workarounds (bridge warm-up delays, promise-based state polling, scan retry loops), none of which recovered event delivery. Promise-based calls worked fine throughout — only events were silently dropped. `react-native-ble-manager` declares a genuine `codegenConfig` (`BleManagerSpec`, a real TurboModule spec) and, once linked, both scan-result and characteristic-value events were confirmed delivered live and continuously on the same physical device — the actual fix, not a workaround.

**Verified against real hardware, not just mocked** (`sdk/test/bleTransportNative.test.js`, part of the SDK's 36 tests total, mocking `react-native-ble-manager`'s API surface since the real library needs an actual native bridge no test environment here has): scan-match-connect-subscribe wiring, the device-status read fallback, notification decoding through the same frame shape `protocol.js` expects (filtered correctly by peripheral ID), Control Point write framing, disconnect cleanup. Beyond unit tests, the full chain was run live end to end on 2026-07-31: a real ESP32-C6 (flashed with the GATT read-flag fix) to a physical iPhone running `companion-app-native`, showing a live-updating heart rate, incrementing step count, and a connection status pill that correctly reaches "Connected" — the first real confirmation that both real-BLE `Transport` adapters this SDK ships (Web Bluetooth and native) are backed by an actually-working GATT protocol end to end, not just a spec on paper.

**A real build-tooling snag from the original `react-native-ble-plx` version, moot after the swap:** that library shipped raw ESM with no compiled CJS build, needing an explicit Jest `transformIgnorePatterns` entry to transform. `react-native-ble-manager` ships compiled CJS (`dist/cjs/index.js`), so `companion-app-native/jest.config.js` needs no equivalent entry.

## 10. Control Point migrated to protobuf (2026-07-31)

**Why:** the interviewer asked specifically to see a real protobuf schema defined and used, not just described. `proto/control.proto` (new, at the repo root — a shared spec artifact above the SDK, not part of it) now defines Control Point's wire format; `adapters/control.pb.js` is protobufjs-generated code (`pbjs -t static-module -w esm`, committed, regenerated via a documented command in its own header) consumed by `protocol.js`'s `encodeSetPlaybackSpeed`/`encodeRequestSync`/`encodeOtaStub`/`encodeSetActivityMode`/`decodeControlResponse`. Heart Rate, Battery, Step Count, and Device Status are deliberately untouched — see the `.proto` file's own header comment for why only Control Point qualifies (a real, evolving command channel with no BLE-SIG format to violate, unlike the other four).

**Scope held to exactly the adapter layer**, same discipline as every other transport this package ships: `WearableClient` (application) and `domain/models.js` never import `control.pb.js` or know protobuf exists — only `protocol.js` does, the same file that already owned the hand-rolled byte layout this replaces. The `Transport` port (`ports.js`) is completely unaffected; `MockTransport.js`/`BleTransport.js`/`BleTransportNative.js` all continue to exchange fully-decoded shapes with `WearableClient`, exactly as before.

**A real, non-hypothetical cost surfaced by this migration:** protobuf's own per-field tag/length overhead meant the same 20-byte MTU ceiling this SDK already enforced (`frame()`'s `bytes.length > MTU` check, unchanged) forced the firmware's response-message budget down from 16 characters to 11 — smaller, not larger, than the hand-rolled codec's. On the SDK side this shows up as one behavioral difference worth naming: `protobufjs`'s own UTF-8 helper (`util/utf8.js`) unconditionally constructs a `TextDecoder` at module load — reintroducing, via a dependency, the exact Hermes/React Native gap this project had already hand-fixed once for the old hand-rolled decoder (`decodeUtf8`, since deleted — protobufjs's own decode replaces it). `companion-app-native/index.js` carries a small polyfill for exactly this reason. Full writeup, including the firmware-side MTU/GCC-truncation byte-budget conflict this same change forced: `docs/15_BLE_SDK_Deep_Dive.html` §13.

**Tests updated, not just added:** `sdk/test/protocol.test.js`'s Control Point cases now build/decode real protobuf messages via `control.pb.js` directly (round-tripping through `ControlCommand.decode()`/`ControlResponse.encode()`) rather than asserting hand-picked byte sequences, since the exact wire bytes are now protobuf's own encoding, not this project's to hand-verify byte-by-byte. `sdk/test/wearableClient.test.js`'s `controlResponseFrame()` test helper does the same. All 36 SDK tests pass; a live round trip was also confirmed via `sdk/examples/standalone-demo.js` against a running Python simulator (a real `setPlaybackSpeed(10x)` command, protobuf-encoded, decoded correctly on both ends) — see §11 below on why the simulator needed updating too.

## 11. A caught-before-shipping regression: `MockTransport` shares `protocol.js`'s Control Point encoders

`protocol.js`'s four `encodeSet*`/`encodeRequestSync` functions are shared by all three `Transport` implementations — there was never a separate "mock wire format." Migrating them to protobuf therefore meant `MockTransport.js` started sending protobuf-encoded Control Point writes to the Python `firmware-simulator`, whose `adapters/gatt_codec.py` still expected the old hand-rolled `[opcode][params]` layout — a silent, total break of the mocked demo's Activity-mode buttons and speed control, caught by tracing the dependency graph after finishing the firmware+SDK side, not by a live failure. Fixed by extending the simulator with its own, third independent implementation of `proto/control.proto` (the standard `protobuf` Python package, `control_pb2.py`), keeping the "N independent codecs, one shared spec" principle intact across all three languages this project's BLE stack now spans. See `docs/03_Technical_PRD_Firmware_Simulator.md` §9 for the Python-side details.
