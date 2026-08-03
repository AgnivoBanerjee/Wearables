# Technical PRD — SDK (BLE Abstraction Library)

**Status:** Built, hardware-verified live (2026-07-31) against a real ESP32-C6 and a physical phone. **Living document** — kept current alongside every SDK-affecting change, per standing project rule.
**Related:** [01_Architecture_Overview.md](./01_Architecture_Overview.md), [04_Technical_PRD_Companion_App.md](./04_Technical_PRD_Companion_App.md) (the SDK's consumer), [docs/15_BLE_SDK_Deep_Dive.html](./15_BLE_SDK_Deep_Dive.html) (full code-level walkthrough)

## 1. Purpose

A standalone, reusable client library that hides the BLE protocol (services, characteristics, binary encoding, MTU framing, Control Point protobuf — see `docs/15_BLE_SDK_Deep_Dive.html`) behind a small, well-documented API, so an app author never touches raw bytes or transport details. This is what makes "reusable" true in practice: `companion-app-native` is the SDK's consumer, not its only possible one — a second app (or a test script) could sit on the same SDK without knowing anything about GATT.

## 2. As built

A plain JS (ESM, no TypeScript) package, `sdk/`, living in the same monorepo and consumed by `companion-app-native/` as a local file dependency (no npm publish needed for a POC). Internally it mirrors the clean-architecture split from `08_Engineering_Principles_Clean_Architecture.md`, using the same generic folder names as every other component:

- **`domain/models.js`** — the shape of a decoded reading (`heartRateReading`, `stepCountReading`, `batteryLevelReading`, `statusChangeReading`): plain factory functions, no wire-format knowledge, no I/O.
- **`adapters/protocol.js`** — the actual GATT byte-packing: given raw bytes, construct a `domain/models.js` shape; encode Control Point commands into bytes. Heart Rate/Battery/Step Count/Device Status stay hand-packed; Control Point's own encode/decode is protobuf (`adapters/control.pb.js`, generated from `proto/control.proto` via protobufjs) — see §10.
- **`adapters/BleTransportNative.js`** — implements the `Transport` port (`connect`, `disconnect`, `write`, `onNotification`, `onDisconnect`) over `react-native-ble-manager`; owns the real BLE connection *and* calls `protocol.js`'s encode/decode directly, so the port it exposes exchanges decoded readings/`ControlCommand`s, never raw bytes.
- **`application/WearableClient.js`** (facade) — the public API. Takes an injected `Transport`, re-emits typed events to consumers, tracks per-characteristic `missedCount`. Touches no bytes and imports neither `protocol.js` nor `models.js` — the SDK's "application" layer, genuinely transport-agnostic.

## 3. Public API (developer experience is the point)

```js
import { WearableClient } from '@wearables-poc/sdk'
import { createBleTransportNative } from '@wearables-poc/sdk/src/adapters/BleTransportNative.js'

const client = new WearableClient({ transport: createBleTransportNative() })

await client.connect('sim-device-001')

client.on('heartRate', (reading) => { /* { bpm, seq, missedCount, ts } */ })
client.on('stepCount', (reading) => { /* { cumulative, delta, missedCount, ts } */ })
client.on('batteryLevel', (reading) => { /* { percent, isLow, missedCount, ts } */ })
client.on('statusChange', (status) => { /* 'CONNECTED' | 'STREAMING' | ... */ })
client.on('disconnected', () => { /* … */ })

await client.sendControl('setActivityMode', { mode: 'workout' })
await client.disconnect()
```

Design choices worth stating explicitly, since "SDK quality and developer experience" is a named evaluation criterion:
- **Event-based, not callback-per-characteristic-UUID** — a consumer shouldn't need to know a UUID exists. `on('heartRate', ...)` is the whole interface; `adapters/protocol.js` is where UUIDs live and stay.
- **`WearableClient` takes an injected `Transport` instance, not a `{ transport: 'mock' }` string.** An earlier sketch of this API used the string form — rejected once built, because it would force `WearableClient` (application) to import a concrete adapter internally to resolve the string, exactly the rule this whole project enforces against. The composition root (a consumer's own entry point) builds the transport and injects it.
- **`missedCount` is surfaced, not hidden** — BLE notifications aren't guaranteed; a good SDK tells the truth about that instead of presenting an artificially perfect stream.
- **Errors are typed, not thrown strings** — `connect()` rejects with a `ConnectionError`/`TimeoutError` distinguishable by type, so a consuming app can handle "device not found" differently from "connection dropped mid-stream."

## 4. Testing strategy — as built

- **Unit (`adapters/protocol.js`):** encode/decode round-trip tests against the real byte layouts (`docs/15_BLE_SDK_Deep_Dive.html` §3) — e.g., a 2-byte Heart Rate Measurement payload decodes to the right bpm and flags, a malformed/truncated payload raises rather than silently returning garbage; Control Point cases round-trip real protobuf messages via `control.pb.js`.
- **Unit (`WearableClient`):** drive it against a fake `Transport` to verify event wiring, sequence-gap detection, and control-point request/response — fast, no network/process involved.
- **Real-hardware verification, not just unit tests:** `sdk/test/bleTransportNative.test.js` mocks `react-native-ble-manager`'s API surface for scan-match-connect-subscribe wiring, the device-status read fallback, notification decoding, Control Point write framing, disconnect cleanup. The full chain has also been run live end to end against a real ESP32-C6 and a physical phone (`companion-app-native`) — the actual proof this SDK works, not just that its units pass in isolation.

## 5. Non-functional requirements

- Small footprint and minimal dependencies — a real mobile SDK can't drag in a heavy dependency tree; the POC version should reflect that discipline even though bundle size isn't graded directly.
- No React/UI-framework dependency of any kind in the SDK itself — usable from a plain Node script.

## 6. Out of scope (v1)

Multi-device connection management (one `WearableClient` per device, no fleet/multiplexing), background/reconnection-on-app-resume behavior beyond what the OS/library provides, publishing to npm.

## 7. React Native BLE transport — built on `react-native-ble-manager`, hardware-verified (2026-07-30 to 2026-07-31)

**Why:** the interviewer wanted real BLE with full control over the connection — pairing, background behavior, connection parameters — none of which a browser-based transport can expose. This is the one real `Transport` implementation this SDK ships and consumes today.

**`adapters/BleTransportNative.js`** implements the `Transport` port over `react-native-ble-manager`:
- **Scan-and-match, not filtered scan:** the adapter's `scan()` call broadly discovers peripherals via `onDiscoverPeripheral`, then checks each result's `.name` itself, stopping the scan on a match — neither this library's scan primitive nor a comparable one filters by exact advertised name on its own.
- **Plain `number[]` arrays, not base64:** unlike `react-native-ble-plx` (this adapter's first library, replaced — see below), `react-native-ble-manager` exchanges characteristic values as plain byte arrays across the bridge, so no base64 codec is needed at all.
- **`bleUuids.js`**, expressed as full 128-bit UUID strings (native BLE stacks only ever compare full strings).
- **A one-time device-status read after subscribing**, not just a notification subscription: firmware-esp32's GATT server fires its device-status "STREAMING" notification exactly once, synchronously on BLE connect — before any central has had a chance to enable that characteristic's notifications, so the very first (and, for a normal session, only) status transition is reliably dropped by the BLE stack. `connect()` does one `BleManager.read()` of that characteristic right after `startNotification()`, decoding the result through the same `decode()` path a live notification would use. This required a matching firmware fix (`BLE_GATT_CHR_F_READ` added to that characteristic's flags — it was declared NOTIFY-only, so the read was rejected outright, "Reading is not permitted," until fixed).

**`sdk/src/index.js`'s shared barrel never exports this adapter** — `react-native-ble-manager` is a native module with no meaning outside a real RN runtime. Reached instead via a dedicated `package.json` subpath export (`./src/adapters/BleTransportNative.js`), imported only from `companion-app-native`'s own composition root.

**Library swap, 2026-07-31 — `react-native-ble-plx` replaced with `react-native-ble-manager`:** the original implementation connected successfully in isolation but its event-based notifications never arrived on a real device: `react-native-ble-plx` has no `codegenConfig` at all, relying entirely on a legacy `RCTEventEmitter`/`hasListeners` pattern for every event it emits (state changes, scan results, and by extension all characteristic notifications) — confirmed structurally incompatible with this app's React Native Bridgeless architecture, via live testing on a real iPhone across several workarounds (bridge warm-up delays, promise-based state polling, scan retry loops), none of which recovered event delivery. Promise-based calls worked fine throughout — only events were silently dropped. `react-native-ble-manager` declares a genuine `codegenConfig` (`BleManagerSpec`, a real TurboModule spec) and, once linked, both scan-result and characteristic-value events were confirmed delivered live and continuously on the same physical device — the actual fix, not a workaround.

**Verified against real hardware, not just mocked:** the full chain was run live end to end on 2026-07-31 — a real ESP32-C6 (flashed with the GATT read-flag fix) to a physical iPhone running `companion-app-native`, showing a live-updating heart rate, incrementing step count, and a connection status pill that correctly reaches "Connected."

**A real build-tooling snag from the original `react-native-ble-plx` version, moot after the swap:** that library shipped raw ESM with no compiled CJS build, needing an explicit Jest `transformIgnorePatterns` entry to transform. `react-native-ble-manager` ships compiled CJS (`dist/cjs/index.js`), so `companion-app-native/jest.config.js` needs no equivalent entry.

**Two earlier `Transport` implementations were built and later removed, not kept as dead weight:** a mock WebSocket transport (talking to a since-removed Python firmware simulator and web companion app, both replaced entirely by the real hardware chain) and a Web Bluetooth transport (built to a real spec but never actually wired into any consumer, since the web app it targeted was removed first). Once nothing in the repo used either, they were deleted along with their exports — see `docs/00_Journey_Log.md` for that compaction pass.

## 8. Control Point migrated to protobuf (2026-07-31)

**Why:** the interviewer asked specifically to see a real protobuf schema defined and used, not just described. `proto/control.proto` (at the repo root — a shared spec artifact above the SDK, not part of it) now defines Control Point's wire format; `adapters/control.pb.js` is protobufjs-generated code (`pbjs -t static-module -w esm`, committed, regenerated via a documented command in its own header) consumed by `protocol.js`'s `encodeSetPlaybackSpeed`/`encodeRequestSync`/`encodeOtaStub`/`encodeSetActivityMode`/`decodeControlResponse`. Heart Rate, Battery, Step Count, and Device Status are deliberately untouched — see the `.proto` file's own header comment for why only Control Point qualifies (a real, evolving command channel with no BLE-SIG format to violate, unlike the other four).

**Scope held to exactly the adapter layer**: `WearableClient` (application) and `domain/models.js` never import `control.pb.js` or know protobuf exists — only `protocol.js` does, the same file that already owned the hand-rolled byte layout this replaces. The `Transport` port (`ports.js`) is completely unaffected.

**A real, non-hypothetical cost surfaced by this migration:** protobuf's own per-field tag/length overhead meant the same 20-byte MTU ceiling this SDK already enforced (`frame()`'s `bytes.length > MTU` check, unchanged) forced the firmware's response-message budget down from 16 characters to 11 — smaller, not larger, than the hand-rolled codec's. On the SDK side this shows up as one behavioral difference worth naming: `protobufjs`'s own UTF-8 helper (`util/utf8.js`) unconditionally constructs a `TextDecoder` at module load — reintroducing, via a dependency, the exact Hermes/React Native gap this project had already hand-fixed once for the old hand-rolled decoder (`decodeUtf8`, since deleted — protobufjs's own decode replaces it). `companion-app-native/index.js` carries a small polyfill for exactly this reason. Full writeup, including the firmware-side MTU/GCC-truncation byte-budget conflict this same change forced: `docs/15_BLE_SDK_Deep_Dive.html` §13.

**Tests updated, not just added:** `sdk/test/protocol.test.js`'s Control Point cases now build/decode real protobuf messages via `control.pb.js` directly (round-tripping through `ControlCommand.decode()`/`ControlResponse.encode()`) rather than asserting hand-picked byte sequences, since the exact wire bytes are now protobuf's own encoding, not this project's to hand-verify byte-by-byte.

**A caught-before-shipping regression, historical:** at the time of this migration, a since-removed mock transport shared `protocol.js`'s Control Point encoders with the real transports — switching them to protobuf silently broke the (also since-removed) mocked demo path until a matching Python-side update was made. Not relevant to the current codebase (both components are gone), but a genuine "shared code, unexpected blast radius" lesson — full story in `docs/00_Journey_Log.md`'s 2026-07-31 entries and `docs/15_BLE_SDK_Deep_Dive.html` §13.
