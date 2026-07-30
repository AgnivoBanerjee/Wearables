# Technical PRD — Companion App

**Status:** Built and demoed (M1–M3); the React Native port (started 2026-07-30, not a stretch goal — see §6) is now running live on real hardware: `companion-app-native`, on a physical iPhone, connected over real Bluetooth to a real ESP32-C6 running `firmware-esp32/`, streaming live heart rate and step count (2026-07-31). See §6 for the full path, including a library swap (`react-native-ble-plx` → `react-native-ble-manager`) forced by a real New Architecture incompatibility.
**Related:** [01_Architecture_Overview.md](./01_Architecture_Overview.md), [02_PRD_Master.md](./02_PRD_Master.md)

## 1. Purpose

The user-facing surface: shows live data from the device (simulator), then historical trends and alerts once the backend exists. Ships as a web app — a confirmed, discussed stand-in for a native mobile app (see `02_PRD_Master.md` §5), since the BLE radio is mocked regardless of app platform, and the evaluation weight is on the BLE protocol and SDK, not the app's shell technology.

## 2. v1 approach (lean)

- **Stack:** React (Vite), the SDK (`sdk/`, see `12_Technical_PRD_SDK.md`) for all device communication. No charting library — the Live screen's HR sparkline is a plain hand-rolled SVG polyline (`delivery/Sparkline.jsx`), matching this project's lean-dependency preference; no mobile framework, no app-store packaging.
- **Milestone 1:** connected directly to the firmware simulator's WebSocket, no backend, no SDK yet — proved the device→app contract works.
- **Milestone 2:** added the backend as a second path (batched ingest + latest-on-load) alongside the M1 device connection.
- **Milestone 3 (done):** the app's direct WebSocket adapter was retired in favor of the SDK — the app calls `WearableClient.connect()`/`.on(...)` instead of managing a `WebSocket` itself. This is the point where "BLE abstraction" became concretely true: the app no longer knows the transport is a WebSocket at all, let alone that it used to speak raw JSON.
- **Post-M3 (2026-07-24):** a full visual redesign ("Pulse" — dark-first, per-metric accent colors, a live BPM-synced pulse ring, the HR sparkline above) landed, confined entirely to `index.css` and `delivery/` — no port or use-case changes. See the journey log entry of the same date for the full rationale.
- **Post-M3 (2026-07-27):** Onboarding and the Live screen were unified around a real device-photo palette (ice-blue/copper), again confined to `delivery/` and `index.css`.
- **companion-core extracted (2026-07-30):** `domain/liveViewState.js`, `domain/readingBatcher.js`, and `application/useLiveView.js`/`ports.js` moved out of this app into a new sibling package, `companion-core/` (own `package.json`, `@wearables-poc/companion-core`) — this app now consumes them as a dependency rather than owning them, the same relationship it already has with `sdk/` for BLE logic. Not a cross-language "independent implementation" situation like firmware/SDK (§12's protocol duplication) — companion-app and companion-app-native share the same language and React reconciler, just a different renderer, so the domain/application layer is genuinely one implementation, reused. This app's own `src/` is now only `adapters/` + `delivery/`.

## 3. Screens (see [06_Wireframes.md](./06_Wireframes.md) for layout)

1. **Onboarding/Pairing:** simulates "discovering" and "pairing" with the device over the mock transport — visually a real, finished screen (a full-bleed device-photo hero, a genuine "device found" reveal), but the underlying connection is still the SDK's `MockTransport`, not real BLE pairing; the native app (§6) is where a real pairing flow over `react-native-ble-manager` actually lands.
2. **Live/Home:** current heart rate (large, updating), today's step count, device connection status, battery indicator.
3. **Trends/History** *(not built — M4, Flex)*: chart of heart rate and steps over the simulated days (line/bar chart), toggle daily/weekly.
4. **Alerts** *(not built — M5, Flex)*: list of threshold-alert events (e.g., "HR spiked above 140 bpm at 14:32"), sourced from the backend analytics layer.

## 4. Functional requirements

- Live view updates without manual refresh (WebSocket push or short-poll).
- Trends view fetches aggregate data from backend API, not raw readings (keeps the app dumb, logic server-side).
- Handles disconnect/reconnect gracefully (shows "reconnecting" state) — mirrors real BLE reconnection UX.
- Local cache of last-known values so the UI isn't empty on load before the first fetch resolves.

## 5. Non-functional requirements

- Runs in any modern browser, no build/install step for the demo beyond `npm run dev`.
- Responsive enough to look reasonable at a phone-sized viewport (since it's standing in for a mobile app) without needing to actually be a mobile app.

## 6. React Native port (`companion-app-native/`, started 2026-07-30)

**Why:** the interviewer confirmed he wants real BLE with full control over the connection — pairing, connection parameters, background behavior — which Web Bluetooth structurally can't expose to a web page (no pairing/bonding control, dies on tab backgrounding, Chromium-only with no Safari/iOS support at all). This is no longer the "only if time permits" upgrade path this section used to describe; it's active work, run in parallel with the ESP32 firmware's own production port (§9 in `03_...`).

**What's shared vs. new:**
- `companion-core/` (see §2's note above) — the view-state reducer, reading batcher, and `useLiveView` use case — is consumed unchanged. Verified under both toolchains: `companion-app`'s Vite/vitest and `companion-app-native`'s real Jest/Babel/Hermes-oriented RN pipeline (a genuine `@babel/runtime` resolution gap surfaced and was fixed here, the kind of thing that only shows up by actually running the second toolchain, not by inspection).
- `sdk/` stays the shared BLE-logic package in spirit; `BleTransportNative.js` (native `react-native-ble-manager`-backed, alongside `MockTransport.js` and the web `BleTransport.js`) is now built, tested (mocked `BleManager`), reached via a dedicated `package.json` subpath export so the web app's bundler never has to resolve it, and hardware-verified — see `12_Technical_PRD_SDK.md` §9.
- Everything in `delivery/` is genuinely new and now built: `src/delivery/Onboarding.tsx` and `LiveScreen.tsx` port the web app's exact visual language (full-bleed device-photo hero, radar-scan search, a BPM-synced pulse ring, the HR sparkline, per-metric accent colors) using RN primitives — `Animated` instead of CSS keyframes, `react-native-svg` instead of inline `<svg>` (a new, necessary dependency — RN has no native SVG rendering at all), `StyleSheet` instead of `index.css`. `App.tsx` is the real composition root: `useLiveView` from `companion-core`, a `createBackendClient` port (identical fetch-based logic to the web adapter — deliberately not shared via `companion-core`, since adapters stay per-app in this project's convention), and a new `nativeDeviceConnection.js` adapter wrapping `WearableClient` + `createBleTransportNative()`, plus a `requestBlePermissions.js` helper for Android 12+'s runtime `BLUETOOTH_SCAN`/`BLUETOOTH_CONNECT` grants (a real requirement — without it, scanning silently finds nothing on real hardware, no error to explain why).
- **Known, disclosed gap:** the web app's custom typefaces (Bricolage Grotesque, IBM Plex Sans/Mono) aren't ported — that needs native font-asset linking, unverifiable without a real build here. Falls back to the system font for now.

**Environment blocker, resolved 2026-07-31:** this machine had no Xcode (Command Line Tools only), no CocoaPods, no Java runtime, and no Android SDK when the RN scaffold was created — a full bare-CLI build needs all of them (Expo Go can't load native BLE modules). Agnivo installed the toolchain (`scripts/setup_react_native_toolchain.sh`); the app then built, signed, and installed on his physical iPhone via `react-native run-ios --device`. The iOS Simulator has no real Bluetooth radio at all — real BLE was always going to need a physical device regardless of toolchain state, which is what this was verified against.

**Library swap, 2026-07-31 — `react-native-ble-plx` → `react-native-ble-manager`.** The original adapter (built 2026-07-30 against `react-native-ble-plx`) connected in isolation, but on the real iPhone its event-based notifications (state changes, scan results, and by extension every characteristic notification) never arrived — confirmed, not assumed: `react-native-ble-plx` has no `codegenConfig`, relying entirely on a legacy event-emitter pattern structurally incompatible with this app's React Native 0.86 Bridgeless architecture. Promise-based calls worked fine throughout; only events were silently dropped, across several distinct workaround attempts. Swapped to `react-native-ble-manager` (a genuine TurboModule spec) and confirmed events — scan results and characteristic notifications alike — delivered live and continuously on the same device. Full writeup: `12_Technical_PRD_SDK.md` §9.

**Full chain verified live, 2026-07-31:** `companion-app-native` on Agnivo's physical iPhone, connected over real Bluetooth to a real ESP32-C6 (`firmware-esp32/`, flashed with a matching GATT fix — see `03_Technical_PRD_Firmware_Simulator.md` §9), streaming live heart rate and step count, with the connection-status pill correctly reaching "Connected." This is the actual milestone the whole hardware pivot (branch `ble-hardware-port`) was for.

**A second real bug, found live and fixed the same day:** `useLiveView.js`'s backend calls (`getLatestReadings`, `postReadings`) had no error handling — a transient network drop (real Wi-Fi flakiness between a physical phone and the dev machine, not present when testing from a browser sharing the Mac's own network stack) became an unhandled promise rejection. On the web app this only ever logged silently to the browser console; on `companion-app-native` in dev mode it surfaced as a full-screen RedBox. Fixed in `companion-core` (shared by both apps) with `.catch()` handlers that log a warning and let the live BLE stream continue uninterrupted — background sync failing once is not a reason to interrupt the primary data source.

**A real, serious bug found and fixed while building this, not a hypothetical:** `companion-core` is a symlinked sibling package (a `file:` dependency, not an npm workspace member) whose `useLiveView.js` calls real React hooks. npm 7+ auto-installs declared `peerDependencies` — so `react` was getting its own separate copy inside `companion-core/node_modules`, invisible until `companion-app-native`'s own composition root (`App.tsx`) actually rendered `useLiveView` for the first time and Jest raised "Invalid hook call: two copies of React." Fixed at the root — `peerDependenciesMeta.react.optional = true` in `companion-core/package.json` (stops the auto-install) plus an explicit single-instance alias in both consumers (`companion-app-native/jest.config.js`'s `moduleNameMapper`, `companion-app/vite.config.js`'s `resolve.dedupe` — Vite's documented mechanism for exactly this "linked package, shared peer dependency" case; Metro got the equivalent `resolver.extraNodeModules`, unconfirmed against a real bundle). **Then verified live, not just via tests**: ran the real firmware simulator + backend + `companion-app` dev server, connected through the actual UI, and confirmed the Live screen streams real HR/steps/battery with zero console errors — since a passing test suite wouldn't have caught this class of bug on its own (none of `companion-app`'s existing tests render `useLiveView` through a real hook tree).

Swapping `companion-app`'s (the web app's) own SDK transport for real Web Bluetooth (`sdk/src/adapters/BleTransport.js`, built 2026-07-29) requires no change to this app at all beyond the composition root's adapter choice — that's the SDK boundary's whole point, and it's already proven true, not just designed that way.

## 7. Out of scope (v1)

Native BLE pairing flow, push notifications, offline-first sync conflict resolution, multi-device support in the UI.
